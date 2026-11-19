# AgriFresh — Application Flows

**Status: implemented through M7.** Customer path (catalog with search, cart, checkout, pickup windows, own orders), staff leg management (queue, detail, transitions, cancel), product management and pickup-window publishing are built (Q36-Q39); the S15 audit browser and farm management stay out (Q35). Flows are derived from `REQUIREMENTS.md` (FR/BR ids) and the rulings in `PROJECT-PLAN.md` §10; screen-level layout is **Proposed** and carries no requirement.

Navigation: [`README.md`](README.md) · [`REQUIREMENTS.md`](REQUIREMENTS.md) · [`ERD.md`](ERD.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`API-SPEC.md`](API-SPEC.md) · [`DESIGN.md`](DESIGN.md) · [`CONVENTIONS.md`](CONVENTIONS.md)

---

## 1. Flow index

| Flow | Actor | Covers | FR |
|---|---|---|---|
| AF-1 | Visitor → customer | Register, log in, land on the catalog | FR-01, FR-02, FR-05, FR-07, FR-08 |
| AF-2 | Customer | Browse, filter, add to cart, adjust, review | FR-11–FR-22 |
| AF-3 | Customer | Checkout: fulfillment, address, pickup window, transaction | FR-23-FR-32 |
| AF-4 | Customer | Track an order, see per-leg status, cancel a pending leg | FR-59–FR-63, FR-41 |
| AF-5 | Farmer | Register a farm, publish slots, add and retire products | FR-09, FR-43–FR-54 |
| AF-6 | Farmer / admin | Incoming leg queue, confirm, advance, reject | FR-33–FR-42 |
| AF-7 | Admin | Cross-farm override and farm kill switch | FR-39, FR-13 |
| AF-8 | Farmer / admin | Reports for a date range | FR-64–FR-68 |
| AF-9 | Proponent | Defense-time demonstrations (oversell, injection, rollback) | NFR-03–NFR-06, FR-69–FR-75 |

---

## 2. Route and screen map (**Proposed**)

Screens and routes are owned by `docs/DESIGN.md` (Q30); this table mirrors it. The flows and their guards below are the binding part of this document.

| Screen | Roles | Purpose | Route |
|---|---|---|---|
| Catalog | public | Product grid with farm name, price, unit, stock badge, category filter, description disclosure | `/` |
| Login / Register | public | Customer or farmer registration; `admin` is never offered | `/login`, `/register` |
| Cart | customer | Lines, quantities, totals, "proceed to checkout" | `/cart` |
| Checkout | customer | Fulfillment choice, per-farm pickup window (pickup only), address for delivery, order total | `/checkout` |
| Order detail / confirmation | customer | Order reference, totals, per-leg pipeline, cancel while pending | `/orders/[id]` |
| Order history | customer | Orders newest first, per-leg status | `/orders` |
| Leg queue / detail | farmer, admin | Filter by status, transition buttons, timeline | `/staff/legs`, `/staff/legs/[id]` |
| Products | farmer, admin | Create, edit, retire, adjust stock | `/staff/products`, `/staff/products/[id]` |
| Slots | farmer, admin | Pickup windows per farm with fee (create-only, Q38/Q39) | `/staff/slots` |
| Reports | farmer, admin | Sales, orders, popular products, date range, advanced-SQL panels | `/staff/reports` |
| Farms | admin | Activate/deactivate a farm | `/staff/farms` |
| Audit | admin | Status history and audit log (demonstration surface, D-4) | `/staff/audit` |

Two absences are deliberate (Q30): there is no product detail page (the description opens inside the catalog card) and no farmer or admin dashboard (both land on `/staff/legs`).

No screen exists for payment collection, reviews or settings — those are out of scope (`REQUIREMENTS.md` §7).

---

## 3. AF-1 — Registration and login

