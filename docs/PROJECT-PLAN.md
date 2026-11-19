# AgriFresh — Implementation Plan

Source of truth: `docs/AgriFresh.docx` (proposal) and `docs/Final System Presentation Outline.pdf` (rubric).
Readable text dumps: `docs/_extracted/proposal.md`, `docs/_extracted/outline.md`.
Status: plan only. No code exists in this repo.
Documentation index: `docs/README.md`. Schema model: `docs/ERD.md`. Architecture, API, flows, interface and coding rules: `docs/ARCHITECTURE.md`, `docs/API-SPEC.md`, `docs/APP-FLOWS.md`, `docs/DESIGN.md`, `docs/CONVENTIONS.md`.

## 1. What the documents actually require

**Project** (proposal): IT 313, Eastern Visayas State University, IT Department.
AgriFresh — web-based ordering system connecting farmers directly with customers buying fresh vegetables and fruits.
Proponents: Jevelyn C. Troyo, Zyrylle Serenuela, Lester John C. Pelio.
Approved resources: MySQL, Next.js (frontend + backend), TypeORM.

**10 required functionalities** (proposal §Major Functionalities):

| # | Function | Notes from the doc |
|---|---|---|
| F1 | User Registration and Login | customers self-register; administrators log in to manage |
| F2 | Product Catalog | name, image, description, price, stock quantity |
| F3 | Shopping Cart | select, adjust qty, remove, review before checkout |
| F4 | Online Ordering and Checkout | submit order, show total from items × qty |
| F5 | Order Management | farmer views orders, confirm/reject, statuses: Pending → Confirmed → Preparing → Ready for Pickup → Delivered |
| F6 | Product Management | add/edit/remove, price, stock |
| F7 | Delivery and Pickup Scheduling | customer chooses delivery or farm pickup, picks an available schedule |
| F8 | Payment Management | record totals, method, payment status; cash on delivery "if supported" |
| F9 | Order History and Tracking | previous orders + current status |
| F10 | Sales and Order Reports | orders, sales totals, popular products |

**Grading** (presentation outline, sums to 100%):

| Weight | Criterion | What scores |
|---|---|---|
| 20% | Database Design | complete ERD, 1NF→3NF, keys/constraints, schema matching ERD, no redundancy, sample `CREATE TABLE` |
| 25% | Security | user roles + correct privileges, `GRANT`/`REVOKE`, authn/authz per role, prepared statements, security testing performed |
| 15% | Advanced SQL | subqueries, views, stored procedures, triggers, **functions** — real uses in the system, not toy examples |
| 15% | Transaction Management | commit/rollback, concurrency control, isolation level chosen **and justified**, dirty/phantom read demo |
| 10% | Indexing & Optimization | index list, before/after timing, `EXPLAIN`, justification of each index |
| 15% | Presentation & Peer Feedback | clear delivery + evidence feedback was received and integrated |

### The reframe that drives this plan

85% of the grade is the database (20 design + 25 security + 15 advanced SQL + 15 transactions + 10 indexing). The Next.js app is the vehicle that makes the DB artifacts demoable.
Build order therefore follows the rubric, not the feature list: **schema → roles/grants → advanced SQL objects → transactions → indexes → app screens → slides.**
A polished shop with a thin schema scores poorly. A plain UI over a well-normalized schema with procedures, triggers, indexes and a scripted demo scores well.

## 2. Scope decisions

All of the below are **Lead-approved rulings** (Q1–Q33 rounded out by Q34–Q35 on 2026-11-17). Requirements traceability lives in `docs/REQUIREMENTS.md`.

**In scope (v1)**
- 3 application roles: `customer`, `farmer`, `admin`. A farmer belongs to one or more farms through `farm_members`.
- **Multi-farm marketplace.** A farmer supplies products as a farm; a farmer only sees the farms they are a member of; the admin sees every farm.
- **Mixed carts, one order, N farm legs.** A cart may contain products from several farms. Checkout produces one `orders` row plus one `seller_orders` (leg) row per farm. Status, pickup window, fee and payment all live on the leg.
- **Cart in the database** (`cart`, `cart_items`). Add-to-cart requires login. Stock is not reserved by the cart.
- **Stock is decremented at checkout**, inside the transaction. Rejection or customer cancellation returns it.
- **Customer may cancel their own leg while it is `pending`.**
- **Open farmer self-registration**: registering as a farmer creates user + farm + membership in one transaction. The `admin` role is seed-only and cannot be chosen in the UI.
- Payment recorded only, per leg (method, amount, status). Cash on delivery. No gateway.
- Scheduling = per-farm pickup windows with a fee; the fee is snapshotted onto the leg at checkout. Delivery books no window and carries a 0.00 fee (Q39).
- Seven statuses on a leg: `pending, confirmed, preparing, ready, delivered, rejected, cancelled`. `ready` is labelled "Ready for Pickup" or "Ready for Delivery" by fulfillment type.
- Products are retired, never deleted (`is_active`).
- No stored aggregates: leg and order totals are computed from `order_items` in views. Only the pickup-window fee is stored (it is a snapshot, not a derived value); delivery legs store 0.00 (Q39).

**Explicitly out of scope (say so in the presentation "Future Improvements")**
Payment gateway, real-time courier tracking or route planning, mobile app, SMS/email notifications, farm verification/approval workflow, returns/refund workflow, product reviews, promos/vouchers, multi-currency, image uploads to a CDN (public URL or `/public` files), analytics beyond F10 reports, public deployment or CI.

**Cut list to name out loud if time runs short:** slot capacity limits, F10 charts (tables + totals satisfy "reports"), password reset flow, abandoned-cart cleanup. Do **not** cut anything in the rubric table — that is where the points are.

## 3. Remaining assumptions

1. Deadline / defense date is unknown by instruction. All durations below are relative; the order of work does not change without a date.
2. Peer-feedback evidence starts from a dated log created now (Q14); earlier checkpoint records, if any, get appended.
3. Demo runs on one laptop, local MySQL, seeded data — not a public deployment.
4. The proponent team of three owns every stream; no external contributors.

## 4. Data model (14 tables — `docs/ERD.md` is the physical model)

`docs/ERD.md` is the single source of truth for the schema: Mermaid ERD, per-table columns/types/keys/constraints, cardinality, indexes, normalization notes and the invariant-to-enforcement map. `01_schema.sql` must match it exactly; nothing is defined here first.

| Area | Tables |
|---|---|
| Identity and access | `users`, `farms`, `farm_members` |
| Catalog | `categories`, `products`, `pickup_slots` |
| Cart | `cart`, `cart_items` |
| Ordering | `orders`, `seller_orders`, `order_items`, `payments` |
| Evidence | `order_status_history`, `audit_log` |

Constraint list, normalization narrative (1NF → 3NF with schema-specific examples) and the invariant-to-enforcement map live in `docs/ERD.md` §5–§6 — present those, do not restate them here.

## 5. Architecture

