# AgriFresh — Final Presentation Deck Content

**Status: content authored; slides, images and video are Lead actions.** Every number and every SQL
line below is copied from this repository or from a run of it, and each slide names the file it came
from, so a claim in the deck can be re-checked in one step. Nothing here is invented for the slide:
where the outline asks for something the system does not have (S15, the audit screen), the slide
says so.

Presentation outline and rubric weights: `_extracted/outline.md` (outline O:1–O:90, weights
O:92–O:206). Deck order follows it exactly, ten sections.

| # | Section | Rubric | Time |
|---|---|---|---|
| I | Introduction | — | 1–2 min |
| II | Database design (ERD, normalization, schema) | 20% | 5–7 min |
| III | Security | 25% | 5–7 min |
| IV | Advanced SQL | 15% | 4–5 min |
| V | Transaction management | 15% | 4–5 min |
| VI | Indexing & optimization | 10% | 3–4 min |
| VII | System demonstration | (with VIII) | 5 min |
| VIII | Peer feedback integration | 15% | 2–3 min |
| IX | Conclusion | — | 1–2 min |
| X | Q&A | — | 3–5 min |

## I. Introduction

**On screen:** title, team names and roles, one-sentence problem statement.

- **Title:** AgriFresh — a multi-farm produce ordering system.
- **Problem:** one order can contain produce from several farms, but each farm has its own stock,
  its own fee and its own fulfilment status, and a pickup order adds a pickup window per farm. A
  single `orders.status` column cannot say "farm 1 has delivered, farm 3 has not".
- **Answer:** an order that splits into one **seller leg per farm**, each with its own fee, status
  and payment (and its own pickup window when pickup is chosen) — 14 tables, 3 database principals,
  5 views, 2 procedures, 2 triggers, 2 functions, 9 measured indexes.
- **Users:** customer (browses, orders, cancels while pending), farmer (owns one or more farms; sees
  and advances only their own legs, and manages their own products and pickup windows), admin (every
  farm, every leg, the reports, product management on any farm). The farm screen is **out of v1**
  (Q35) — the farm kill switch comes from the seed, so do not promise it on stage. S12 publishes
  pickup windows only: delivery goes to the address and books no window (Q39).
- **Scale shown today:** 5,011 users, 20,000 orders, 30,000 legs, 60,000 order lines, 116,595
  history rows — 266,264 rows in total, all from `db/08_seed.sql`.

*Speaker note:* name the leg model here, once. Every later section — security scoping, the
checkout procedure, the queue index — is downstream of it.

Source: `README.md`, `ERD.md` §1, `PROJECT-PLAN.md` §2.

## II. Database design — 20%

**Slide II.1 — ERD.** Fourteen entities in four clusters: people (`users`, `farms`,
`farm_members`), catalog (`categories`, `products`, `pickup_slots`), ordering (`cart`, `cart_items`,
`orders`, `seller_orders`, `order_items`, `payments`), evidence (`order_status_history`,
`audit_log`).

- Render `ERD.md` §1 (Mermaid) at <https://mermaid.live> and export PNG. That is the only
  build step; the diagram source stays in the document so it cannot drift from the schema.
- The one relationship worth pointing at: `orders 1—N seller_orders N—1 farms`. `seller_orders`
  is the leg; `order_items` hangs off the **leg**, not the order, so an item can never be priced
  or farmed against the wrong farm.

**Slide II.2 — normalization.** 1NF: no repeating groups — a cart is one row per product
(`cart_items`), never a list in a column, and the per-farm split means one `seller_orders` row per
farm instead of repeated farm columns. 2NF: no partial dependency — `order_items` is keyed
`(seller_order_id, product_id)`, and `qty`/`unit_price_at_sale` depend on the whole key, while
`farm_id` depends on the leg alone and therefore lives on `seller_orders`. 3NF: no transitive
dependency — a product stores `farm_id`, never the farm's name or phone; a farmer's farms are the
`farm_members` join, not columns on `users`.

- `order_items.line_total` is `GENERATED ALWAYS AS (qty * unit_price_at_sale) VIRTUAL` (Q26): the
  arithmetic has one definition, and no stored total can disagree with its inputs.
- The two stored money values look redundant and are not: `seller_orders.fee` equals the pickup window's fee
  *today*, and `unit_price_at_sale` equals the product's price *today* — but both record the value
  at the moment of the business event (Q18, BR-27). Replacing them with live lookups would rewrite
  historical invoices every time a farmer edits a price. A delivery leg records `fee = 0.00` and
  `slot_id NULL`: no window, no fee (Q39).

