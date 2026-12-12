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

test("checkMccValidity classifies 10%, 1.5%, and excluded MCCs", () => {
  assert.equal(checkMccValidity("5812").tier, "10pct");
  assert.equal(checkMccValidity("5411").tier, "10pct");
  assert.equal(checkMccValidity("5921").tier, "10pct");
  assert.equal(checkMccValidity("5541").tier, "excluded");
  assert.equal(checkMccValidity("4900").tier, "excluded");
  assert.equal(checkMccValidity("5651").tier, "1.5pct");
});

test("classifyTransaction respects merchant rules and MCC-only overrides", () => {
  assert.equal(classifyTransaction({ merchant: "Swiggy" }).tier, "10pct");
  assert.equal(classifyTransaction({ merchant: "Blinkit" }).tier, "10pct");
  assert.equal(classifyTransaction({ merchant: "CRED" }).tier, "excluded");
  assert.equal(classifyTransaction({ merchant: "Amazon" }).tier, "1.5pct");

  const override = classifyTransaction({ merchant: "CRED", overrideMcc: "5411" });
  assert.equal(override.tier, "10pct");
  assert.equal(override.mcc, "5411");
  assert.equal(override.mccInferred, false);
});

test("computeCycleSummary enforces cap and rolls overflow to 1.5% base", () => {
  const txs = [
    { id: 1, txDate: "2026-11-14", merchant: "Blinkit", amount: 500 },
    { id: 2, txDate: "2026-12-01", merchant: "Swiggy", amount: 4000 },
    { id: 3, txDate: "2026-12-02", merchant: "CRED", amount: 1000 },
    { id: 4, txDate: "2026-12-03", merchant: "Blinkit", amount: 9000 },
  ];

  const summary = computeCycleSummary(txs, {
    referenceDate: "2026-12-12",
    statementDay: 24,
    monthlyCap: 1200,
  });

  assert.equal(summary.cycleStart, "2026-11-25");
  assert.equal(summary.cycleEnd, "2026-12-24");
  assert.equal(summary.eligible10PctSpend, 13000);
  assert.equal(summary.cashback10PctEarned, 1200);
  assert.equal(summary.cashbackBaseEarned, 15);
  assert.equal(summary.cashbackRoomLeft, 0);
  assert.equal(summary.excludedSpend, 1000);
  assert.equal(summary.usageBreakdown.length, 4);
});

test("evaluateTransactionCheck computes post-transaction room left", () => {
  const res = evaluateTransactionCheck({
    query: "5812",
    amount: 1000,
    cashbackRoomLeft: 419.18,
  });
  assert.equal(res.isValid10Pct, true);
  assert.equal(res.estimated10PctCashback, 100);
  assert.equal(res.cashbackRoomAfter, 319.18);
  assert.equal(res.spendRoomAfter, 3191.8);
});

test("parseAlertLines and parseCsvText parse HSBC alerts and CSV statements", () => {
  const alerts = parseAlertLines(
    "Your HSBC Credit Card xx1234 was used for a transaction of INR 485.00 at SWIGGY on 05/12/26.\n" +
      "We have received credits of Rs 2,000.00 on your HSBC credit card on 06/12/26."
  );
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].amount, 485);
  assert.equal(alerts[0].merchant, "SWIGGY");
  assert.equal(alerts[0].txDate, "2026-12-05");

  const csvRows = parseCsvText(
    "Date,Description,Debit,MCC\n08/12/2026,Blinkit,1250.50,5411\n09/12/2026,BBPS Payment Received,5000.00,\n"
  );
  assert.equal(csvRows.length, 1);
  assert.equal(csvRows[0].merchant, "Blinkit");
  assert.equal(csvRows[0].amount, 1250.5);
  assert.equal(csvRows[0].overrideMcc, "5411");

  const samples = buildSampleTransactions("2026-12-12", 24);
  assert.ok(samples.length >= 5);
});
