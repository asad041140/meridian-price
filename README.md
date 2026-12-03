# Meridian Price

An international **manual product price tracking dashboard** built with React, TypeScript, and Vite. Track products across global stores and currencies, record dated price observations, compare retailer offers safely without mixing currencies raw, monitor target price thresholds, and manage local JSON backups.

---

## Overview

Meridian Price helps shoppers and analysts maintain a structured, currency-aware ledger of product prices over time. Every product tracks its native currency alongside dated price records, cross-store offers, and an optional target price—visualized in a dark SaaS-style dashboard with interactive charts and client-side LocalStorage persistence.

> **Manual Tracking by Design:** Meridian Price operates strictly with user-entered prices and local browser storage. It does not scrape third-party retailer websites or generate simulated real-time prices.

---

## Features

- **Portfolio Overview Dashboard**
  - Summary metrics for total tracked products, currency count, price decreases, price increases, and targets reached.
  - Currency-safe **Average Tracked Price** selector supporting both native-currency averages (no conversion) and explicitly labeled reference FX equivalents.
  - Interactive **Price History Explorer** and **Recent Tracking Activity** feed.
- **Product Management**
  - Add, edit, and delete tracked products with product name, store name, category, HTTP/HTTPS product URL, currency, current price, optional target price, optional image URL, and notes.
  - Duplicate product URL detection using normalized URL comparison, displaying a warning and requiring explicit confirmation before creating a duplicate entry.
  - Currency locking when editing products that already have recorded price history or store offers, preventing silent currency corruption.
  - Fallback studio/category graphics when no image URL is set or an image fails to load.
- **Price History & Interactive Charts**
  - Log dated manual price observations (rejecting future dates) with optional notes and deterministic same-date ordering (`sequence` and `recordedAt`).
  - Backdated records update historical order without creating misleading price-drop, price-increase, or target-reached activity events, and without overwriting newer store offers.
  - Interactive **Recharts** line chart with `7D`, `30D`, `90D`, `1Y`, and `All` local-calendar range filters, target reference line, and min/avg/max statistics.
  - Delete individual history records (preserving at least one entry) with automatic currency-safe recalculation and matching store-offer synchronization.
- **Store Comparison**
  - Add, edit, and delete individual store offers with URL validation, stock status, currency selection, and delete confirmation dialogs.
  - Interactive **Recharts** bar chart highlighting the lowest recorded offer and displaying explicit static reference FX conversion notices whenever offers span multiple currencies.
- **Target Price Tracking**
  - Inline target price editing in the **Target Prices** watchlist (supports `Enter` key submission and clearing targets) as well as on individual product detail views.
  - Clear status and difference calculations showing whether a product has reached or sits above its target price.
- **Search, Filtering & Currency-Safe Sorting**
  - Search across product names, primary store names, secondary store offer names, categories, currencies, and notes.
  - Filter by currency, category, or price movement (`All Items`, `Price Drops`, `Price Increases`, `Target Reached`).
  - Sort natively when viewing a single currency, or by explicitly labeled `USD` reference FX equivalent when sorting mixed-currency lists.
- **Multi-Currency Support**
  - Native formatting and static reference FX configuration for **USD**, **EUR**, **GBP**, **PKR**, **INR**, **CAD**, and **AUD**, with safe fallback formatting for missing or unsupported currency codes.
- **JSON Import & Export**
  - Export full product and activity datasets as schema-versioned (`schemaVersion: 1`) JSON backups.
  - Import JSON files with strict runtime schema validation (URL protocols, positive finite prices, supported currencies, calendar dates, duplicate IDs) and a confirmation dialog clarifying that imports replace existing local data.

---

## Technology Stack