**Slide II.3 — the schema, with constraints highlighted.** One real `CREATE TABLE`, quoted from
`db/01_schema.sql`, not retyped:

```sql
CREATE TABLE products (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farm_id     BIGINT UNSIGNED NOT NULL,
  category_id INT UNSIGNED    NULL,
  name        VARCHAR(150)    NOT NULL,
  ...
  price       DECIMAL(10,2)   NOT NULL,
  stock_qty   INT             NOT NULL DEFAULT 0,
  ...
  PRIMARY KEY (id),
  KEY idx_products_active_farm (is_active, farm_id),
  KEY idx_products_category (category_id),
  CONSTRAINT fk_products_farm FOREIGN KEY (farm_id) REFERENCES farms (id),
  CONSTRAINT ck_products_price CHECK (price >= 0),
  CONSTRAINT ck_products_stock CHECK (stock_qty >= 0)
);
```

Then the three constraints that carry the design, each with the reason:

| Constraint | Where | Why it exists |
|---|---|---|
| `UNIQUE (order_id, farm_id)` | `seller_orders` | one leg per farm per order — the rule, enforced by the engine, not by app code |
| `UNIQUE (farm_id, slot_date, start_time, type)` | `pickup_slots` (`uq_slots_window`) | a farm cannot have two windows of the same type in the same slot of time; the app only creates pickup ones now (Q39) |
| `CHECK (stock_qty >= 0)` | `products` | last line of defence under the guarded decrement; it turns a bug into an error, not negative stock |

Money is `DECIMAL(10,2)` everywhere and `BIGINT UNSIGNED` in the app's cents arithmetic, never
`FLOAT` (`CONVENTIONS.md`).

Source: `ERD.md` §1–§3, `db/01_schema.sql`.

## III. Security — 25%

**Slide III.1 — three users, three database principals.** Not roles in a table: real MySQL
accounts, each with a different ceiling (`db/07_grants.sql`, Q25).

| Principal | Privileges | Who uses it |
|---|---|---|
| `agrifresh_app` | `SELECT` on everything, `EXECUTE` on the schema's routines; writes only `INSERT/UPDATE/DELETE` on `cart`, `cart_items`, `INSERT/UPDATE` on `products`, `pickup_slots`, `INSERT` on `users`, `farms`, `farm_members` | the web app |
| `agrifresh_ro` | `SELECT` on the five reporting views, `EXECUTE` on the two functions; nothing on the base tables | reports |
| `agrifresh_admin` | `ALL` on the schema; `DEFINER` of every view, procedure and trigger | `db:setup`, benchmarks |

Quote the app's grant:

```sql
GRANT SELECT ON `agrifresh`.* TO 'agrifresh_app'@'localhost';
GRANT EXECUTE ON `agrifresh`.* TO 'agrifresh_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON `agrifresh`.`cart` TO 'agrifresh_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON `agrifresh`.`cart_items` TO 'agrifresh_app'@'localhost';
```

Then the absence, which is the point: **no write grant on `orders`, `seller_orders`,
`order_items`, `payments`, `order_status_history` or `audit_log`**. The app can only create an
order by `CALL sp_place_order(...)`, and the procedure runs with the definer's rights.

**Slide III.2 — `REVOKE`, live.** Remove the read privilege and watch the app lose the table:

```sql
-- as root:
REVOKE SELECT ON agrifresh.* FROM 'agrifresh_app'@'localhost';   -- Query OK
-- as agrifresh_app:
SELECT COUNT(*) FROM orders;
ERROR 1142 (42000): SELECT command denied to user 'agrifresh_app'@'localhost' for table 'orders'
```

Then `GRANT SELECT ON agrifresh.* TO 'agrifresh_app'@'localhost'` and the same query returns 20,000
again. (Verified on 2026-11-18.)

The other direction is the design decision: removing only *one table's* privilege is **not
expressible** — a table-level `REVOKE` over a schema-level `GRANT` fails with error 1147. So the
app's missing `INSERT` on `orders` is achieved by never granting it, and `SHOW GRANTS` states the
ceiling exactly instead of hiding behind a grant-plus-exception. `npm run grant:check` (9/9) proves
each of the 7 refusals from the app's own connection, plus 2 allowed writes.

**Slide III.3 — authentication and authorization.**

