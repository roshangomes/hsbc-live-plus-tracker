/**
 * HSBC Live+ (India) Cashback, MCC Eligibility, Statement Cycle & Import Engine.
 * Pure ES module — runs 100% locally in the browser (and under Node for tests).
 */

export const HSBC_VALID_10PCT_MCCS = {
  "5811": { label: "Caterers", bucket: "Dining & Food Delivery" },
  "5812": { label: "Eating Places & Restaurants", bucket: "Dining & Food Delivery" },
  "5813": { label: "Drinking Places, Bars & Lounges", bucket: "Dining & Food Delivery" },
  "5814": { label: "Fast Food Restaurants", bucket: "Dining & Food Delivery" },
  "5921": { label: "Package Stores — Beer, Wine & Liquor", bucket: "Dining & Food Delivery" },
  "5411": { label: "Grocery Stores & Supermarkets", bucket: "Groceries" },
  "5422": { label: "Freezer & Meat Provisioners", bucket: "Groceries" },
  "5441": { label: "Candy, Nut & Confectionery", bucket: "Groceries" },
  "5451": { label: "Dairy Products Stores", bucket: "Groceries" },
  "5462": { label: "Bakeries", bucket: "Groceries" },
  "5499": { label: "Misc. Food & Convenience Stores", bucket: "Groceries" },
};

export const HSBC_EXCLUDED_MCCS = {
  "5541": "Fuel / Service Stations",
  "5542": "Automated Fuel Dispensers",
  "5172": "Petroleum & Petroleum Products",
  "5552": "Electric Vehicle Charging",
  "5983": "Fuel Dealers",
  "6513": "Rent & Real Estate Agents",
  "7012": "Timeshares & Property Rentals",
  "7349": "Cleaning, Maintenance & Property Services",
  "6540": "Wallet Loads / Stored Value",
  "6012": "Financial Institutions / Transfers / Bill Pay",
  "4829": "Money Transfers",
  "6300": "Insurance Sales & Underwriting",
  "9311": "Government & Tax Payments",
  "8211": "Schools & Educational Services",
  "8220": "Colleges & Universities",
  "5944": "Jewellery & Watch Stores",
  "4900": "Utilities (Electric, Gas, Water)",
  "4814": "Telecom Services",
  "4111": "Local & Suburban Commuter Transit",
  "8062": "Hospitals & Medical Care Facilities",
  "7311": "Advertising & Marketing Services",
  "7372": "Computer Programming & B2B Services",
  "7399": "Business Services / Fintech Aggregators",
  "7995": "Betting & Gambling",
};

export const HSBC_BASE_MCCS = {
  "5651": "Family Clothing & Apparel",
  "5691": "Men's & Women's Clothing Stores",
  "5311": "Department Stores & General E-Commerce",
  "5732": "Electronics Stores",
  "7832": "Motion Picture Theatres",
  "7922": "Theatrical Producers & Live Events",
  "4722": "Travel Agencies & Tour Operators",
  "4511": "Airlines & Air Carriers",
  "5912": "Drug Stores & Pharmacies",
  "8021": "Dentists & Orthodontists",
  "5999": "Misc. & Specialty Retail",
};