- **Framework:** [React 19](https://react.dev/)
- **Language:** [TypeScript](https://www.typescriptlang.org/) (`strict: true`)
- **Build Tool & Dev Server:** [Vite 8](https://vite.dev/)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/) (`@tailwindcss/vite`)
- **Charts:** [Recharts](https://recharts.org/)
- **Icons:** [Lucide React](https://lucide.dev/)
- **Unit Testing:** [Vitest](https://vitest.dev/)

---

## Installation Requirements

- **Node.js:** `v20.11+` or `v22+` recommended (uses `import.meta.dirname` in `vite.config.ts`).
- **Package Manager:** [Bun](https://bun.sh/) (recommended to match the included `bun.lock` lockfile) or `npm`.

---

## Local Development Setup

1. **Clone the repository and enter the project directory:**

   ```bash
   git clone <your-repository-url>
   cd meridian-price
   ```

2. **Install dependencies:**

   Using Bun (uses `bun.lock`):

   ```bash
   bun install
   ```

   Or using npm:

   ```bash
   npm install
   ```

3. **Environment variables (optional):**

   No API keys or secrets are required to run Meridian Price. `.env.example` documents `DISABLE_HMR` (used optionally by `vite.config.ts` to disable HMR file watching in hosted preview environments).

4. **Start the development server (port `3000`):**

   ```bash
   bun run dev
   # or
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

5. **Run type checks and unit tests:**

   ```bash
   bun run lint   # runs tsc --noEmit
   bun test       # runs vitest run
   ```

   *(Equivalent npm commands: `npm run lint` and `npm test`.)*

---

## Production Build

Build the optimized static bundle into `dist/`:

```bash
bun run build
# or
npm run build
```

Preview the production build locally:

```bash
bun run preview
# or
npm run preview
```

Remove generated build artifacts (`dist/`):

```bash
bun run clean
# or
npm run clean
```

---

## Data Storage & Privacy

- **Browser LocalStorage Only:** All tracked products, price history entries, store offers, and activity logs are persisted locally under the `meridian_price_tracker_state_v1` key in your browser's `localStorage`.
- **No Cross-Device Synchronization:** Because there is no backend database or user account system, records stay on the browser/device where they were created and are not synchronized across devices. Use **Data & API → Export JSON Backup** to transfer or back up your data.
- **Resilient Failure Handling:** If `localStorage` is blocked (e.g., strict privacy mode) or exceeds browser quota, the application preserves your active in-memory session and displays a warning banner instead of silently losing state. Corrupted persisted payloads are not overwritten automatically and prompt an explicit recovery choice.
- **No Exposed Secrets:** Zero API keys or external tracking credentials are stored in client code, and product images render with `referrerPolicy="no-referrer"`.

---

## Important Limitations

- **No Automatic Scraping or Live Feeds:** Product URLs and store URLs are stored strictly as validated (`http://` or `https://`) reference links. Meridian Price does not fetch or scrape external retailer pages and never fabricates live price updates.
- **Static Reference FX Rates:** The exchange rates defined in `src/services/currency.ts` are static reference values used solely when you view multi-currency comparisons, portfolio averages, or mixed-currency price sorting. They are **not** live market rates and should not be treated as exact financial conversion quotes.
- **Browser Storage Limits:** Browser `localStorage` typically imposes a ~5–10 MB per-origin quota and can be cleared by browser privacy settings.
- **API Integration Readiness Only:** The **Data & API** page documents `FUTURE_API_ADAPTERS` (`src/services/priceProvider.ts`) as architectural placeholders for potential server-side proxy endpoints (`/api/providers/*`); no backend API routes are currently active in this repository.

---

## Demo Data

When Meridian Price starts with an empty `localStorage` state, it seeds a sample international catalog (from `src/data/demoData.ts`) spanning USD, GBP, EUR, AUD, CAD, PKR, and INR so charts and store comparisons can be explored immediately.

- Every sample product, history point, store offer, and activity entry is explicitly labeled **`DEMO DATA`** in the interface.
- You can clear all records or restore the sample catalog at any time from the **Data & API** view.

---

## Project Structure

```text
.
├── .env.example
├── .gitignore
├── README.md
├── bun.lock
├── index.html
├── metadata.json
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── assets/
    │   └── images/
    │       ├── product_cordless_vacuum_1796270065293.jpg
    │       ├── product_espresso_machine_1796270064730.jpg
    │       ├── product_macbook_air_1796270064350.jpg
    │       ├── product_mechanical_keyboard_1796270065125.jpg
    │       ├── product_oled_monitor_1796270065905.jpg
    │       └── product_sony_headphones_1796270063536.jpg
    ├── components/
    │   ├── ConfirmDialog.tsx
    │   ├── ErrorBoundary.tsx
    │   ├── LogPriceModal.tsx
    │   ├── PriceHistoryChart.tsx
    │   ├── ProductCard.tsx
    │   ├── ProductFormModal.tsx
    │   ├── ProductThumbnail.tsx
    │   ├── Sidebar.tsx
    │   ├── StoreComparisonChart.tsx
    │   └── StoreOfferModal.tsx
    ├── data/
    │   └── demoData.ts
    ├── hooks/
    │   └── useDialogFocus.ts
    ├── pages/
    │   ├── ComparisonsPage.tsx
    │   ├── DashboardPage.tsx
    │   ├── DataApiPage.tsx
    │   ├── ProductDetailPage.tsx
    │   ├── ProductsPage.tsx
    │   └── TargetsPage.tsx
    ├── services/
    │   ├── __tests__/
    │   │   ├── currency.test.ts
    │   │   ├── priceAnalytics.test.ts
    │   │   ├── priceProvider.test.ts
    │   │   └── storage.test.ts
    │   ├── currency.ts
    │   ├── priceAnalytics.ts
    │   ├── priceProvider.ts
    │   └── storage.ts
    └── types/
        └── priceTracker.ts
```
