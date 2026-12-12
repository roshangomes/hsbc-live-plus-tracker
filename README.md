# HSBC Live+ 10% Cashback & MCC Tracker

A privacy-first, mobile & iOS-ready web app to track **HSBC Live+ Credit Card** spends across your billing cycle, audit transactions against the **10% accelerated MCC whitelist**, and see exactly how much cashback room is left before the monthly cap.

Runs **100% client-side in the browser** (`localStorage`) — zero backend, zero accounts, and zero financial data ever leaves your device.

## Features

- **Billing Cycle Tracking (Customizable Statement Day):** Set any statement generation day (`1`–`28`, e.g., `24th`) and monthly cap (`₹1,000` standard or `₹1,200` / custom).
- **Cashback Room & Overflow Math:** Tracks 10% accelerated cashback up to your monthly cap, automatically rolls excess eligible spend into the 1.5% base rate, and calculates remaining spend room and daily budget left in the cycle.
- **MCC & Merchant Checker:** Test any 4-digit MCC code (e.g. `5812`, `5411`, `5541`) or merchant name (e.g. `Swiggy`, `Blinkit`, `CRED`, `Amazon`) + optional amount to see whether it earns **10%**, **1.5%**, or **0% (Excluded)** and how much room remains afterward.
- **Usage Breakdown & Top Merchants:** Visualizes spend across Dining & Food Delivery (10%), Groceries (10%), Base Retail & Travel (1.5%), and Excluded (0%).
- **Easy Local Imports:**
  - Add individual spends manually (with optional 4-digit MCC).
  - Paste HSBC SMS / email alerts directly in the browser.
  - Upload a bank/card CSV statement.
  - 1-click **Load Sample Spends** to preview the tracker immediately.
- **iOS Home Screen PWA:** Open in iPhone Safari → **Share → Add to Home Screen** for a full-screen iOS app experience.

## Quick Start (GitHub Pages — Zero Setup for Users)

1. Push this repository to GitHub.
2. Open **Settings → Pages** in your GitHub repo.
3. Under **Build and deployment**, select **Deploy from a branch** → `main` / `/ (root)` and save.
4. Share the generated `https://<your-username>.github.io/<repo-name>/` URL — anyone can open it on desktop or iPhone Safari immediately.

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