- Passwords: `bcryptjs` hashes, cost 10, never stored or logged in clear; a wrong password and an
  unknown email return the same `401` (FR-02) so the form cannot be used to enumerate accounts.
- Sessions: a signed HS256 JWT (user id + role) in an `httpOnly`, `sameSite=lax` cookie, 7 days; the
  signing key must be 32+ characters and the system fails closed without one (no session is issued
  or accepted, rather than a forgeable default). Every route re-reads the user from the database,
  so a deactivated account stops working before the token expires — but a copied token itself is
  not revocable, which is marked as a known limit in `lib/session.js` (a denylist table is the
  upgrade path).
- Authorization is **query-scoped, not UI-scoped**: a farmer's queue is filtered by
  `farm_members`, and a leg outside the caller's farms returns **404, not 403** — the system does
  not confirm that someone else's order exists (FR-33). The same check runs inside
  `sp_advance_leg`, because MySQL has no row-level grants.

**Slide III.4 — injection.** One live attempt, typed into the real login form:

```
email:    'OR'1'='1@mail.test
password: x
→ 401   {"error":{"code":"INVALID_CREDENTIALS"}}
```

Use that payload, not `' OR 1=1 --`: the email field is `<input type="email">`, so a payload with
spaces never leaves the browser (HTML validation stops it and the server sees nothing). Quotes and
`=` are legal in an email's local part, so this one is sent — and the server treats it as a string,
not a predicate. Verified against the running app on 2026-11-18; the spaced form is still rejected
with the same `401` when posted directly.

The catalog filter is a plain link and a `Number()`, so junk such as `?category=abc` renders the
unfiltered catalog rather than an error or a query. Every query is a prepared statement (`?`
placeholders, `mysql2`); `npm run auth:check` (14/14) asserts the `401`, the indistinguishable
failure, and the role guards.

**Slide III.5 — auditing.** `trg_order_status_audit` writes one `order_status_history` row **and**
one `audit_log` row per real status change, with `@app_actor_id` as the actor — a change made by raw
SQL has no actor and the UI shows "Direct SQL / outside the app" (FR-72). The app principal holds
`SELECT` only on both tables, so the rows cannot be forged from the application.

Source: `ARCHITECTURE.md` §5–§6, `db/07_grants.sql`, `db/10_triggers.sql`.

## IV. Advanced SQL — 15%

One slide per artifact, each naming the screen that uses it — no toy examples.

**IV.1 Subqueries** — the S13 "advanced SQL" panels, all three shapes on one screen:

- dormant customers: correlated `MAX(o.created_at)` scalar subquery + `NOT EXISTS` over the last
  30 days;
- never ordered: `NOT EXISTS (SELECT 1 FROM order_items ...)` against `products`;
- best seller per farm: a correlated `NOT EXISTS` — "no product on this farm sold more" — over a
  per-product aggregate computed once as a derived table (the rewrite that took it from 7.8 s to
  0.9 s).

**IV.2 Views** — five, all `DEFINER='agrifresh_admin'`, all in `db/11_views.sql`:
`v_leg_summary` (one row per leg, items + fee), `v_order_summary` (order rolled up; a mixed order
reports `mixed` instead of inventing a status), `v_product_stock_alert`, `v_sales_by_day`,
`v_product_popularity`. `agrifresh_ro` reads these (and executes the two functions) and holds no
`SELECT` on the base tables — the reporting principal is view-only by grant, not by convention.

**IV.3 Stored procedures** — two, in `db/09_routines.sql`:

- `sp_place_order(p_customer_id, p_fulfillment, p_address, p_slots JSON, OUT p_order_id)` — one
  call, one order, one leg per farm;
- `sp_advance_leg(p_leg_id, p_to_status, p_actor_id, p_actor_role)` — one edge of the status
  machine, with the ownership check inside the procedure.

**IV.4 Triggers** — `trg_items_farm_match` (`BEFORE INSERT ON order_items`): an item whose product
belongs to another farm is `SIGNAL`led, so a hand-written insert cannot break the leg invariant.
`trg_order_status_audit` (`AFTER UPDATE ON seller_orders`) as in III.5.

**IV.5 Functions** — `fn_leg_total(leg_id)` (items + fee; the same expression `v_leg_summary`
uses, so a total has one definition) and `fn_farm_revenue(farm_id, from, to)` (revenue on the
reporting basis: not rejected, not cancelled).

Source: `ARCHITECTURE.md` §8, `db/11_views.sql`.

