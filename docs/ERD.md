# AgriFresh — Entity–Relationship Model (physical design)

Normative for the schema. `db/01_schema.sql` must match this document exactly. Reflects Q1–Q35 (`docs/PROJECT-PLAN.md` §10); Q34–Q35 add views/functions and scope only, no table change. Documentation index: `docs/README.md`.

Target: MySQL **8.0.16+** (CN-15 — earlier 8.0 parses and silently ignores `CHECK`). Money: PHP, `DECIMAL(10,2)` (Q12). No stored totals (Q18). Fourteen tables.

---

## 1. ERD

```mermaid
erDiagram
    users {
        bigint id PK
        varchar email UK
        varchar password_hash
        varchar full_name
        varchar phone
        enum role
        boolean is_active
        datetime created_at
    }
    farms {
        bigint id PK
        varchar name
        varchar address
        varchar phone
        boolean is_active
        datetime created_at
    }
    farm_members {
        bigint farm_id PK, FK
        bigint user_id PK, FK
        datetime joined_at
    }
    categories {
        int id PK
        varchar name UK
    }
    products {
        bigint id PK
        bigint farm_id FK
        int category_id FK
        varchar name
        text description
        varchar unit
        decimal price
        int stock_qty
        varchar image_url
        boolean is_active
        datetime created_at
    }
    pickup_slots {
        bigint id PK
        bigint farm_id FK
        enum type
        date slot_date
        time start_time
        time end_time
        int capacity
        decimal fee
        boolean is_active
    }
    cart {
        bigint id PK
        bigint customer_id FK, UK
        datetime created_at
        datetime updated_at
    }
    cart_items {
        bigint cart_id PK, FK
        bigint product_id PK, FK
        int qty
        datetime added_at
    }
    orders {
        bigint id PK
        bigint customer_id FK
        enum fulfillment
        varchar delivery_address
        datetime created_at
    }
    seller_orders {
        bigint id PK
        bigint order_id FK
        bigint farm_id FK
        enum status
        bigint slot_id FK
        decimal fee
        datetime created_at
        datetime updated_at
    }
    order_items {
        bigint seller_order_id PK, FK
        bigint product_id PK, FK
        int qty
        decimal unit_price_at_sale
        decimal line_total
    }
    payments {
        bigint id PK
        bigint seller_order_id FK, UK
        enum method
        enum status
        datetime paid_at
    }
    order_status_history {
        bigint id PK
        bigint seller_order_id FK
        enum from_status
        enum to_status
        bigint changed_by FK
        datetime changed_at
    }
    audit_log {
        bigint id PK
        bigint actor_id FK
        varchar action
        varchar table_name
        bigint record_id
        json detail
        datetime created_at
    }

    users ||--o{ farm_members : "is member of"
    farms ||--o{ farm_members : "lists members"
    farms ||--o{ products : "offers"
    categories ||--o{ products : "classifies"
    farms ||--o{ pickup_slots : "publishes"
    users ||--o| cart : "owns"
    cart ||--o{ cart_items : "contains"
    products ||--o{ cart_items : "appears in"
    users ||--o{ orders : "places"
    orders ||--|{ seller_orders : "splits into"
    farms ||--o{ seller_orders : "fulfils"
    pickup_slots |o--o{ seller_orders : "schedules"
    seller_orders ||--|{ order_items : "contains"
    products ||--o{ order_items : "sold as"
    seller_orders ||--|| payments : "settled by"
    seller_orders ||--o{ order_status_history : "records"
    users |o--o{ order_status_history : "changes"
    users |o--o{ audit_log : "triggers"
```

Conventions: `BIGINT UNSIGNED` ids, `INT UNSIGNED` for `categories.id`; FKs repeat the referenced id type exactly. `DATETIME` is server-local — single-machine demo (CN-12). Booleans are `TINYINT(1)`. `seller_orders.slot_id` is the one nullable FK: `NULL` on a delivery leg, which books no window (Q39).

---