const MERCHANT_MCC_RULES = [
  {
    pattern: /\b(swiggy|zomato|district dining|eatsure|dineout|eazydiner|magicpin|box8|faasos|behrouz)\b/i,
    tier: "10pct",
    mcc: "5812",
    reason: "Food Delivery / Dining Aggregator (MCC 5812/5814)",
  },
  {
    pattern: /\b(starbucks|third wave|blue tokai|chaayos|chai point|barista|cafe|coffee|bakery|bakers)\b/i,
    tier: "10pct",
    mcc: "5812",
    reason: "Cafe / Coffee Shop / Bakery (MCC 5812/5462)",
  },
  {
    pattern: /\b(pizza hut|domino|mcdonald|kfc|burger king|subway|wendy|restaurant|kitchen|biryani|dining|haldiram|bikanervala)\b/i,
    tier: "10pct",
    mcc: "5814",
    reason: "Restaurant / Fast Food (MCC 5812/5814)",
  },
  {
    pattern: /\b(blinkit|blink commerce|zepto|instamart|bigbasket|bbnow|innovative retail|dmart|d-mart|reliance fresh|reliance smart|jiomart|ratnadeep|spencer|natures basket|nature's basket|more supermarket|licious|freshtohome|milkbasket|supermarket|grocery)\b/i,
    tier: "10pct",
    mcc: "5411",
    reason: "Supermarket / Quick-Commerce Grocery (MCC 5411)",
  },
  {
    pattern: /\bcountry delight\b/i,
    tier: "10pct",
    mcc: "5451",
    reason: "Dairy & Daily Grocery Delivery (MCC 5451/5411)",
  },
  {
    pattern: /\b(cred|paytm|mobikwik|freecharge|phonepe|idealprepaid|bharat bill|bbps)\b/i,
    tier: "excluded",
    mcc: "7399",
    reason: "Fintech / Utility Aggregator — Excluded or non-10% (verify statement MCC)",
  },
  {
    pattern: /\b(airtel|jio|vi |vodafone|bsnl|bescom|act fibernet|hathway|tata power|adani electricity)\b/i,
    tier: "excluded",
    mcc: "4814",
    reason: "Telecom / Utility Bill (not in 10% Dining/Grocery whitelist)",
  },
  {
    pattern: /\b(indianoil|iocl|hpcl|bpcl|shell|petrol|fuel|nayara)\b/i,
    tier: "excluded",
    mcc: "5541",
    reason: "Fuel Station (MCC 5541 — Excluded)",
  },
  {
    pattern: /\b(nobroker|redgiraffe|housing|rent)\b/i,
    tier: "excluded",
    mcc: "6513",
    reason: "Rent / Property (MCC 6513 — Excluded)",
  },
  {
    pattern: /\b(lic|hdfc life|icici lombard|policybazaar|insurance|acko)\b/i,
    tier: "excluded",
    mcc: "6300",
    reason: "Insurance (MCC 6300 — Excluded)",
  },
  {
    pattern: /\b(tanishq|malabar|kalyan jewellers|caratlane|jewel)\b/i,
    tier: "excluded",
    mcc: "5944",
    reason: "Jewellery (MCC 5944 — Excluded)",
  },
  {
    pattern: /\b(snitch|myntra|ajio|zara|h&m|uniqlo|nykaa|westside|trends|pantaloons)\b/i,
    tier: "1.5pct",
    mcc: "5651",
    reason: "Apparel & Fashion Retail (1.5% Base)",
  },
  {
    pattern: /\b(bookmyshow|pvr|inox|miraj|cinepolis|district)\b/i,
    tier: "1.5pct",
    mcc: "7832",
    reason: "Movies & Live Events (MCC 7832/7922 — 1.5% Base)",
  },
  {
    pattern: /\b(cleartrip|makemytrip|goibibo|irctc|redbus|indigo|air india|uber|ola|rapido)\b/i,
    tier: "1.5pct",
    mcc: "4722",
    reason: "Travel & Transit (MCC 4722 — 1.5% Base)",
  },
  {
    pattern: /\b(flipkart|amazon|meesho|croma|reliance digital|apple)\b/i,
    tier: "1.5pct",
    mcc: "5311",
    reason: "General E-Commerce / Retail (MCC 5311 — 1.5% Base)",
  },
  {
    pattern: /\b(apollo|pharmeasy|1mg|netmeds|clinic)\b/i,
    tier: "1.5pct",
    mcc: "5912",
    reason: "Pharmacy / Healthcare (1.5% Base)",
  },
  {
    pattern: /\bhospital\b/i,
    tier: "excluded",
    mcc: "8062",
    reason: "Hospital / Medical Facility (MCC 8062 — Excluded)",
  },
];

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function formatIsoDate(dt) {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

export function parseIsoDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!m) return null;
  const yr = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const dy = Number(m[3]);
  const dt = new Date(yr, mo, dy);
  if (dt.getFullYear() !== yr || dt.getMonth() !== mo || dt.getDate() !== dy) return null;
  return dt;
}