## V. Transaction management — 15%

**Slide V.1 — one order is one transaction.** `sp_place_order`, step order as implemented:

1. reject a delivery without an address, before any lock;
2. `START TRANSACTION`;
3. lock the cart row **and its lines** with `FOR UPDATE` — two checkouts by one customer serialise,
   and a second tab cannot edit a line mid-checkout;
4. for pickup, verify one window per farm — the farm's own, active, in the future, of type
   `pickup`; a missing or foreign window is `SLOT_INVALID`, a valid window of the wrong type is
   `SLOT_TYPE_MISMATCH`, never a silent default. A delivery order sends no windows at all (Q39);
5. `INSERT orders` → `INSERT seller_orders` (one leg per farm, cursor over `DISTINCT farm_id`);
6. **guarded stock decrement** — test and write in one statement;
7. snapshot the price into `order_items`, insert the `payments` row (`unpaid`, COD);
8. delete only the lines that this order consumed;
9. `COMMIT`.

The stock rule, quoted — this is the line that prevents oversell:

```sql
UPDATE products p JOIN cart_items ci ON ci.product_id = p.id
SET p.stock_qty = p.stock_qty - ci.qty
WHERE ci.cart_id = v_cart_id AND p.farm_id = v_farm_id AND p.stock_qty >= ci.qty;
IF ROW_COUNT() <> v_n THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INSUFFICIENT_STOCK';
END IF;
```

A read-then-write would let a concurrent checkout of the last unit slip between the two statements;
here the row count is the check.

**Slide V.2 — rollback.** The handler is the contract:

```sql
DECLARE EXIT HANDLER FOR SQLEXCEPTION
BEGIN
  ROLLBACK;
  RESIGNAL;
END;
```

Any `SIGNAL` above — empty cart, missing or wrong pickup window, insufficient stock, or a trigger —
leaves **no order, no leg, no item, no payment**, and stock and cart unchanged. `checkout:check`
asserts the refusal codes and that the order count did not move across them (M3).

**Slide V.3 — concurrency.** Two sessions check out the last unit at the same time: exactly one leg
commits, the other gets `409 INSUFFICIENT_STOCK`. Product rows are locked before the decrement
because otherwise both sessions take a shared lock in the update's read phase and InnoDB kills one
as a deadlock — a `500` instead of the documented `409`. Ten consecutive runs of that race pass
after the pre-lock; the run without it deadlocked (`ARCHITECTURE.md` §7.3).

**Slide V.4 — isolation: `REPEATABLE READ`, and why.**

- the reporting views must read a consistent snapshot across their several aggregates;
- `FOR UPDATE` on the cart row and its lines plus next-key locks close the phantom window where a
  line could be added mid-checkout;
- the demonstration set: a dirty read never occurs; a non-repeatable read is avoided under
  `REPEATABLE READ` and **visible** under `READ COMMITTED`, which is the contrast that shows the
  level is doing work rather than being a default nobody chose.

Evidence: `npm run tx:check` (34/34) — one script, two live connections, no dev server. It creates
its own customers, restores both seeded products' stock (42/71) and asserts the row counts return
to 266,264 in a `finally`.

Source: `ARCHITECTURE.md` §7, `db/09_routines.sql`, `scripts/tx-check.mjs`.

## VI. Indexing and optimization — 10%

**Slide VI.1 — the nine indexes** (`ERD.md` §4), each with the query shape it serves:

| Index | Serves |
|---|---|
| `idx_orders_customer_date (customer_id, created_at)` | a customer's order list; the dormant-customer panel |
| `idx_legs_farm_status_date (farm_id, status, created_at)` | the farmer/admin leg queue |
| `idx_history_leg_date (seller_order_id, changed_at)` | a leg's timeline |
| `idx_items_product (product_id)` | never-ordered products; popularity |
| `idx_products_active_farm (is_active, farm_id)` | the catalog and its farm filter |
| `idx_products_category (category_id)` | the category filter, per-category reports |
| `idx_slots_farm_active_date (farm_id, is_active, slot_date)` | the checkout pickup window picker |
| `idx_members_user (user_id)` | which farms a farmer owns |
| `idx_audit_created (created_at)` | the audit range (S15, not built — kept for it) |

Two are deliberately **absent**: `seller_orders(order_id)` (the `UNIQUE (order_id, farm_id)` prefix
already serves it) and `orders(created_at)` (measured at 19 ms for the admin list; the measurement
removed the candidate).

