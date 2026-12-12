import {
  HSBC_BASE_MCCS,
  HSBC_EXCLUDED_MCCS,
  HSBC_VALID_10PCT_MCCS,
  buildSampleTransactions,
  computeCycleSummary,
  evaluateTransactionCheck,
  parseAlertLines,
  parseCsvText,
} from "./engine.js";

const STORAGE_TX_KEY = "hsbc_live_plus_tx_v1";
const STORAGE_CFG_KEY = "hsbc_live_plus_cfg_v1";

const DEFAULT_SETTINGS = {
  statementDay: 24,
  monthlyCap: 1200,
  cardHolder: "CARDHOLDER",
  cardLast4: "1234",
};

const state = {
  settings: loadSettings(),
  transactions: loadTransactions(),
  selectedCycle: "",
  tierFilter: "all",
  txSearch: "",
  mccFilter: "",
  summary: null,
};

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_CFG_KEY) || "{}");
    return {
      statementDay: Math.min(28, Math.max(1, Number(raw.statementDay) || DEFAULT_SETTINGS.statementDay)),
      monthlyCap: Math.max(100, Number(raw.monthlyCap) || DEFAULT_SETTINGS.monthlyCap),
      cardHolder: String(raw.cardHolder || DEFAULT_SETTINGS.cardHolder).slice(0, 28),
      cardLast4: String(raw.cardLast4 || DEFAULT_SETTINGS.cardLast4).replace(/\D/g, "").slice(0, 4) || "1234",
    };
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(cfg) {
  state.settings = cfg;
  localStorage.setItem(STORAGE_CFG_KEY, JSON.stringify(cfg));
}

function loadTransactions() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_TX_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function saveTransactions(items) {
  state.transactions = items;
  localStorage.setItem(STORAGE_TX_KEY, JSON.stringify(items));
}

function nextTxId() {
  return state.transactions.reduce((mx, t) => Math.max(mx, Number(t.id) || 0), 0) + 1;
}

function fmtINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });
  document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tabName);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openSheet(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeSheet(id) {
  document.getElementById(id).classList.add("hidden");
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function renderAll() {
  const { statementDay, monthlyCap, cardHolder, cardLast4 } = state.settings;
  const summary = computeCycleSummary(state.transactions, {
    statementDay,
    monthlyCap,
    selectedCycle: state.selectedCycle,
  });
  state.summary = summary;
  state.selectedCycle = summary.selectedCycle;

  document.getElementById("welcomeCard").classList.toggle("hidden", state.transactions.length > 0);
  document.getElementById("cardNumberDisplay").innerHTML = `•••• &nbsp;•••• &nbsp;•••• &nbsp;${escapeHtml(cardLast4)}`;
  document.getElementById("cardHolderDisplay").textContent = (cardHolder || "CARDHOLDER").toUpperCase();
  document.getElementById("cardStmtDisplay").textContent = `${ordinal(statementDay).toUpperCase()} • ${fmtINR(monthlyCap)} CAP`;

  const cycleSel = document.getElementById("cycleSelect");
  cycleSel.innerHTML = summary.availableCycles
    .map(
      (c) =>
        `<option value="${escapeHtml(c.cycle)}" ${c.cycle === summary.selectedCycle ? "selected" : ""}>${escapeHtml(c.label)} • ${fmtINR(c.spend)}</option>`
    )
    .join("");

  document.getElementById("headerCycleSub").textContent =
    `100% local • Stmt ${ordinal(statementDay)} • ${summary.cycleStart} → ${summary.cycleEnd}`;
  document.getElementById("daysLeftBadge").textContent = summary.daysLeft > 0
    ? `${summary.daysLeft}d left`
    : summary.isActiveCycle
    ? "Last day"
    : "Closed cycle";

  document.getElementById("roomLeftHero").textContent = fmtINR(summary.cashbackRoomLeft);
  document.getElementById("spendRoomSub").textContent = summary.spendRoomLeft > 0
    ? `${fmtINR(summary.spendRoomLeft)} eligible 10% spend room left before ${fmtINR(summary.monthlyCap)} cap`
    : `Monthly ${fmtINR(summary.monthlyCap)} 10% cap reached — earning 1.5% base`;

  const pct = Math.min(100, Math.max(0, Number(summary.capUsedPct || 0)));
  const circumference = 2 * Math.PI * 36;
  document.getElementById("capRingCircle").style.strokeDashoffset = String(circumference * (1 - pct / 100));
  document.getElementById("capRingPct").textContent = `${pct}%`;
  document.getElementById("capBarFill").style.width = `${pct}%`;

  document.getElementById("earned10Val").textContent = fmtINR(summary.cashback10PctEarned);
  document.getElementById("earnedBaseVal").textContent = fmtINR(summary.cashbackBaseEarned);
  document.getElementById("earnedTotalVal").textContent = fmtINR(summary.totalEstimatedCashback);
  document.getElementById("dailyRoomVal").textContent = summary.isActiveCycle && summary.daysLeft > 0
    ? `${fmtINR(Math.round(summary.dailySpendRoomLeft))}/d`
    : fmtINR(summary.spendRoomLeft);

  document.getElementById("kpiTotalSpend").textContent = fmtINR(summary.totalSpend);
  document.getElementById("kpiTotalCount").textContent = `${summary.txCount} transaction(s)`;
  document.getElementById("kpiEligibleSpend").textContent = fmtINR(summary.eligible10PctSpend);
  document.getElementById("kpiEligibleCount").textContent = `${summary.eligible10PctCount} valid MCC txn(s)`;
  document.getElementById("kpiBaseSpend").textContent = fmtINR(summary.baseOnlySpend);
  document.getElementById("kpiExcludedSpend").textContent = fmtINR(summary.excludedSpend);

  renderUsageBreakdown(summary);
  renderTopMerchants(summary);
  renderMccDirectory();
  renderTransactions(summary);
}

function renderUsageBreakdown(summary) {
  const listEl = document.getElementById("usageBreakdownList");
  document.getElementById("usageCycleLabel").textContent = `${summary.cycleStart} → ${summary.cycleEnd}`;
  if (!summary.totalSpend) {
    listEl.innerHTML = `<div class="empty-msg">No spends logged in this cycle yet.</div>`;
    return;
  }
  const colorMap = { "10pct": "#34d399", "1.5pct": "#38bdf8", excluded: "#fbbf24" };
  listEl.innerHTML = summary.usageBreakdown
    .map((b) => `
      <div class="usage-row">
        <div class="usage-row-top">
          <span><strong>${escapeHtml(b.bucket)}</strong> <span class="muted-sm">(${b.count})</span></span>
          <span><strong>${fmtINR(b.spend)}</strong> <span class="muted-sm">• ${b.pct}%</span></span>
        </div>
        <div class="usage-track">
          <div class="usage-fill" style="width:${Math.max(b.spend > 0 ? 4 : 0, b.pct)}%;background:${colorMap[b.tier] || "#94a3b8"}"></div>
        </div>
      </div>
    `)
    .join("");
}

function renderTopMerchants(summary) {
  const container = document.getElementById("topMerchantsList");
  const items = summary.topMerchants.slice(0, 6);
  if (!items.length) {
    container.innerHTML = `<div class="empty-msg">No merchants recorded in this cycle.</div>`;
    return;
  }
  container.innerHTML = items
    .map((m) => {
      const badgeCls = m.tier === "10pct" ? "tier-10" : m.tier === "1.5pct" ? "tier-base" : "tier-excl";
      const badgeText = m.tier === "10pct" ? "10%" : m.tier === "1.5pct" ? "1.5%" : "0%";
      return `
        <div class="merchant-rank-item">
          <div class="merchant-rank-left">
            <div class="merchant-rank-name">${escapeHtml(m.merchant)}</div>
            <div class="merchant-rank-meta">${m.count} txn(s) • MCC ${escapeHtml(m.mcc)} <span class="tier-badge ${badgeCls}">${badgeText}</span></div>
          </div>
          <div class="merchant-rank-right">
            <div style="font-weight:700;font-size:13px">${fmtINR(m.spend)}</div>
            <div class="muted-sm ${m.cashback > 0 ? "good" : ""}">${m.cashback > 0 ? `+${fmtINR(m.cashback)}` : "₹0"}</div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderMccDirectory() {
  const q = (state.mccFilter || "").trim().toLowerCase();
  const matchFn = (code, text) => !q || code.includes(q) || text.toLowerCase().includes(q);

  const valid = Object.entries(HSBC_VALID_10PCT_MCCS)
    .map(([mcc, meta]) => ({ mcc, ...meta }))
    .filter((m) => matchFn(m.mcc, `${m.label} ${m.bucket}`));
  const base = Object.entries(HSBC_BASE_MCCS)
    .map(([mcc, label]) => ({ mcc, label }))
    .filter((m) => matchFn(m.mcc, m.label));
  const excl = Object.entries(HSBC_EXCLUDED_MCCS)
    .map(([mcc, label]) => ({ mcc, label }))
    .filter((m) => matchFn(m.mcc, m.label));

  document.getElementById("dirValidMccs").innerHTML = valid.length
    ? valid.map((m) => `<span class="mcc-tag valid"><code>${escapeHtml(m.mcc)}</code> ${escapeHtml(m.label)}</span>`).join("")
    : `<span class="muted-sm">No matching valid 10% MCCs</span>`;

  document.getElementById("dirBaseMccs").innerHTML = base.length
    ? base.map((m) => `<span class="mcc-tag"><code>${escapeHtml(m.mcc)}</code> ${escapeHtml(m.label)}</span>`).join("")
    : `<span class="muted-sm">No matching 1.5% base MCCs</span>`;

  document.getElementById("dirExcludedMccs").innerHTML = excl.length
    ? excl.map((m) => `<span class="mcc-tag excluded"><code>${escapeHtml(m.mcc)}</code> ${escapeHtml(m.label)}</span>`).join("")
    : `<span class="muted-sm">No matching excluded MCCs</span>`;
}

function renderTransactions(summary) {
  const listEl = document.getElementById("txCardList");
  const q = (state.txSearch || "").trim().toLowerCase();
  const rows = summary.transactions.filter((tx) => {
    if (state.tierFilter !== "all" && tx.tier !== state.tierFilter) return false;
    if (!q) return true;
    return [tx.merchant, tx.mcc, tx.reason, tx.category, tx.notes]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  if (!rows.length) {
    listEl.innerHTML = `<div class="empty-msg">No HSBC transactions match this filter.</div>`;
    return;
  }

  listEl.innerHTML = rows
    .map((tx) => {
      const badgeCls = tx.tier === "10pct" ? "tier-10" : tx.tier === "1.5pct" ? "tier-base" : "tier-excl";
      const badgeLabel = tx.tier === "10pct" ? "10% Valid" : tx.tier === "1.5pct" ? "1.5% Base" : "0% Excluded";
      const mccPrefix = tx.mccInferred ? `Est. MCC ${tx.mcc}` : `MCC ${tx.mcc}`;
      return `
        <div class="tx-item-card" data-tx-id="${tx.id}">
          <div class="tx-item-left">
            <div class="tx-item-title">
              <span>${escapeHtml(tx.merchant)}</span>
              <span class="tier-badge ${badgeCls}">${badgeLabel}</span>
            </div>
            <div class="tx-item-sub">${escapeHtml(tx.txDate)} • ${escapeHtml(mccPrefix)} • ${escapeHtml(tx.reason)}</div>
          </div>
          <div class="tx-item-right">
            <div class="tx-amt">${fmtINR(tx.amount)}</div>
            <div class="tx-cb ${tx.estimatedCashback > 0 ? "good" : "muted-sm"}">
              ${tx.estimatedCashback > 0 ? `+${fmtINR(tx.estimatedCashback)}` : "₹0"}
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  listEl.querySelectorAll("[data-tx-id]").forEach((card) => {
    card.addEventListener("click", () => {
      const id = Number(card.getAttribute("data-tx-id"));
      const tx = state.summary?.transactions.find((t) => Number(t.id) === id);
      if (!tx) return;
      const form = document.getElementById("overrideForm");
      form.tx_id.value = String(tx.id);
      form.overrideTier.value = tx.overrideTier || "";
      form.overrideMcc.value = tx.overrideMcc || tx.mcc || "";
      document.getElementById("overrideTxSummary").innerHTML = `
        <strong>${escapeHtml(tx.merchant)}</strong> • ${fmtINR(tx.amount)} (${escapeHtml(tx.txDate)})<br/>
        <span class="muted-sm">Current: MCC ${escapeHtml(tx.mcc)} — ${escapeHtml(tx.reason)}</span>
      `;
      openSheet("overrideModal");
    });
  });
}

function runMccCheck(query, amount) {
  const box = document.getElementById("checkResultCard");
  try {
    const res = evaluateTransactionCheck({
      query,
      amount,
      cashbackRoomLeft: state.summary?.cashbackRoomLeft ?? state.settings.monthlyCap,
    });
    box.className = "check-result";
    if (res.tier === "10pct") box.classList.add("is-10pct");
    else if (res.tier === "1.5pct") box.classList.add("is-base");
    else box.classList.add("is-excluded");

    const verdict = res.isValid10Pct
      ? "✓ VALID FOR 10% CASHBACK"
      : res.tier === "1.5pct"
      ? "• 1.5% BASE CASHBACK ONLY"
      : "✕ EXCLUDED (0% CASHBACK)";

    const amountLine = res.amount > 0
      ? `<div><strong>Est. Cashback on ${fmtINR(res.amount)}:</strong> <span class="${res.totalEstimatedCashback > 0 ? "good" : "bad"}">+${fmtINR(res.totalEstimatedCashback)}</span> • Room left after: <strong>${fmtINR(res.cashbackRoomAfter)}</strong> (${fmtINR(res.spendRoomAfter)} spend)</div>`
      : `<div><strong>Current Cycle Room Left:</strong> ${fmtINR(res.cashbackRoomBefore)} (${fmtINR(res.cashbackRoomBefore * 10)} eligible spend)</div>`;

    box.innerHTML = `
      <div class="verdict-title">${verdict}</div>
      <div><strong>MCC ${escapeHtml(res.mcc)}</strong> (${escapeHtml(res.mccLabel)}) ${res.mccInferred ? "<em>• inferred from merchant</em>" : "• exact MCC match"}</div>
      <div class="muted-sm">${escapeHtml(res.reason)}</div>
      ${amountLine}
    `;
    box.classList.remove("hidden");
  } catch (err) {
    showToast(err.message);
  }
}

function appendImportedRows(rows) {
  if (!rows.length) {
    showToast("No valid debit transactions found");
    return;
  }
  const existing = new Set(
    state.transactions.map((t) => `${t.txDate}|${Number(t.amount).toFixed(2)}|${t.merchant.toLowerCase()}`)
  );
  let nextId = nextTxId();
  let added = 0;
  let dupes = 0;
  const merged = [...state.transactions];
  for (const r of rows) {
    const key = `${r.txDate}|${Number(r.amount).toFixed(2)}|${r.merchant.toLowerCase()}`;
    if (existing.has(key)) {
      dupes += 1;
      continue;
    }
    existing.add(key);
    merged.push({ id: nextId++, ...r });
    added += 1;
  }
  saveTransactions(merged);
  renderAll();
  showToast(`Imported ${added} transaction(s)${dupes ? ` (${dupes} duplicate skipped)` : ""}`);
}

function exportCycleCsv() {
  const rows = state.summary?.transactions || [];
  if (!rows.length) {
    showToast("No transactions to export in this cycle");
    return;
  }
  const header = ["Date", "Merchant", "MCC", "Tier", "Amount", "EstCashback", "Reason"];
  const csvLines = [
    header.join(","),
    ...rows.map((t) =>
      [t.txDate, t.merchant, t.mcc, t.tier, t.amount, t.estimatedCashback, t.reason]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(",")
    ),
  ];
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hsbc-live-plus-${state.selectedCycle || "cycle"}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function wireEvents() {
  document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  document.getElementById("seeAllSpendsBtn").addEventListener("click", () => switchTab("spends"));
  document.getElementById("cycleSelect").addEventListener("change", (e) => {
    state.selectedCycle = e.target.value;
    renderAll();
  });

  document.getElementById("iosInstallBtn").addEventListener("click", () => openSheet("iosGuideModal"));
  document.getElementById("openImportBtn").addEventListener("click", () => openSheet("importModal"));
  document.getElementById("welcomeImportBtn").addEventListener("click", () => openSheet("importModal"));

  document.getElementById("loadSampleBtn").addEventListener("click", () => {
    const sample = buildSampleTransactions(new Date(), state.settings.statementDay);
    saveTransactions(sample);
    state.selectedCycle = "";
    renderAll();
    showToast("Loaded sample HSBC Live+ spends");
  });

  document.getElementById("openSettingsBtn").addEventListener("click", () => {
    const form = document.getElementById("settingsForm");
    form.statementDay.value = String(state.settings.statementDay);
    form.monthlyCap.value = String(state.settings.monthlyCap);
    form.cardHolder.value = state.settings.cardHolder;
    form.cardLast4.value = state.settings.cardLast4;
    openSheet("settingsModal");
  });

  document.querySelectorAll("[data-cap-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("settingsForm").monthlyCap.value = btn.getAttribute("data-cap-preset");
    });
  });

  document.getElementById("settingsForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    saveSettings({
      statementDay: Math.min(28, Math.max(1, Number(form.statementDay.value) || 24)),
      monthlyCap: Math.max(100, Number(form.monthlyCap.value) || 1200),
      cardHolder: form.cardHolder.value.trim() || "CARDHOLDER",
      cardLast4: form.cardLast4.value.replace(/\D/g, "").slice(0, 4) || "1234",
    });
    state.selectedCycle = "";
    closeSheet("settingsModal");
    renderAll();
    showToast("Settings saved");
  });

  document.getElementById("settingsSampleBtn").addEventListener("click", () => {
    const sample = buildSampleTransactions(new Date(), state.settings.statementDay);
    saveTransactions(sample);
    state.selectedCycle = "";
    closeSheet("settingsModal");
    renderAll();
    showToast("Loaded sample HSBC Live+ spends");
  });

  document.getElementById("clearAllDataBtn").addEventListener("click", () => {
    saveTransactions([]);
    state.selectedCycle = "";
    closeSheet("settingsModal");
    renderAll();
    showToast("Cleared all local transactions");
  });

  document.getElementById("mccCheckForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = document.getElementById("checkQueryInput").value.trim();
    const amt = parseFloat(document.getElementById("checkAmountInput").value || "0") || 0;
    if (q) runMccCheck(q, amt);
  });

  document.querySelectorAll("[data-check-sample]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const q = chip.getAttribute("data-check-sample");
      const amt = Number(chip.getAttribute("data-check-amt") || "0");
      document.getElementById("checkQueryInput").value = q;
      document.getElementById("checkAmountInput").value = amt > 0 ? String(amt) : "";
      runMccCheck(q, amt);
    });
  });

  document.getElementById("mccDirectoryFilter").addEventListener("input", (e) => {
    state.mccFilter = e.target.value;
    renderMccDirectory();
  });

  document.querySelectorAll("[data-tier-filter]").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll("[data-tier-filter]").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.tierFilter = pill.getAttribute("data-tier-filter");
      if (state.summary) renderTransactions(state.summary);
    });
  });

  document.getElementById("txSearchInput").addEventListener("input", (e) => {
    state.txSearch = e.target.value;
    if (state.summary) renderTransactions(state.summary);
  });

  document.getElementById("exportCsvBtn").addEventListener("click", exportCycleCsv);

  document.getElementById("openAddSpendBtn").addEventListener("click", () => {
    const form = document.getElementById("addSpendForm");
    form.tx_date.value = new Date().toISOString().slice(0, 10);
    openSheet("addSpendModal");
  });

  document.getElementById("addSpendForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    const item = {
      id: nextTxId(),
      txDate: form.tx_date.value,
      amount: Number(form.amount.value),
      merchant: form.merchant.value.trim(),
      category: form.category.value,
      overrideMcc: form.override_mcc.value.replace(/\D/g, "").slice(0, 4),
      notes: form.notes.value.trim(),
    };
    saveTransactions([...state.transactions, item]);
    closeSheet("addSpendModal");
    form.reset();
    renderAll();
    showToast("Transaction saved");
  });

  document.getElementById("importSmsBtn").addEventListener("click", () => {
    const text = document.getElementById("smsPasteInput").value;
    const rows = parseAlertLines(text);
    appendImportedRows(rows);
    if (rows.length) {
      document.getElementById("smsPasteInput").value = "";
      closeSheet("importModal");
    }
  });

  document.getElementById("csvFileInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const rows = parseCsvText(text);
    appendImportedRows(rows);
    e.target.value = "";
    if (rows.length) closeSheet("importModal");
  });

  document.querySelectorAll("[data-fill-mcc]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const form = document.getElementById("overrideForm");
      form.overrideMcc.value = chip.getAttribute("data-fill-mcc");
      form.overrideTier.value = "";
    });
  });

  document.getElementById("resetOverrideBtn").addEventListener("click", () => {
    const form = document.getElementById("overrideForm");
    const id = Number(form.tx_id.value);
    const updated = state.transactions.map((t) =>
      Number(t.id) === id ? { ...t, overrideTier: "", overrideMcc: "" } : t
    );
    saveTransactions(updated);
    closeSheet("overrideModal");
    renderAll();
    showToast("Reset to auto MCC");
  });

  document.getElementById("overrideForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    const id = Number(form.tx_id.value);
    const updated = state.transactions.map((t) =>
      Number(t.id) === id
        ? {
            ...t,
            overrideTier: form.overrideTier.value,
            overrideMcc: form.overrideMcc.value.replace(/\D/g, "").slice(0, 4),
          }
        : t
    );
    saveTransactions(updated);
    closeSheet("overrideModal");
    renderAll();
    showToast("MCC updated");
  });

  document.getElementById("deleteTxBtn").addEventListener("click", () => {
    const id = Number(document.getElementById("overrideForm").tx_id.value);
    saveTransactions(state.transactions.filter((t) => Number(t.id) !== id));
    closeSheet("overrideModal");
    renderAll();
    showToast("Transaction deleted");
  });

  document.querySelectorAll("[data-close-sheet]").forEach((btn) => {
    btn.addEventListener("click", () => closeSheet(btn.getAttribute("data-close-sheet")));
  });

  document.querySelectorAll(".sheet-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.classList.add("hidden");
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  wireEvents();
  renderAll();
});