- Next.js (App Router) frontend + Route Handlers as the API. Server Components read through the DB layer.
- MySQL 8. `mysql2` connection pool with bound parameters only.
- **Schema lives as numbered plain-SQL files** (the plan's original `01…08` split, superseded by the numbering in §11.8–§11.9): `db/01_schema.sql`, `07_grants.sql`, `08_seed.sql`, `09_routines.sql`, `10_triggers.sql`, `11_views.sql`. The grader must see `CREATE TABLE`, `CREATE VIEW`, `CREATE PROCEDURE`, `CREATE TRIGGER`, `GRANT`.
- **TypeORM is dropped** (Q15). It was named in the proposal's resource list, so this is a deviation and must be stated in the deck: an ORM's generated DDL hides exactly the artifacts 85% of the rubric asks for. See §11.
- One `db:setup` npm script runs the SQL files in order against a fresh database. This is also the defense-day reset.
- **Writes go through procedures, not table DML.** The app principal gets `SELECT` on `orders`, `seller_orders`, `order_items`, `payments`, `order_status_history` and `audit_log`, and may only mutate them via `EXECUTE` on the procedures (Q25). A partial order or a forged status row is then not expressible at the application layer — it is a grant, not a coding habit.
- Reads use the app principal; reports use a `SELECT`-only principal over views; the schema/seed/benchmarks use a third, privileged principal that is also the `DEFINER` of every view, procedure and trigger. `bcryptjs` (pure JS) over native `bcrypt`, to avoid a node-gyp toolchain on the demo laptop.



## 6. Milestones

Order is dependency-driven and rubric-weighted. Durations are estimates for 3 people; re-plan once the defense date is known.

**M1 — ERD + schema + seed** (blocker for everything; ~1 day)
Draw the ERD first, then `01_schema.sql` to match it exactly. Seed: 10 farms with 40 products each (~400 products, so the catalog index is measurable), ~5k customers, ~20k orders, ~30k legs, ~60k order_items, 30 days of slots per farm (both types, so `slot_id NOT NULL` never blocks a sale), varied dates/statuses.
Done when: `db:setup` on an empty DB succeeds; ERD has every table, PK, FK and cardinality; a row count query shows the seed volume.

**Status: implemented 2026-11-15 — PASSED.** `npm run db:setup` on an empty DB: 14 tables, 266,264 rows (users 5,011 · farms 10 · categories 6 · products 400 · pickup_slots 4,220 · orders 20,000 · seller_orders 30,000 · order_items 60,000 · payments 30,000 · order_status_history 116,595), identical across repeated runs. Constraint probes verified per `ERD.md` §6; `audit_log` intentionally empty until the M5 trigger.

**M2 — Auth, roles, grants** (~1–2 days) — rubric Security 25%
- Register/login with `bcrypt` (cost 10), signed httpOnly session cookie (`jose`), `requireRole()` on every protected handler. Farmer registration creates user + farm + membership in one transaction; `admin` is seed-only.
- MySQL users: (Q25) `agrifresh_app` (operational: `SELECT` on every table + `EXECUTE`; `INSERT` only on `users`/`farms`/`farm_members`, `INSERT`+`UPDATE` only on `products`/`pickup_slots`, full write on `cart`/`cart_items`; **no** write grant on `orders`, `seller_orders`, `order_items`, `payments`, `order_status_history` or `audit_log`), `agrifresh_admin` (privileged: full DDL/DML for setup, seed and benchmarks, and `DEFINER` of every view, procedure and trigger), `agrifresh_ro` (`USAGE` only until the views exist in M6, then `SELECT` on the five reporting views). `07_grants.sql` holds the `GRANT`s. Q25's "deliberate `REVOKE`" is not expressible in MySQL — a table-level `REVOKE` over a schema-level grant fails with error 1147 — so the exclusion is achieved by never granting it, which `SHOW GRANTS` states exactly instead of hiding behind an exception (see §11.7).
- Farm scoping is app-level (`WHERE farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)`) because MySQL grants are table-level only. Say this out loud at the defense: two layers, not one.
- All queries parameterised; one documented injection test (send `' OR 1=1 --` in login and in the catalog search box or category filter, capture "rejected" evidence). The search box (Q37) is the natural text input for it; the category filter is numeric, so a payload there is ignored rather than reaching SQL as text (plan §2).
Done when: a customer account performing an admin action is refused at both app and DB layer; the injection test is captured as a screenshot/log.

**Status: implemented 2026-11-15 - PASSED.** `npm run auth:check` passes 16/16 against the dev server (14 at the time, plus the S12 screen checks added with Q38): injection in the email field is rejected (401), unknown email and wrong password return an identical body, anonymous `/api/auth/session` is 401, a customer signs in and reads their role, the customer is refused at F2 (403 `FORBIDDEN`), the farmer gets field errors (400) rather than a refusal, A5 returns the farmer's farms as `{ id, name }` pairs, another farm's id returns 404 with nothing written, and logout returns 204 with the cookie cleared. Write paths: A1 201 + session, A2 201 + session (user + farm + membership), F2 201 created by that farmer for their own farm, duplicate email 409; every probe row was then deleted and `db:counts` returned to the 266,264 baseline. DB layer: `npm run grant:check` re-runs it on demand — as `agrifresh_app`, 7 refusals with error 1142 (`INSERT` on `orders`, `UPDATE` on `seller_orders`, `DELETE` on `order_items`, `INSERT` on `order_status_history` and `audit_log`, `DELETE` on `payments`, `DROP TABLE`) and 2 allowed writes (`UPDATE` on `pickup_slots`, `INSERT` on `cart`), all inside one transaction that is rolled back so the counts do not move; `agrifresh_ro` is denied `SELECT` on `orders`. Two verified MySQL behaviours shape the script: a denied DDL statement still triggers the implicit commit that precedes it, so it runs after the rollback, and `REVOKE ALL` fails on a user holding nothing. `REVOKE` is demonstrated live for the rubric: `REVOKE SELECT ON agrifresh.* FROM agrifresh_app` makes the same read fail with `1142`, and re-granting restores it. `07_grants.sql` drops and recreates the three users on every run, because a schema-level grant survives `DROP DATABASE`. `db:setup` still runs as root because bootstrap needs `CREATE USER`/`GRANT`; the app never connects as root. Deviations: plain JavaScript rather than the CV-09 default, and per-table grants rather than a table-level `REVOKE` (§11.7).

**M3 — Catalog, cart, checkout (F2, F3, F4)** (~2–3 days)
Catalog with category filter and server-side pagination at 24 per page (D-7); DB cart with qty limits; checkout validates fulfilment, address and (pickup only) window ids at the handler, then calls `sp_place_order` — re-pricing, farm grouping and stock checks happen inside the procedure (Q20, Q39).
Done when: a mixed-farm cart produces one order with the right number of legs and totals reconcile to the cent.

**Status: implemented 2026-11-16 — PASSED; re-run after Q39.** `npm run checkout:check` passes 38/38 against the dev server using a throwaway customer. C1 returns 24 of 380 active products with `available` derived from stock; K2 keeps one line per product, increases an existing line and K3 sets it, totals computed from live prices in the same query that returns the lines; S1 returns the future pickup windows of each farm; O1 produces a delivery order with two legs (`ORD-020001`) that carries no window and no fee, total ₱82.50 = the items, both legs `pending`, both payments `unpaid`; the cart is then empty and stock moved 42 → 40. A second order in the same probe is a pickup order with two lines from one farm in one leg — the case where the guarded stock decrement has more than one row to change — and it carries that window's fee. Every refusal wrote nothing: `EMPTY_CART` (409), `DELIVERY_ADDRESS_REQUIRED` (400), `SLOT_INVALID` (409, another farm's pickup window), `SLOT_TYPE_MISMATCH` (409, a delivery window on a pickup order), a pickup order with no window (400 at the handler, before the procedure) and `INSUFFICIENT_STOCK` (409, last unit sold between the add and the order) all left the order count at 1 and stock unchanged on the refused path. A non-numeric cart id returns `404 NOT_FOUND` on K3 and a no-op on K4, not a 500. Cleanup runs as root and asserts both row counts and every touched product's stock; `db:counts` returned to 266,264 after two back-to-back runs. The catalog page is server-rendered at 24 per page; `?categoryId=' OR 1=1 --` is not a number, so it is ignored and the normal 380-product page is returned — the filter never reaches SQL as text. `sp_place_order` lives in `db/09_routines.sql`, after `07_grants.sql`, because its `DEFINER` must already exist (§11.8); M4 keeps the two-session concurrency/isolation evidence and adds `sp_advance_leg`. C2 is not built: Q30 removed the product-detail page, so the route would have no caller. Not covered here: the staff slot/product screens, order history/detail (`O2`/`O3`) and the S6/S7 pages belong to M4–M6; the catalogue uses the DESIGN placeholder rather than images because no `public/` assets exist yet.

**M4 — Order transaction + concurrency** (~1–2 days) — rubric Transactions 15%
- `sp_place_order(customer_id, fulfillment, address, slots JSON, OUT order_id)` — **built in M3** (`db/09_routines.sql`), because M3's checkout cannot be demonstrated without it: `START TRANSACTION`, lock the cart row and its lines (`FOR UPDATE`), group lines by farm into one leg per farm, validate that each pickup window belongs to that farm with a matching type and is active and future (a delivery order sends no windows and takes the address-only branch, Q39), insert `orders` + N `seller_orders`, decrement stock with the stock test inside the `UPDATE` (so the test and the write cannot be separated), then insert the items with the price snapshot, remove the ordered lines, snapshot the pickup fee, `COMMIT`; `EXIT HANDLER` → `ROLLBACK`.
  The cart and its prices are read **inside** the procedure, never passed from the client (Q20), so no quantity or price crosses the trust boundary. M4 captures the two sessions on the last unit — one leg, one `INSUFFICIENT_STOCK` — and finishes the transition procedure below.
- `sp_advance_leg(leg_id, to_status, actor_id, actor_role)` owns the transition graph, returns stock on `rejected`/`cancelled`, and sets payment state. A customer cancellation is a transition, not a separate procedure.

- Documented isolation level: InnoDB default `REPEATABLE READ`. Justify it (consistent reads for reporting; the stock test inside the decrementing `UPDATE` stops the oversell race) and demonstrate: (a) dirty read prevented, (b) non-repeatable read avoided under REPEATABLE READ but visible under `READ COMMITTED`, (c) oversell attempt by two sessions on the last unit → the second gets `INSUFFICIENT_STOCK` and writes nothing.
Done when: two concurrent sessions on stock=1 produce exactly one leg; the refusal path is captured with the stock count and row counts unchanged.

**Status: implemented 2026-11-16 — PASSED.** `sp_advance_leg` is in `db/09_routines.sql` and the probe calls it as `agrifresh_app`, so the path under test is the operational principal and its schema-wide `EXECUTE` grant, not `root`. `npm run tx:check` passes 34/34, needs no dev server, and is re-runnable: seeded stock 42/71 → 42/71 and row counts back to 266,264 after two back-to-back runs. The walk `pending → confirmed → preparing → ready → delivered` succeeds and `delivered` is terminal; delivery sets the payment to `paid` with a `paid_at` timestamp (Q24, Q33). Reject is allowed from `pending` and from `confirmed` (Q32), a customer cancels from `pending`, and each of those returns the leg's quantities — three legs of 3 units, one of them also carrying 2 of a second product, each return observed on the product. Refusals: `pending → delivered`, `pending → preparing`, a customer confirming, a farmer cancelling, a `ready` leg being rejected, and any move out of a terminal status all raise `ILLEGAL_TRANSITION`; another farm's farmer, a non-owning customer, a call with no actor id and a leg that does not exist all raise `NOT_FOUND`, so an out-of-scope read never confirms the leg exists; an admin acts on any farm's leg. The first run of the probe found a real defect — the edge list ignored the role, so a customer could confirm — and the graph and the role now travel together; that probe is the one that failed before the fix. Concurrency: two customers checkout the last unit at the same moment — one `ok`, one `INSUFFICIENT_STOCK`, `seller_orders` 30005 → 30006, stock exactly 0 and never negative, and the losing cart keeps its line. Isolation: an uncommitted decrement is invisible (no dirty read); `REPEATABLE READ` keeps its snapshot while another session commits a +1; under `READ COMMITTED` the same session sees the +1. The cart row and its lines are now locked together (`SELECT COUNT(*) … FOR UPDATE`), so a second tab cannot change the cart under the transaction: the probe holds an edit on a line, the checkout waits and times out rather than writing from a cart that is moving, and the same call goes through once the edit is released. That change exposed a second defect, which the probe caught: with the lines locked, two checkouts of the same product each held a shared lock from the update's read phase and waited for the other's write, so InnoDB killed one as a deadlock — a 500 instead of the documented 409. The procedure now locks the product rows before the guarded decrement, and ten consecutive runs of the race passed. The `order_status_history`/`audit_log` rows are **not** written yet — the trigger is M5 and the procedure deliberately leaves the history to it (Q26, Q31) — and L1–L3, the farmer queue and the customer order pages are M5 as well; M5 closes both gaps, below.

**M5 — Leg management + history + audit** (F5, F9) (~2 days)
Farmer queue scoped to their farms (admin sees all), confirm/reject, transitions Pending→Confirmed→Preparing→Ready→Delivered plus Rejected/Cancelled, customer cancel while Pending, stock returned on Rejected/Cancelled, every change logged to `order_status_history`.
Triggers: `trg_items_farm_match` (item's product farm must equal the leg's farm → `SIGNAL`), `trg_order_status_audit` (writes `audit_log`).
Done when: illegal transitions are refused; a cross-farm item insert is rejected; audit rows appear without the app writing them.

**Status: implemented 2026-11-17 — PASSED.** `db/10_triggers.sql` holds both triggers and runs after `08_seed.sql` (their definer is created in `07`), so `db:setup` now runs `01..10`. Because the seed runs first, it never passes through either trigger, so nothing it writes proves them — the probe checks both guards instead. `trg_items_farm_match` (`BEFORE INSERT` on `order_items`) signals `ITEM_FARM_MISMATCH` when the product's farm is not the leg's farm. `trg_order_status_audit` (`AFTER UPDATE` on `seller_orders`) writes one `order_status_history` row and one `audit_log` row when — and only when — the status changes; MySQL has no `WHEN` clause, so the test is the first statement of the body, and it has to be there: the seed rewrites every leg's `updated_at` (`08_seed.sql`), and an app update that only changes a non-status column must not look like a transition either. Setup is unchanged by the triggers — still 266,264 rows, `audit_log` 0, history 116,595, which the seed writes itself. The app principal holds `SELECT` only on those two tables (Q25), so the rows exist without the app writing them (FR-37); the actor comes from `@app_actor_id`, which `sp_advance_leg` sets, so an app transition is attributable and a raw SQL change is recorded with a NULL actor and reads as "Direct SQL / outside the app" (FR-72).

`npm run legs:check` passes 38/38 against the dev server with two throwaway customers and a throwaway order of two legs. Scope: a farmer sees only their own farms' legs (6,001 at probe time — seed farmer 1 belongs to farms 1 and 2), another farm's farmer sees none of them, the admin sees both probe legs, `?status=` filters, and a farm outside the caller's scope is 404, not an empty list. L2 returns the leg with its items and an unpaid payment and no history before the first transition, is 404 for a non-member farmer, readable by the owning customer, and 404 for another customer. L3 refusals: a customer confirming, a farmer cancelling, an unknown status (400) and a farmer from another farm (404 — the farm check runs before the graph, so an out-of-scope read never learns the leg exists). The walk `pending→confirmed→preparing→ready→delivered` succeeds, a `ready` leg cannot be rejected, and `delivered` collects COD (`paid`, four history rows). Trigger evidence: the first transition writes exactly one history row (`pending→confirmed`, `changed_by` = the farmer's `full_name`) and one `audit_log` row (`LEG_STATUS_CHANGED`, `actor_id` = the farmer, `detail` = `{from,to,actor_role}`); the customer's cancel returns the leg's unit to stock and its audit row names the customer. A hand-written cross-farm `order_items` insert is refused with `ITEM_FARM_MISMATCH`. Guard evidence, which setup cannot give because the seed runs before the triggers exist: a fee nudge on the delivered leg writes no history and no audit row, and a raw `UPDATE` of its status writes both with a NULL actor — which the customer's order page renders as "Direct SQL / outside the app" (FR-72). O2 lists the order with its two legs and gives another customer nothing; O3 totals items + both fees and hides another customer's order with 404. Screens, server-rendered from the same queries: S6 `/orders`, S7 `/orders/[id]` (cancel offered only on a `pending` leg, otherwise the reason), S8 `/staff/legs` (status tabs, oldest first, farm column only for the admin), S9 `/staff/legs/[id]` (the one legal step per status, and `delivered` names the money it collects). The probe asserts the rendered pages, not only the JSON. Cleanup restores the touched stock and the row counts; the probe's `audit_log` rows are deliberately left (documented `shortcut:` in `scripts/fixtures.mjs`), and deleting the throwaway users nulls their actor, so each run leaves a few more NULL-actor rows — a growing ledger, not drift in what the app writes.

Not built: the S15 audit screen (the rows exist; no admin screen reads them yet) and the queue shows the oldest 100 of a status because L1 has no paging. Reports, views and functions are M6.

**M6 — Reports, views, subqueries, functions** (F10) (~2 days) — rubric Advanced SQL 15%
- Views: `v_leg_summary` (leg total = Σ line_total + fee), `v_order_summary` (rolls legs up for the customer), `v_product_stock_alert`, `v_sales_by_day`, `v_product_popularity` (per-product quantities for FR-66 — the reporting principal sees views only, Q25).
- Function: `fn_leg_total(seller_order_id)` and `fn_farm_revenue(farm_id, from, to)`; used by the reports.
- Subqueries: customers inactive 30+ days; products never ordered; best seller per farm.
- Ships the `EXPLAIN` benchmarks M7 needs (M6 recorded page timings; the benchmarks are generated in M7 by `npm run indexes:check`).
Done when: each of the five advanced-SQL features has at least one live screen or report using it, and each is demonstrable in under 30 seconds.

**Status: implemented 2026-11-17 — PASSED.** `db/11_views.sql` holds the five views, the two functions and the reporting principal's grants. It runs after `07` because a view cannot name a `DEFINER` that does not exist yet, and after the seed so every read starts on demo data; `scripts/db-setup.mjs` therefore runs `01..11` and its filter is `^(0[1-9]|1[0-9])_.*\.sql$` (before M6, a file numbered 11 was silently skipped and setup still reported success). Each view is `DEFINER='agrifresh_admin'@'localhost'`: `agrifresh_ro` reads the roll-up and holds no `SELECT` on any base table, which the probe proves by trying.

The views: `v_leg_summary` (one row per leg; total = items + fee), `v_order_summary` (order count/total and a `status` that is the single leg status or `mixed`, FR-63), `v_product_stock_alert` (active products under 10 units), `v_sales_by_day` (legs and revenue per day and farm on the Q23 basis, built on `v_leg_summary` so the total has one definition), `v_product_popularity` (quantity per product per day per farm, so R3 can ask for a range; the reporting principal cannot reach `order_items` itself). The functions: `fn_leg_total` replaces the inline sum in L2, so S7/S9 and the reports share one expression; `fn_farm_revenue` is the per-farm column of R1 and computes the same basis.

`npm run reports:check` passes 37/37 and is read-only, so it leaves no fixtures. Principal: the probe reads all five views and both functions as `agrifresh_ro`, and is refused `seller_orders`, `order_items` and `users` with `ER_TABLEACCESS_DENIED_ERROR` (1142). Definers: all five views report `agrifresh_admin@localhost` in `information_schema.views`. Functions: `fn_leg_total(1)` = `v_leg_summary.total` = 504.00, and `fn_farm_revenue(1, 180 days)` = the view's farm sum = 699,660.50. R1 (admin, seeded window): revenue 15,448,141.75 equals a hand `SUM` over `v_leg_summary`, over 29,372 legs; adding the rejected and cancelled legs gives 15,779,437.75, so the exclusion is measured, not asserted; the basis string is in the response; the order count (20,000) comes from `v_order_summary`; every per-farm revenue equals `fn_farm_revenue` for that farm on the same window, all ten of them. `orders` is `{ count }` only: an "average order value" was dropped because it mixed bases (all orders) with a revenue figure that excludes rejected legs, so the two numbers on screen disagreed by 16.56 per order. R1 (farmer01, farms 1 and 2): 2,265,819.75 equals a hand sum restricted to those farms, and `orders` is `null` — an order-level total would include another farm's money (FR-68). R2: the newest 100 legs in the range, every amount equals `fn_leg_total`, and a farmer gets exactly their in-range leg count (capped at 100). R3: ranked by quantity, top 815 = the hand `MAX` of per-product quantities. An inverted range is `400 VALIDATION_ERROR`, an impossible date (`2026-02-31`) is the same 400 rather than the 500 it produced before the guard, a customer gets 403, and no range defaults to the seeded window (2026-05-21..2026-11-17 at probe time). S13 renders for both staff roles; the admin sees the three subquery panels (`NOT EXISTS` for customers with no order in 30 days, `NOT EXISTS` for products never ordered, and a correlated `NOT EXISTS` for the best seller per farm), a farmer does not; the rendered pages are asserted, not only the JSON, and the basis label appears on screen.

Speed before M7 (page timings; the EXPLAIN baseline is captured in M7 below, by turning the indexes off): S13 is about 5.3 s for an admin and 3.7 s for a farmer with the seed loaded; the heaviest single cost is the `v_leg_summary` aggregation at about 1.4 s, then `v_order_summary` 1.8 s and `v_product_popularity` 2.3 s. The best-seller query was rewritten from a per-candidate correlated `GROUP BY` (7.8 s) to two derived aggregates (0.9 s) because that was an algorithmic cost, not an index one; the rest belongs in M7's before/after table.

Not built: S14 is out of v1 (Q35); S10/S11 were restored after the freeze (Q36, below) and S12 ships create-only (Q38, below). S15 remains the one declared gap, and R2 shows the newest 100 legs because the range report has no paging.

**M7 — Indexing + before/after measurement** (~1 day) — rubric Indexing 10%
Candidate indexes: `seller_orders(farm_id, status, created_at)`, `orders(customer_id, created_at)`, `order_items(product_id)`, `order_status_history(seller_order_id, changed_at)`, `audit_log(created_at)`, `farm_members(user_id)`, `pickup_slots(farm_id, is_active, slot_date)`, `products(is_active, farm_id)`, `products(category_id)` (Q28, structural). No separate `seller_orders(order_id)` index — `UQ(order_id, farm_id)` already serves that prefix.

**Status: implemented 2026-11-17 — PASSED.** All nine indexes already existed: Q28 made them structural, so `01_schema.sql` created them with the tables and there was nothing to add. What was missing was the measurement — M6 shipped page timings only — and the only honest "before" for an existing index is the same queries without it. `npm run indexes:check` sets each index `INVISIBLE`, runs `ANALYZE TABLE`, records `EXPLAIN ANALYZE` and a warm best-of-two timing for 17 queries (16 the app runs, plus the audit range for the unbuilt S15), then sets them `VISIBLE` and repeats. Invisible, not dropped: MySQL refuses to drop an index a foreign key depends on (`ER_DROP_INDEX_FK`), while an invisible index is still maintained and still satisfies the FK — only the optimizer stops using it. The script asserts that every index it flipped is visible again at the end, that no index is used while it is invisible (so the "before" column is measured, not assumed), and restores them in a `finally` on error; only a hard kill (Ctrl-C, no JS unwind) leaves them invisible until the next run. The table below is that script's output, not typed by hand — including the plan column, which prints the access-path lines rather than the root `Limit`.

Row counts at probe time: orders 20,000; seller_orders 30,000; order_items 60,000; order_status_history 116,595; pickup_slots 4,220; products 400; farm_members 11; audit_log 60.

| Query (screen) | Before | After | Plan before → after |
|---|---|---|---|
| dormant-customers panel (S13) | 36,154 ms | 76 ms | two `orders` table scans (one per customer) → two covering `idx_orders_customer_date` lookups |
| leg history (S9) | 82 ms | 1 ms | `order_status_history` scan of 116,595 rows → `idx_history_leg_date` lookup |
| orders for one customer (O2) | 16 ms | 1 ms | `orders` table scan → `idx_orders_customer_date` lookup, reverse |
| queue, farm + status (L1) | 30 ms | 2 ms | `seller_orders` scan of 30,000 → `idx_legs_farm_status_date` lookup with index condition |
| never-ordered panel (S13) | 52 ms | 23 ms | covering scan of the `order_items` PK (60,000) → `idx_items_product` lookup |
| queue, farmer01 (L1) | 232 ms | 230 ms | `seller_orders` scan → `idx_legs_farm_status_date`; the grouped aggregate still reads all 6,000 legs |
| queue, admin unfiltered (L1) | 1,109 ms | 1,210 ms | `orders`→legs scan → `users`→`orders`(`idx_orders_customer_date`)→legs: a different join order, same cost |
| orders, admin newest 50 (O2) | 19 ms | 19 ms | scan → scan (no `created_at` index, and none needed) |
| catalog page 1 / by farm / by category (C1) | 3 / 1 / 3 ms | 3 / 1 / 2 ms | `fk_products_farm` lookup → `idx_products_active_farm` lookup, in the category query too |
| future slots (checkout) | 2 ms | 2 ms | `uq_slots_window` (farm prefix) → `idx_slots_farm_active_date` |
| low-stock panel (S13) | 2 ms | 2 ms | `products` scan, both |
| R2 leg list (S13) | 1,037 ms | 1,053 ms | unchanged: scan of `v_leg_summary`, 30,000 legs |
| R3 popular (S13) | 1,976 ms | 2,181 ms | unchanged: scan of `v_product_popularity`, 37,224 rows |
| best-seller-per-farm panel (S13) | 593 ms | 595 ms | unchanged derived aggregates |
| audit range (S15, not built) | 2 ms | 1 ms | `audit_log` scan, both (60 rows) |

The wins are lookup paths. The dormant-customers panel was the extreme case: the correlated `MAX(o.created_at)` per customer and the 30-day `NOT EXISTS` were each a full scan of `orders` for every one of 5,000 customers, so the panel cost 36 s; with `idx_orders_customer_date` both become covering lookups and it costs 76 ms. The same index takes a customer's own order list from 16 ms to 1 ms and the leg history from 82 ms to 1 ms.

The reports do not improve, and that is the finding rather than a failed measurement: R2 is 1,037 → 1,053 ms and R3 1,976 → 2,181 ms because their cost is aggregating 30,000 legs and 60,000 order lines through the views (the derived-table rewrites from M6), not fetching rows. R3 also flapped: an earlier run of the same script had it at 2,556 ms with a `users`-first join order, and this run's plans are identical to the unindexed ones — the optimizer's choice is unstable at this size, which is another reason not to tune against a single number. No index is added or removed for it.

The unfiltered admin queue is unchanged (1,109 → 1,210 ms) for the same structural reason: `GROUP BY` over every leg and the sort have to be computed before `LIMIT 100` can apply, so there is nothing for an index to skip. The farmer's queue is also unchanged in time (232 → 230 ms) although its plan improves from a full scan of `seller_orders` to a `ref` lookup — the aggregate dominates the access path, which is exactly why a plan change is not a speed claim.

Two more numbers that decided against work: the admin order list (`ORDER BY created_at DESC LIMIT 50`) scans 20,000 rows in 19 ms, so `orders(created_at)` was not added — the measurement removed a candidate index rather than justifying one; and `products` at 400 rows is 1–3 ms in every shape, where the category listing picks `idx_products_active_farm` anyway, so `idx_products_category` stays on Q28's authority, not on a measured delta. `farm_members` (11 rows) goes from a primary-index scan to `ref(idx_members_user)`; `pickup_slots` (4,220 rows) was already an index lookup through `uq_slots_window`, whose first column is `farm_id`, so the composite buys the `is_active`/`slot_date` shape and not a timing; `audit_log` (60 rows) scans either way and is kept for S15.

Done when: the before/after table is filled with real numbers from the seeded dataset (not guesses) — done; re-run with `npm run indexes:check`.

**M8 — Presentation assets** (~1–2 days) — rubric Presentation 15%
Slides following the outline's ten sections; ERD image; `CREATE TABLE`/`GRANT`/procedure/trigger excerpts; EXPLAIN screenshots; 5-minute demo script (login → mixed-farm checkout transaction → farmer confirms one leg → report → injection attempt); peer-feedback log with "feedback → change → effect" rows; recorded video backup of the transaction/concurrency demo (live two-session demos fail under pressure).

**Status: content authored 2026-11-18 — capture pending, not PASSED.** The three artefacts that can be written from the repository exist: `PRESENTATION.md` (ten sections in the outline's order, each slide quoting a real number or SQL line and naming its source document), `DEMO.md` (run sheet timed to 4:40, reset SQL, the leg-id fallback, failure/fallback table, screenshot and video shot lists) and `FEEDBACK-LOG.md` (the table plus the rule that no row is invented). What remains cannot be fabricated and is a Lead action: building the slides, rendering the ERD PNG, capturing the `EXPLAIN`/`SHOW GRANTS`/injection screenshots, recording the video, and entering the feedback rows from the checkpoints. M8 is not PASSED until those exist; the deck can be presented from the two documents, but the rubric's "evidence feedback was received" needs the log's rows.

**Post-freeze — F6 product management (P1, P2, S10, S11)** (2026-11-18, Lead order; Q36)
Restores the feature Q35 had left out: a farmer (or an admin) creates, edits and retires products. No schema or grant change — `products` already held every column and `agrifresh_app` already held `INSERT`/`UPDATE` — and no procedure, because a product is one row. `POST /api/products`, `PATCH /api/products/{id}`, `/staff/products` and the shared `/staff/products/[id]` form; price remains a decimal string (Q12), retirement is `isActive: false`, and there is no `DELETE`.

**Status: implemented 2026-11-18 — PASSED.** `npm run products:check` passes 27/27 against the dev server: create, edit and retire through the routes; another farm's id and a non-member get 404; 401/403 by role; five validation refusals with the field map; the empty patch; the absent `DELETE` (405); retirement disappearing from C1 and from a new cart add, while a line added before the retirement is refused at checkout as `PRODUCT_UNAVAILABLE` (409); and FR-47's snapshot — a later price edit leaves `order_items.unit_price_at_sale` and `line_total` unchanged. Probe products are hard-deleted (a probe, not the app) and the touched seed price restored, so row counts return to the run's baseline. `checkout:check` 33/33, `legs:check` 39/39, `reports:check` 37/37, `grant:check` 9/9 and `build` still pass. Not covered: browser acceptance by a human (headless browsers produce no output here); `db:setup` remains the reset before capture.

**Post-freeze — window publishing (F2, S12)** (2026-11-18, Lead order; Q38)
S12 is narrowed in rather than restored whole: `/staff/slots` lists a staff user's upcoming active windows and publishes a new one through the F2 route M5 already shipped. `lib/slots.js` holds the one scoped query (a farmer's own farms, every farm for an admin); `app/slot-form.jsx` sends the F2 body and shows the route's own field messages. No schema, grant or procedure change. Create-only: editing, deactivating and deleting a window need F3, which Q35 dropped and nothing has reopened, so the seed still supplies everything the app cannot change.

**Status: implemented 2026-11-18 — PASSED.** `npm run auth:check` passes 16/16 and now also asserts the screen: farmer01's page renders with both of their farm names, and a customer asking for `/staff/slots` gets `307 /orders`. Checked by hand against the running app: farmer01's list holds 252 upcoming windows across farms 1 and 2 and no other farm's name. Not covered: the F2 success path is still not exercised by a probe — `auth:check` only proves the refusals (403, 400, 404) — and browser acceptance by a human is unverified here.

**Post-freeze — delivery books no window (Q39)** (2026-11-18, Lead order)
Delivery goes straight to the buyer's address, Shopee-style: the checkout asks for the address and nothing else, and each farm's leg carries `slot_id NULL` and `fee 0.00`. Pickup keeps the per-farm window, its fee and the `SLOT_INVALID` / `SLOT_TYPE_MISMATCH` rules, so F7's scheduling evidence now points at pickup. Schema: `seller_orders.slot_id` is `NULL`-able; the FK and `ck_legs_fee` stay. `sp_place_order` validates windows only when `p_fulfillment = 'pickup'`; the seed is unchanged (historic legs keep their delivery window and fee, which is what the M6/M7 report numbers rest on) and the forward delivery rows stay as dead history. F2 publishes pickup only; the checkout and leg screens say "delivery to the address" instead of a window.

**Status: implemented 2026-11-18 — PASSED.** Re-ran everything against a fresh `db:setup` (266,264 rows): `checkout:check` 38/38 (delivery order with two legs, total = items, no fee; the slot refusals moved to pickup; every refusal still writes nothing), `tx:check`, `legs:check`, `products:check` 27/27, `reports:check` 37/37, `indexes:check` and `auth:check` 16/16 all pass, `build` compiles. Not covered: browser acceptance by a human, and a delivery order probe that asserts `seller_orders.slot_id IS NULL` by SQL — the API checks the fee and the total instead.

## 7. Verification map

| Rubric | Evidence to produce |
|---|---|
| DB Design 20% | ERD file, `01_schema.sql`, normalization notes per form, constraint list |
| Security 25% | `07_grants.sql`, role matrix (3 app roles → 3 DB principals), injection test capture, bcrypt hash sample, audit_log rows, farm-scoping demo |
| Advanced SQL 15% | one screen/report per feature + the SQL text for each |
| Transactions 15% | commit/rollback capture, concurrency capture (two sessions), isolation-level justification paragraph |
| Indexing 10% | `EXPLAIN ANALYZE` before/after table with timings — plan §6 M7; generated by `npm run indexes:check` |
| Presentation 15% | deck content (`PRESENTATION.md`), run sheet (`DEMO.md`), dated feedback log (`FEEDBACK-LOG.md`, rows pending) |

**PASSED** = the evidence exists and was run. M1–M7 are verified; M8's content is authored (`PRESENTATION.md`, `DEMO.md`, `FEEDBACK-LOG.md`), while its slides, screenshots, video and feedback rows are Lead actions and not yet captured.

## 8. Risks

1. **No defense date given** (by instruction). Effort estimates stay relative.
2. **Schema/app drift.** Hand-edits outside `db/*.sql` would break the "schema matches ERD" claim. Mitigated by SQL-file ownership and a single `db:setup` path.
3. **Concurrency demo dies on stage.** Mitigate with the recorded backup.
4. **Scope creep toward a pretty storefront** — costs points that live in the DB.
5. **Per-leg multiplicity.** Mixed orders mean N statuses, N payments and N pickup windows per checkout: more code than a single-order design. Watch the demo run time.
6. **TypeORM removal is a deviation** from the proposal's resource list — needs a stated justification at Q&A, ideally cleared with the instructor first.
7. **Open farmer self-registration** lets any visitor list products. Acceptable for a demo; say so, and keep `farms.is_active` as the kill switch.
8. **Real customer data.** Demo uses synthetic seed data only; `.env` and dump files stay out of the repo. (If real personal data is ever collected, PH Data Privacy Act — RA 10173 — obligations apply; a class project should avoid it entirely.)

## 9. Open decisions

1. Defense/presentation date and checkpoint schedule (currently not supplied by instruction).
2. Workstream ownership (proposed split in §10 Q19) — pending team confirmation, no design impact.
3. Application-flow open question **OQ-4** (`users.phone` nullability) — details in `APP-FLOWS.md` §14. Does not block M1. OQ-1 is resolved by Q32 and OQ-3 by Q33.

## 10. Lead decisions (Q1-Q39)

| Q | Decision |
|---|---|
| Q1 | `farms` + `farm_members`; farmer scoping via membership, not `farmer_id` on products |
| Q2 | Mixed carts allowed; one order → N `seller_orders` legs |
| Q2b | Payment and slot attach to the leg |
| Q3 | Open farmer self-registration (user + farm + membership in one transaction); `admin` seed-only |
| Q4 | Slots belong to a farm |
| Q5 | Fee per slot, snapshotted onto the leg. **Amended by Q39**: pickup windows keep their fee; a delivery leg stores 0.00 |
| Q6 | Cart stored in the database; add-to-cart requires login |
| Q7 | Farmer reports scoped to their farms; admin sees all |
| Q8 | Seven statuses; `ready` relabelled by fulfillment type |
| Q9 | Stock decremented at checkout; returned on reject/cancel |
| Q10 | Soft delete products via `is_active` |
| Q11 | Customer may cancel own leg while `pending` |
| Q12 | PHP; `DECIMAL(10,2)` everywhere |
| Q13 | Free-text `unit` on products |
| Q14 | Dated peer-feedback log starts now |
| Q15 | TypeORM dropped; mysql2 + hand-written SQL |
| Q16 | `categories` kept. Not in the proposal, but it is a lookup table: without it the category string would repeat on every product row. Presented as a design choice with a 3NF justification, not as a requirement |
| Q17 | The TypeORM deviation is accepted — the instructor does not require it in the build |
| Q18 | Totals are computed in views, not stored. No `subtotal`/`total` columns on `seller_orders` or `orders`; the only stored money values are `order_items.unit_price_at_sale` and `seller_orders.fee` (both snapshots, neither derivable) |
| Q19 | Workstream split (proposed, pending team confirmation): **A = database** (ERD, `db/*.sql`, procedures, triggers, indexes, benchmarks — critical path), **B = application** (Next.js, auth, catalog, cart, checkout, farmer/admin screens), **C = data + evidence** (seed, demo scripts, ERD diagrams, deck, feedback log, cold-start test) |
| Q20 | `sp_place_order` takes `slots JSON` (one `{farmId, slotId}` per farm), not a single `slot_id` — the plan's original signature could not satisfy FR-49 for a mixed cart. The parameter is pickup-only since Q39: a delivery call sends `[]`. The procedure also reads the cart and its prices from the DB instead of accepting them from the client |
| Q21 | `payments.amount` dropped. Payment records method, status and `paid_at` only; the amount is derived from the leg total. Keeps Q18's "two stored money values" true |
| Q22 | `seller_orders.fee` is `NOT NULL` and stores 0.00 on a delivery leg; `slot_id` is **NULL** on delivery since Q39 and stays `NOT NULL` in practice for pickup. A farm with no active future pickup window cannot sell pickup, so seed always rolls pickup windows 30 days forward |
| Q23 | Report revenue basis: legs not in (`rejected`, `cancelled`), dated on `seller_orders.created_at`, with the basis labelled on screen. A freshly placed order must appear in the demo report, and rejected legs must not inflate sales |
| Q24 | BR-24 promoted to a decision: a leg becomes `paid` on `delivered`, when COD is collected. **Amended by Q33**: payment has two states, `unpaid` and `paid`; there is no `refunded` |
| Q25 | Principal mapping adopted: app principal reads operational tables but may only write them via `EXECUTE` on procedures; a `SELECT`-only principal serves reports through views; a privileged principal owns setup/seed/benchmarks and is `DEFINER` of every view, procedure and trigger. "No partial order" becomes a grant, not a coding habit |
| Q26 | Remaining architect refinements adopted as a bundle: `line_total` VIRTUAL (not STORED), trigger writes `order_status_history` **and** `audit_log`, drop the redundant `seller_orders(order_id)` index (`UQ(order_id, farm_id)` covers the prefix), add `order_status_history(seller_order_id, changed_at)` and `pickup_slots(farm_id, is_active, slot_date)`, delivery-address `CHECK`, `bcryptjs` over native `bcrypt`, seed raised to ~400 products so the catalog index is measurable |
| Q27 | `pickup_slots` gains `UNIQUE (farm_id, slot_date, start_time, type)` — duplicate slot windows are impossible |
| Q28 | `products` gains `INDEX (category_id)` for the category filter and per-category reports. Structural index: no timing claim |
| Q29 | `farms.address` and `farms.phone` are `NOT NULL` — farmer registration must collect both |
| Q30 | Interface design approved as one bundle (D-1…D-8): auto-select each farm's earliest matching slot; no fulfilment pre-selected; palette approved with contrast to be verified in build; S15 audit screen included as a demonstration surface; advanced-SQL panels as tabs on the reports screen; order reference `ORD-000123` display-only (no column); catalog page size 24; **no** print stylesheet. Screens, routes and copy live in `docs/DESIGN.md`; `/staff/*` replaces the earlier `/farmer` + `/admin` split, and there is no product detail page and no dashboard |
| Q31 | `order_status_history` starts at the **first transition**: a newly placed `pending` leg has no history row, and no AFTER INSERT trigger is added. The interface renders the "Placed" entry from `seller_orders.created_at`. Keeps one trigger on one event (UPDATE) and leaves `from_status NOT NULL` honest |
| Q32 | Rejection is allowed from `confirmed` as well as `pending`; `preparing` and `ready` cannot be rejected — once packing has started the leg only moves forward. Cost: one edge in `APP-FLOWS.md` §8.1 and one branch in `sp_advance_leg`; no schema change |
| Q33 | Payments have two states, `unpaid` and `paid`. `refunded` is dropped: payment becomes `paid` only on `delivered`, while cancel and reject only happen earlier, so nothing was ever collected. Removes an unreachable branch and the false "payment is marked refunded" copy; closes OI-8 |
| Q34 | Views and functions live in `db/11_views.sql`, after `07_grants.sql`, because `CREATE ... DEFINER='agrifresh_admin'` fails with `ERROR 1449` unless the definer already exists. The file also holds the `agrifresh_ro` `SELECT` grants (MySQL refuses a grant naming an object that does not exist) and its `EXECUTE` grants on the two functions. `scripts/db-setup.mjs` runs `01..11`; `99_benchmarks.sql` stays outside setup |
| Q35 | S10–S12 and S14 are out of v1: no milestone owned them, and Q30 already ruled out staff CRUD screens. M6 ships S13 only. S15 stays the one declared gap until a milestone claims it |
| Q36 | Q35 is narrowed after the freeze: F6 is back in v1 as P1/P2 plus S10/S11 (Lead order, 2026-11-18). S12 (slots) and S14 (farms) stay out. No schema, grant or procedure change; the catalog, the cart and checkout behave as before except that a retired product is now reachable through the app, which the M1 `PRODUCT_UNAVAILABLE` guard already covered |
| Q37 | Catalog search is back in v1 (Lead order, 2026-11-18): one `q` box on S1 matching product name **or** farm name through C1. A filter over the existing query, not a new endpoint or screen; parameterised, wildcards escaped, capped at 100 characters. No schema or index change - `LIKE '%term%'` scans 400 products in 1-3 ms, and FULLTEXT is the named upgrade at scale. Farmer person names stay unsearchable; only farm names are matched |
| Q38 | S12 is narrowed in, not restored whole (Lead order, 2026-11-18): `/staff/slots` publishes a window and lists the upcoming ones, over the existing F2 route. Create-only - editing, deactivating and deleting a window need F3, which stays out (Q35), so the seed still supplies what the app cannot change. No schema, grant or procedure change; the page reuses the membership scope and the route's field validation. S14 (farms) stays out |
| Q39 | Delivery books no window (Lead order, 2026-11-18): a delivery order is the address and nothing else, like a marketplace. `seller_orders.slot_id` becomes NULL-able and a delivery leg stores `fee 0.00`; `sp_place_order` validates windows only for pickup, F2 publishes pickup only, and the checkout/leg screens drop the delivery schedule. Pickup keeps its per-farm window, fee snapshot and slot refusals, so FR-49/51/52 and F7's scheduling evidence still apply. The seed and seeded fees are unchanged (historic revenue and M6/M7 numbers depend on them). Amends Q5 and Q22; the delivery fee disappears |

## 11. Deviations from the proposal

State these at the defense rather than letting a grader find them:

1. **TypeORM removed** (Q15). Proposal lists it as a resource; the rubric requires visible SQL artifacts.
2. **Multi-farm + per-farm legs** (Q1, Q2). The proposal's description reads as one farm; its problem statement reads as a marketplace (evidence in `REQUIREMENTS.md` C-7).
3. **Total includes a pickup fee** (Q5, Q39). P:49 defines the total as products × quantities only; delivery legs now store 0.00, so a delivery-only order reconciles to the proposal's definition.
4. **`categories` table** — no source in either document. Kept as a lookup table (Q16); justify it as 3NF, not as a feature.
5. **Statuses `rejected`/`cancelled` and a customer-cancel path** — P:53 says "such as", so this extends rather than contradicts, but it is an addition.
6. **Seed volumes** (5k customers / 20k orders) are invented to make index benchmarks meaningful; they are a benchmark requirement, not a business requirement.
7. **Privilege removal is a grant matrix, not a `REVOKE`** (Q25). MySQL refuses a table-level `REVOKE` over a schema-level grant (`ERROR 1147`), so `agrifresh_app` is granted `SELECT` + `EXECUTE` schema-wide and then write access table by table — it simply never receives `INSERT`/`UPDATE`/`DELETE` on `orders`, `seller_orders`, `order_items`, `payments`, `order_status_history` or `audit_log`. Same guarantee, and `SHOW GRANTS` shows the ceiling rather than a grant with an exception. `REVOKE` itself is still demonstrated on demand: `REVOKE SELECT ON agrifresh.* FROM agrifresh_app` makes an ordinary read fail with `ERROR 1142`, and re-granting restores it. `db:setup` also stays on `root`: creating the principals needs `CREATE USER`/`GRANT`, which no app-facing principal should hold. The web app itself never connects as `root`: reads and writes use `agrifresh_app`, and the reports use `agrifresh_ro`, which can read only the views.
8. **Routines are `09_routines.sql`, not `04_procedures.sql`** (M3). A `CREATE PROCEDURE` that names `DEFINER='agrifresh_admin'@'localhost'` fails unless that user already exists, and the principals are created in `07_grants.sql`. Running routines after the grants (and after the seed) keeps the definer honest without moving user creation ahead of the schema. `scripts/db-setup.mjs` runs `01..11`; `99_benchmarks.sql` remains outside setup.
9. **Views and functions are `11_views.sql`, not `02_views.sql` / `03_functions.sql`** (Q34). Same cause as the routines: `CREATE ... DEFINER` cannot name a user that `07` has not created yet. The file also holds the reporting principal's grants, because MySQL refuses a grant that names an object which does not exist.
10. **The advanced-SQL panels are sections on S13, not tabs** (Q30). Same route, same content, one range form above them; tabs were a layout detail and sections keep every panel visible without client state. Q30's substance — one reports screen holding every SQL surface — is unchanged.
11. **Three report panels read base tables as `agrifresh_app`** (CV-15a). R1–R3 and the low-stock panel use `agrifresh_ro` over the views and functions, but the subquery panels (`NOT EXISTS` for customers with no order in 30 days, `NOT EXISTS` for products never ordered, correlated `NOT EXISTS` for the best seller per farm) must show the subquery itself; wrapping them in a sixth, seventh and eighth view would satisfy the letter of CV-15 and hide the artifact FR-71 grades. They are admin-only and read-only, and `agrifresh_app` still holds no write grant on any table they touch.

Requirements traceability: see `docs/REQUIREMENTS.md` (75 numbered FRs, 9 rubric-forced NFRs, 27 business rules, acceptance criteria per FR). The application architecture, HTTP contract and leg state machine are in `docs/ARCHITECTURE.md`, `docs/API-SPEC.md` and `docs/APP-FLOWS.md`.