## 2. Table specifications

### 2.1 `users`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `email` | VARCHAR(255) | no | — | UK | login identifier, FR-01/02 |
| `password_hash` | VARCHAR(60) | no | — | | bcryptjs cost 10 (Q26); 60-char fixed width |
| `full_name` | VARCHAR(120) | no | — | | |
| `phone` | VARCHAR(20) | no | — | | FR-01 lists it at registration — OI-4 |
| `role` | ENUM('customer','farmer','admin') | no | `'customer'` | | Q3: `admin` is seed-only |
| `is_active` | TINYINT(1) | no | 1 | | |
| `created_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

Constraints: `UNIQUE (email)`.

### 2.2 `farms`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `name` | VARCHAR(120) | no | — | | |
| `address` | VARCHAR(255) | no | — | | Q29: required; farmer registration collects it |
| `phone` | VARCHAR(20) | no | — | | Q29: required |
| `is_active` | TINYINT(1) | no | 1 | | kill switch (plan risk 7) |
| `created_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

### 2.3 `farm_members`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `farm_id` | BIGINT UNSIGNED | no | — | PK, FK → `farms.id` | Q1 |
| `user_id` | BIGINT UNSIGNED | no | — | PK, FK → `users.id` | Q1 |
| `joined_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

Constraints: `PRIMARY KEY (farm_id, user_id)`; `INDEX (user_id)` for the scoping subquery. Both FKs `ON DELETE RESTRICT`.

### 2.4 `categories`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | INT UNSIGNED | no | AUTO_INCREMENT | PK | Q16 |
| `name` | VARCHAR(60) | no | — | UK | |

Constraints: `UNIQUE (name)`.

### 2.5 `products`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `farm_id` | BIGINT UNSIGNED | no | — | FK → `farms.id` | `ON DELETE RESTRICT` |
| `category_id` | INT UNSIGNED | yes | NULL | FK → `categories.id` | `ON DELETE SET NULL` |
| `name` | VARCHAR(150) | no | — | | |
| `description` | TEXT | yes | NULL | | |
| `unit` | VARCHAR(20) | no | — | | free text, Q13 |
| `price` | DECIMAL(10,2) | no | — | | `CHECK (price >= 0)` |
| `stock_qty` | INT | no | 0 | | `CHECK (stock_qty >= 0)` |
| `image_url` | VARCHAR(255) | yes | NULL | | public URL or `/public` path |
| `is_active` | TINYINT(1) | no | 1 | | retired, never deleted (Q10) |
| `created_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

Constraints: `CHECK (price >= 0)`, `CHECK (stock_qty >= 0)`, `INDEX (category_id)` (Q28), FK `ON DELETE RESTRICT`.

### 2.6 `pickup_slots`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `farm_id` | BIGINT UNSIGNED | no | — | FK → `farms.id` | Q4 |
| `type` | ENUM('delivery','pickup') | no | — | | must match `orders.fulfillment` |
| `slot_date` | DATE | no | — | | |
| `start_time` | TIME | no | — | | |
| `end_time` | TIME | no | — | | `CHECK (end_time > start_time)` |
| `capacity` | INT | no | — | | `CHECK (capacity > 0)`; **informational only** — capacity enforcement is out of scope (OI-5) |
| `fee` | DECIMAL(10,2) | no | 0.00 | | `CHECK (fee >= 0)`; snapshotted at checkout (Q5). Delivery books no window, so a delivery leg stores 0.00 (Q39) |
| `is_active` | TINYINT(1) | no | 1 | | |

Constraints: `CHECK (end_time > start_time)`, `CHECK (capacity > 0)`, `CHECK (fee >= 0)`, `UNIQUE (farm_id, slot_date, start_time, type)` (Q27); FK `ON DELETE RESTRICT`.

### 2.7 `cart`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `customer_id` | BIGINT UNSIGNED | no | — | FK, UK → `users.id` | one cart per customer (Q6) |
| `created_at` | DATETIME | no | CURRENT_TIMESTAMP | | |
| `updated_at` | DATETIME | no | CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | | |

