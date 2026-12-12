# SplitLedger — Smart Expense & Group Settlement Platform

**Submitted by:** Mukul Dubey · mukuld614@gmail.com · [GitHub](https://github.com/mukuld61)
**Assessment:** MERN Stack Practical Technical Assessment — VellKO Media Pvt. Ltd.

A MERN application for managing shared expenses: create groups, record who paid and who participated,
split costs several ways, see live balances, and settle up with the fewest possible payments.

**Stack:** MongoDB · Express · React (Vite) · Node.js (ES modules) · JWT auth · optional Redis · Docker Compose

## Features

**Core**
- Groups with members (registered users *or* guests who are linked automatically when they sign up with the invited email)
- Expenses: description, amount, category, date, notes, who paid, who participated
- Four split methods: **equal**, **exact amounts**, **percentages**, **shares** — with live preview in the form
- Balances calculated automatically; per-member *paid / share / net*
- Pending settlements (suggested minimum set of transfers) and recorded payment history
- Group-wise summary (totals, by category, by month, per member) and a personal dashboard across groups
- Edit and delete expenses/payments — balances stay correct (see *Design decisions*)

**Bonus**
- JWT authentication + role-based access (group **admin** vs **member**)
- Dashboard analytics with charts (Recharts)
- Search, filters (category / payer / date range) and server-side pagination
- Security: helmet, CORS allow-list, rate limiting, bcrypt, request validation (zod), NoSQL-injection sanitising, JSON size limit
- Efficient queries: compound indexes, aggregation pipelines, bulk fetching on the dashboard (no N+1)
- Redis caching of balances/summaries (optional, auto-disabled when `REDIS_URL` is unset), invalidated on every write
- Docker + Docker Compose configuration (mongo, redis, server, client/nginx) — provided but not yet tested; the local setup above is the verified path
- Responsive UI
- Gzip response compression

## Quick start (local)

Requirements: Node 18+, MongoDB running locally.

```bash
# 1. API
cd server
cp .env.example .env          # set JWT_SECRET
npm install
npm run seed                  # optional demo data
npm run dev                   # http://localhost:5000

# 2. Web app (new terminal)
cd client
npm install
npm run dev                   # http://localhost:5173  (proxies /api to :5000)
```

Demo login after seeding: **alice@demo.com / Demo@1234** (also bob@demo.com, carol@demo.com).

## Quick start (Docker)

```bash
docker compose up --build
# app: http://localhost:8080      api: http://localhost:5000/api/health
docker compose exec server node src/seed.js   # optional demo data
```

## Tests

```bash
cd server
npm test                              # unit tests: splitting, rounding, balances, debt simplification
node tests/api.integration.mjs        # end-to-end API checks (needs API + MongoDB running)
```

## Project structure

```
server/src
  config/        env loading
  models/        User, Group (embedded members), Expense, Settlement
  middleware/    auth (JWT), group access + admin check, validation, error handler
  routes/        auth, groups (+members), expenses, settlements, dashboard
  services/      balance/summary builders, Redis cache
  utils/         money, splits, balances (pure, unit-tested), serializers
client/src
  pages/         AuthPage, Dashboard, GroupPage + group/{Expenses,Balances,Summary,Members}Tab
  components/    ExpenseForm (split UI), shared UI
```

## API overview (all under `/api`, JWT required except auth)

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register`, `/auth/login` · GET `/auth/me` | Authentication |
| GET/POST | `/groups` | List / create groups |
| GET/PUT/DELETE | `/groups/:id` | Group detail / rename (admin) / delete (admin) |
| POST/PATCH/DELETE | `/groups/:id/members[/:memberId]` | Manage members (admin) |
| GET/POST | `/groups/:id/expenses` | List (search, `category`, `paidBy`, `from`, `to`, `page`, `limit`) / add |
| GET/PUT/DELETE | `/groups/:id/expenses/:expenseId` | Read / edit / delete (creator or admin) |
| GET | `/groups/:id/balances` | Member balances + suggested settlements + totals |
| GET | `/groups/:id/summary` | Totals, by category, by month, per member |
| GET/POST/DELETE | `/groups/:id/settlements[/:sid]` | Payment history / record payment / delete |
| GET | `/dashboard` | Cross-group overview for the current user |

## Design decisions

1. **Money is integer paise.** Floating point cannot add 0.1 + 0.2 reliably. The API accepts rupees with ≤ 2 decimals and converts once.
2. **Balances are derived, never stored.** `net = paid − share + payments sent − payments received`, recomputed from expenses and settlements. Editing or deleting any record therefore cannot leave a stale balance. The sum of all nets is always 0.
3. **Largest-remainder rounding.** ₹100 split three ways becomes 33.34 / 33.33 / 33.33, so shares always add up exactly to the total.
4. **Debt simplification.** Greedy matching of largest debtor with largest creditor → at most *n − 1* transfers.
5. **Members are sub-documents of a group**, not just users. That lets a group include guests who never signed up; when a user registers with an invited email they are linked automatically.
6. **Guards that keep data consistent:** a member who appears in any expense/payment cannot be removed; a payment cannot exceed what the payer owes or what the receiver is owed; a group always keeps one admin; percentages must total 100 and exact amounts must equal the total.

## Assumptions / possible extensions
- Single currency (INR). Each expense has one payer.
- Extensions: multiple payers per expense, recurring expenses, receipts upload, email invites, exports.

## Known notes
`npm audit` reports advisories fixable only by major-version upgrades (Mongoose, Zod, React Router, Vite). They are not exploitable in this app's configuration and are left for a tested upgrade.