**Slide VI.2 — before/after, measured.** Generated by `npm run indexes:check`, which sets each index
`INVISIBLE`, runs `ANALYZE TABLE`, records `EXPLAIN ANALYZE` plus a warm best-of-two timing, sets
them `VISIBLE` and repeats — and asserts both directions (used when visible, unused when invisible).

| Query | Before | After |
|---|---|---|
| dormant-customers panel (S13) | 36,154 ms | **76 ms** |
| leg history (S9) | 82 ms | **1 ms** |
| orders for one customer (O2) | 16 ms | **1 ms** |
| queue, farm + status (L1) | 30 ms | **2 ms** |
| never-ordered panel (S13) | 52 ms | **23 ms** |
| unfiltered admin queue (L1) | 1,109 ms | 1,210 ms |
| R2 leg list (S13) | 1,037 ms | 1,053 ms |
| R3 popular (S13) | 1,976 ms | 2,181 ms |

**Slide VI.3 — the honest half.** Show the two unchanged rows and explain them: the queue sorts
every leg and `GROUP BY`s before `LIMIT 100` can apply, so there is nothing for an index to skip;
R2/R3 aggregate 30,000 legs and 60,000 lines through the views — aggregation, not access, is their
cost. R3 also flapped between runs (2,556 ms with a `users`-first join order), which is why no index
was added for it. This slide is the one that separates "I added indexes" from "I measured indexes".

**Slide VI.4 — the access path, not just the time.** The customer-orders query, index invisible
then visible (quoted from `EXPLAIN ANALYZE` on this dataset, 2026-11-18):

```
-> Table scan on o  (cost=2040 rows=20159) (actual time=0.67..33 rows=20000 loops=1)
-> Index lookup on o using idx_orders_customer_date (customer_id=12) (reverse) (cost=1.4 rows=4) (actual time=0.0799..0.0838 rows=4 loops=1)
```

Times alone can move with the machine; a plan that changes from a scan of 20,000 rows to a lookup
of 4 is the durable claim. Screenshot the output of `npm run indexes:check` (§Asset checklist).

Source: `ERD.md` §4, `PROJECT-PLAN.md` §6 M7.

## VII. System demonstration — 5 minutes

Run sheet, timings, reset step and fallbacks: **`DEMO.md`**. One line for the slide:

> login → mixed-farm checkout (one order, two legs) → farmer confirms one leg → reports →
> injection attempt.

What the audience should watch for, in order: prepared-statement login; two farms in one cart; the
delivery address with no schedule to pick; the confirmation with two legs, each with its own status;
the farmer's queue showing only their farms; the report naming its view; the `401` on the injected
email. Optionally switch the checkout to **Farm pickup** to show the per-farm window picker and its
fee.

## VIII. Peer feedback integration — 15%

Rubric: evidence that feedback was **received and integrated**, with the effect shown.

Use `FEEDBACK-LOG.md`: one row per comment — *what was said → what changed → what it improved →
date/source*. Three to five rows is enough if they are real. The strongest rows are ones where the
change is visible in the repository (a commit, a document section, a constraint), because the deck
can then show the before/after rather than describe it.

Do **not** fill this table from imagination. If a checkpoint produced no usable comment, the honest
row is the one where the team decided against a suggestion and why — that is also integration.

Candidate rows the Lead can confirm or discard, if they match what was actually said at the
checkpoints (each already has a traceable change in this repo):

| If this was said | What changed | Effect |
|---|---|---|
| "one status per order is not enough" | `seller_orders` legs with their own status and fee (Q1, Q6) | per-farm fulfilment; mixed orders report `mixed` |
| "show that the database refuses, not that the code does" | three MySQL principals + `grant:check` (Q25, M2) | 7 refusals proven from the app's own connection (`1142`) |
| "index claims need numbers" | `indexes:check` inverts each index and measures (M7) | 36,154 → 76 ms on the dormant panel, plans shown |
| "reject from confirmed too" | Q32: reject edge added from `confirmed` | one edge in the state machine, one branch in `sp_advance_leg` |

Source: `PROJECT-PLAN.md` §10 (the decision log is itself the record of feedback absorbed).

## IX. Conclusion

**Technical highlights.** The leg model (one order, many farms, one status each); privileges that
live in MySQL rather than in `if` statements; a checkout that is one transaction with the stock test
inside the write; and index claims backed by a script that can be re-run in front of the panel.