Constraints: `UNIQUE (customer_id)`; FK `ON DELETE RESTRICT`.

### 2.8 `cart_items`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `cart_id` | BIGINT UNSIGNED | no | — | PK, FK → `cart.id` | `ON DELETE CASCADE` |
| `product_id` | BIGINT UNSIGNED | no | — | PK, FK → `products.id` | one line per product (FR-21) |
| `qty` | INT | no | — | | `CHECK (qty > 0)` |
| `added_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

Constraints: `PRIMARY KEY (cart_id, product_id)`, `CHECK (qty > 0)`, FK `product_id` `ON DELETE RESTRICT`.

### 2.9 `orders`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `customer_id` | BIGINT UNSIGNED | no | — | FK → `users.id` | |
| `fulfillment` | ENUM('delivery','pickup') | no | — | | order-level, BR-10 |
| `delivery_address` | VARCHAR(255) | yes | NULL | | required when `fulfillment = 'delivery'` |
| `created_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

Constraints: `CHECK (fulfillment = 'pickup' OR delivery_address IS NOT NULL)`; FK `ON DELETE RESTRICT`.

No status, no totals — Q18.

### 2.10 `seller_orders` (the leg — Q2)

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `order_id` | BIGINT UNSIGNED | no | — | FK → `orders.id` | |
| `farm_id` | BIGINT UNSIGNED | no | — | FK → `farms.id` | |
| `status` | ENUM('pending','confirmed','preparing','ready','delivered','rejected','cancelled') | no | `'pending'` | | Q8; `ready` labelled by fulfillment type (BR-05) |
| `slot_id` | BIGINT UNSIGNED | **yes** | `NULL` | FK → `pickup_slots.id` | `NULL` on a delivery leg — delivery books no window (Q39); a pickup leg always carries one |
| `fee` | DECIMAL(10,2) | no | — | | snapshot at placement (Q5, BR-16); 0.00 on a delivery leg (Q39); `CHECK (fee >= 0)` |
| `created_at` | DATETIME | no | CURRENT_TIMESTAMP | | |
| `updated_at` | DATETIME | no | CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP | | |

Constraints: `UNIQUE (order_id, farm_id)` (one leg per farm per order, Q2); `CHECK (fee >= 0)`; all FKs `ON DELETE RESTRICT`.

Money is derived (`Σ line_total + fee`), never stored here (Q18).

### 2.11 `order_items`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `seller_order_id` | BIGINT UNSIGNED | no | — | PK, FK → `seller_orders.id` | |
| `product_id` | BIGINT UNSIGNED | no | — | PK, FK → `products.id` | must belong to the leg's farm (BR-08) |
| `qty` | INT | no | — | | `CHECK (qty > 0)` |
| `unit_price_at_sale` | DECIMAL(10,2) | no | — | | snapshot (BR-15); `CHECK (unit_price_at_sale >= 0)` |
| `line_total` | DECIMAL(14,2) | no | GENERATED | — | `GENERATED ALWAYS AS (qty * unit_price_at_sale) VIRTUAL` (Q18, Q26) |

Constraints: `PRIMARY KEY (seller_order_id, product_id)`, `CHECK (qty > 0)`, `CHECK (unit_price_at_sale >= 0)`; FKs `ON DELETE RESTRICT`.

`DECIMAL(14,2)` widens the product term so `qty × price` cannot overflow the declared scale.

### 2.12 `payments`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `seller_order_id` | BIGINT UNSIGNED | no | — | FK, UK → `seller_orders.id` | exactly one payment per leg (FR-55) |
| `method` | ENUM('cod') | no | `'cod'` | | one method (FR-56/58) |
| `status` | ENUM('unpaid','paid') | no | `'unpaid'` | | Q33: `unpaid → paid`, set on `delivered` only |
| `paid_at` | DATETIME | yes | NULL | | set on `delivered`; never cleared — there is no refund state (Q33) |