```mermaid
flowchart TD
    V[Visitor] --> L{Has account?}
    L -->|no| R{Registering as?}
    R -->|customer| R1[Email, name, phone, password]
    R -->|farmer| R2[Same + farm name, address, phone]
    R1 --> V1[Validate fields<br/>duplicate email = field error]
    R2 --> T[Single transaction:<br/>user + farm + membership]
    T -->|failure| R2
    V1 --> S[Session cookie set]
    T --> S
    L -->|yes| G[Email + password]
    G -->|match| S
    G -->|no match| E[Same generic error for<br/>unknown email and wrong password]
    S --> CAT[Catalog]
```

| Step | Rule | FR |
|---|---|---|
| Registration offers `customer` or `farmer` only | A forged `role=admin` is ignored; no UI path to admin | FR-08, FR-10, BR-22 |
| Farmer registration is atomic | Forced failure mid-way leaves no `users` row | FR-09 |
| Farm name, address, phone are required | Columns are `NOT NULL` | Q29 |
| Login response is identical for both failure modes | No account enumeration | FR-02 |
| Every protected page checks the session server-side | Not a client-side redirect only | FR-05 |
| Logout clears the session | Protected page then redirects to login | FR-07 |

Post-login landing: customer → catalog; farmer and admin → `/staff/legs` (Q30 — there is no dashboard, and `/staff/legs` is the landing for both staff roles). A newly registered farmer is routed to `/staff/products` for the first-run slot callout (`DESIGN.md` S3). **Proposed.**

---

## 4. AF-2 — Browse and cart

1. Catalog lists active products of active farms, each with name, image, description, price, stock and **farm name** (FR-11, FR-13, FR-14).
2. Zero-stock products remain listed, marked unavailable; add-to-cart is refused (FR-12).
3. Optional category filter (M3) and one search box over produce or farm names (Q37). No wishlist.
4. Add-to-cart requires a session; an anonymous click redirects to login and returns to the catalog at that product (FR-22; no product detail page — Q30).
5. Quantity above stock is refused and the cart is unchanged (FR-19). One line per product; re-adding increases the quantity (FR-21).
6. Cart shows line totals and a cart total before checkout (FR-18), computed live, never stored (Q18).
7. The cart survives navigation and re-login (FR-20). It does **not** reserve stock (BR-14) — the last unit can still be sold to someone else between cart and checkout.

Failure branches: retired product (404), inactive farm (product disappears), stock 0 (refused add).

---

## 5. AF-3 — Checkout

```mermaid
sequenceDiagram
    actor C as Customer
    participant UI as Checkout screen
    participant API as POST /api/orders
    participant DB as MySQL
    C->>UI: choose fulfillment (delivery/pickup), pickup window per farm, address
    UI->>API: fulfillment, address, [{farmId, slotId}] (pickup only)
    API->>API: validate fields, resolve session
    API->>DB: CALL sp_place_order(customer, fulfillment, address, slots, OUT order_id)
    activate DB
    Note over DB: START TRANSACTION
    DB->>DB: read cart FOR UPDATE, prices from products
    DB->>DB: group lines by farm → one leg per farm
    DB->>DB: validate stock, address; for pickup the window ownership/type/date
    alt validation fails
        DB-->>API: SIGNAL (reason)
        Note over DB: ROLLBACK — no rows, stock unchanged
        API-->>UI: 409 with code and field
    else valid
        DB->>DB: insert order, legs, items, payments; decrement stock;
        DB->>DB: pickup leg snapshots the window fee, delivery leg stores 0.00; clear cart
        Note over DB: COMMIT
        DB-->>API: order_id
        API-->>UI: 201 order + legs + totals
        UI-->>C: confirmation with reference and totals
    end
    deactivate DB
```

