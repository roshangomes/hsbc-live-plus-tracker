# HSBC Live+ & HSBC RuPay Cashback Tracker

**Live Web App:** https://roshangomes.github.io/hsbc-live-plus-tracker/

A privacy-first, mobile & iOS-ready web app to track both **HSBC Live+** and **HSBC RuPay Cashback** Credit Card spends across each card's billing cycle, audit transactions against the **10% accelerated MCC whitelist**, and see exactly how much cashback room is left.

Runs **100% client-side in the browser** (`localStorage`) — zero backend, zero accounts, and zero financial data ever leaves your device.

## Supported Cards & Default Caps

- **HSBC Live+:** `10%` on Dining, Food Delivery & Groceries + `1.5%` base on other eligible retail/travel. Default cap: `₹1,200` (adjustable to `₹1,000` or custom in Settings, with choice of 10%-tier cap or combined total cap).
- **HSBC RuPay Cashback:** `10%` on Dining, Food Delivery & Groceries + `1%` base on eligible UPI QR & retail spends. Default cap: `₹400` shared across 10% + 1% base cashback.
- **Combined Overview:** Shows combined cashback room remaining across both cards (`₹1,600` total by default).

## Features

- **Card Ownership Modes:** Choose **HSBC Live+ Only**, **HSBC RuPay Only**, or **Both Cards** (from the home setup card or Settings) — the header, cashback room, card selectors, and sample data adapt automatically.
- **Per-Card Customizable Settings:** Set each card's own statement generation day (`1`–`28`), monthly cap, cap mode (`10% tier` vs `combined total`), base rate (`1.5%` vs `1%`), cardholder label, and last 4 digits.
- **MCC & Merchant Checker:** Test any 4-digit MCC code (e.g. `5812`, `5411`, `5541`) or merchant name (`Swiggy`, `Blinkit`, `CRED`, `Amazon`) + optional amount against the active card's rules and remaining room.
- **Usage Breakdown & Top Merchants:** Visualizes spend across Dining & Food Delivery (10%), Groceries (10%), Base Retail & UPI, and Excluded (0%).
- **Easy Local Imports:** Add spends manually, paste HSBC SMS/email alerts (auto-detects `RuPay` or your RuPay last-4 digits), upload a CSV statement, or load sample spends for both cards.
- **iOS Home Screen PWA:** Open in iPhone Safari → **Share → Add to Home Screen** for a full-screen iOS app experience.

## Run Locally

```bash
python3 -m http.server 8080
```

Then open [http://127.0.0.1:8080](http://127.0.0.1:8080).

## Run Tests

```bash
node --test tests/engine.test.mjs
```

## Disclaimer

This is an unofficial community tool and is not affiliated with HSBC. Bank SMS and email alerts do not include the acquiring bank's 4-digit Merchant Category Code (MCC), so eligibility is inferred from merchant descriptors/categories and can be manually overridden per transaction if a merchant posts under a different MCC on your statement.
