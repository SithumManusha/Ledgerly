# Ledgerly — Personal Finance Tracker & Shared Expense Ledger

[![Live Demo](https://img.shields.io/badge/Live_Demo-Online-2ea44f?logo=vercel)](https://ledgerly-nine-rust.vercel.app)
[![Vitest Passing](https://img.shields.io/badge/Vitest-71%2F71_Passing-success?logo=vitest)](#-testing--verification)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-blue?logo=typescript)](tsconfig.json)
[![CI](https://github.com/SithumManusha/Ledgerly/actions/workflows/ci.yml/badge.svg)](https://github.com/SithumManusha/Ledgerly/actions/workflows/ci.yml)
[![CodeQL Security](https://github.com/SithumManusha/Ledgerly/actions/workflows/codeql.yml/badge.svg)](https://github.com/SithumManusha/Ledgerly/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Ledgerly** is a full-stack personal finance tracker and shared expense ledger. Alongside transactions, budgets and recurring bills, it has a rule-based insights engine that scores financial health, flags categories running over their budget pace, forecasts when a budget will run out, and simulates "what-if" savings scenarios. Groups can split bills four ways, track settlements and export a PDF report.

- **🌐 Live Demo:** [https://ledgerly-nine-rust.vercel.app](https://ledgerly-nine-rust.vercel.app)
- **💻 GitHub Repository:** [https://github.com/SithumManusha/Ledgerly](https://github.com/SithumManusha/Ledgerly)
- **📐 Architecture:** React 19, TypeScript, tRPC 11, Express 4, PostgreSQL (Drizzle ORM), Recharts; deployed on Vercel (static frontend + serverless API)

---

## 🚀 Key Features

### 1. 🧠 Financial Health Score & Copilot (`/copilot`)
The score, alerts and forecasts are calculated by deterministic TypeScript rules in [`server/aiFinancialIntelligence.ts`](server/aiFinancialIntelligence.ts), not by a machine-learning model, so the same data always gives the same result.
- **Health Score (0–100 with a letter grade):** Adds up budget adherence (35 points), savings runway (35) and burn stability (30). The runway uses the amount you have actually saved, not the goal.
- **Overspending Alerts:** Flags a category when its daily spend runs more than 25% above the pace its budget allows.
- **Budget Breach Forecasts:** Extends the current daily spend in a straight line to estimate how many days are left before a category budget runs out.
- **Copilot Q&A:** Answers questions such as *"Can I afford a LKR 40,000 trip?"*. By default it matches the question to an intent with keyword rules and fills in a templated answer.

**Optional LLM features:** if `OPENAI_API_KEY` is set, Copilot questions, category suggestions and shared-bill text parsing go to an OpenAI-compatible API first and fall back to the built-in rules if the call fails. Receipt scanning and bank-statement parsing need the key.

### 2. 🎛️ "What-If" Runway Simulator (`/copilot`)
- **Sliders:** Try discretionary spending cuts (0%–50%), one-off purchases (LKR) and monthly income changes.
- **Runway Projection:** Recalculates monthly burn and how many months savings would last, with a low, moderate or critical risk label.
- **Cash-Flow Chart:** Compares the baseline and simulated balance over 6 months using Recharts. It is a simple projection based on fixed assumptions (for example, 60% of spending is treated as discretionary).

### 3. 🔔 Notification Centre (Global Header)
- **Notification Bell:** Budget warnings (at your chosen threshold and at 100%), categories spending faster than their budget allows, and settlement status changes from the last 30 days.
- **Built From Stored Data:** The list is worked out from the budgets, expenses and settlements in PostgreSQL on each request, so it is the same on every serverless instance. It refreshes every 60s and whenever the bell is opened.
- **Read State:** Mark one notification or all of them as read. This is remembered per user in the browser (`localStorage`).

### 4. 📜 Shared Ledger (`/shared`)
- **Bill Splitting:** Equal, percentage, fixed-amount and occupancy-day splits (useful for boarding houses and roommates), with simplified "who pays whom" transfers.
- **Settlements:** Track status, payment method, reference and an evidence link, with access limited to authorized users.
- **PDF Export:** Server-side settlement report built with PDFKit, covering member balances, bills, outstanding transfers and settlement history.
- **Live Group Sync:** On a long-running Node server (`pnpm dev` / `pnpm start`), Server-Sent Events at `/api/events?groupId=...` push bill and settlement events. On Vercel's serverless functions a stream can't be held open, so `/api/events` returns `204` (the browser stops reconnecting) and the activity timeline polls every 12s instead.
- **Activity Timeline:** Shows members, bills and settlements from the database, newest first. Each settlement appears once with its latest status, so it is an activity view and not a full audit log.

### 5. 📊 Core Tracking
- **Overview Dashboard (`/`):** Spending summary, category donut chart, daily spending chart, and month-over-month (MoM) comparison.
- **Spending Insights (`/insights`):** Category breakdowns and daily spending charts, with a link to the Copilot.
- **Transactions Ledger (`/transactions`):** Multi-currency entries, search and filters, CSV import/export, and category suggestions.
- **Budgets (`/budgets`):** Monthly category limits with progress bars and warning thresholds.
- **Recurring Expenses (`/recurring`):** Tracks repeating bills, subscriptions and a savings goal.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Shadcn UI primitives, Recharts |
| **Backend & API** | Node.js, Express 4, tRPC v11 (End-to-end type safety), Server-Sent Events (local server) / polling (Vercel) |
| **Database & ORM** | PostgreSQL (Supabase), Drizzle ORM, Drizzle-Kit Migrations |
| **Validation & Security** | Zod schemas, bcryptjs password hashing, signed HTTP-only cookies, Rate Limiting |
| **Reporting & Insights** | PDFKit (server-side PDF generation), rule-based scoring and forecasting engine, optional OpenAI-compatible LLM integration |
| **Testing** | Vitest, React Testing Library (71 passing tests across 13 test files) |

---

## 📁 Repository Structure

```text
├── client/                     # Frontend client codebase
│   ├── src/
│   │   ├── components/         # Reusable UI & insight widgets
│   │   │   ├── CopilotIntelligenceCard.tsx   # Health score gauge & Copilot prompt
│   │   │   ├── WhatIfSimulator.tsx           # Runway simulator sliders & chart
│   │   │   ├── NotificationBell.tsx          # Notification bell & dropdown
│   │   │   └── GroupAuditTimeline.tsx        # Group activity timeline (polling + SSE when available)
│   │   ├── pages/              # Top-level route pages (Home.tsx, Auth, etc.)
│   │   ├── lib/                # Analytics formulas & formatting utilities
│   │   └── contexts/           # Authentication & Theme state providers
├── server/                     # Backend API & service architecture
│   ├── aiFinancialIntelligence.ts # Rule-based health score, alerts, forecasts, What-If simulator
│   ├── notificationService.ts  # Builds notifications from budgets, expenses & settlements
│   ├── groupActivityService.ts # Builds the group timeline from stored records
│   ├── routers.ts              # tRPC routers (intelligence, shared, transactions, auth)
│   ├── intelligence.test.ts    # Tests for the scoring engine, simulator & notifications
│   ├── realtimeEvents.ts       # SSE handler (returns 204 on Vercel)
│   └── _core/                  # Express app, Vercel handler, session cookies
├── api/index.js                # Vercel serverless entry (re-exports the bundled Express app)
├── drizzle/                    # PostgreSQL database schema definitions
├── scripts/                    # Production database bootstrap and seeding scripts
└── docs/                       # QA test plans, test cases, and release checklists
```

---

## 🧪 Testing & Verification

GitHub Actions runs the type check, the full test suite and a production build on every push and pull request to `main`.

```bash
# Run the complete Vitest test suite
pnpm test

# Run strict TypeScript compiler verification
pnpm check

# Build client and server bundles for production
pnpm build
```

### Test Breakdown (71/71 Passing)

| Area | Test files | Tests |
| --- | --- | ---: |
| Security, data isolation, receipts, CSV & shared groups | `server/security.test.ts` | 24 |
| Authentication, password reset, logout & rate limiting | `server/auth.local.test.ts`, `server/auth.logout.test.ts`, `server/authRateLimit.test.ts` | 11 |
| Login dialog & theme switching (UI) | `client/src/components/LoginDialog.test.tsx`, `client/src/contexts/ThemeContext.test.tsx` | 10 |
| Core procedures, currency conversion & occupancy splits | `server/ledgerly.test.ts`, `server/ledgerly.modern.test.ts` | 8 |
| Health score, What-If simulator, Copilot, notifications & group timeline | `server/intelligence.test.ts` | 5 |
| Exchange rates, statement parsing, email templates & events | `server/expansionFeatures.test.ts` | 5 |
| Month-over-month analytics & transaction filters | `client/src/lib/ledgerly-analytics.test.ts` | 5 |
| Notification read state | `client/src/lib/notificationReadState.test.ts` | 2 |
| Settlement PDF report | `server/settlementReportPdf.test.ts` | 1 |
| **Total** | **13 files** | **71** |

---

## ⚡ Quick Start & Local Development

### Prerequisites
- Node.js 20+
- pnpm (`npm install -g pnpm`)
- PostgreSQL instance running locally or hosted (e.g. Supabase, Neon)

### Installation
```bash
# 1. Clone repository
git clone https://github.com/SithumManusha/Ledgerly.git
cd Ledgerly

# 2. Install dependencies
pnpm install

# 3. Configure environment variables
# Create a local .env file in the root directory:
# DATABASE_URL="postgresql://<user>:<password>@<host>:<port>/<db>"
# JWT_SECRET="your-random-32-char-secret-key"
# APP_URL="http://localhost:3000"
# PORT=3000
# OPENAI_API_KEY="..."   # optional, enables the LLM features

# 4. Push database schema
pnpm db:push

# 5. Start development server
pnpm dev
```
The application will be accessible at `http://localhost:3000`.

---

## 🚢 Deployment

Frontend and API run in **one Vercel project** ([ledgerly-nine-rust.vercel.app](https://ledgerly-nine-rust.vercel.app)), with PostgreSQL on Supabase:
- **Frontend:** Vite build served as static files from `dist/public`.
- **API:** The same Express + tRPC app runs as a Vercel serverless function. `vercel.json` rewrites `/api/*` to `api/index.js`, which loads `api/_lib/handler.mjs`, an esbuild bundle of `server/_core/vercelHandler.ts` built by `pnpm build:vercel`. Same origin, so no CORS setup, and no separate always-on server to keep awake.
- **Realtime on Vercel:** serverless functions can't hold SSE streams, so the UI uses polling (activity timeline 12s, notifications 60s). See *Live Group Sync* above.
- **Database:** Supabase PostgreSQL over SSL, reached through the Supabase connection pooler (the function keeps a small pool of 3 connections).
- **Keep-alive:** a GitHub Actions workflow (`keep-alive.yml`) pings the API and the database every 6 hours so the free Supabase project isn't paused.

Environment variables (set in the Vercel project settings, never committed):
- `DATABASE_URL`: Supabase **pooler** connection string (`…pooler.supabase.com`), with SSL
- `JWT_SECRET`: high-entropy secret for signing session cookies
- `APP_URL`: production origin (`https://ledgerly-nine-rust.vercel.app`), used to build password-reset links
- `NODE_ENV`: `production`
- `OPENAI_API_KEY`: optional, enables the LLM features

`pnpm build` + `pnpm start` still produce a standalone Node server (with live SSE) for self-hosting.

---

## 📄 License
This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