**Challenges and what we learned.**

- Splitting an order by farm changes every screen, report and status query — the leg had to be
  designed first, not discovered later.
- MySQL has no row-level grants, so farm scoping must be inside the procedure *and* in the query
  that feeds the screen; the 404-not-403 rule was a deliberate decision, not an accident.
- The first concurrency fix was wrong in a subtle way: it passed the race but deadlocked, and the
  deadlock surfaced as a `500`. Splitting the test from the write was the actual fix.
- Measuring indexes honestly meant reporting two unchanged results and removing a candidate index.

**Future improvements.** The audit screen (S15) is the declared gap — `audit_log` is written and
indexed, and no screen reads it. Then: paging for the leg queue (oldest-first, capped at 100), a
visible "N of M" on R2 (100) and S6 (50) so their caps are not silent, and per-product low-stock
thresholds instead of the fixed 10.

Source: `PROJECT-PLAN.md` §3 (scope), §11 (deviations), Q35-Q36.

## X. Q&A — prepared answers

| Likely question | One-line answer | Where it is proven |
|---|---|---|
| Why not one status per order? | A farm cannot deliver another farm's produce; status is per leg. | `ERD.md` §1, `sp_place_order` |
| Why `REPEATABLE READ` and not `SERIALIZABLE`? | Snapshot reads for reports plus explicit locks on the cart close the races without serialising the catalog. | `ARCHITECTURE.md` §7.3, `tx:check` |
| Where is the app's `INSERT` on `orders`? | It does not exist; the order is created by the procedure under the definer's rights. | `07_grants.sql`, `SHOW GRANTS` |
| Why is a foreign leg a 404? | Confirming existence of another farm's order is itself a leak. | `sp_advance_leg`, `API-SPEC.md` |
| Why no index on `orders(created_at)`? | The admin list scans 20,000 rows in 19 ms; measured, not assumed. | `indexes:check` |
| What happens if stock runs out mid-checkout? | Guarded `UPDATE` + `ROW_COUNT()` → `409 INSUFFICIENT_STOCK`, whole transaction rolled back. | `09_routines.sql`, `tx:check` |
| Is the price on an old order still right? | Yes — `unit_price_at_sale` and `seller_orders.fee` are snapshots. | `01_schema.sql`, Q18 |
| Can you revoke a session? | Not the token itself (stateless, 7 days); deactivating the user stops every request because each one re-reads the row. A denylist is the documented upgrade. | `lib/session.js` |
| What is not built? | S15 audit screen; the S14 farm screen; editing or deactivating a window (S12 publishes pickup windows only); a delivery window (delivery goes to the address, Q39); queue paging; R2/R3 caps. Declared, not hidden. | `PROJECT-PLAN.md` §3, Q35–Q39 |

## Asset checklist

One list for the whole deck. The commands are in the sections above; the demo `DEMO.md` needs only
the browser.

| Asset | Where it goes |
|---|---|
| ERD PNG (render `ERD.md` §1 at mermaid.live) | slide II.1 |
| `CREATE TABLE products` screenshot or text (text above is exact) | slide II.3 |
| `SHOW GRANTS` for `agrifresh_app`, then the revoked read failing with `1142` (re-grant afterwards: `GRANT SELECT ON agrifresh.* TO 'agrifresh_app'@'localhost'`) | slides III.1–III.2 |
| injection attempt screenshot (form + `401`) | slide III.4 |
| `audit_log` row for the confirmed leg | slides III.5, VII |
| catalog page 1 and page 2 (the two Pechays) | slide VII |
| cart with two farm sections | slide VII |
| checkout with the delivery address and the fees block (and, if wanted, the pickup variant with two window pickers) | slide VII |
| confirmation `ORD-…` with two legs, both pending | slide VII |
| pending queue with the new legs at the bottom | slide VII |
| leg page after Confirm: timeline entry with the actor | slide VII |
| reports screen with the Advanced SQL panels (admin) | slides IV, VII |
| `npm run indexes:check` output, both phases and the plan column | slides VI.2–VI.4 |
| two-session `tx:check` output | slides V.2–V.3 |
| slides built from this file | deck |
| demo video backup (run sheet in `DEMO.md`) | slide VII |
| `FEEDBACK-LOG.md` rows | slide VIII |

Recording the demo is not optional under defense conditions: a live two-session race or a live
`REVOKE` can fail in front of the panel for reasons that have nothing to do with the system.
