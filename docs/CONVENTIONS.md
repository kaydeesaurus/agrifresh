# AgriFresh — Development Conventions

**Status: M1–M3 implemented** — these rules bind the code in `db/`, `lib/` and `app/` (2026-11-16). Each rule is labelled:

- **Approved** — follows from a Lead ruling, a requirement, or the rubric. Cannot be changed without a ruling.
- **Proposed default** — an implementation choice with no requirement behind it. May be changed freely, provided requirements and evidence stay intact.

Navigation: [`README.md`](README.md) · [`REQUIREMENTS.md`](REQUIREMENTS.md) · [`ERD.md`](ERD.md) · [`PROJECT-PLAN.md`](PROJECT-PLAN.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`API-SPEC.md`](API-SPEC.md) · [`APP-FLOWS.md`](APP-FLOWS.md) · [`DESIGN.md`](DESIGN.md)

---

## 1. Source-of-truth discipline

| ID | Rule | Label | Basis |
|---|---|---|---|
| CV-01 | The schema exists in `db/*.sql` and nowhere else. No ORM, no generated DDL, no ad-hoc `ALTER` from the app. | Approved | Q15, AD-1 |
| CV-02 | `01_schema.sql` matches `ERD.md` exactly. A schema change edits both in the same change, then `08_seed.sql` if the seed touches it. | Approved | NFR-09, `ERD.md` |
| CV-03 | SQL files run in numbered order against a fresh database; `npm run db:setup` is the only setup path. | Approved | NFR-15, M1 |
| CV-04 | Application code never contains DDL and never hard-codes column lists outside the data access layer. | Proposed default | §1 |
| CV-05 | A document that owns a fact (see `README.md` §3) is updated in the same change that alters the fact. No deferred documentation. | Approved | `README.md` §7 |