Constraints: `UNIQUE (seller_order_id)`; FK `ON DELETE RESTRICT`.

**No `amount` column** — derived from the leg total (Q21).

### 2.13 `order_status_history`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `seller_order_id` | BIGINT UNSIGNED | no | — | FK → `seller_orders.id` | |
| `from_status` | ENUM(7) | no | — | | always `OLD.status` |
| `to_status` | ENUM(7) | no | — | | always `NEW.status` |
| `changed_by` | BIGINT UNSIGNED | yes | NULL | FK → `users.id` | NULL when SQL ran outside the app |
| `changed_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

Constraints: `INDEX (seller_order_id, changed_at)`; FK `seller_order_id` `ON DELETE RESTRICT`, `changed_by` `ON DELETE SET NULL`.

Written **only** by `trg_order_status_audit` (Q26); the app principal has `SELECT` only (Q25).
The first row appears at the first transition: a freshly placed leg is `pending` with no history row, and the interface renders its "Placed" entry from `seller_orders.created_at` (Q31). No AFTER INSERT trigger exists.

### 2.14 `audit_log`

| Column | Type | Null | Default | Key | Notes |
|---|---|---|---|---|---|
| `id` | BIGINT UNSIGNED | no | AUTO_INCREMENT | PK | |
| `actor_id` | BIGINT UNSIGNED | yes | NULL | FK → `users.id` | from `@app_actor_id`; NULL for raw SQL (FR-72) |
| `action` | VARCHAR(30) | no | — | | e.g. `LEG_STATUS_CHANGED` |
| `table_name` | VARCHAR(64) | no | — | | |
| `record_id` | BIGINT UNSIGNED | no | — | | generic id reference |
| `detail` | JSON | yes | NULL | | `{from, to, actor_role}` |
| `created_at` | DATETIME | no | CURRENT_TIMESTAMP | | |

Constraints: `INDEX (created_at)`; FK `actor_id` `ON DELETE SET NULL`.

Written **only** by the trigger; `INSERT`/`UPDATE`/`DELETE` revoked from the app principal (Q25).

---

## 3. Cardinality (in words)

1. A user may be a member of zero or more farms; a farm has one or more members (M:N through `farm_members`).
2. A farm offers zero or more products; each product belongs to exactly one farm.
3. A category classifies zero or more products; a product has zero or one category.
4. A farm publishes zero or more pickup slots; each slot belongs to exactly one farm.
5. A customer owns zero or one cart; a cart belongs to exactly one customer.
6. A cart contains zero or more lines; a line belongs to exactly one cart.
7. A product appears in zero or more cart lines; a line names exactly one product.
8. A customer places zero or more orders; an order belongs to exactly one customer.
9. An order has **one or more** legs; a leg belongs to exactly one order.
10. A farm fulfils zero or more legs; a leg belongs to exactly one farm.
11. A slot schedules zero or more legs; **every leg has exactly one slot** (Q22).
12. A leg contains **one or more** order items; an item belongs to exactly one leg.
13. A product is sold as zero or more order items; an item names exactly one product.
14. A leg is settled by **exactly one** payment; a payment belongs to exactly one leg.
15. A leg records zero or more status-history rows; a row belongs to exactly one leg.
16. A user causes zero or more status changes; a row has zero or one actor (NULL outside the app).
17. A user triggers zero or more audit rows; a row has zero or one actor.

---

## 4. Indexes

| Index | Table (columns) | Query it serves | Evidence class |
|---|---|---|---|
| `idx_products_active_farm` | `products (is_active, farm_id)` | catalog listing and farm scoping | measurable (≈400 products, Q26) |
| `idx_products_category` | `products (category_id)` | category filter and per-category reports (Q28) | structural — ≈400 rows; listed for completeness, not for a timing claim |
| `idx_legs_farm_status_date` | `seller_orders (farm_id, status, created_at)` | farmer leg queue | measurable (≈30k rows) |
| `idx_orders_customer_date` | `orders (customer_id, created_at)` | customer order history | measurable (≈20k) |
| `idx_items_product` | `order_items (product_id)` | popular products, never-ordered subquery | measurable (≈60k) |
| `idx_history_leg_date` | `order_status_history (seller_order_id, changed_at)` | leg timeline (FR-37) | measurable |
| `idx_audit_created` | `audit_log (created_at)` | audit browsing at the defense (S15, not built) | structural - 0 rows at seed (the trigger is the only writer), ~60 after the M5-M7 probes, so it scans either way; kept for the log's future size |
| `idx_members_user` | `farm_members (user_id)` | farm-scoping subquery on every farmer/admin request | structural — justify by `EXPLAIN` type |
| `idx_slots_farm_active_date` | `pickup_slots (farm_id, is_active, slot_date)` | the checkout pickup-window picker (FR-49/51) | structural |
| `uq_legs_order_farm` | `seller_orders (order_id, farm_id)` UQ | order detail and leg listing; also serves the `order_id` prefix — why no separate `seller_orders(order_id)` index exists (Q26) | structural |
| `uq_slots_window` | `pickup_slots (farm_id, slot_date, start_time, type)` UQ | blocks duplicate slot windows; also serves the slot-picker prefix (Q27) | structural |
| `uq_cart_customer` | `cart (customer_id)` UQ | cart lookup by customer | structural |
| `uq_payments_leg` | `payments (seller_order_id)` UQ | one payment per leg; also the FK index | structural |
| `uq_users_email`, `uq_categories_name` | unique keys | login, category lookup | structural |
| FK indexes | InnoDB creates one per FK column not covered by a leftmost prefix | FK integrity checks | structural |

No index is claimed as faster without a measurement. `farm_members`, `pickup_slots` and the unique keys are justified by `EXPLAIN` type (`ALL` → `ref`/`range`), not by timing.

M7 measured every row above by making the index `INVISIBLE` and back (`npm run indexes:check`; numbers and plan changes in `PROJECT-PLAN.md` §6 M7). It confirmed three classes and corrected one: `idx_orders_customer_date` is the largest win (orders for one customer 16 → 1 ms; the dormant-customers panel 36,154 → 76 ms, because both of its correlated lookups were scanning `orders` per customer), `idx_history_leg_date` 82 → 1 ms, `idx_items_product` 52 → 23 ms, `idx_legs_farm_status_date` 30 → 2 ms on a farm+status queue. `idx_products_active_farm` is chosen at 400 rows but every catalog shape is 1–3 ms. `idx_slots_farm_active_date` and `idx_members_user` changed the plan and not the timing, as their classes say. `idx_audit_created` is now structural: 60 rows scan either way.

---

## 5. Normalization

**1NF — atomic values, no repeating groups.** The cart and the order never store a list inside a column. A cart is one `cart` row plus one `cart_items` row per product (PK `cart_id, product_id`); an order is one `orders` row plus one `order_items` row per product per leg. A design storing `cart.products = '12x2, 14x1'`, or a wide `orders` row with product columns, would fail 1NF and make quantities impossible to constrain. The per-farm split does the same job for fulfilment facts: one `seller_orders` row per farm instead of repeated farm columns on `orders`.

**2NF — no dependency on part of a composite key.** In `order_items` the key is `(seller_order_id, product_id)`. `qty` and `unit_price_at_sale` depend on the whole key — the quantity of that product on that leg. `farm_id` depends on `seller_order_id` alone, so it is **not** on `order_items`; it sits on `seller_orders`. Same argument one level up: `(order_id, farm_id)` is unique on the leg, and `status`, `slot_id`, `fee` depend on the leg, not on `order_id`.

**3NF — no transitive dependency.** `products` stores `farm_id`, never the farm name or phone; those live in `farms`, so `product → farm → farm_phone` does not exist. `users` stores no farm attributes at all — the farmer relationship is the `farm_members` join, so `user → farm → farm_address` cannot occur. Derived money is not stored: storing a leg total would create `leg → Σ items → total`, which is why totals exist only in views over `qty × unit_price_at_sale` plus `fee` (Q18).

**The two stored money values are not 3NF violations.** `seller_orders.fee` is derivable from `pickup_slots.fee` today, and `order_items.unit_price_at_sale` from `products.price` — but both record the value **at the moment of the business event** (Q5, BR-15/16). Storing the live value instead would silently rewrite historical invoices when a farmer edits a price. They are snapshots, not cached aggregates; no total is stored anywhere.

---

## 6. Invariant → where enforced → evidence

| # | Invariant | Enforced in | Evidence for the defense |
|---|---|---|---|
| 1 | A farmer reaches only their farms (FR-04, BR-09) | app `WHERE farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)` | farmer A gets 0 rows / 404 for farm B |
| 2 | Role authorisation is server-side (FR-05) | app `requireRole()` + DB grants | customer → admin endpoint = 403 and a refused SQL statement |
| 3 | An item's product belongs to the leg's farm (BR-08) | trigger `trg_items_farm_match` (BEFORE INSERT on `order_items`) `SIGNAL 45000` | cross-farm insert rejected |
| 4 | Stock never negative (BR-12) | `CHECK (stock_qty >= 0)` + stock test inside the decrementing `UPDATE` in `sp_place_order` | two sessions on `stock = 1`: one leg, one `INSUFFICIENT_STOCK` |
| 5 | Legal status graph only (BR-01–03, Q32) | `sp_advance_leg` transition table | `pending → delivered` and `preparing → rejected` both refused |
| 6 | Every status change stores old/new/actor/time (FR-37) | trigger `trg_order_status_audit` → `order_status_history` | history rows match the actions taken |
| 7 | Privileged change audited even outside the app (FR-72) | same trigger → `audit_log`; app has no write grant | raw CLI `UPDATE` still writes an audit row |
| 8 | A pickup leg's slot belongs to the leg's farm, matches the type, is active and future (FR-49/51, Q22); a delivery leg has none (Q39) | `sp_place_order` | `SLOT_INVALID` / `SLOT_TYPE_MISMATCH`; a placed delivery leg reads `slot_id IS NULL` |
| 9 | Fee and unit price are snapshots (BR-15/16) | `sp_place_order` writes both; no update path | edit price/fee afterwards → placed leg unchanged |
| 10 | Delivery requires an address (BR-10) | `CHECK (fulfillment = 'pickup' OR delivery_address IS NOT NULL)` | refused insert |
| 11 | One payment per leg (FR-55) | `UNIQUE (seller_order_id)` + `sp_place_order` | 1:1 rows |
| 12 | One leg per farm per order (Q2) | `UNIQUE (order_id, farm_id)` | mixed cart → 1 order, N legs |
| 13 | Totals reconcile (FR-24/65, BR-17) | `v_leg_summary` → `v_order_summary`, `fn_leg_total` | report vs Σ lines + fees = ₱0.00 |
| 14 | Money is exact (NFR-10) | `DECIMAL(10,2)` everywhere; the driver returns strings | no float arithmetic in the app |
| 15 | Admin only by seed (FR-08/10) | app enum on registration + seed-only row | forged `role=admin` ignored |
| 16 | No partial order is expressible (FR-27, Q25) | grant: app has no `INSERT` on `orders`/`seller_orders`/`order_items`/`payments`, only `EXECUTE` | direct `INSERT` refused (err 1142) |
| 17 | Products retired, never deleted (Q10, BR-18) | app `PATCH is_active = 0`; no `DELETE` grant; old legs keep their items | retired product still on old order |
| 18 | Report basis (Q23) | `WHERE status NOT IN ('rejected','cancelled')` in `v_sales_by_day` / `fn_farm_revenue`, dated on the leg | label on screen; rejected leg excluded |
| 19 | One cart per customer (Q6) | `UNIQUE (cart.customer_id)` | second cart insert refused |

---

## 7. Design decisions traceable to rulings

| Ruling | Appears in the model as |
|---|---|
| Q1 | `farms` + `farm_members`; no `farmer_id` on `products` |
| Q2 / Q2b | `seller_orders` is the leg; status, `slot_id`, `fee` and payment all hang off it |
| Q4 | `pickup_slots.farm_id` |
| Q5 | `seller_orders.fee` snapshot |
| Q6 | `cart` + `cart_items` in the DB; `UNIQUE (customer_id)` |
| Q8 | 7-value `status` enum; `ready` is one status, relabelled by `orders.fulfillment` |
| Q9 | Stock mutation only inside `sp_place_order` / `sp_advance_leg` |
| Q11 | `cancelled` is a transition in `sp_advance_leg`, not a separate path |
| Q12 | `DECIMAL(10,2)` for every money column |
| Q13 | free-text `products.unit` |
| Q16 | `categories` lookup table + `products.category_id` |
| Q18 | no total/subtotal columns; `line_total` is derived only |
| Q20 | `sp_place_order(… slots JSON …)`; cart read inside the procedure |
| Q21 | `payments` has no `amount` |
| Q22 | `fee NOT NULL` (0.00 on a delivery leg); `slot_id` is `NULL` on delivery since Q39 |
| Q23 | revenue filter and date axis in the reporting views |
| Q24 | `payments.status` transitions `unpaid → paid` on `delivered` (amended by Q33, which dropped `refunded`) |
| Q25 | app grant = `SELECT` on the transactional tables + `EXECUTE` on procedures |
| Q26 | `line_total` VIRTUAL; trigger writes history + audit; index list in §4; delivery `CHECK`; bcryptjs |
| Q27 | `UNIQUE (farm_id, slot_date, start_time, type)` on `pickup_slots` — duplicate slot windows impossible |
| Q28 | `INDEX (category_id)` on `products`; structural (no timing claim) |
| Q29 | `farms.address` and `farms.phone` are `NOT NULL` |
| Q30 | no schema change — interface ruling only (`DESIGN.md` D-1…D-8) |
| Q31 | `order_status_history` begins at the first transition; no AFTER INSERT trigger, `from_status` stays `NOT NULL` |

---

## 8. Open items

| # | Item | Why it is not resolved here |
|---|---|---|
| OI-1 | ~~`pickup_slots` has no `UNIQUE` on slot windows~~ | **Resolved** (Q27): `UNIQUE (farm_id, slot_date, start_time, type)` |
| OI-2 | ~~No dedicated index for the category filter~~ | **Resolved** (Q28): `INDEX (category_id)`; listed as structural, not claimed as a measured win |
| OI-3 | ~~`farms.address` / `farms.phone` nullability unruled~~ | **Resolved** (Q29): both `NOT NULL`; farmer registration must collect them |
| OI-4 | `users.phone` is `NOT NULL` because FR-01 lists it at registration | confirm the form may not skip it |
| OI-5 | `pickup_slots.capacity` is stored but never enforced (capacity limits are out of scope) | label it "informational" on the slide, or a grader reads it as a broken constraint |
| OI-6 | No audit trigger for price/stock edits; FR-72 is demonstrated on leg status only | accepted scope; say so rather than implying full-table auditing |
| OI-7 | ~~A newly created leg (`pending`) has no `order_status_history` row until its first transition~~ | **Resolved** (Q31): history starts at the first transition. The UI draws the "Placed" row from `seller_orders.created_at`; no AFTER INSERT trigger, no synthetic history row |
| OI-8 | ~~`payments.paid_at` is retained when the status becomes `refunded`~~ | **Resolved** (Q33): no `refunded` state exists. `paid_at` is set once, on delivery |
| OI-9 | ~~Plan §6 M7 calls `products` small while M1 seeds ≈400~~ | **Resolved** — M7 updated in the same pass to separate measurable from structural indexes |