function clampDate(year, monthIndex, day) {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(day, lastDay));
}

function addDays(dt, days) {
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + days);
}

/**
 * Compute inclusive [cycleStart, cycleEnd] for a given transaction date and statement day (1-28).
 * Example (statementDay = 24):
 *   2026-12-12 -> [2026-11-25, 2026-12-24]
 *   2026-11-24 -> [2026-10-25, 2026-11-24]
 *   2026-11-25 -> [2026-11-25, 2026-12-24]
 */
export function statementCycleForDate(txDateInput, statementDay = 24) {
  const dt = typeof txDateInput === "string" ? parseIsoDate(txDateInput) : txDateInput;
  if (!dt) throw new Error(`Invalid date: ${txDateInput}`);
  const stmtDay = Math.min(28, Math.max(1, Number(statementDay) || 24));

  let cycleStart;
  let cycleEnd;
  if (dt.getDate() <= stmtDay) {
    cycleEnd = clampDate(dt.getFullYear(), dt.getMonth(), stmtDay);
    const prevMonth = dt.getMonth() === 0 ? 11 : dt.getMonth() - 1;
    const prevYear = dt.getMonth() === 0 ? dt.getFullYear() - 1 : dt.getFullYear();
    const prevStmt = clampDate(prevYear, prevMonth, stmtDay);
    cycleStart = addDays(prevStmt, 1);
  } else {
    cycleStart = addDays(clampDate(dt.getFullYear(), dt.getMonth(), stmtDay), 1);
    const nextMonth = dt.getMonth() === 11 ? 0 : dt.getMonth() + 1;
    const nextYear = dt.getMonth() === 11 ? dt.getFullYear() + 1 : dt.getFullYear();
    cycleEnd = clampDate(nextYear, nextMonth, stmtDay);
  }

  return {
    cycleStart,
    cycleEnd,
    cycleKey: `${cycleEnd.getFullYear()}-${pad2(cycleEnd.getMonth() + 1)}`,
    startIso: formatIsoDate(cycleStart),
    endIso: formatIsoDate(cycleEnd),
  };
}

export function cycleBoundsFromKey(cycleKey, statementDay = 24) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(cycleKey || "").trim());
  if (!m) return null;
  const yr = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const stmtDay = Math.min(28, Math.max(1, Number(statementDay) || 24));
  return statementCycleForDate(clampDate(yr, mo, stmtDay), stmtDay);
}

export function checkMccValidity(mcc) {
  const code = String(mcc || "").replace(/\D/g, "").slice(0, 4);
  if (code && HSBC_VALID_10PCT_MCCS[code]) {
    const meta = HSBC_VALID_10PCT_MCCS[code];
    return {
      mcc: code,
      tier: "10pct",
      rate: 0.1,
      isValid10Pct: true,
      mccLabel: meta.label,
      mccBucket: meta.bucket,
      reason: `Valid 10% MCC ${code} — ${meta.label} (${meta.bucket})`,
    };
  }
  if (code && HSBC_EXCLUDED_MCCS[code]) {
    const label = HSBC_EXCLUDED_MCCS[code];
    return {
      mcc: code,
      tier: "excluded",
      rate: 0,
      isValid10Pct: false,
      mccLabel: label,
      mccBucket: "Excluded (0%)",
      reason: `Excluded MCC ${code} — ${label} (0% cashback)`,
    };
  }
  if (code && HSBC_BASE_MCCS[code]) {
    const label = HSBC_BASE_MCCS[code];
    return {
      mcc: code,
      tier: "1.5pct",
      rate: 0.015,
      isValid10Pct: false,
      mccLabel: label,
      mccBucket: "Base Retail & Travel (1.5%)",
      reason: `Base 1.5% MCC ${code} — ${label} (not in 10% Dining/Grocery whitelist)`,
    };
  }
  return {
    mcc: code || "5999",
    tier: "1.5pct",
    rate: 0.015,
    isValid10Pct: false,
    mccLabel: "Other Retail / Service MCC",
    mccBucket: "Base Retail & Travel (1.5%)",
    reason: `MCC ${code || "5999"} is not on the 10% whitelist or excluded list (earns 1.5% base)`,
  };
}