| Rule | FR / ruling |
|---|---|
| The cart and prices are read inside the procedure; the client supplies ids only | Q20 |
| One order, one leg per farm, one payment per leg | Q2, Q2b, FR-28 |
| Order total = Σ(qty × price) + pickup-window fees; a delivery leg's fee is 0.00 | FR-24, Q5, Q39 |
| A pickup window must belong to that leg's farm, match the fulfillment type, be active and future; delivery books none | FR-49, FR-51, Q22, Q39 |
| Delivery requires an address; pickup does not | FR-50, BR-10 |
| Any failure rolls back everything: no order, no leg, no stock change, cart intact | FR-26, FR-27, FR-31, NFR-04 |
| Success clears the cart and shows a reference | FR-31, FR-32 |
| New leg status is `pending` | FR-30 |
| A repeat submit after success yields an empty-cart refusal (cart was cleared) | FR-25, derived |

Concurrency branch (demonstrated in M4, not a UI feature): two customers check out the last unit; the stock test sits inside the decrementing `UPDATE`, so exactly one commit and the other receives `INSUFFICIENT_STOCK`, with its leg absent and stock unchanged (NFR-05, FR-73 evidence).

---

## 6. AF-4 — Order history, tracking, cancellation

1. History lists the customer's own orders, newest first; no other customer's order appears (FR-59).
2. Order detail shows the order reference, totals, as-ordered line prices and the status of each leg (FR-60, FR-61).
3. A mixed-farm order shows per-leg status, not one rolled-up stored value (FR-63). The screen may show a summary chip, but the source is the legs.
4. Payment status per leg is visible to both customer and farmer (FR-57).
5. A customer may cancel a leg only while it is `pending`; stock returns and the leg becomes terminal (FR-41, BR-20).
6. A submitted order cannot be edited (BR-20). Changing an order id in the URL returns 404, not another customer's data (FR-62).

---

## 7. AF-5 — Farmer onboarding, products and slots

1. Farmer registers; user + farm + membership are created in one transaction (FR-09, BR-23).
2. Farmer sees only their own farms (FR-04). Direct access to another farm's product, slot or leg by id is a 404 (FR-46).
3. **Pickup windows first, stock second.** A pickup leg cannot be placed without a window (`slot_id` set for pickup, Q22), so a farm with no active future pickup window cannot sell pickup; delivery needs none (Q39). The seed rolls every farm's pickup windows 30 days forward; a real farmer must publish windows before their first pickup sale.
4. Product create: name, category, unit, price, stock, image URL (FR-43). Appears in the catalog immediately.
5. Product edit: details, price, stock (FR-44). Placed legs keep the price recorded at sale (FR-47, BR-15).
6. Retire: `is_active = false`; gone from the catalog, unorderable, still shown on historical orders (FR-45, Q10, BR-18). Nothing is deleted.
7. Pickup window create: date, window, capacity, fee — the type is fixed at pickup (Q38, Q39). Duplicate windows are refused (Q27). Capacity is informational (out of scope). Fee edits never change placed legs (Q5, BR-16); editing is not built (F3 out, Q35).

---

## 8. AF-6 — Leg queue and status transitions

### 8.1 Leg state machine

```mermaid
stateDiagram-v2
    [*] --> pending: checkout
    pending --> confirmed: farmer / admin confirms
    pending --> rejected: farmer / admin rejects
    confirmed --> rejected: farmer / admin rejects (Q32)
    pending --> cancelled: customer cancels own leg
    confirmed --> preparing: farmer / admin
    preparing --> ready: farmer / admin
    ready --> delivered: farmer / admin (COD collected)
    delivered --> [*]
    rejected --> [*]
    cancelled --> [*]
```

Seven statuses (Q8). `ready` is displayed as **"Ready for Pickup"** or **"Ready for Delivery"** according to the order's fulfillment type — one internal status, not two (BR-05).

Guards:

