import {
  CARD_DEFAULTS,
  HSBC_BASE_MCCS,
  HSBC_EXCLUDED_MCCS,
  HSBC_VALID_10PCT_MCCS,
  buildSampleTransactions,
  computeCycleSummary,
  evaluateTransactionCheck,
  parseAlertLines,
  parseCsvText,
} from "./engine.js?v=20261215-glass";

const STORAGE_TX_KEY = "hsbc_live_plus_tx_v1";
const STORAGE_CFG_KEY = "hsbc_cards_cfg_v2";
const LEGACY_CFG_KEY = "hsbc_live_plus_cfg_v1";

function sanitizeCardConfig(raw = {}, fallback) {
  return {
    ...fallback,
    statementDay: Math.min(28, Math.max(1, Number(raw.statementDay ?? fallback.statementDay) || fallback.statementDay)),
    monthlyCap: Math.max(100, Number(raw.monthlyCap ?? fallback.monthlyCap) || fallback.monthlyCap),
    baseRate: Number(raw.baseRate ?? fallback.baseRate) || fallback.baseRate,
    capScope: raw.capScope === "total" || raw.capScope === "accelerated" ? raw.capScope : fallback.capScope,
    cardHolder: String(raw.cardHolder || fallback.cardHolder).slice(0, 28),
    cardLast4: String(raw.cardLast4 || fallback.cardLast4).replace(/\D/g, "").slice(0, 4) || fallback.cardLast4,
  };
}

function loadSettings() {
  try {
    const rawV2 = JSON.parse(localStorage.getItem(STORAGE_CFG_KEY) || "null");
    if (rawV2 && rawV2.cards) {
      const ownedCards = ["both", "live_plus", "rupay"].includes(rawV2.ownedCards)
        ? rawV2.ownedCards
        : "both";
      const activeCardId =
        ownedCards === "live_plus" || ownedCards === "rupay"
          ? ownedCards
          : rawV2.activeCardId === "rupay"
          ? "rupay"
          : "live_plus";
      return {
        ownedCards,
        activeCardId,
        cards: {
          live_plus: sanitizeCardConfig(rawV2.cards.live_plus, CARD_DEFAULTS.live_plus),
          rupay: sanitizeCardConfig(rawV2.cards.rupay, CARD_DEFAULTS.rupay),
        },
      };
    }
    const legacy = JSON.parse(localStorage.getItem(LEGACY_CFG_KEY) || "{}");
    const legacyLp = legacy && Number(legacy.monthlyCap) >= 800
      ? legacy
      : { ...legacy, monthlyCap: CARD_DEFAULTS.live_plus.monthlyCap };
    return {
      ownedCards: "both",
      activeCardId: "live_plus",
      cards: {
        live_plus: sanitizeCardConfig(legacyLp, CARD_DEFAULTS.live_plus),
        rupay: { ...CARD_DEFAULTS.rupay },
      },
    };
  } catch (_) {
    return {
      ownedCards: "both",
      activeCardId: "live_plus",
      cards: {
        live_plus: { ...CARD_DEFAULTS.live_plus },
        rupay: { ...CARD_DEFAULTS.rupay },
      },
    };
  }
}

const state = {
  settings: loadSettings(),
  transactions: loadTransactions(),
  selectedCycle: "",
  tierFilter: "all",
  txSearch: "",
  mccFilter: "",
  summary: null,
};

function saveSettings(nextSettings) {
  state.settings = nextSettings;
  localStorage.setItem(STORAGE_CFG_KEY, JSON.stringify(nextSettings));
}

function loadTransactions() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_TX_KEY) || "[]");
    return Array.isArray(raw)
      ? raw.map((t) => ({ ...t, cardId: t.cardId === "rupay" ? "rupay" : "live_plus" }))
      : [];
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