function mccMetaForCode(code) {
  if (HSBC_VALID_10PCT_MCCS[code]) {
    return {
      label: HSBC_VALID_10PCT_MCCS[code].label,
      bucket: HSBC_VALID_10PCT_MCCS[code].bucket,
    };
  }
  if (HSBC_EXCLUDED_MCCS[code]) {
    return { label: HSBC_EXCLUDED_MCCS[code], bucket: "Excluded (0%)" };
  }
  if (HSBC_BASE_MCCS[code]) {
    return { label: HSBC_BASE_MCCS[code], bucket: "Base Retail & Travel (1.5%)" };
  }
  return { label: "Custom / General Retail MCC", bucket: "Base Retail & Travel (1.5%)" };
}

export function classifyTransaction({
  merchant = "",
  category = "",
  rawText = "",
  overrideTier = "",
  overrideMcc = "",
} = {}) {
  const cleanMcc = String(overrideMcc || "").replace(/\D/g, "").slice(0, 4);
  const cleanTier = String(overrideTier || "").trim();

  if (cleanMcc && !["10pct", "1.5pct", "excluded"].includes(cleanTier)) {
    const checked = checkMccValidity(cleanMcc);
    return {
      ...checked,
      mccInferred: false,
      reason: `Statement MCC verified: ${checked.reason}`,
    };
  }

  const combined = `${merchant} ${rawText.slice(0, 280)}`.trim();
  let inferredTier = "1.5pct";
  let inferredMcc = "5999";
  let reason = "General Retail (1.5% Base)";
  let matched = false;

  for (const rule of MERCHANT_MCC_RULES) {
    if (rule.pattern.test(combined)) {
      inferredTier = rule.tier;
      inferredMcc = rule.mcc;
      reason = rule.reason;
      matched = true;
      break;
    }
  }

  if (!matched) {
    if (category === "Food & Dining") {
      inferredTier = "10pct";
      inferredMcc = "5812";
      reason = "Dining & Food Delivery Category (MCC 5812)";
    } else if (category === "Groceries") {
      inferredTier = "10pct";
      inferredMcc = "5411";
      reason = "Grocery & Supermarket Category (MCC 5411)";
    } else if (category === "Bills & Utilities" || category === "Transfers") {
      inferredTier = "excluded";
      inferredMcc = "7399";
      reason = `${category} — typically excluded or non-10% (verify MCC)`;
    } else if (category === "Health") {
      inferredTier = "1.5pct";
      inferredMcc = "5912";
      reason = "Healthcare / Pharmacy (1.5% Base)";
    }
  }

  const effTier = ["10pct", "1.5pct", "excluded"].includes(cleanTier)
    ? cleanTier
    : inferredTier;
  let effMcc = cleanMcc || inferredMcc;
  let meta = mccMetaForCode(effMcc);

  if (["10pct", "1.5pct", "excluded"].includes(cleanTier)) {
    if (effTier === "10pct" && !cleanMcc && !HSBC_VALID_10PCT_MCCS[effMcc]) {
      effMcc = "5812";
      meta = mccMetaForCode(effMcc);
    } else if (effTier === "excluded" && !cleanMcc && !HSBC_EXCLUDED_MCCS[effMcc]) {
      effMcc = "7399";
      meta = mccMetaForCode(effMcc);
    }
    reason = `Manually verified (${meta.label})`;
  }

  let bucket = meta.bucket;
  if (effTier === "10pct" && bucket !== "Dining & Food Delivery" && bucket !== "Groceries") {
    bucket = "Dining & Food Delivery";
  } else if (effTier === "1.5pct") {
    bucket = "Base Retail & Travel (1.5%)";
  } else if (effTier === "excluded") {
    bucket = "Excluded (0%)";
  }

  return {
    tier: effTier,
    rate: effTier === "10pct" ? 0.1 : effTier === "1.5pct" ? 0.015 : 0,
    mcc: effMcc,
    mccLabel: meta.label,
    mccBucket: bucket,
    mccInferred: !(cleanTier || cleanMcc),
    reason,
    isValid10Pct: effTier === "10pct",
  };
}

