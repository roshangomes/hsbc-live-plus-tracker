import test from "node:test";
import assert from "node:assert/strict";

import {
  buildSampleTransactions,
  checkMccValidity,
  classifyTransaction,
  computeCycleSummary,
  evaluateTransactionCheck,
  parseAlertLines,
  parseCsvText,
  statementCycleForDate,
} from "../engine.js";

test("statementCycleForDate handles 24th cycle boundaries", () => {
  assert.equal(statementCycleForDate("2026-12-12", 24).startIso, "2026-11-25");
  assert.equal(statementCycleForDate("2026-12-12", 24).endIso, "2026-12-24");
  assert.equal(statementCycleForDate("2026-11-24", 24).startIso, "2026-10-25");
  assert.equal(statementCycleForDate("2026-11-24", 24).endIso, "2026-11-24");
  assert.equal(statementCycleForDate("2026-11-25", 24).startIso, "2026-11-25");
  assert.equal(statementCycleForDate("2026-11-25", 24).endIso, "2026-12-24");
});

test("checkMccValidity classifies 10%, base, and excluded MCCs", () => {
  assert.equal(checkMccValidity("5812").tier, "10pct");
  assert.equal(checkMccValidity("5411").tier, "10pct");
  assert.equal(checkMccValidity("5921").tier, "10pct");
  assert.equal(checkMccValidity("5541").tier, "excluded");
  assert.equal(checkMccValidity("4900").tier, "excluded");
  assert.equal(checkMccValidity("5651", 0.015).tier, "base");
  assert.equal(checkMccValidity("5651", 0.01).rate, 0.01);
});

test("classifyTransaction respects merchant rules and MCC-only overrides", () => {
  assert.equal(classifyTransaction({ merchant: "Swiggy" }).tier, "10pct");
  assert.equal(classifyTransaction({ merchant: "Blinkit" }).tier, "10pct");
  assert.equal(classifyTransaction({ merchant: "CRED" }).tier, "excluded");
  assert.equal(classifyTransaction({ merchant: "Amazon" }).tier, "base");

  const override = classifyTransaction({ merchant: "CRED", overrideMcc: "5411" });
  assert.equal(override.tier, "10pct");
  assert.equal(override.mcc, "5411");
  assert.equal(override.mccInferred, false);
});

test("computeCycleSummary handles HSBC Live+ ₹1,200 cap with 1.5% overflow", () => {
  const txs = [
    { id: 1, cardId: "live_plus", txDate: "2026-11-14", merchant: "Blinkit", amount: 500 },
    { id: 2, cardId: "live_plus", txDate: "2026-12-01", merchant: "Swiggy", amount: 4000 },
    { id: 3, cardId: "live_plus", txDate: "2026-12-02", merchant: "CRED", amount: 1000 },
    { id: 4, cardId: "live_plus", txDate: "2026-12-03", merchant: "Blinkit", amount: 9000 },
    { id: 5, cardId: "rupay", txDate: "2026-12-03", merchant: "Swiggy", amount: 1000 },
  ];

  const summary = computeCycleSummary(txs, {
    cardId: "live_plus",
    referenceDate: "2026-12-12",
    statementDay: 24,
    monthlyCap: 1200,
    baseRate: 0.015,
    capScope: "accelerated",
  });

  assert.equal(summary.cycleStart, "2026-11-25");
  assert.equal(summary.cycleEnd, "2026-12-24");
  assert.equal(summary.eligible10PctSpend, 13000);
  assert.equal(summary.cashback10PctEarned, 1200);
  assert.equal(summary.cashbackBaseEarned, 15);
  assert.equal(summary.cashbackRoomLeft, 0);
  assert.equal(summary.excludedSpend, 1000);
  assert.equal(summary.txCount, 3);
});

test("computeCycleSummary handles HSBC RuPay ₹400 shared cap across 10% and 1% base", () => {
  const txs = [
    { id: 1, cardId: "rupay", txDate: "2026-12-01", merchant: "Swiggy", amount: 2500 }, // 10% = ₹250
    { id: 2, cardId: "rupay", txDate: "2026-12-02", merchant: "Amazon", amount: 5000 }, // 1% = ₹50
    { id: 3, cardId: "rupay", txDate: "2026-12-03", merchant: "Blinkit", amount: 2000 }, // raw ₹200 -> capped to remaining ₹100
    { id: 4, cardId: "rupay", txDate: "2026-12-04", merchant: "IndianOil", amount: 1000 }, // excluded = ₹0
  ];

  const summary = computeCycleSummary(txs, {
    cardId: "rupay",
    referenceDate: "2026-12-12",
    statementDay: 24,
    monthlyCap: 400,
    baseRate: 0.01,
    capScope: "total",
  });

  assert.equal(summary.cashback10PctEarned, 350);
  assert.equal(summary.cashbackBaseEarned, 50);
  assert.equal(summary.totalEstimatedCashback, 400);
  assert.equal(summary.cashbackRoomLeft, 0);
  assert.equal(summary.excludedSpend, 1000);
});

test("evaluateTransactionCheck computes post-transaction room left for Live+ and RuPay", () => {
  const liveRes = evaluateTransactionCheck({
    query: "5812",
    amount: 1000,
    cashbackRoomLeft: 419.18,
    baseRate: 0.015,
    capScope: "accelerated",
  });
  assert.equal(liveRes.isValid10Pct, true);
  assert.equal(liveRes.estimated10PctCashback, 100);
  assert.equal(liveRes.cashbackRoomAfter, 319.18);

  const rupayBase = evaluateTransactionCheck({
    query: "Amazon",
    amount: 5000,
    cashbackRoomLeft: 150,
    baseRate: 0.01,
    capScope: "total",
  });
  assert.equal(rupayBase.tier, "base");
  assert.equal(rupayBase.totalEstimatedCashback, 50);
  assert.equal(rupayBase.cashbackRoomAfter, 100);
});

test("parseAlertLines and parseCsvText detect HSBC RuPay vs Live+ alerts and CSV statements", () => {
  const alerts = parseAlertLines(
    "Your HSBC RuPay Credit Card xx5678 was used for a transaction of INR 485.00 at SWIGGY on 05/12/26.\n" +
      "Your HSBC Credit Card xx1234 was used for a transaction of INR 900.00 at BLINKIT on 06/12/26.\n" +
      "We have received credits of Rs 2,000.00 on your HSBC credit card on 06/12/26.",
    new Date(),
    { defaultCardId: "live_plus", rupayLast4: "5678" }
  );
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].cardId, "rupay");
  assert.equal(alerts[1].cardId, "live_plus");

  const csvRows = parseCsvText(
    "Date,Description,Debit,MCC\n08/12/2026,Blinkit,1250.50,5411\n09/12/2026,BBPS Payment Received,5000.00,\n"
  );
  assert.equal(csvRows.length, 1);
  assert.equal(csvRows[0].overrideMcc, "5411");

  const samplesBoth = buildSampleTransactions("2026-12-12", { ownedCards: "both" });
  assert.ok(samplesBoth.some((s) => s.cardId === "live_plus"));
  assert.ok(samplesBoth.some((s) => s.cardId === "rupay"));

  const samplesLiveOnly = buildSampleTransactions("2026-12-12", { ownedCards: "live_plus" });
  assert.ok(samplesLiveOnly.length > 0 && samplesLiveOnly.every((s) => s.cardId === "live_plus"));

  const samplesRupayOnly = buildSampleTransactions("2026-12-12", { ownedCards: "rupay" });
  assert.ok(samplesRupayOnly.length > 0 && samplesRupayOnly.every((s) => s.cardId === "rupay"));
});