function activeCardCfg() {
  return state.settings.cards[state.settings.activeCardId] || state.settings.cards.live_plus;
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

function buildCapProgressCardHtml(cardSummary, cfg, { isSelected, isDual }) {
  const isRupay = cfg.id === "rupay";
  const capTitle = cardSummary.capScope === "total"
    ? `${cfg.name} Monthly Cap`
    : `${cfg.name} 10% Cap`;
  const capSub = `${cfg.name} •••• ${cfg.cardLast4} • ${ordinal(cfg.statementDay)} Stmt • ${fmtINR(cardSummary.cashbackRoomLeft)} left`;

  const pct = Math.min(100, Math.max(0, Number(cardSummary.capUsedPct || 0)));
  const circumference = 2 * Math.PI * 36;
  const dashOffset = circumference * (1 - pct / 100);
  const dailyText = cardSummary.isActiveCycle && cardSummary.daysLeft > 0
    ? `${fmtINR(Math.round(cardSummary.dailySpendRoomLeft))}/d`
    : fmtINR(cardSummary.spendRoomLeft);

  const classes = [
    "glass-card",
    "cap-progress-card",
    isRupay ? "is-rupay-cap" : "",
    isDual ? "is-clickable" : "",
    isDual && isSelected ? "is-selected" : "",
  ].filter(Boolean).join(" ");

  return `
    <article class="${classes}" ${isDual ? `data-select-tracker="${escapeHtml(cfg.id)}"` : ""}>
      <div class="cap-card-head">
        <div class="cap-card-brand">
          <span class="tint-chip ${isRupay ? "tint-blue" : "tint-violet"}" aria-hidden="true">◆</span>
          <div>
            <div class="cap-card-title">
              <span>${escapeHtml(capTitle)}</span>
              ${isDual ? `<span class="cap-inspect-pill">${isSelected ? "Viewing" : "Tap"}</span>` : ""}
            </div>
            <div class="card-sub">${escapeHtml(capSub)}</div>
          </div>
        </div>
        <div class="ring-wrap" aria-hidden="true">
          <svg viewBox="0 0 88 88" class="ring-svg">
            <circle cx="44" cy="44" r="36" class="ring-bg" />
            <circle cx="44" cy="44" r="36" class="ring-fg" stroke-dasharray="226.19" stroke-dashoffset="${dashOffset.toFixed(2)}" />
          </svg>
          <div class="ring-pct">${pct}%</div>
        </div>
      </div>

      <div class="progress-bar-track">
        <div class="progress-bar-fill" style="width:${pct}%">
          <span class="progress-knob" aria-hidden="true"></span>
        </div>
      </div>

      <div class="hero-stats-row">
        <div>
          <span class="stat-k">10% Earned</span>
          <strong class="stat-v good">${fmtINR(cardSummary.cashback10PctEarned)}</strong>
        </div>
        <div>
          <span class="stat-k">${escapeHtml(cardSummary.basePctLabel)} Base</span>
          <strong class="stat-v accent">${fmtINR(cardSummary.cashbackBaseEarned)}</strong>
        </div>
        <div>
          <span class="stat-k">Total Reward</span>
          <strong class="stat-v">${fmtINR(cardSummary.totalEstimatedCashback)}</strong>
        </div>
        <div>
          <span class="stat-k">Daily Room</span>
          <strong class="stat-v">${dailyText}</strong>
        </div>
      </div>
    </article>
  `;
}

function renderAll() {
  const ownedCards = state.settings.ownedCards || "both";
  const hasBoth = ownedCards === "both";
  const cardId = hasBoth ? state.settings.activeCardId : ownedCards;
  if (state.settings.activeCardId !== cardId) {
    state.settings.activeCardId = cardId;
  }

  const cfg = activeCardCfg();
  const lpCfg = state.settings.cards.live_plus;
  const rpCfg = state.settings.cards.rupay;

  document.getElementById("appTitleHeader").textContent = hasBoth ? "HSBC Cards" : cfg.name;
  document.getElementById("cardSwitcherEl").classList.toggle("hidden", !hasBoth);
  document.getElementById("addCardSelectWrap").classList.toggle("hidden", !hasBoth);
  document.getElementById("importCardSelectWrap").classList.toggle("hidden", !hasBoth);
  document.getElementById("overrideCardSelectWrap").classList.toggle("hidden", !hasBoth);

  const summary = computeCycleSummary(state.transactions, {
    cardId,
    statementDay: cfg.statementDay,
    monthlyCap: cfg.monthlyCap,
    baseRate: cfg.baseRate,
    capScope: cfg.capScope,
    selectedCycle: state.selectedCycle,
  });
  state.summary = summary;
  state.selectedCycle = summary.selectedCycle;

  // Violet Hero Balance Block (reflects selected card)
  document.getElementById("heroEyebrow").textContent =
    summary.capScope === "total"
      ? `${cfg.name} Combined Cashback Room Left`
      : `${cfg.name} 10% Cashback Room Left`;
  document.getElementById("roomLeftHero").textContent = fmtINR(summary.cashbackRoomLeft);
  document.getElementById("spendRoomSub").textContent = summary.spendRoomLeft > 0
    ? summary.capScope === "total"
      ? `${fmtINR(summary.spendRoomLeft)} at 10% (or ${fmtINR(summary.baseSpendRoomLeft)} at ${summary.basePctLabel}) left before ${fmtINR(summary.monthlyCap)} cap`
      : `${fmtINR(summary.spendRoomLeft)} eligible spend room left before ${fmtINR(summary.monthlyCap)} cap`
    : `Monthly ${fmtINR(summary.monthlyCap)} cap reached`;

  // Render 1 or 2 individual Cap Progress Cards
  const trackersEl = document.getElementById("roomTrackersContainer");
  if (hasBoth) {
    const lpSummary = cardId === "live_plus"
      ? summary
      : computeCycleSummary(state.transactions, {
          cardId: "live_plus",
          statementDay: lpCfg.statementDay,
          monthlyCap: lpCfg.monthlyCap,
          baseRate: lpCfg.baseRate,
          capScope: lpCfg.capScope,
          selectedCycle: state.selectedCycle,
        });
    const rpSummary = cardId === "rupay"
      ? summary
      : computeCycleSummary(state.transactions, {
          cardId: "rupay",
          statementDay: rpCfg.statementDay,
          monthlyCap: rpCfg.monthlyCap,
          baseRate: rpCfg.baseRate,
          capScope: rpCfg.capScope,
          selectedCycle: state.selectedCycle,
        });

    trackersEl.innerHTML =
      buildCapProgressCardHtml(lpSummary, lpCfg, { isSelected: cardId === "live_plus", isDual: true }) +
      buildCapProgressCardHtml(rpSummary, rpCfg, { isSelected: cardId === "rupay", isDual: true });

    trackersEl.querySelectorAll("[data-select-tracker]").forEach((el) => {
      el.addEventListener("click", () => {
        const nextCard = el.getAttribute("data-select-tracker");
        if (nextCard && nextCard !== state.settings.activeCardId) {
          saveSettings({ ...state.settings, activeCardId: nextCard });
          state.selectedCycle = "";
          document.getElementById("checkResultCard").classList.add("hidden");
          renderAll();
        }
      });
    });
  } else {
    trackersEl.innerHTML = buildCapProgressCardHtml(summary, cfg, { isSelected: true, isDual: false });
  }

  // Switcher buttons
  document.getElementById("switchCapLivePlus").textContent = fmtINR(lpCfg.monthlyCap);
  document.getElementById("switchCapRupay").textContent = fmtINR(rpCfg.monthlyCap);
  document.querySelectorAll("[data-card-switch]").forEach((btn) => {
    const id = btn.getAttribute("data-card-switch");
    const isAct = id === cardId;
    btn.classList.toggle("active", isAct);
    btn.classList.toggle("rupay-active", isAct && id === "rupay");
  });

  document.getElementById("welcomeCard").classList.toggle("hidden", state.transactions.length > 0);

  // Metallic card display
  const metalCard = document.getElementById("metalCardEl");
  metalCard.classList.toggle("is-rupay", cardId === "rupay");
  document.getElementById("cardNameDisplay").innerHTML =
    cardId === "rupay" ? `HSBC <strong>RUPAY</strong>` : `HSBC <strong>LIVE+</strong>`;
  document.getElementById("cardTagDisplay").textContent =
    cardId === "rupay" ? `10% ACCEL • ${summary.basePctLabel} UPI` : `10% ACCELERATED`;
  document.getElementById("cardNumberDisplay").innerHTML =
    `•••• &nbsp;•••• &nbsp;•••• &nbsp;${escapeHtml(cfg.cardLast4)}`;
  document.getElementById("cardHolderDisplay").textContent = (cfg.cardHolder || "CARDHOLDER").toUpperCase();
  document.getElementById("cardStmtDisplay").textContent =
    `${ordinal(cfg.statementDay).toUpperCase()} • ${fmtINR(cfg.monthlyCap)} CAP`;

  const cycleSel = document.getElementById("cycleSelect");
  cycleSel.innerHTML = summary.availableCycles
    .map(
      (c) =>
        `<option value="${escapeHtml(c.cycle)}" ${c.cycle === summary.selectedCycle ? "selected" : ""}>${escapeHtml(c.label)} • ${fmtINR(c.spend)}</option>`
    )
    .join("");

  document.getElementById("headerCycleSub").textContent =
    `Stmt ${ordinal(cfg.statementDay)} • 100% Local`;
  document.getElementById("daysLeftBadge").textContent = summary.daysLeft > 0
    ? `${summary.daysLeft}d left`
    : summary.isActiveCycle
    ? "Last day"
    : "Closed cycle";

  document.getElementById("kpiTotalSpend").textContent = fmtINR(summary.totalSpend);
  document.getElementById("kpiTotalCount").textContent = `${summary.txCount} transaction(s)`;
  document.getElementById("kpiEligibleSpend").textContent = fmtINR(summary.eligible10PctSpend);
  document.getElementById("kpiEligibleCount").textContent = `${summary.eligible10PctCount} valid MCC txn(s)`;
  document.getElementById("kpiBaseLabel").textContent = `${summary.basePctLabel} Base Spend`;
  document.getElementById("kpiBaseSpend").textContent = fmtINR(summary.baseOnlySpend);
  document.getElementById("kpiBaseSub").textContent =
    cardId === "rupay" ? "Retail, travel & UPI QR" : "Apparel, travel, retail";
  document.getElementById("kpiExcludedSpend").textContent = fmtINR(summary.excludedSpend);

  document.getElementById("checkerSub").textContent =
    `Checking against ${cfg.name} (${fmtINR(cfg.monthlyCap)} cap • ${summary.basePctLabel} base)`;
  document.getElementById("dirBaseTitle").textContent = `• ${summary.basePctLabel} Base Cashback MCCs`;
  document.getElementById("filterBasePill").textContent = `${summary.basePctLabel} Base`;
  document.getElementById("spendsHeading").textContent = `${cfg.name} Transactions`;

  renderUsageBreakdown(summary);
  renderTopMerchants(summary);
  renderMccDirectory();
  renderTransactions(summary);
}

function renderUsageBreakdown(summary) {
  const listEl = document.getElementById("usageBreakdownList");
  document.getElementById("usageCycleLabel").textContent = `${summary.cycleStart} → ${summary.cycleEnd}`;
  if (!summary.totalSpend) {
    listEl.innerHTML = `<div class="empty-msg">No spends logged on this card in this cycle yet.</div>`;
    return;
  }

  const colorMap = { "10pct": "#18b86a", base: "#845ef7", excluded: "#e5484d" };
  const bgMap = { "10pct": "#eaf9f0", base: "#f2eeff", excluded: "#ffefef" };

  listEl.innerHTML = summary.usageBreakdown
    .map((b) => {
      const col = colorMap[b.tier] || "#845ef7";
      const tint = bgMap[b.tier] || "#f2f4f9";
      const clamped = Math.min(100, Math.max(0, Math.round(b.pct || 0)));
      const r = 16;
      const circ = 2 * Math.PI * r;
      const offset = circ * (1 - clamped / 100);
      return `
        <div class="usage-row">
          <div class="usage-row-left">
            <span class="tint-chip" style="background:${tint};color:${col}">◆</span>
            <div>
              <div class="merchant-rank-name">${escapeHtml(b.bucket)}</div>
              <div class="merchant-rank-meta">${fmtINR(b.spend)} • ${b.count} txn(s)</div>
            </div>
          </div>
          <div class="mini-ring" aria-hidden="true">
            <svg width="40" height="40" viewBox="0 0 40 40">
              <circle cx="20" cy="20" r="${r}" fill="none" stroke="#ECEEF5" stroke-width="3.5" />
              <circle cx="20" cy="20" r="${r}" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round"
                stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
            </svg>
            <span>${clamped}%</span>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderTopMerchants(summary) {
  const container = document.getElementById("topMerchantsList");
  const items = summary.topMerchants.slice(0, 6);
  if (!items.length) {
    container.innerHTML = `<div class="empty-msg">No merchants recorded on this card yet.</div>`;
    return;
  }
  container.innerHTML = items
    .map((m) => {
      const badgeCls = m.tier === "10pct" ? "tier-10" : m.tier === "base" ? "tier-base" : "tier-excl";
      const badgeText = m.tier === "10pct" ? "10%" : m.tier === "base" ? summary.basePctLabel : "0%";
      const initial = escapeHtml((m.merchant || "?").trim().charAt(0).toUpperCase() || "?");
      return `
        <div class="merchant-rank-item">
          <div class="merchant-rank-left">
            <div class="monogram-avatar">${initial}</div>
            <div class="rank-text-col">
              <div class="merchant-rank-name">${escapeHtml(m.merchant)}</div>
              <div class="merchant-rank-meta">${m.count} txn(s) • MCC ${escapeHtml(m.mcc)} <span class="tier-badge ${badgeCls}">${badgeText}</span></div>
            </div>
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
    : `<span class="muted-sm">No matching base MCCs</span>`;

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
    listEl.innerHTML = `<div class="empty-msg">No transactions match this filter.</div>`;
    return;
  }

  listEl.innerHTML = rows
    .map((tx) => {
      const badgeCls = tx.tier === "10pct" ? "tier-10" : tx.tier === "base" ? "tier-base" : "tier-excl";
      const badgeLabel = tx.tier === "10pct" ? "10% Valid" : tx.tier === "base" ? `${summary.basePctLabel} Base` : "0% Excluded";
      const mccPrefix = tx.mccInferred ? `Est. MCC ${tx.mcc}` : `MCC ${tx.mcc}`;
      const initial = escapeHtml((tx.merchant || "?").trim().charAt(0).toUpperCase() || "?");
      return `
        <div class="tx-item-card" data-tx-id="${tx.id}">
          <div class="tx-item-left">
            <div class="monogram-avatar">${initial}</div>
            <div class="rank-text-col">
              <div class="tx-item-title">
                <span>${escapeHtml(tx.merchant)}</span>
                <span class="tier-badge ${badgeCls}">${badgeLabel}</span>
              </div>
              <div class="tx-item-sub">${escapeHtml(tx.txDate)} • ${escapeHtml(mccPrefix)} • ${escapeHtml(tx.reason)}</div>
            </div>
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
      form.cardId.value = tx.cardId || state.settings.activeCardId;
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
  const cfg = activeCardCfg();
  try {
    const res = evaluateTransactionCheck({
      query,
      amount,
      cashbackRoomLeft: state.summary?.cashbackRoomLeft ?? cfg.monthlyCap,
      baseRate: cfg.baseRate,
      capScope: cfg.capScope,
    });
    box.className = "check-result";
    if (res.tier === "10pct") box.classList.add("is-10pct");
    else if (res.tier === "base") box.classList.add("is-base");
    else box.classList.add("is-excluded");

    const verdict = res.isValid10Pct
      ? `✓ VALID FOR 10% CASHBACK (${cfg.name})`
      : res.tier === "base"
      ? `• ${res.basePctLabel} BASE CASHBACK (${cfg.name})`
      : `✕ EXCLUDED (0% CASHBACK)`;

    const amountLine = res.amount > 0
      ? `<div><strong>Est. Cashback on ${fmtINR(res.amount)}:</strong> <span class="${res.totalEstimatedCashback > 0 ? "good" : "bad"}">+${fmtINR(res.totalEstimatedCashback)}</span> • Room left after: <strong>${fmtINR(res.cashbackRoomAfter)}</strong></div>`
      : `<div><strong>Current ${cfg.shortName} Room Left:</strong> ${fmtINR(res.cashbackRoomBefore)}</div>`;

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
    state.transactions.map((t) => `${t.cardId || "live_plus"}|${t.txDate}|${Number(t.amount).toFixed(2)}|${t.merchant.toLowerCase()}`)
  );
  let nextId = nextTxId();
  let added = 0;
  let dupes = 0;
  const merged = [...state.transactions];
  for (const r of rows) {
    const key = `${r.cardId || "live_plus"}|${r.txDate}|${Number(r.amount).toFixed(2)}|${r.merchant.toLowerCase()}`;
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
  const header = ["Card", "Date", "Merchant", "MCC", "Tier", "Amount", "EstCashback", "Reason"];
  const csvLines = [
    header.join(","),
    ...rows.map((t) =>
      [t.cardId, t.txDate, t.merchant, t.mcc, t.tier, t.amount, t.estimatedCashback, t.reason]
        .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
        .join(",")
    ),
  ];
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hsbc-${state.settings.activeCardId}-${state.selectedCycle || "cycle"}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function populateSettingsFormForCard(targetCardId, ownedCardsOverride) {
  const form = document.getElementById("settingsForm");
  const owned = ownedCardsOverride || state.settings.ownedCards || "both";
  const effectiveCard = owned === "both" ? targetCardId : owned;
  const cfg = state.settings.cards[effectiveCard] || CARD_DEFAULTS[effectiveCard];
  form.ownedCards.value = owned;
  document.getElementById("settingsCardSelectWrap").classList.toggle("hidden", owned !== "both");
  form.editCardId.value = effectiveCard;
  form.statementDay.value = String(cfg.statementDay);
  form.monthlyCap.value = String(cfg.monthlyCap);
  form.capScope.value = cfg.capScope;
  form.baseRate.value = String(cfg.baseRate);
  form.cardHolder.value = cfg.cardHolder;
  form.cardLast4.value = cfg.cardLast4;
}

function loadSampleForOwnedCards() {
  const owned = state.settings.ownedCards || "both";
  const sample = buildSampleTransactions(new Date(), {
    livePlusDay: state.settings.cards.live_plus.statementDay,
    rupayDay: state.settings.cards.rupay.statementDay,
    ownedCards: owned,
  });
  saveTransactions(sample);
  state.selectedCycle = "";
  renderAll();
  const msg =
    owned === "both"
      ? "Loaded sample spends for Live+ & RuPay"
      : `Loaded sample spends for ${activeCardCfg().name}`;
  showToast(msg);
}

function wireEvents() {
  document.querySelectorAll("[data-card-switch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextCard = btn.getAttribute("data-card-switch");
      if (nextCard === state.settings.activeCardId) return;
      saveSettings({ ...state.settings, activeCardId: nextCard });
      state.selectedCycle = "";
      document.getElementById("checkResultCard").classList.add("hidden");
      renderAll();
    });
  });

  document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
  });

  document.getElementById("seeAllSpendsBtn").addEventListener("click", () => switchTab("spends"));
  document.getElementById("cycleSelect").addEventListener("change", (e) => {
    state.selectedCycle = e.target.value;
    renderAll();
  });

  document.getElementById("iosInstallBtn").addEventListener("click", () => openSheet("iosGuideModal"));
  document.getElementById("openImportBtn").addEventListener("click", () => {
    document.getElementById("importCardSelect").value = state.settings.activeCardId;
    openSheet("importModal");
  });
  document.getElementById("welcomeImportBtn").addEventListener("click", () => {
    document.getElementById("importCardSelect").value = state.settings.activeCardId;
    openSheet("importModal");
  });

  document.getElementById("loadSampleBtn").addEventListener("click", loadSampleForOwnedCards);

  document.getElementById("openSettingsBtn").addEventListener("click", () => {
    populateSettingsFormForCard(state.settings.activeCardId, state.settings.ownedCards);
    openSheet("settingsModal");
  });

  document.getElementById("ownedCardsSelect").addEventListener("change", (e) => {
    const owned = e.target.value;
    const targetCard = owned === "both" ? document.getElementById("settingsCardSelect").value : owned;
    populateSettingsFormForCard(targetCard, owned);
  });

  document.getElementById("settingsCardSelect").addEventListener("change", (e) => {
    populateSettingsFormForCard(e.target.value, document.getElementById("ownedCardsSelect").value);
  });

  document.querySelectorAll("[data-cap-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("settingsForm").monthlyCap.value = btn.getAttribute("data-cap-preset");
    });
  });

  document.getElementById("settingsForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    const ownedCards = form.ownedCards.value;
    const targetId = ownedCards === "both" ? form.editCardId.value : ownedCards;
    const updatedCard = sanitizeCardConfig(
      {
        statementDay: Number(form.statementDay.value),
        monthlyCap: Number(form.monthlyCap.value),
        capScope: form.capScope.value,
        baseRate: Number(form.baseRate.value),
        cardHolder: form.cardHolder.value.trim(),
        cardLast4: form.cardLast4.value.trim(),
      },
      CARD_DEFAULTS[targetId]
    );
    saveSettings({
      ...state.settings,
      ownedCards,
      activeCardId: targetId,
      cards: {
        ...state.settings.cards,
        [targetId]: updatedCard,
      },
    });
    state.selectedCycle = "";
    closeSheet("settingsModal");
    renderAll();
    showToast(`${updatedCard.name} settings saved`);
  });

  document.getElementById("settingsSampleBtn").addEventListener("click", () => {
    closeSheet("settingsModal");
    loadSampleForOwnedCards();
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
    form.cardId.value = state.settings.activeCardId;
    form.tx_date.value = new Date().toISOString().slice(0, 10);
    openSheet("addSpendModal");
  });

  document.getElementById("addSpendForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    const item = {
      id: nextTxId(),
      cardId: form.cardId.value,
      txDate: form.tx_date.value,
      amount: Number(form.amount.value),
      merchant: form.merchant.value.trim(),
      category: form.category.value,
      overrideMcc: form.override_mcc.value.replace(/\D/g, "").slice(0, 4),
      notes: form.notes.value.trim(),
    };
    saveTransactions([...state.transactions, item]);
    if (item.cardId !== state.settings.activeCardId) {
      saveSettings({ ...state.settings, activeCardId: item.cardId });
    }
    closeSheet("addSpendModal");
    form.reset();
    renderAll();
    showToast("Transaction saved");
  });

  document.getElementById("importSmsBtn").addEventListener("click", () => {
    const text = document.getElementById("smsPasteInput").value;
    const defaultCardId = document.getElementById("importCardSelect").value;
    const rows = parseAlertLines(text, new Date(), {
      defaultCardId,
      rupayLast4: state.settings.cards.rupay.cardLast4,
    });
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
    const defaultCardId = document.getElementById("importCardSelect").value;
    const rows = parseCsvText(text, new Date(), {
      defaultCardId,
      rupayLast4: state.settings.cards.rupay.cardLast4,
    });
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
            cardId: form.cardId.value,
            overrideTier: form.overrideTier.value,
            overrideMcc: form.overrideMcc.value.replace(/\D/g, "").slice(0, 4),
          }
        : t
    );
    saveTransactions(updated);
    closeSheet("overrideModal");
    renderAll();
    showToast("Transaction updated");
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