function fmtShortCycle(startDt, endDt, isCurrent) {
  const fmtOpts = { day: "2-digit", month: "short" };
  const s = startDt.toLocaleDateString("en-IN", fmtOpts);
  const e = endDt.toLocaleDateString("en-IN", { ...fmtOpts, year: "numeric" });
  return `${s} – ${e}${isCurrent ? " (Current)" : ""}`;
}

export function computeCycleSummary(
  transactions,
  {
    referenceDate = new Date(),
    statementDay = 24,
    monthlyCap = 1200,
    selectedCycle = "",
  } = {}
) {
  const today =
    typeof referenceDate === "string"
      ? parseIsoDate(referenceDate)
      : new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const stmtDay = Math.min(28, Math.max(1, Number(statementDay) || 24));
  const cap = Math.max(1, Number(monthlyCap) || 1200);
  const curCycle = statementCycleForDate(today, stmtDay);

  const selBounds =
    (selectedCycle && cycleBoundsFromKey(selectedCycle, stmtDay)) || curCycle;
  const activeKey = selBounds.cycleKey;

  const cyclesMeta = {
    [curCycle.cycleKey]: {
      cycle: curCycle.cycleKey,
      startDate: curCycle.startIso,
      endDate: curCycle.endIso,
      label: fmtShortCycle(curCycle.cycleStart, curCycle.cycleEnd, true),
      spend: 0,
      count: 0,
    },
  };

  const validTxs = [...(transactions || [])]
    .filter((t) => parseIsoDate(t.txDate) && Number(t.amount) > 0)
    .sort((a, b) => (a.txDate < b.txDate ? -1 : a.txDate > b.txDate ? 1 : Number(a.id) - Number(b.id)));

  const cycleTxs = [];
  for (const tx of validTxs) {
    const c = statementCycleForDate(tx.txDate, stmtDay);
    if (!cyclesMeta[c.cycleKey]) {
      cyclesMeta[c.cycleKey] = {
        cycle: c.cycleKey,
        startDate: c.startIso,
        endDate: c.endIso,
        label: fmtShortCycle(c.cycleStart, c.cycleEnd, c.cycleKey === curCycle.cycleKey),
        spend: 0,
        count: 0,
      };
    }
    cyclesMeta[c.cycleKey].spend = round2(cyclesMeta[c.cycleKey].spend + Number(tx.amount));
    cyclesMeta[c.cycleKey].count += 1;

    if (tx.txDate >= selBounds.startIso && tx.txDate <= selBounds.endIso) {
      cycleTxs.push(tx);
    }
  }

  const max10PctSpendCap = round2(cap * 10);
  let running10PctSpend = 0;
  let totalSpend = 0;
  let eligible10PctSpend = 0;
  let baseOnlySpend = 0;
  let excludedSpend = 0;
  let raw10PctCashback = 0;
  let baseCashback = 0;

  const bucketStats = {
    "Dining & Food Delivery": { bucket: "Dining & Food Delivery", tier: "10pct", spend: 0, count: 0, cashback: 0 },
    Groceries: { bucket: "Groceries", tier: "10pct", spend: 0, count: 0, cashback: 0 },
    "Base Retail & Travel (1.5%)": { bucket: "Base Retail & Travel (1.5%)", tier: "1.5pct", spend: 0, count: 0, cashback: 0 },
    "Excluded (0%)": { bucket: "Excluded (0%)", tier: "excluded", spend: 0, count: 0, cashback: 0 },
  };
  const merchantStats = {};
  const audited = [];

  for (const tx of cycleTxs) {
    const amt = round2(tx.amount);
    totalSpend = round2(totalSpend + amt);
    const info = classifyTransaction({
      merchant: tx.merchant,
      category: tx.category || "",
      rawText: tx.rawText || tx.notes || "",
      overrideTier: tx.overrideTier || "",
      overrideMcc: tx.overrideMcc || "",
    });

    let rowCb = 0;
    if (info.tier === "10pct") {
      eligible10PctSpend = round2(eligible10PctSpend + amt);
      const roomSpend = Math.max(0, max10PctSpendCap - running10PctSpend);
      const part10 = Math.min(amt, roomSpend);
      const partBase = Math.max(0, amt - part10);
      running10PctSpend = round2(running10PctSpend + amt);
      rowCb = round2(part10 * 0.1 + partBase * 0.015);
      raw10PctCashback = round2(raw10PctCashback + part10 * 0.1);
      baseCashback = round2(baseCashback + partBase * 0.015);
    } else if (info.tier === "1.5pct") {
      baseOnlySpend = round2(baseOnlySpend + amt);
      rowCb = round2(amt * 0.015);
      baseCashback = round2(baseCashback + rowCb);
    } else {
      excludedSpend = round2(excludedSpend + amt);
    }

    const bKey = bucketStats[info.mccBucket]
      ? info.mccBucket
      : info.tier === "10pct"
      ? "Dining & Food Delivery"
      : info.tier === "1.5pct"
      ? "Base Retail & Travel (1.5%)"
      : "Excluded (0%)";
    bucketStats[bKey].spend = round2(bucketStats[bKey].spend + amt);
    bucketStats[bKey].count += 1;
    bucketStats[bKey].cashback = round2(bucketStats[bKey].cashback + rowCb);

    if (!merchantStats[tx.merchant]) {
      merchantStats[tx.merchant] = {
        merchant: tx.merchant,
        spend: 0,
        count: 0,
        cashback: 0,
        tier: info.tier,
        mcc: info.mcc,
      };
    }
    merchantStats[tx.merchant].spend = round2(merchantStats[tx.merchant].spend + amt);
    merchantStats[tx.merchant].count += 1;
    merchantStats[tx.merchant].cashback = round2(merchantStats[tx.merchant].cashback + rowCb);

    audited.push({
      ...tx,
      amount: amt,
      tier: info.tier,
      mcc: info.mcc,
      mccLabel: info.mccLabel,
      mccBucket: info.mccBucket,
      mccInferred: info.mccInferred,
      reason: info.reason,
      estimatedCashback: rowCb,
      isValid10Pct: info.isValid10Pct,
      overridden: Boolean((tx.overrideTier || "").trim() || (tx.overrideMcc || "").trim()),
    });
  }

  audited.reverse();
  const capped10PctCashback = round2(Math.min(cap, raw10PctCashback));
  const cashbackRoomLeft = round2(Math.max(0, cap - capped10PctCashback));
  const spendRoomLeft = round2(cashbackRoomLeft * 10);
  const capUsedPct = round2(Math.min(100, (capped10PctCashback / cap) * 100));

  const todayIso = formatIsoDate(today);
  const isActiveCycle = todayIso >= selBounds.startIso && todayIso <= selBounds.endIso;
  const msPerDay = 86400000;
  const daysLeft = isActiveCycle
    ? Math.max(0, Math.round((selBounds.cycleEnd - today) / msPerDay))
    : 0;
  const dailySpendRoomLeft =
    isActiveCycle && daysLeft > 0 ? round2(spendRoomLeft / daysLeft) : spendRoomLeft;

  const usageBreakdown = Object.values(bucketStats).map((b) => ({
    ...b,
    pct: totalSpend > 0 ? Math.round((b.spend / totalSpend) * 1000) / 10 : 0,
  }));

  const topMerchants = Object.values(merchantStats)
    .sort((a, b) => b.spend - a.spend || b.count - a.count)
    .slice(0, 8);

  const availableCycles = Object.values(cyclesMeta).sort((a, b) =>
    a.cycle < b.cycle ? 1 : -1
  );

  return {
    statementDay: stmtDay,
    monthlyCap: cap,
    max10PctSpendCap,
    selectedCycle: activeKey,
    cycleStart: selBounds.startIso,
    cycleEnd: selBounds.endIso,
    cycleLabel: cyclesMeta[activeKey]?.label || fmtShortCycle(selBounds.cycleStart, selBounds.cycleEnd, false),
    isActiveCycle,
    daysLeft,
    dailySpendRoomLeft,
    totalSpend,
    txCount: audited.length,
    eligible10PctSpend,
    eligible10PctCount: audited.filter((t) => t.tier === "10pct").length,
    baseOnlySpend,
    excludedSpend,
    cashback10PctEarned: capped10PctCashback,
    cashbackBaseEarned: round2(baseCashback),
    totalEstimatedCashback: round2(capped10PctCashback + baseCashback),
    cashbackRoomLeft,
    spendRoomLeft,
    capUsedPct,
    usageBreakdown,
    topMerchants,
    availableCycles,
    transactions: audited,
  };
}