| Guard | Rule | FR |
|---|---|---|
| Actor must be a member farmer of the leg's farm, or admin | Admin is a superset; farmers are farm-scoped | BR-04, Q1, Q7 |
| Customer may only cancel their own leg, only while `pending` | Cancellation is a transition, not a separate path | FR-41, Q11 |
| Only the listed edges are legal | `pending → delivered`, `delivered → pending`, any transition out of a terminal state is refused | FR-36, BR-01–03 |
| Every accepted change records old, new, actor, timestamp | Written by trigger, not by the app | FR-37, Q26 |
| Reject and cancel return quantities to stock | Restoration is inside the same procedure | FR-40, BR-13 |
| Rejection is allowed from `pending` and `confirmed`, not later | Once packing has started the leg only moves forward | FR-34, Q32 |
| Legs of one order are independent | One leg can be delivered while another is still `pending` | FR-42, Q2 |

### 8.2 Farmer flow

1. Queue lists legs for the farmer's farms only, filterable by status; admin sees all (FR-33, FR-39).
2. Detail shows items, as-ordered prices, fulfillment type with the delivery address or the pickup window, fee, payment status and the history timeline (FR-53, FR-57, FR-37).
3. Farmer confirms or rejects a pending or confirmed leg (FR-34, Q32) or advances it step by step (FR-35). Illegal attempts surface `ILLEGAL_TRANSITION` as a readable message (FR-36, FR-74).
4. Payment becomes `paid` when the leg is marked `delivered` — cash collected on delivery (BR-24, Q24).
5. Reports then reflect the leg (AF-8).

---

## 9. AF-7 — Admin

1. Admin logs in from a seeded account (FR-03, FR-10) and sees every farm's products, slots, legs and reports (Q7).
2. Admin may perform any farmer action on any farm (FR-39), including transitions — the audit row records the admin as actor (FR-37).
3. Admin may deactivate a farm; its products leave the catalog and new orders for it are impossible, while existing legs stand (FR-13, plan risk 7).
4. Admin creates no other admins in the UI — provisioning is seed-only (FR-10).

---

## 10. AF-8 — Reports

1. Choose a date range (FR-67); default is the seeded window.
2. **Sales** - legs not in (`rejected`, `cancelled`), dated on the leg's `created_at`; revenue includes pickup-window fees (delivery legs carry 0.00); the basis is printed on screen (Q23, BR-26/27, FR-65, Q39).
3. **Orders** — customer, date, status, amount (FR-64). A mixed order appears per leg with the leg's amount.
4. **Popular products** — ranked by quantity, not by fee revenue (FR-66, BR-26).
5. Farmer reports cover their farms; admin reports cover all. Each farmer's total equals the admin total restricted to their farms; the seed gives one farm two members, so summing every farmer double-counts it (FR-68).
6. Reports read through the read-only principal over views — a report query cannot mutate anything (Q25, NFR-01).

---

## 11. AF-9 — Defense-time demonstrations

These are flow requirements for the presentation, not user features.

| Demonstration | Script | Evidence | Milestone |
|---|---|---|---|
| Mixed-farm checkout | 2-farm cart → one order, 2 legs, 2 payments, totals reconcile | captured confirmation + row counts | M3, M4 |
| Rollback | force a failure mid-checkout | zero rows, unchanged stock | M4 |
| Oversell | two sessions, `stock = 1` | one leg, one refusal | M4 |
| Isolation | dirty read prevented; non-repeatable read under `READ COMMITTED` | side-by-side transcript | M4 |
| Injection | `' OR 1=1 --` in login and the catalog category filter | refusal captured, no SQL error shown | M2 |
| Privilege refusal | app principal attempts a direct `INSERT` on `orders` | err 1142 | M2 |
| Raw-SQL audit | CLI `UPDATE` on a leg status | `audit_log` row appears | M5 |
| Advanced SQL | one live screen per feature | screen + SQL text | M6 |
| Index effect | `EXPLAIN ANALYZE` before/after | timing table | M7 |

Nothing in this table has been run (`PROJECT-PLAN.md` §7).

---

## 12. Payment lifecycle