SQL file roles, as built: `01_schema` DDL · `07_grants` (three principals) · `08_seed` · `09_routines` (procedures, which need the `07` definer to exist first — see `PROJECT-PLAN.md` §11.8) · `10_triggers` (after the seed, so no seed write passes the guards) · `11_views` (views, functions and the reporting principal's grants — Q34). There is no benchmark SQL file: M7's measurement is `scripts/index-check.mjs`. The plan's original split (`02_views` … `06_indexes`) was replaced by the numbering the definer rule forces; `PROJECT-PLAN.md` §11.8–§11.9 records why.

---

## 2. Naming

| ID | Rule | Label |
|---|---|---|
| CV-06 | SQL: `snake_case` tables and columns, plural table names, `idx_`/`uq_`/`fk_` index prefixes as already used in `ERD.md` §4. | Proposed default (already applied) |
| CV-07 | Database term `seller_orders`; domain/UI/API term **leg**. Never expose `seller_order` in a route, screen or response key. | Approved (consistency) |
| CV-08 | Procedures `sp_*`, functions `fn_*`, triggers `trg_*`, views `v_*`. | Approved (used in M4–M6) |
| CV-09 | JavaScript (not TypeScript) for app code: `camelCase` in app code and JSON; snake_case only inside SQL text. `PascalCase` components. | Proposed default |
| CV-10 | API paths are plural nouns, lowercase, no verbs; state changes are sub-resources (`/legs/{id}/transitions`). | Proposed default |
| CV-11 | `pending`, `confirmed`, `preparing`, `ready`, `delivered`, `rejected`, `cancelled` — these seven spellings only, in code, DB and UI state. Labels are display-only. | Approved | Q8 |

---

## 3. SQL and data access

| ID | Rule | Label | Basis |
|---|---|---|---|
| CV-12 | Every statement uses bound parameters. No interpolation, not even for integers, `LIKE` prefixes or the JSON slot argument. | Approved | FR-70, NFR-03 |
| CV-13 | No multi-statement SQL from the app. One statement or one `CALL` per query; DDL lives in the setup scripts only. | Approved intent | NFR-03 |
| CV-14 | Transactional writes go through `sp_place_order` / `sp_advance_leg`. The app principal has no `INSERT`/`UPDATE`/`DELETE` on `orders`, `seller_orders`, `order_items`, `payments`, and no write grant on `order_status_history` or `audit_log`. | Approved | Q25 |
| CV-15 | Reads that feed reports use the reporting principal over views and functions, never the operational principal. | Approved | Q25, NFR-01 |
| CV-15a | The exception, admin-only: the three subquery panels on S13 read base tables on the operational principal, because their point is the `NOT EXISTS`/correlated subquery itself — wrapping them in views would hide the artifact FR-71 asks for. A farmer never reaches them | Approved | FR-71, §11.11 |
| CV-16 | Lock order inside a transaction is fixed: cart row, then cart items ordered by `product_id`, then products. Prevent deadlocks by never taking them in another order. | Proposed default | M4 design |
| CV-17 | Totals are derived in SQL (views/functions). Never store a subtotal or total in the app or a column. | Approved | Q18, Q21 |
| CV-18 | Products are retired (`is_active = 0`), never deleted; no `DELETE` appears in app SQL. | Approved | Q10, BR-18 |
| CV-19 | Slot capacity is stored but never enforced. Do not add a decrementing capacity counter. | Approved | `ERD.md` OI-5 |

**Timeout and pool defaults** (proposed): pool size 5–10, connection timeout 5 s, query timeout 10 s on report queries. These are demo-laptop settings, not requirements.

---

## 4. Money, dates and identifiers

| ID | Rule | Label | Basis |
|---|---|---|---|
| CV-20 | Money in the DB is `DECIMAL(10,2)`; `order_items.line_total` is `DECIMAL(14,2)` and VIRTUAL. | Approved | Q12, Q26, `ERD.md` §2.11 |
| CV-21 | Money in JS is a **string** from the driver to the response. No `parseFloat`, no arithmetic in JS; sum in SQL. | Approved | NFR-10, `ERD.md` invariant 14 |
| CV-22 | Currency is PHP. Format for display with `₱` and two decimals; never mix locales. | Approved | Q12 |
| CV-23 | `DATETIME` is server-local. Do not convert, do not assume UTC, do not add a timezone column. | Approved | CN-12, `ERD.md` §1 |
| CV-24 | Ids are `BIGINT UNSIGNED` (categories `INT UNSIGNED`). Treat them as opaque; validate numeric and in-range at the boundary. | Approved | `ERD.md` §1 |
| CV-25 | Report dates use the leg's `created_at` and exclude `rejected`/`cancelled` — with the basis labelled in the response and on screen. | Approved | Q23, BR-27 |

---

## 5. Auth, validation and errors

| ID | Rule | Label | Basis |
|---|---|---|---|
| CV-26 | Every protected route calls `requireRole()` before touching the DB. A missing check is a defect, not a style issue. | Approved | FR-05, NFR-01 |
| CV-27 | Farm scope is applied in the query, never by filtering results in JS: `farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)`. | Approved | FR-04, M2 |
| CV-28 | Registration maps role to `customer`/`farmer` only; any `role` field in the body is discarded. `admin` is seed-only. | Approved | FR-08, FR-10 |
| CV-29 | Passwords: `bcryptjs`, cost 10. Never log, never return, never put a hash in a response. | Approved | Q26, FR-06 |
| CV-30 | Login failure returns one generic response for both unknown email and wrong password. | Approved | FR-02 |
| CV-31 | Validate at the handler; return field-keyed errors; map DB signals to the error codes in `API-SPEC.md` §3. | Approved intent | FR-74, NFR-13 |
| CV-32 | Never echo a driver error, SQL text or stack trace to the client. Log detail server-side; show a generic message. | Approved | FR-74, NFR-03 |
| CV-33 | Foreign or unauthorised ids return 404, not 403-with-detail. | Approved | FR-62 |

---

## 6. Seed and demo data

| ID | Rule | Label | Basis |
|---|---|---|---|
| CV-34 | Synthetic data only. No real names, emails or phone numbers; no production data at any point. | Approved | NFR-14, CN-13 |
| CV-35 | Seed volume: 10 farms × 40 products (~400), ~5k customers, ~20k orders, ~30k legs, ~60k order items, 30 days of pickup windows per farm (the delivery rows stay as history from before Q39). | Approved | M1, FR-75, Q26, Q39 |
| CV-36 | Seed is deterministic: same run produces the same row counts, so a benchmark can be repeated and quoted honestly. | Proposed default | FR-73 |
| CV-37 | Pickup windows always roll 30 days forward; a demo must never fail because a pickup order has no window to point at (delivery needs none, Q39). | Approved | Q22, Q39 |
| CV-38 | Seed statuses and dates are mixed deliberately: every report and filter has non-trivial data, including at least one rejected and one cancelled leg. | Approved intent | FR-65, Q23 |
| CV-39 | `.env` and database dumps are never committed. Seed scripts contain no credentials. | Approved | NFR-16 |

---

## 7. Evidence and verification

| ID | Rule | Label | Basis |
|---|---|---|---|
| CV-40 | A rubric artifact counts only when captured and re-runnable: screenshot/log with a date, plus the query or script that produced it. | Approved | CN-05 |
| CV-41 | Report results as **PASSED / FAILED / NOT RUN / BLOCKED / NOT APPLICABLE**. Never "should work". | Approved | global instructions, §7 |
| CV-42 | Index claims require `EXPLAIN` output; timing claims require before/after numbers from the seeded dataset. Structural indexes are justified by plan shape only. | Approved | NFR-07, `ERD.md` §4 |
| CV-43 | Concurrency and transaction demos are recorded as a backup before the defense (live two-session demos fail under pressure). | Approved | M8, plan risk 3 |
| CV-44 | Evidence files are named `<criterion>-<artifact>-<YYYY-MM-DD>.<ext>` and kept out of `db/` and `src/`. | Proposed default | — |
| CV-45 | Before claiming a milestone done, re-run `db:setup` on an empty database and confirm the milestone's "Done when" line in `PROJECT-PLAN.md` §6. | Approved intent | NFR-15 |

---

## 8. Front-end behaviour

| ID | Rule | Label | Basis |
|---|---|---|---|
| CV-46 | The client never computes a price or total. It renders what the server returns. | Approved | Q18, NFR-10 |
| CV-47 | Every input has a visible label; validation messages sit next to the field. | Approved | NFR-13 |
| CV-48 | Scope: current Chrome/Edge/Firefox at 1366×768+. No mobile layout work. | Proposed default | NFR-12 |
| CV-49 | A failed checkout keeps the cart and the form values; a success clears both. | Approved | FR-31 |
| CV-50 | Buttons that call a transaction are disabled while the request is in flight. Prevents the double-submit that the schema would otherwise reject as `EMPTY_CART`. | Proposed default | FR-25 |

---

## 9. Version control and change discipline

| ID | Rule | Label |
|---|---|---|
| CV-51 | One logical change per commit; the message names the artifact touched (`schema: add pickup_slots unique`, `api: leg transitions`). Conventional-commit prefixes are a suggestion, not a requirement. | Proposed default |
| CV-52 | A change touching a table, route, flow or rule updates its owner document in the same commit (`README.md` §3). | Approved |
| CV-53 | Do not commit generated dumps, `node_modules`, `.env` or large binaries. | Approved (NFR-16) |
| CV-54 | Never rewrite the history that carries evidence (captured logs and screenshots are referenced by milestone). | Proposed default |

---

## 10. What not to build

Before adding a feature, check `REQUIREMENTS.md` §7. Payment gateway, notifications, search, maps, reviews, promos, multi-currency, tax, wishlists, farmer approval, returns workflow, capacity enforcement, charts beyond tables, CI and public deployment are **out of scope**. A "nice to have" that costs rubric time is a defect in this project.

---

## 11. Rule index by source

| Source | Convention ids |
|---|---|
| Q8, Q10, Q12, Q15, Q18, Q21–Q27 | CV-01, 02, 11, 14, 15, 17, 18, 19, 20, 23, 25, 29, 37 |
| FR-02, 04, 05, 06, 08, 10, 31, 62, 70, 73, 74, 75 | CV-12, 26, 27, 28, 30, 31, 32, 33, 35, 42, 49 |
| NFR-01, 03, 04, 07, 09, 10, 12–16 | CV-02, 12, 13, 15, 21, 34, 39, 41, 47, 48, 53 |
| CN-05, CN-12, CN-13 | CV-23, 34, 40 |
| Plan M1, M2, M4, M7, M8, risks 3 and 7 | CV-03, 16, 36, 43, 45 |
