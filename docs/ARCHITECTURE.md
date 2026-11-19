# AgriFresh — System Architecture

**Status: design; implemented through M3** (M1 schema and seed, M2 auth and grants, M3 catalog, cart and checkout). Everything here is an approved Lead ruling (`Q1`–`Q31`), a consequence derived from `REQUIREMENTS.md`/`ERD.md`, or explicitly marked **Proposed** (implementation detail that does not change requirements).

Index and authority order: [`README.md`](README.md). Requirements: [`REQUIREMENTS.md`](REQUIREMENTS.md). Schema: [`ERD.md`](ERD.md). Plan and rulings: [`PROJECT-PLAN.md`](PROJECT-PLAN.md). Routes: [`API-SPEC.md`](API-SPEC.md). Flows: [`APP-FLOWS.md`](APP-FLOWS.md). Interface: [`DESIGN.md`](DESIGN.md). Rules: [`CONVENTIONS.md`](CONVENTIONS.md).

---

## 1. Architectural drivers

| Driver | Consequence for the architecture | Source |
|---|---|---|
| 85% of the grade is database work (20+25+15+15+10) | SQL artifacts are first-class source files, not ORM output. The app exists to make them demoable | `PROJECT-PLAN.md` §1 |
| The rubric grades `CREATE TABLE`, `GRANT`, procedures, triggers, `EXPLAIN` | **TypeORM is dropped** (Q15). Hand-written SQL, `mysql2`, numbered `.sql` files | Q15, CN-03 |
| No partial order may be expressible | Transactional writes happen only inside stored procedures; the app principal holds `EXECUTE`, not `INSERT`/`UPDATE` on transactional tables | Q25, FR-27, NFR-04 |
| Farm scoping is row-level; MySQL grants are table-level | Authorisation is enforced in two layers: DB table privileges + app row scoping. State this at the defense | Q1, M2, FR-04 |
| Single laptop, no deployment criterion | No reverse proxy, no TLS, no CI, no container orchestration; server-local `DATETIME`; one `db:setup` path | CN-12, NFR-15 |
| Money must be exact | `DECIMAL(10,2)` in the DB; values handled as strings across the driver boundary; no float arithmetic | Q12, NFR-10, `ERD.md` invariant 14 |
| No totals stored | Leg and order totals derived in views/functions; only two snapshot money values exist (`order_items.unit_price_at_sale`, `seller_orders.fee`) | Q18, Q21 |

---

## 2. System context

AgriFresh is a three-role web application over one MySQL database. There are **no external services**: no payment gateway, SMS/email, map, courier API or CDN (out of scope — `REQUIREMENTS.md` §7).

```mermaid
flowchart LR
    C[Customer] -->|browser| APP
    F[Farmer] -->|browser| APP
    A[Admin] -->|browser| APP
    D[Delivery person<br/>not a system user] -.->|off-system handover| F
    APP[Next.js application<br/>single process, localhost] -->|mysql2 pool<br/>bound parameters| DB[(MySQL 8.0.16+<br/>AgriFresh schema)]
    P[Proponent at the console] -->|db:setup, seed,<br/>EXPLAIN, GRANT demo| DB
```

`Delivery person` is deliberately outside the system: the database records a delivery address, or for pickup a window and its fee; the handover itself is off-system (`REQUIREMENTS.md` §2, derived).

The **instructor/panel** and **peers** consume the presentation, not the system (`REQUIREMENTS.md` §2).

---

## 3. Deployment and runtime view

One machine. The demo is the deployment.

| Element | Design | Notes |
|---|---|---|
| Application server | `next dev` / `next start` on localhost | One Node process serves pages and route handlers |
| Database | MySQL 8.0.16+ locally installed; verified against 8.0.42 (CN-15) | Earlier 8.0 parses and silently ignores `CHECK` — a silent correctness failure |
| Session | Signed, `httpOnly` cookie (`jose`), server-verified | M2; no server-side session table exists in the schema |
| Password hashing | `bcryptjs`, cost 10 | Q26 — pure JS avoids a node-gyp toolchain on the demo laptop |
| Schema creation | `npm run db:setup` runs `db/01..08_*.sql` in order against a fresh database | Also the defense-day reset (NFR-15) |
| Configuration | Environment variables, `.env` untracked | Proposed names in §9; NFR-16 |
| Network | Loopback only; no TLS, no public hostname | CN-12 |

