<div align="center">

<img src="client/public/favicon.svg" width="72" alt="FairShare logo" />

# FairShare

**Split shared expenses with flatmates and travel groups, and settle up in the fewest payments.**

A full-stack MERN application, built with the **Code0** AI engineering workspace.

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Tests](https://img.shields.io/badge/tests-249%20passing-brightgreen)
![API coverage](https://img.shields.io/badge/API%20coverage-92%25-brightgreen)
![Built with Code0](https://img.shields.io/badge/built%20with-Code0-4338ca)

[Screenshots](#screenshots) · [Architecture](#architecture) · [Run it locally](#getting-started) · [Testing](#testing) · [Code0 experience](#code0-usage-experience)

<!-- TODO(deploy): add "Live demo: https://…" here once the app is hosted. -->

</div>

> **Try it:** log in with the demo account **`demo@fairshare.app`** / **`Demo@1234`**, or click **Use demo account** on the login page. Run `npm run seed` first when running locally.

---

## Contents

1. [The problem](#the-problem)
2. [Features](#features)
3. [Screenshots](#screenshots)
4. [Tech stack](#tech-stack)
5. [Architecture](#architecture)
6. [Getting started](#getting-started)
7. [API reference](#api-reference)
8. [Testing](#testing)
9. [Known limitations and next steps](#known-limitations-and-next-steps)
10. [Code0 usage experience](#code0-usage-experience)

---

## The problem

When friends share a flat or a trip, one person pays for dinner, another books the cabs and someone else covers the villa. A week later nobody remembers who owes whom, and settling up turns into a dozen awkward transfers.

**FairShare** records every shared expense, works out each person's balance exactly to the paisa, and suggests the **smallest set of payments** that settles everyone.

## Features

| Area | What you can do |
|---|---|
| **Accounts** | Sign up and log in. Sessions live in an httpOnly cookie, and a demo account is ready for reviewers. |
| **Groups** | Create a group for a trip or a flat, choose its currency and add members by name (they don't need an account). The dashboard lists groups by latest activity, with totals. |
| **Expenses** | Add, edit and delete expenses split **equally**, by **exact amounts** or by **percentage**, with a live per-person preview. Categories, dates, search, filters and pagination. |
| **Balances** | The API works out what each person paid, their share and their net balance, plus spending by category (`GET /summary`). |
| **Settle up** | The API suggests the fewest payments that clear every balance, and records repayments. *(The balances and settle-up panels in the UI are not built yet; see limitations.)* |
| **Safety nets** | Splits must add up exactly, members who appear in expenses can't be removed, and other people's groups are invisible (404). |

**What makes it more than CRUD**

- **Exact money.** Every amount is an integer number of paise. ₹100 split three ways is 33.34 + 33.33 + 33.33: never 33.333…, and never a lost paisa.
- **One source of truth for split maths.** [`shared/split.js`](shared/split.js) is imported by both the API (which stores the result) and the React form (which previews it), so the two can never disagree.
- **Validation at every layer.** The form checks input as you type, Zod validates every request, and the Mongoose schema refuses to save a split that doesn't add up.
- **Secure by default.** bcrypt, httpOnly SameSite cookies, timing-safe login, rate-limited auth, helmet headers, strict id checks and regex-escaped search.
- **Accessible UI.** Labelled fields with linked error messages, focus management, keyboard-trapped dialogs, and a layout that works down to 360 px.

## Screenshots

| Dashboard | Creating a group (duplicate names are caught) |
|---|---|
| ![Dashboard with two groups and their totals](docs/screenshots/dashboard.png) | ![New group dialog with member chips and a duplicate-name error](docs/screenshots/new-group.png) |
| **Login with the demo account** | **Client-side validation** |
| ![Login page](docs/screenshots/login.png) | ![Register form showing field errors](docs/screenshots/validation.png) |

| **Group page: expenses with search and filters** | |
|---|---|
| ![Group page listing expenses](docs/screenshots/group-page.png) | |

<p align="center">
  <img src="docs/screenshots/mobile-dashboard.png" width="260" alt="Dashboard on a phone" /><br/>
  <sub>Responsive down to 360 px</sub>
</p>

## Tech stack

| Layer | Technology | Why this choice |
|---|---|---|
| Database | **MongoDB 7**, Mongoose 9 | Documents fit the domain: groups embed their members, expenses embed their shares. |
| API | **Node.js 22+**, **Express 5** | Express 5 forwards rejected promises to the error handler, so there is no try/catch boilerplate. |
| Validation | Zod 4 | One schema per request parses, normalises (trims, lowercases) and strips unknown fields. |
| Auth | bcryptjs, jsonwebtoken, cookie-parser | A stateless JWT in an httpOnly, SameSite=Lax cookie that JavaScript can't read. |
| Security | helmet, express-rate-limit, cors | Secure headers, plus brute-force protection on login and register. |
| Frontend | **React 19**, React Router, TanStack Query | Server data is cached and refreshed after every change, with no global store. |
| Build | Vite | The dev proxy keeps the app and the API on one origin, so the session cookie just works. |
| Styling | Plain CSS with custom properties | No UI library: a small bundle (about 100 kB of gzipped JS) and full control over accessibility. |
| Testing | Vitest, Supertest, mongodb-memory-server, Testing Library | Real HTTP against a real in-memory MongoDB; one test runner for both workspaces. |
| Repo | npm workspaces | `server`, `client` and `shared` in one repository with one `npm install`. |

## Architecture

```mermaid
flowchart TB
    UI["<b>React 19 SPA</b><br/>React Router · TanStack Query"]
    SPLIT[["<b>shared/split.js</b><br/>paise-exact split maths"]]
    subgraph API["Node.js · Express 5"]
        MW["helmet · rate limit<br/>requireAuth · loadGroup"] --> VAL["validate()<br/>Zod"] --> CTRL["Controllers"] --> SVC["Services"] --> MDL["Mongoose<br/>models"]
    end
    DB[("MongoDB")]
    UI -- "JSON over /api · httpOnly cookie" --> MW
    MDL --> DB
    SPLIT -. "live preview" .-> UI
    SPLIT -. "stored shares" .-> SVC
```

**Life of a request,** e.g. `POST /api/groups/:groupId/expenses`:

1. **`requireAuth`** verifies the session cookie and sets `req.userId`.
2. **`loadGroup`** loads the group only if this user owns it. Otherwise it answers 404, so ids of other people's groups are never confirmed.
3. **`validate()`** parses the body with Zod into `req.validated`, which rejects bad input and drops unknown fields such as `owner`.
4. The **controller** calls the **service**. The service checks that the payer and everyone in the split belong to the group, then computes the shares with `shared/split.js`.
5. Anything thrown (`ApiError`, a Mongoose error, malformed JSON) reaches one **error handler**, which always answers `{ "error": { "message", "details": [{ "field", "message" }] } }`.

The production build runs as **one service**: Express serves the API and the built React app, so cookies stay first-party and no CORS is needed.

### Data model

```mermaid
erDiagram
    USER ||--o{ GROUP : owns
    GROUP ||--|{ MEMBER : "embeds"
    GROUP ||--o{ EXPENSE : records
    GROUP ||--o{ SETTLEMENT : records
    EXPENSE ||--|{ SHARE : "embeds"
    USER {
        string name
        string email UK "stored lowercase"
        string passwordHash "bcrypt, never returned"
    }
    GROUP {
        string name
        string currency "e.g. INR"
        ObjectId owner FK
    }
    MEMBER {
        ObjectId _id PK
        string name "unique per group"
    }
    EXPENSE {
        string description
        int amount "paise"
        ObjectId paidBy "member"
        string splitType "equal, exact, percentage"
        string category
        date date
    }
    SHARE {
        ObjectId member
        int amount "paise"
        number percentage "optional"
    }
    SETTLEMENT {
        ObjectId from "member"
        ObjectId to "member"
        int amount "paise"
        date date
    }
```

### How the money works

All amounts are integers in **minor units** (paise or cents), so the arithmetic is exact.

- **Equal split:** everyone gets the floor, and the leftover paise go one each to the first people. ₹100.00 ÷ 3 = **33.34, 33.33, 33.33**.
- **Percentage split** (largest-remainder method): everyone gets the floor of their exact share, then the paise lost to rounding go to whoever had the largest remainder. ₹100.01 at 33.33 / 33.33 / 33.34 % = **33.33, 33.33, 33.35**.
- **Exact split:** amounts must add up to the total. Otherwise the API and the form both say by how much, e.g. "Shares are 10.00 short of the total".

**Settling up.** Each member's net balance is *paid − share + sent − received*. Debtors and creditors are each sorted by amount, and the largest debts are matched with the largest credits. Every payment clears at least one person, so a group of *n* people never needs more than **n − 1 payments**, and every balance ends at exactly zero.

For example, the demo **Goa Trip** has 8 expenses and 1 repayment among 4 friends, and it settles in 3 payments:

| Member | Net balance |
|---|---:|
| Kabir | +₹7,848.27 (gets back) |
| Aarav | +₹5,337.01 (gets back) |
| Diya | −₹5,484.07 (owes) |
| Meera | −₹7,701.21 (owes) |

**Suggested payments:** Meera → Kabir **₹7,701.21** · Diya → Kabir **₹147.06** · Diya → Aarav **₹5,337.01**

> Finding the absolute minimum number of payments is NP-hard (it contains subset-sum), so FairShare uses this greedy method, which guarantees at most n − 1 payments and is deterministic.

<details>
<summary><b>Project structure</b></summary>

```text
FairShare/
├── shared/
│   └── split.js              # split maths used by the API and the React form
├── server/
│   ├── src/
│   │   ├── config/           # env validation (Zod), DB connection, constants
│   │   ├── models/           # User, Group (embedded members), Expense (embedded shares), Settlement
│   │   ├── validators/       # Zod schemas for every request
│   │   ├── middleware/       # requireAuth, loadGroup, validate, rateLimit, errorHandler
│   │   ├── routes/           # auth, groups, nested expenses and settlements
│   │   ├── controllers/      # HTTP in and out only
│   │   ├── services/         # business rules: auth, groups, expenses, settlements, balances
│   │   ├── scripts/seed.js   # idempotent demo data
│   │   ├── app.js            # createApp(), used by server.js and by the tests
│   │   └── server.js         # connect, listen, graceful shutdown
│   └── tests/                # unit + integration (Supertest, in-memory MongoDB)
├── client/
│   └── src/
│       ├── api/              # fetch wrapper (ApiError) and endpoint helpers
│       ├── context/          # AuthContext (the session, via React Query)
│       ├── components/       # Modal, FormField, Toasts, MemberChipsInput, …
│       ├── pages/            # Login, Register, Dashboard, Group page, NotFound
│       └── lib/              # money parsing and formatting, validation, useForm
└── .code0/tasks/             # one note per Code0 plan, linking commits to their plan
```

</details>

## Getting started

**Prerequisites:** Node.js 22+ and MongoDB 7+. MongoDB can run locally, in Docker (`docker run -d -p 27017:27017 mongo:7`), or as a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster.

```bash
# 1. Clone and install (one install covers server and client)
git clone https://github.com/prerna-phadnis/FairShare.git
cd FairShare
npm install

# 2. Configure the API, then set JWT_SECRET in server/.env
cp server/.env.example server/.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # prints a good secret

# 3. Optional: create the demo account and sample groups
npm run seed

# 4. Start the API (http://localhost:5000) and the web app (http://localhost:5173)
npm run dev
```

Open **http://localhost:5173** and click **Use demo account**.

| Variable (`server/.env`) | Required | Description |
|---|:---:|---|
| `MONGODB_URI` | ✅ | e.g. `mongodb://127.0.0.1:27017/fairshare` or an Atlas connection string |
| `JWT_SECRET` | ✅ | At least 32 characters. The server refuses to start without it. |
| `PORT` | | API port, default `5000` |
| `NODE_ENV` | | `development`, `test` or `production` (production makes cookies `Secure`) |
| `CLIENT_ORIGIN` | | Only if the React app is hosted on a different origin than the API |

| Command | What it does |
|---|---|
| `npm run dev` | API with auto-reload, plus the Vite dev server |
| `npm run seed` | Recreates the demo account and its data (safe to re-run) |
| `npm test` | All server and client tests |
| `npm run test:coverage -w server` | API tests with a coverage report |
| `npm run build` then `npm start` | Production: Express serves the API and the built app on port 5000 |

### Deploy to Render

The repo includes a [`render.yaml`](render.yaml) Blueprint for a single free web service:

1. Create a free **MongoDB Atlas** cluster, add a database user, allow access from `0.0.0.0/0`, and copy the connection string.
2. In **Render**, choose **New → Blueprint** and select this repository.
3. Paste the connection string as `MONGODB_URI`. `JWT_SECRET` is generated automatically.
4. Create the demo account from your machine: `MONGODB_URI="<atlas-uri>" JWT_SECRET=any-32-character-or-longer-string npm run seed`

## API reference

All endpoints are under `/api` and exchange JSON. **Money is always an integer number of minor units:** ₹1,250.50 is sent as `125050`.

<details>
<summary><b>Endpoints</b></summary>

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/auth/register` | Create an account and start a session → `201 { user }` |
| `POST` | `/auth/login` | Start a session → `{ user }` |
| `POST` | `/auth/logout` | End the session → `204` |
| `GET` | `/auth/me` | The signed-in user → `{ user }` |
| `GET` | `/groups` | My groups, latest activity first, with `stats { totalSpent, expenseCount }` |
| `POST` | `/groups` | Create a group; the creator becomes its first member |
| `GET` `PATCH` `DELETE` | `/groups/:groupId` | Read, rename or describe, delete (also deletes its expenses and settlements) |
| `POST` | `/groups/:groupId/members` | Add a member (`409` if the name is taken) |
| `DELETE` | `/groups/:groupId/members/:memberId` | Remove a member (`409` if they appear in expenses or settlements) |
| `GET` | `/groups/:groupId/expenses` | Paginated list; `?page` `&limit` `&category` `&paidBy` `&q` |
| `POST` | `/groups/:groupId/expenses` | Add an expense → `201 { expense }` |
| `PUT` `DELETE` | `/groups/:groupId/expenses/:expenseId` | Replace or delete an expense |
| `GET` `POST` | `/groups/:groupId/settlements` | List or record repayments |
| `DELETE` | `/groups/:groupId/settlements/:settlementId` | Delete a repayment |
| `GET` | `/groups/:groupId/summary` | Balances, suggested payments and spending by category |
| `GET` | `/health` | `{ status, db }` for uptime checks |

**Example: add an expense**

```http
POST /api/groups/6b28d15aef851226f1f73bd5/expenses
Content-Type: application/json

{
  "description": "Beach shack dinner",
  "amount": 345050,
  "paidBy": "6b28d15aef851226f1f73bd6",
  "splitType": "percentage",
  "splits": [
    { "member": "6b28d15aef851226f1f73bd6", "percentage": 40 },
    { "member": "6b28d15aef851226f1f73bd7", "percentage": 60 }
  ],
  "category": "food",
  "date": "2026-12-20"
}
```

**Errors** always have the same shape:

```json
{ "error": { "message": "Validation failed", "details": [{ "field": "splits", "message": "Percentages add up to 90%, they must add up to 100%" }] } }
```

`400` invalid input · `401` not logged in · `404` not found, or not yours · `409` conflict (duplicate, still in use) · `429` too many attempts

</details>

## Testing

```bash
npm test                          # every server and client test
npm run test:coverage -w server   # API coverage report (server/coverage/index.html)
```

| Suite | Tools | Tests | What it covers |
|---|---|---:|---|
| **API** | Vitest, Supertest, mongodb-memory-server | 135 | Split maths and settle-up (seeded randomized checks across 2,000 random groups), auth and sessions, groups and members, expenses, settlements, summaries, and isolation between users (404 on every route) |
| **Client** | Vitest, Testing Library, jsdom | 114 | Money parsing and formatting (Indian and Western digit grouping), form validation, server error mapping, login flow |

The API suite runs in about 7 seconds and covers **92% of lines and 81% of branches**. Every test file gets its own in-memory MongoDB, so the tests are isolated and need no setup.

**Checks beyond the test suite**

- **Mutation testing:** 18 realistic bugs were planted one at a time: an authorization hole, a login that accepts any password, a leaked password hash, rounding errors, orphaned data and more. The suite caught **17 of 18**.
- **Scripted API checks for each phase:** 42 checks for auth and groups and 52 for expenses and balances, including hand-calculated balances and an independent recalculation of the seeded data.
- **Browser checks:** Playwright drove the production build through 39 scenarios, including keyboard-only dialog use, a session expiring mid-action, and the layout at 360 px.

## Known limitations and next steps

| Limitation | Impact | Next step |
|---|---|---|
| Balances and settle-up are API-only | The group page lists and edits expenses, but doesn't yet show balances, suggested payments or settlement history | Build the sidebar panels on top of `GET /summary` and `/settlements` |
| Groups have one owner; members are names, not accounts | Friends can't log in to see a shared group | Invite members by email, with viewer or editor roles |
| One currency per group, no conversion | A mixed-currency trip needs separate groups | Per-expense currency with stored exchange rates |
| Greedy settle-up | Always at most n − 1 payments, but not guaranteed to be the absolute minimum | Exact search for small groups |
| No MongoDB transactions (standalone server) | Deleting a group isn't atomic. Children are deleted first, so a failure never leaves orphans | Use a replica set and wrap the cascade in a transaction |
| Summary computed in application memory | Fine for hundreds of expenses per group | Aggregation pipeline or cached balances |
| Stateless 7-day JWT sessions | Logout clears the cookie, but a stolen token stays valid until it expires. No password reset | Refresh tokens or a denylist; email-based reset |
| In-memory rate limiting | Limits apply per server instance | A Redis-backed store when scaling out |
| JavaScript, not TypeScript | Types are enforced at runtime by Zod and by tests, not by a compiler | Migrate, deriving types from the Zod schemas with `z.infer` |
| Client copies some server limits | `client/src/lib/constants.js` must be kept in step by hand (the split maths itself is shared) | Move the limits into `shared/` |
| Test gaps | Error-handler branches (two sign-ups racing, malformed JSON, oversized bodies) aren't covered; browser checks aren't in CI | Add those tests, and a Playwright suite in CI |
| Calendar dates only | Expenses have a date, not a time (stored as UTC midnight) | |

---

## Code0 usage experience

**Code0 was the main builder of this project.** For every phase I used its lead agent, **Code-Zero**, in **Planned mode**:

1. I wrote a prompt with the project's conventions and acceptance criteria.
2. I reviewed the plan Code0 proposed, then approved it.
3. Code0 carried out the tasks and committed as it went, on its own `code0/*` branch.
4. Each phase was verified independently before I merged it through a pull request.

```mermaid
flowchart LR
    A["<b>1 · Prompt</b><br/>conventions +<br/>acceptance criteria"] --> B["<b>2 · Plan</b><br/>Code0 proposes,<br/>I approve"]
    B --> C["<b>3 · Build</b><br/>commits on a<br/>code0/* branch"]
    C --> D["<b>4 · Verify</b><br/>tests · API ·<br/>browser"]
    D --> E["<b>5 · Merge</b><br/>pull request"]
    D -. "fix" .-> A
```

| # | Activity | Code0 | Result | Merged |
|---|---|---|---|---|
| 1 | Auth and groups REST API | Code-Zero · Planned | 42 / 42 independent checks, no defects | [`e0baaaa`](https://github.com/prerna-phadnis/FairShare/commit/e0baaaa) |
| 2 | Expenses, settlements and the settle-up algorithm | Code-Zero · Planned | Balances exact to the paisa, including randomized groups | [PR #1](https://github.com/prerna-phadnis/FairShare/pull/1) |
| 3 | Automated API test suite | Code-Zero · Planned | 135 tests, 92% coverage, 1 bug fixed test-first | [PR #2](https://github.com/prerna-phadnis/FairShare/pull/2) |
| 4 | React client: auth and dashboard | Code-Zero + Test Writer | 114 tests, 38 / 39 browser checks | [PR #3](https://github.com/prerna-phadnis/FairShare/pull/3) |

### 1. Auth and groups REST API

- **Goal:** sign-up and login with secure sessions, plus group and member management with ownership enforced on every route, built on the existing models, validators and middleware.
- **Code0:** Code-Zero in Planned mode, plan `6b28cc8d`: 5 tasks, ending with its own end-to-end smoke check.
- **How it helped:**
  - It delivered the services, controllers, routes, `app.js` and `server.js` (about 400 lines) following the existing conventions (Express 5 async errors, `ApiError`, `req.validated`) without being reminded.
  - It handled edge cases beyond the prompt:
    - Two simultaneous sign-ups with the same email: the unique index turns the second into a 409.
    - Running `loadGroup` before validation, so another user's group is a 404 even when the body is invalid.
    - Catching `listen` errors through Express 5's callback.
    - Never logging the MongoDB URI, because hosted URIs contain the password.
- **Independent verification:**
  - Every file was read. 42 HTTP checks ran against a throwaway database:
    - **Sessions:** the cookie is HttpOnly and SameSite=Lax, and tampered or `alg: none` tokens are rejected.
    - **Accounts:** the same email in a different case gets 409. A wrong password and an unknown email get the same 401 in similar time (301 ms vs 290 ms).
    - **Isolation:** another user gets 404 on all 6 group routes, and `owner` can't be set from the request body.
    - **Robustness:** database operators injected into login are rejected, and deleting a group also deletes its expenses.
  - Startup failures were tested too: a port already in use, a short `JWT_SECRET` and an unreachable MongoDB each give a clear error, and SIGTERM shuts down gracefully.
- **Outcome:** 42 / 42 passed, with no defects in Code0's code. The only problem found was in the hand-written foundation (a deprecated `express-rate-limit` import), fixed in [`2b4cb30`](https://github.com/prerna-phadnis/FairShare/commit/2b4cb30).

### 2. Expenses, settlements and the settle-up algorithm

- **Goal:** expense CRUD with three split types, repayments, and a summary that suggests the fewest payments.
- **Code0:** Code-Zero in Planned mode, plan `6b28d532`, on its own branch.
- **How it helped:**
  - It wrote the balance logic as pure, testable functions. They include a guard that refuses to settle if balances don't add up to zero, and deterministic tie-breaking.
  - Pagination is stable (an `_id` tie-breaker, so pages never overlap) and search is regex-escaped.
  - The seed script creates the demo data through the same Zod schemas and services as the API, so the demo data can't break the rules.
- **Independent verification:**
  - A hand-worked scenario (₹300 split equally plus ₹100 split exactly) matched to the paisa. Both seeded groups' balances were recalculated independently from the raw data and matched exactly.
  - In a randomized test, 40 random expenses across 6 people used all three split types. Paying the suggested settlements cleared every balance in at most n − 1 payments.
  - 11 kinds of invalid expense each returned 400 with a message on the right field.
  - Another user got 404 on all 7 nested routes, and an expense id used under the wrong group also got 404. Pagination returned 10 / 10 / 5 / 0 with no overlap.
- **Outcome:** 50 / 52 checks passed. Both failures were wrong expectations in the check script, not bugs. For example, Express 5's query parser treats `paidBy[$ne]=x` as a literal key and ignores it, so it isn't an injection. That lesson went into the Phase 2 prompt. Merged as PR #1.

### 3. Automated API test suite

- **Goal:** lock in the API's behaviour before building the UI, and fix one known bug test-first.
- **Code0:** Code-Zero in Planned mode, plan `6b28e1fa`, with one commit per task.
- **How it helped:**
  - **Fast and thorough:** 135 tests that run in about 7 seconds. They include randomized checks with fixed seeds (2,000 random groups all settle to exactly zero), and integration tests over real HTTP with an in-memory MongoDB per file.
  - **Readable:** test names read like a specification, e.g. *"pages 25 expenses at limit 10 as 10 / 10 / 5 / 0, newest date first, with no expense on two pages"*.
  - **Beyond the brief:** it covered cases nobody asked for, such as tokens signed with a different secret, expired tokens, and members who appear only in a settlement.
  - **Bug fixed test-first:** an empty split list reported the same error twice. It added three regression tests for this.
- **Independent verification:**
  - The suite and the coverage report were run: 92% of lines and 81% of branches.
  - The tests were reviewed for weak or skipped assertions, and none were found.
  - **Mutation testing:** 18 realistic bugs were planted one at a time (an authorization hole, login with any password, a password-hash leak, rounding errors, orphaned data). The suite caught **17**.
- **Outcome:** merged as PR #2. The one missed bug was in the error handler's duplicate-key path, which is only 31% covered; it's listed under known limitations.

### 4. React client: auth and dashboard

- **Goal:** a polished, accessible front end for sign-up, login and the groups dashboard.
- **Code0:** Code-Zero in Planned mode, plan `6b28ea8a`. The plan handed test drafting to the **Test Writer** specialist, and I reviewed it before approving.
- **How it helped:**
  - **Dependencies:** the plan pinned versions with reasons (jsdom 30+ doesn't support Node 25, and jest-dom 8 needs Vitest 5), so the client and server share one Vitest.
  - **Money input:** parsing uses integer arithmetic only, and accepts both Indian (`1,00,000`) and Western (`100,000`) digit grouping.
  - **Accessibility:** dialogs trap focus, close on Esc and restore focus afterwards. Focus moves to the first invalid field or the error alert, and errors are linked with `aria-describedby`.
  - **Consistent validation:** client checks copy the server's rules and messages, so both sides say the same thing.
- **Independent verification:**
  - The production build and all 114 client tests were run.
  - Headless Chromium (Playwright) drove the production build through 39 checks:
    - **Navigation:** signed-out redirects.
    - **Forms:** field errors with focus on the first one.
    - **Data:** the demo login, and the dashboard totals ₹60,687.25 and ₹52,314.40.
    - **Interaction:** keyboard-only dialog use and the member-name rules.
    - **Sessions:** a session expiring mid-action redirects with an explanation; registering a taken email gets 409; logout works.
  - At 360 px wide there was no sideways scrolling, and the dialog fit the screen.
- **Outcome:** 38 / 39 passed. The one failure was a timing issue in the check script, confirmed from a screenshot. Merged as PR #3.

### Reflections

**What worked well**
- **Plan first, code second.** A one-page plan is quicker to review than a thousand lines of code, and it's the cheapest place to fix scope.
- **It respects existing code.** Once given the conventions, Code0 extended the foundation instead of reinventing it. Every phase reused the same `ApiError`, validation and money helpers.
- **Traceability.** Every Code0 commit carries its plan id and a `Co-authored-by: Code-Zero` trailer, and every plan leaves a note in [`.code0/tasks/`](.code0/tasks/).
- **Care beyond the prompt,** especially on security and accessibility edge cases.

**Where it still needed a human**
- **Its own checks aren't the last word.** Code0's smoke checks passed in every phase, yet independent mutation testing still found a gap in error-handler coverage. Trust, then verify.
- **Precise prompts pay off.** Exact expected values (₹100 ÷ 3 = 33.34 / 33.33 / 33.33) and framework details (Express 5's query parser) kept the tests from asserting the wrong behaviour.
- **History hygiene.** In the first phase, the whole API landed in a commit named after its last task. Code0 then worked on a branch per plan, and I merged each one through a pull request with a merge commit, so its per-task history and trailers are preserved.

### Other tools used

For transparency: I also used **Claude Code** (Anthropic's CLI) as a planning partner and independent reviewer.
- It wrote the initial foundation before Code0 took over: the shared split maths, models, validators and middleware (commits `5dc0865` to `2732250`).
- It helped me write the phase prompts.
- It ran the independent verification described above: the API check scripts, the mutation testing and the browser checks.

Code0 built the rest of the application: the services, routes, test suite and React client.

---

<div align="center">

Built by **Prerna Phadnis** · [github.com/prerna-phadnis](https://github.com/prerna-phadnis)

</div>