```text
unpaid --(leg → delivered)--> paid
```

- Payment rows are created with the leg at checkout, one per leg, method `cod` (FR-55, FR-56, Q2b).
- Only `sp_advance_leg` changes payment state; there is no payment endpoint (BR-24, Q24).
- `paid_at` is set when cash is collected on delivery and is never cleared. There is no `refunded` state (Q33).
- A cancelled or rejected leg was never paid, so its payment stays `unpaid` — there is nothing to reverse. Post-delivery returns are out of scope (plan §2).
- Two states, and no path back from `paid`.

---

## 13. Cross-cutting failure flows

| Situation | User sees | System state | FR |
|---|---|---|---|
| Invalid form input | Message next to the field | Nothing written | FR-74, NFR-13 |
| Checkout with insufficient stock | Which line, requested vs available | No order, no stock change, cart intact | FR-26, FR-31 |
| Checkout with no active future pickup window for a farm (pickup order) | Window-specific refusal | No order | Q22, Q39, FR-51 |
| Illegal status change | "That change is not allowed" | Leg unchanged, history unchanged | FR-36, FR-74 |
| Foreign id in a URL | Not found page | No data returned | FR-62 |
| Expired or missing session | Login page, then return | No mutation | FR-05, FR-22 |
| Injection attempt | Normal validation refusal | No SQL error surfaced; attempt logged | FR-70, NFR-03 |
| Database rejects a write | Generic failure message | Transaction rolled back | FR-27, NFR-04 |

---

## 14. Open questions raised by this document

These are **not** decisions, unless marked resolved. **OQ-4** needs a Lead ruling before the affected work starts; OQ-1, OQ-2 and OQ-3 are resolved.

| # | Question | Why it matters | Affects |
|---|---|---|---|
| OQ-1 | ~~May a farmer reject a leg after confirming it?~~ | **Resolved** (Q32): yes, from `confirmed`. Not from `preparing` or `ready`. Add the edge to `sp_advance_leg`, §8.1 above and `API-SPEC.md` L3. | BR-01/02, FR-34/38, M4 |
| OQ-2 | ~~Is the customer-facing order reference the order id, or a separate human-readable code?~~ | **Resolved** (Q30/D-6): the reference is display-only — `ORD-000123` derived from `orders.id`; no stored column and no schema change. | FR-32, `ERD.md` §2.9 |
| OQ-3 | ~~Should `payments.status = refunded` be reachable at all?~~ | **Resolved** (Q33): removed. Payment is `unpaid` or `paid`; cancel and reject precede payment, so nothing is refunded. Post-delivery returns stay out of scope. | BR-24, Q24, `ERD.md` §2.12 |
| OQ-4 | `users.phone` is `NOT NULL` (FR-01 lists it) — may the registration form skip it? | Already an open item in `ERD.md` OI-4. If not required, the column must allow NULL. | FR-01, `ERD.md` §2.1 |

---

## 15. Traceability

| Flow | Requirements covered |
|---|---|
| AF-1 | FR-01, FR-02, FR-03, FR-05, FR-06, FR-07, FR-08, FR-09, FR-10 |
| AF-2 | FR-11–FR-22 |
| AF-3 | FR-23–FR-32, plus NFR-04/05, BR-11/12/14/16/17 |
| AF-4 | FR-41, FR-57, FR-59–FR-63, BR-20/21 |
| AF-5 | FR-09, FR-43–FR-54, BR-18 |
| AF-6 | FR-30, FR-33–FR-42, BR-01–BR-05, BR-13, BR-24 |
| AF-7 | FR-03, FR-10, FR-13, FR-39, Q7 |
| AF-8 | FR-64–FR-68, BR-26/27, Q23 |
| AF-9 | FR-69–FR-75, NFR-01–NFR-09 |

Every FR in `REQUIREMENTS.md` §3 appears in at least one flow. Every flow maps to a screen set in §2; no screen exists without a flow.