**Proposed** runtime environment variables: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_RO_USER`, `DB_RO_PASSWORD`, `SESSION_SECRET`. `.env` and database dumps are never committed (NFR-16). The report principal needs its own credentials because it holds different grants (§5).

---

## 4. Component structure

```mermaid
flowchart TB
    subgraph Browser
      UI[Pages rendered in the browser]
    end
    subgraph NextApp[Next.js process]
      SC[Server Components<br/>read-oriented pages]
      RH[Route Handlers /api/*<br/>auth, validation, status codes]
      SVC[Domain services<br/>role + farm-scope checks,<br/>transaction orchestration]
      DAL[Data access layer<br/>mysql2 pool, bound params,<br/>money as strings]
    end
    subgraph MySQL
      PROC[Stored procedures<br/>sp_place_order, sp_advance_leg]
      VIEW[Views and functions<br/>v_leg_summary, fn_leg_total, ...]
      TRG[Triggers<br/>farm match, status audit]
      TBL[(14 tables)]
    end
    UI --> SC
    UI --> RH
    SC --> SVC
    RH --> SVC
    SVC --> DAL
    DAL -->|SELECT| TBL
    DAL -->|SELECT| VIEW
    DAL -->|CALL| PROC
    PROC --> TBL
    TRG --> TBL
```

| Component | Responsibility | Must not do | Trace |
|---|---|---|---|
| Pages / Server Components | Render catalog, cart, order history, farmer queue, reports; show errors next to the field | Compute money in the client; be the only authorisation check (handlers/services enforce it too) | FR-11, FR-74 |
| Route handlers (`/api/*`) | Parse and validate input at the trust boundary, resolve the session, return the error envelope | Talk to MySQL directly; accept prices, totals or role from the client | FR-05, FR-70, Q20 |
| Domain services | Enforce role and farm scope, assemble procedure arguments, map DB signals to user-facing errors | Re-implement the leg state graph (it lives in `sp_advance_leg`) | FR-04, FR-36, BR-01 |
| Data access layer | Hold the pool, bind every parameter, return money as strings | Build SQL by interpolation; run multi-statement DDL | FR-70, NFR-03 |
| `db/*.sql` | Own the schema, views, functions, procedures, triggers, grants, seed | Be bypassed by ad-hoc DDL from the app | M1, M2, Q25 |
| Seed + benchmark scripts | Reproducible demo-ready dataset and before/after timings | Contain real personal data | NFR-14, FR-73 |

Layer rule: a page never talks to MySQL, and a route handler never writes SQL. The only place a business transaction is expressed is a stored procedure.

---

## 5. Data access and principal mapping

Three MySQL principals serve the application's access paths; they are **not** one per application role. **The app role named `admin` is not the DB principal named `agrifresh_admin`** — that naming collision is a known source of confusion at the defense; call them "platform admin" and "privileged DB principal" out loud.

| DB principal | Who uses it | Grants | Why |
|---|---|---|---|
| `agrifresh_app` (operational) | Every request from the Next.js process | `SELECT` on operational tables; `EXECUTE` on procedures; **no** `INSERT`/`UPDATE`/`DELETE` on `orders`, `seller_orders`, `order_items`, `payments`; `SELECT` only on `order_status_history` and `audit_log` | A partial order, a forged status row or a rewritten history is not expressible at the app layer — a grant, not a coding habit (Q25, FR-27) |
| `agrifresh_ro` (reporting) | Report screens and report queries | `SELECT` on the five reporting views; `EXECUTE` on `fn_leg_total` and `fn_farm_revenue` | Reports cannot mutate, and cannot read columns the views do not expose (NFR-01). The three subquery panels are the exception: they read base tables, so they run on `agrifresh_app` |
| `agrifresh_admin` (privileged) | Schema creation, seed, benchmarks, defense-time demos | Full DDL/DML; `DEFINER` of every view, procedure and trigger | Setup and evidence generation require capabilities the app must never hold (Q25, M1, M2) |

```mermaid
flowchart LR
    APP[Next.js process] -->|agrifresh_app<br/>SELECT + CALL| M[(MySQL)]
    REP[Report path] -->|agrifresh_ro<br/>SELECT on views| M
    SETUP[db:setup, seed,<br/>EXPLAIN, GRANT demo] -->|agrifresh_admin<br/>DDL/DML/DEFINER| M
```

Grant detail lives in `07_grants.sql` (M2) and is summarised, not duplicated, here. The demonstrable artifact is `SHOW GRANTS` plus a refused statement: MySQL rejects a table-level `REVOKE` over a schema-level grant (`ERROR 1147`), so the sentence that was planned as the `REVOKE` is instead the absence of a grant — `agrifresh_app` is never given `INSERT`/`UPDATE`/`DELETE` on `orders`, `seller_orders`, `order_items`, `payments`, `order_status_history` or `audit_log`. At least one refused statement must be captured as evidence (NFR-01, FR-69).

**Why two layers of authorisation.** MySQL grants are table-level; "farmer sees only their farms" is row-level. Therefore:

1. **DB layer** — role/principal privileges, `UNIQUE`/`CHECK`/trigger invariants, procedure-only writes.
2. **App layer** — `requireRole()` on every protected handler and the scope predicate `farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)`.

Neither layer alone satisfies FR-04/FR-05. Both are stated as such at the defense (M2).

---

## 6. Security architecture

| Concern | Mechanism | Requirement |
|---|---|---|
| Password storage | `bcryptjs`, cost 10, 60-char hash column; never logged, never serialised into a response | FR-06, NFR-02 |
| Authentication | Email + password → signed `httpOnly` session cookie; logout clears it | FR-01, FR-02, FR-07 |
| Credential probing | Wrong password and unknown email return an identical client response | FR-02 |
| Role elevation via registration | Registration accepts `customer` or `farmer` only; `admin` exists solely as a seeded row | FR-08, FR-10, BR-22 |
| Farmer registration atomicity | User + farm + membership created in one transaction; farm name, address, phone required | FR-09, Q29 |
| Row-level scope | Farm-scope predicate in every farmer/admin query path; foreign IDs return not-found | FR-04, FR-62, BR-09, BR-21 |
| SQL injection | Bound parameters in every statement, including the JSON slot argument; no interpolation anywhere | FR-70, NFR-03 |
| Auditability | Trigger writes `order_status_history` and `audit_log`; the app cannot write either table | FR-37, FR-72, NFR-08 |
| Least privilege | Three principals (§5); app cannot `DROP`, delete orders, or insert legs directly | NFR-01, FR-69 |
| Personal data | Synthetic seed only; no real customer data; `.env` and dumps untracked | NFR-14, NFR-16, CN-13 |

Trust boundaries: the browser is untrusted. Therefore the client never supplies prices, totals, quantities after checkout, roles, farm ids it is not a member of, or leg statuses that the state graph forbids. The cart and its prices are read **inside** `sp_place_order` (Q20).

**Known limits, stated rather than implied:** farm scoping is app-level only (MySQL has no row-level grants), and no audit trigger fires on price/stock edits — auditing is demonstrated on leg status (`ERD.md` OI-6). Do not claim full-table auditing.

---

## 7. Transaction architecture

### 7.1 `sp_place_order(customer_id, fulfillment, address, slots JSON, OUT order_id)`

One call performs the whole checkout (Q20, M3, FR-27/FR-28):

1. `START TRANSACTION`.
2. Lock the customer's `cart` row with `FOR UPDATE`, then its lines (`SELECT COUNT(*) … FOR UPDATE`), so two checkouts by the same customer serialise and no other tab can add, edit or remove a line while the transaction runs; then read `cart_items JOIN products` — prices and quantities always come from the database, never from the request. The stock guard is what keeps two *different* customers from selling the same last unit.
3. Group lines by `farm_id`; one leg per farm.
4. Validate: cart non-empty; stock sufficient per line; delivery requires an address (BR-10); for pickup each window exists, belongs to that leg's farm, is of type `pickup`, active and future (FR-49/FR-51). A delivery order sends no windows (Q39).
5. Insert the order and one leg per farm, snapshotting `pickup_slots.fee` for a pickup leg (a delivery leg stores `slot_id NULL` and `fee 0.00`, Q39); lock the leg's product rows, then decrement `products.stock_qty` with the stock test inside the write (`UPDATE … WHERE stock_qty >= ci.qty`) and signal `INSUFFICIENT_STOCK` when that changes fewer rows than the leg has; insert the leg's `order_items` with the price snapshot (Q18) and its `payments` row; remove the ordered lines from the cart.
6. `COMMIT`. Any failure → `EXIT HANDLER` → `ROLLBACK`, no partial rows, stock unchanged.

The procedure returns a signal-style error for each refusal reason rather than a partial result. Signals raised by the schema are mapped to user-facing messages by the route handler — never surfaced as stack traces (FR-74).

### 7.2 `sp_advance_leg(leg_id, to_status, actor_id, actor_role)`

Built 2026-11-16 (M4). Owns the entire transition graph (BR-01–03) and the stock and payment consequences:

- refuses illegal transitions (FR-36); the graph and the caller's role are checked in one condition, so only a farmer (member of the leg's farm) or an admin confirms, prepares, readies and delivers, and only the owning customer cancels — and only from `pending`;
- a leg outside the caller's scope reads as `NOT_FOUND`, never as `FORBIDDEN`, so the procedure never confirms that someone else's leg exists (API-SPEC §3);
- returns quantities to stock on `rejected` and on customer `cancelled` (FR-40, FR-41, BR-13);
- sets payment state on `delivered` (`paid` + `paid_at`, BR-24, Q24, Q33);
- the before/after row is written by trigger, not by the app (FR-37, Q26) — `trg_order_status_audit`, added in M5, writes it; the procedure writes neither `order_status_history` nor `audit_log`.

Customer cancellation is a transition, not a second procedure (Q11) — this keeps one owner for the graph.

### 7.3 Isolation and concurrency

InnoDB default **`REPEATABLE READ`**, justified at the defense (M4, NFR-06):

- consistent reads for the reporting views;
- gap/next-key locks plus `FOR UPDATE` on the cart row **and its lines**, and a stock test inside the decrementing `UPDATE`, prevent the oversell race on the last unit;
- demonstration set: dirty read prevented; non-repeatable read avoided under `REPEATABLE READ` and visible under `READ COMMITTED`; two sessions on `stock = 1` produce exactly one leg and one rollback.

The evidence is `npm run tx:check` (34/34, M4), a two-session transcript captured in one script rather than a claim (NFR-05, NFR-06): `REPEATABLE READ` keeps its snapshot while another session commits, `READ COMMITTED` shows that commit, and an uncommitted change is never visible. The same script holds an edit on one cart line, calls the checkout and gets a lock wait instead of an order, then lets the same call succeed once the edit is released. It creates its own customers, restores both seeded products' stock (42/71 → 42/71) and asserts the row counts return to 266,264 — in a `finally`, so a crashed run leaves nothing behind.

The product rows are locked before the guarded decrement: without that, two checkouts of the same product each hold a shared lock from the update's read phase and wait for the other's write, and InnoDB kills one of them as a deadlock - a 500 instead of the documented `409 INSUFFICIENT_STOCK`. Ten consecutive runs of the race pass; without the pre-lock the same race deadlocked and one checkout died with `ER_LOCK_DEADLOCK`.

---

## 8. Advanced-SQL inventory

Each rubric feature must be used by a live screen or report (FR-71) — not a toy example.

| Artifact | Type | Used by | Milestone |
|---|---|---|---|
| `v_leg_summary` | view | R1 per-farm rows and R2 order rows (leg total = `Σ line_total + fee`) | M6 |
| `v_order_summary` | view | R1's admin order count (the FR-63 roll-up: `leg_count`, `total`, single status or `mixed`) | M6 |
| `v_product_stock_alert` | view | S13 low-stock panel (active products under 10 units) | M6 |
| `v_sales_by_day` | view | S13 sales-by-day table (FR-65, Q23 basis) | M6 |
| `v_product_popularity` | view | R3 popular products (FR-66, BR-26) — view-only reporting principal cannot read `order_items` (Q25) | M6 |
| `fn_leg_total(leg_id)` | function | L2/S7/S9 leg total, R2 amounts | M6 |
| `fn_farm_revenue(farm_id, from, to)` | function | R1 per-farm revenue column (FR-68) | M6 |
| `sp_place_order` | procedure | checkout (FR-27) | M3 |
| `sp_advance_leg` | procedure | leg management (FR-34/35/36/40/41) | M4 |
| `trg_items_farm_match` | trigger | cross-farm item guard (BR-08) | M5 |
| `trg_order_status_audit` | trigger | history + `audit_log` (FR-37/72) | M5 |
| Inactive-customer, never-ordered-product, best-seller-per-farm queries | subquery | admin report screens | M6 |

Indexes and their measurement class are owned by `ERD.md` §4; M7 measured them (`npm run indexes:check`, `PROJECT-PLAN.md` §6).

**Closed — the view is named in the inventory above:** R3 (popular products) reads `order_items`, but `agrifresh_ro` is view-only (Q25). `v_product_popularity` is the reporting view that exposes per-product quantities, so R3 never needs a base-table grant. The name is **Proposed** — an implementation detail, not a requirement; the binding part is the constraint (view-only reporting principal). Do not widen the reporting principal to base tables.

---

## 9. Repository layout (**Proposed**)

Only `db/*.sql` filenames are fixed by the plan; the app folders are a proposal for consistency, not a ruling.

```text
db/           01_schema.sql  07_grants.sql  08_seed.sql
              09_routines.sql (procedures, after the 07 definer they name)
              10_triggers.sql (after the seed, so no seed write passes the guards)
              11_views.sql (views, functions, and the reporting principal's grants)
app/          pages (App Router) + api/ route handlers
lib/          auth, validation, money, the two DB pools, domain queries
scripts/      db:setup runner, seed helpers, one probe per milestone
              (M7's before/after measurement is index-check.mjs, not a SQL file)
docs/         this documentation set
```

Rule: `01_schema.sql` matches `ERD.md` exactly; app code contains no DDL and no schema knowledge beyond table/column names.

---

## 10. Decisions traceable to rulings

| ADR | Decision | Status | Source |
|---|---|---|---|
| AD-1 | Hand-written SQL + `mysql2`; no ORM; schema as numbered `.sql` files | Approved | Q15, Q17, CN-03 |
| AD-2 | Multi-farm model; one order splits into per-farm legs; status, fee, payment and (pickup only) the window live on the leg | Approved | Q1, Q2, Q2b, Q39 |
| AD-3 | Cart persisted in the DB; login required to add; stock not reserved | Approved | Q6, BR-14 |
| AD-4 | Stock decremented inside the checkout transaction; restored on reject/cancel | Approved | Q9, Q11, BR-11/13 |
| AD-5 | No stored totals; totals derived in views and functions; two snapshot money values only | Approved | Q18, Q21, Q5 |
| AD-6 | Transactional writes only through procedures; app principal holds `EXECUTE` | Approved | Q25 |
| AD-7 | Three DB principals: operational, reporting, privileged (`DEFINER`) | Approved | Q25, M2 |
| AD-8 | `REPEATABLE READ` with a written justification and three demonstrations | Approved | M4, NFR-06 |
| AD-9 | Response envelope, cookie session, route naming | **Proposed** | `API-SPEC.md` §3 |
| AD-10 | App folder structure, env-var names | **Proposed** | §9 above |

Changing an Approved row requires a Lead ruling; changing a Proposed row does not, provided `REQUIREMENTS.md` is unaffected.

---

## 11. Non-goals

Payment gateway, online payment, SMS/email, courier tracking or maps, mobile app, reviews, promos, multi-currency, tax, wishlist, farmer verification workflow, returns workflow, slot capacity enforcement, route planning, dashboards beyond tabular reports, public deployment/CI, password reset, abandoned-cart cleanup. (Product search is no longer a non-goal: Q37 built one box over product or farm name on S1.)

Source: `REQUIREMENTS.md` §7 (absent from the documents, or excluded by decision). Do not add these to a milestone; they belong in the deck's "Future Improvements".

---

## 12. Quality attributes and their evidence

| Attribute | Target | Mechanism | Evidence | Status |
|---|---|---|---|---|
| Integrity (NFR-04) | No leg without items, payment and stock decrement | `sp_place_order` + `EXIT HANDLER` | five refusals in `checkout:check`, each leaving the order count and stock unchanged | PASSED (M3) |
| Concurrency (NFR-05) | No oversell; loser gets a clear error | guarded `UPDATE … WHERE stock_qty >= qty` + `FOR UPDATE` on the cart row and its lines + `REPEATABLE READ` | `tx:check` (M4): two sessions on `stock = 1` → one leg, one `INSUFFICIENT_STOCK`, stock 0; dirty read blocked; `REPEATABLE READ` vs `READ COMMITTED`; a held cart line blocks the checkout | PASSED (M4) |
| Security (NFR-01..03) | Least privilege, hashed credentials, parameterised SQL | §5, §6 | `grant:check` (refused writes, `1142`), `auth:check` (injection rejected), bcrypt in `08_seed.sql` | PASSED (M2) |
| Performance (NFR-07, G-9) | ≥ 2× improvement on the benchmark query; `ALL` → `ref`/`range` | `ERD.md` §4 indexes | `indexes:check` (M7): each index made `INVISIBLE` and back with `EXPLAIN ANALYZE` — dormant-customers panel 36,154 → 76 ms, leg history 82 → 1 ms, orders-by-customer 16 → 1 ms, queue by farm+status 30 → 2 ms; the view reports are unchanged because their cost is aggregation, not access | PASSED (M7) |
| Advanced SQL (FR-71) | Every feature used by a live screen, none decorative | 5 views + 2 functions + 3 subquery panels, read by S13 and R1–R3 | `reports:check` (M6): 37/37 - `agrifresh_ro` reads the views and is refused the base tables, every definer is `agrifresh_admin`, both functions equal the views, R1/R2/R3 match hand SQL (per-farm equality on all ten farms), an impossible date is a 400, S13 renders the panels for an admin only | PASSED (M6) |
| Auditability (NFR-08) | Every status change attributable | `trg_order_status_audit` + `@app_actor_id` | `legs:check` (M5): one history and one `audit_log` row per app change, naming the farmer and the customer; a fee-only update writes neither; a raw CLI status `UPDATE` writes both with a NULL actor | PASSED (M5) |
| Schema fidelity (NFR-09) | Deployed schema = ERD | `01_schema.sql` is the only DDL | `SHOW CREATE TABLE` vs the ERD slide | NOT RUN |
| Usability (NFR-11..13) | Legible, labelled, error-shown-early UI | route-handler validation + field errors | demo walkthrough | NOT RUN |
| Reproducibility (NFR-15) | One command rebuilds a demo-ready DB | `db:setup` + deterministic seed | repeated `db:setup` runs returning 266,264 rows in M1–M3 | PASSED (M1) |

No row above may be claimed as passed before the cited artifact exists.