export function evaluateTransactionCheck({
  query,
  amount = 0,
  cashbackRoomLeft = 1200,
}) {
  const cleanQ = String(query || "").trim();
  if (!cleanQ) throw new Error("Enter a 4-digit MCC code or merchant name.");

  const mccMatch = /^(?:mcc\s*[:#-]?\s*)?(\d{4})$/i.exec(cleanQ);
  let result;
  let inputKind;
  let mccInferred;
  if (mccMatch) {
    result = checkMccValidity(mccMatch[1]);
    inputKind = "mcc";
    mccInferred = false;
  } else {
    const classified = classifyTransaction({ merchant: cleanQ, rawText: cleanQ });
    result = classified;
    inputKind = "merchant";
    mccInferred = true;
  }

  const amt = Math.max(0, round2(amount));
  const roomCb = Math.max(0, round2(cashbackRoomLeft));
  const roomSpend = round2(roomCb * 10);

  let est10 = 0;
  let estBase = 0;
  if (amt > 0) {
    if (result.tier === "10pct") {
      const eligiblePart = Math.min(amt, roomSpend);
      const overflowPart = Math.max(0, amt - eligiblePart);
      est10 = round2(eligiblePart * 0.1);
      estBase = round2(overflowPart * 0.015);
    } else if (result.tier === "1.5pct") {
      estBase = round2(amt * 0.015);
    }
  }

  const roomAfter = round2(Math.max(0, roomCb - est10));
  return {
    query: cleanQ,
    inputKind,
    mccInferred,
    ...result,
    amount: amt,
    estimated10PctCashback: est10,
    estimatedBaseCashback: estBase,
    totalEstimatedCashback: round2(est10 + estBase),
    cashbackRoomBefore: roomCb,
    cashbackRoomAfter: roomAfter,
    spendRoomAfter: round2(roomAfter * 10),
  };
}

const MONTH_MAP = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

export function parseFlexibleDate(text, fallbackDate = new Date()) {
  const s = String(text || "").trim();
  let m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(s);
  if (m) return `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`;

  m = /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\b/.exec(s);
  if (m) {
    const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yr}-${pad2(m[2])}-${pad2(m[1])}`;
  }

  m = /\b(\d{1,2})[\s\-]([A-Za-z]{3})[\s\-](\d{2,4})\b/.exec(s);
  if (m && MONTH_MAP[m[2].toLowerCase()]) {
    const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yr}-${pad2(MONTH_MAP[m[2].toLowerCase()])}-${pad2(m[1])}`;
  }

  return formatIsoDate(fallbackDate);
}

/**
 * Parse pasted HSBC SMS or Email alerts into structured transaction objects.
 */
export function parseAlertLines(rawText, fallbackDate = new Date()) {
  const chunks = String(rawText || "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed = [];
  for (const line of chunks) {
    if (
      /\b(received credits?|credited to|refund|payment.*received|thank you for.*payment)\b/i.test(line) &&
      !/\b(was used for|spent|debited|transaction of)\b/i.test(line)
    ) {
      continue;
    }

    const amtMatch = /(?:INR|Rs\.?|₹)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(line);
    if (!amtMatch) continue;
    const amount = Number(amtMatch[1].replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) continue;

    let merchant = "HSBC Spend";
    const merchMatch =
      /(?:\bat\b|\bto\b|Merchant Name:\s*)\s*([A-Za-z0-9*&'._\-\s]{2,48}?)(?=\s+(?:on\s+\d|via\b|using\b|from\b|Available|Ref|$))/i.exec(
        line
      );
    if (merchMatch) {
      merchant = merchMatch[1].trim().replace(/\s+/g, " ");
    }

    const txDate = parseFlexibleDate(line, fallbackDate);
    parsed.push({
      txDate,
      amount: round2(amount),
      merchant,
      rawText: line,
    });
  }
  return parsed;
}

function splitCsvRow(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parse a bank/credit-card CSV statement in the browser.
 */
export function parseCsvText(csvText, fallbackDate = new Date()) {
  const lines = String(csvText || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  let headerIdx = 0;
  while (headerIdx < lines.length - 1 && splitCsvRow(lines[headerIdx]).length < 3) {
    headerIdx += 1;
  }

  const headers = splitCsvRow(lines[headerIdx]).map((h) => h.toLowerCase());
  const findCol = (preds) => headers.findIndex((h) => preds.some((p) => h.includes(p)));

  const dateCol = findCol(["date", "txn date"]);
  const merchCol = findCol(["merchant", "description", "narration", "particular", "details"]);
  const amtCol = findCol(["debit", "withdrawal", "amount", "spend"]);
  const typeCol = findCol(["type", "dr/cr", "cr/dr"]);
  const mccCol = findCol(["mcc"]);

  if (dateCol === -1 || merchCol === -1 || amtCol === -1) return [];

  const rows = [];
  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const cols = splitCsvRow(lines[i]);
    if (cols.length <= Math.max(dateCol, merchCol, amtCol)) continue;

    if (typeCol !== -1 && /\bcr(edit)?\b/i.test(cols[typeCol])) continue;
    const rawAmt = String(cols[amtCol] || "").replace(/[₹,\s]|INR|Rs\.?/gi, "");
    const amount = Number(rawAmt);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const merchant = (cols[merchCol] || "").trim() || "Card Spend";
    if (/payment\s*received|bill\s*payment|bbps\s*payment/i.test(merchant)) continue;

    rows.push({
      txDate: parseFlexibleDate(cols[dateCol], fallbackDate),
      amount: round2(amount),
      merchant,
      overrideMcc: mccCol !== -1 ? String(cols[mccCol] || "").replace(/\D/g, "").slice(0, 4) : "",
      rawText: cols.join(" "),
    });
  }
  return rows;
}

export function buildSampleTransactions(referenceDate = new Date(), statementDay = 24) {
  const { cycleStart } = statementCycleForDate(referenceDate, statementDay);
  const d = (offset) => formatIsoDate(addDays(cycleStart, offset));
  return [
    { id: 1, txDate: d(1), merchant: "Blinkit", amount: 1850, notes: "Weekly groceries" },
    { id: 2, txDate: d(3), merchant: "Swiggy", amount: 640, notes: "Dinner order" },
    { id: 3, txDate: d(5), merchant: "Snitch", amount: 2190, notes: "Apparel" },
    { id: 4, txDate: d(7), merchant: "Country Delight", amount: 1200, notes: "Dairy & fresh produce" },
    { id: 5, txDate: d(9), merchant: "Zomato", amount: 920, notes: "Weekend lunch" },
    { id: 6, txDate: d(10), merchant: "CRED", amount: 450, notes: "Utility bill via aggregator" },
    { id: 7, txDate: d(12), merchant: "Starbucks", amount: 480, notes: "Coffee" },
    { id: 8, txDate: d(14), merchant: "Zepto", amount: 1420, notes: "Quick groceries" },
    { id: 9, txDate: d(15), merchant: "Amazon", amount: 1999, notes: "Electronics accessory" },
  ];
}
