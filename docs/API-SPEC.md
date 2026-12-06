# AgriFresh — HTTP API Specification

**Status: Proposed, partly implemented.** M2 built A1–A5 and F2; M3 built C1, K1–K4, S1 and O1; M5 built L1–L3 and O2–O3 (2026-11-17); after the freeze, Q36 restored F6 and P1/P2 (with S10/S11), Q37 added the catalog search to C1/S1, Q38 put F2 behind screen S12 (2026-11-18), Q40 removed slots and fees with their routes (S1, F2, F3), and Q41 added A6, F4 (farm details) and P3 (photo upload). F1 remains specified only — Q35 dropped its screen, so no route exists. This document fixes the *contract shape* so the app and the evidence agree; endpoint names, paths and payload field names may change without affecting any requirement. Where a rule is binding, the source is cited.

**Binding constraints that this contract must satisfy**

| Constraint | Consequence for every endpoint | Source |
|---|---|---|
| Writes to transactional tables only via procedures | No endpoint performs table DML; checkout calls `sp_place_order`, status change calls `sp_advance_leg` | Q25, FR-27 |
| The client never supplies prices, totals, roles or stock | Requests carry ids and quantities only; the server re-reads prices from `products` and the cart from the DB | Q20, FR-26, FR-29 |
| Every protected action is authorised server-side | Role + farm scope checked in the handler, then again by DB grants | FR-05, NFR-01 |
| No stack traces, no SQL errors surfaced | All failures return the error envelope (§4) | FR-74 |
| Money is exact | Amounts are decimal strings (`"12.50"`), never JSON numbers | Q12, NFR-10 |

**Resource vocabulary.** The database table is `seller_orders`; the domain term — and the term used in these routes — is **leg**. `leg` and `order` appear in URLs; `seller_order` never does. One order has 1..N legs; all status and payment facts hang off a leg (`ERD.md` §2.9).

Navigation: [`README.md`](README.md) · [`REQUIREMENTS.md`](REQUIREMENTS.md) · [`ERD.md`](ERD.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`APP-FLOWS.md`](APP-FLOWS.md) · [`DESIGN.md`](DESIGN.md) · [`CONVENTIONS.md`](CONVENTIONS.md)

---

## 1. Scope of the contract

**In:** registration, profile editing (A6), login/logout, catalog read and search, cart, checkout, order/leg read, leg transitions, product management (P1–P3), farm details (F4), reports.

**Specified but not built (Q35):** the farm list (F1). Its screen is out of v1, so the route does not exist; the section stays as the design record and returns 404 today.

**Out — no endpoint exists for:** pickup scheduling, delivery or pickup fees (Q40), payment collection or refund (payment state is a consequence of a leg transition, BR-24), notifications, wishlists, reviews, capacity reservation, password reset (`REQUIREMENTS.md` §7).

---

## 2. Transport and conventions

| Item | Rule | Label |
|---|---|---|
| Base path | `/api` under the Next.js App Router; JSON request and response bodies | Proposed |
| Auth | Session cookie issued at login, `httpOnly` + signed; sent automatically by the browser | Approved mechanism (M2), cookie name Proposed |
| Roles | `customer`, `farmer`, `admin` — the session's role, never a request field | Approved (Q3, FR-05) |
| Scope | Farmer requests are filtered to farms where `farm_members` lists the user; admin bypasses the filter | Approved (Q1, Q7) |
| Money | Decimal string, PHP, 2 dp | Approved (Q12) |
| Timestamps | `DATETIME`, server-local, exposed as-is; no timezone conversion | Approved (CN-12, `ERD.md` §1) |
| IDs | Opaque integers; a foreign id is a 404, never a 403 with data | Approved (FR-62) |
| Errors | `{ "error": { "code": "...", "message": "...", "fields": {...} } }` | Proposed |
| Validation | Validate at the handler; field errors keyed by field name | Approved intent (FR-74, NFR-13) |
| Pagination / search | Catalog is server-paginated at 24 per page (`?page=`, D-7). The staff lists (legs, products, farms, accounts) are server-paginated at 10 per page and keep their filters in `?page=`. The `q` filter (Q37) matches product name or farm name, case-insensitive, at most 100 characters; `%` and `_` are literal. Filters combine (`q` + `categoryId`). | Approved policy (D-7, Q37), response shape Proposed |
| Idempotency | Checkout is not idempotent; a repeat submit fails with `EMPTY_CART` because the first call cleared the cart | Derived from FR-31 |

### Role shorthand

`public` (no session) · `customer` · `farmer` (member of ≥ 1 farm) · `admin` · `any` (any authenticated role).

---

## 3. Error envelope and codes

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Only 5 left of Tomatoes.",
    "fields": { "qty": "Requested 99, available 5." }
  }
}
```

| Code | HTTP | Meaning | Requirement |
|---|---|---|---|
| `VALIDATION_ERROR` | 400 | Missing or invalid field; `fields` names each one | FR-74 |
| `AUTH_REQUIRED` | 401 | No valid session | FR-22 |
| `INVALID_CREDENTIALS` | 401 | Unknown email **or** wrong password — identical body for both | FR-02 |
| `FORBIDDEN` | 403 | Authenticated, but the session's role may not use this endpoint | FR-05 |
| `NOT_FOUND` | 404 | Missing, retired, outside the caller's farm scope, or otherwise not visible to the caller | FR-62, FR-04 |
| `CONFLICT` | 409 | Duplicate email | FR-01, Q27 |
| `EMPTY_CART` | 409 | Checkout with nothing in the cart | FR-25 |
| `INSUFFICIENT_STOCK` | 409 | Any line exceeds stock; nothing is written | FR-26 |
| `DELIVERY_ADDRESS_REQUIRED` | 400 | `fulfillment = delivery` without an address | FR-50 |
| `PRODUCT_UNAVAILABLE` | 409 | A cart line's product was retired, or its farm switched off, after the line was added; nothing is written | FR-45, FR-13 |
| `ILLEGAL_TRANSITION` | 409 | Target status not reachable from the current one | FR-36, BR-01 |
| `STOCK_RESTORE_FAILED` | 500 | Refusal during reject/cancel restoration; leg unchanged | BR-13 |
| `INTERNAL` | 500 | Unexpected failure; generic message, detail only in the server log | FR-74 |

`STOCK_RESTORE_FAILED` is the only 500 a client can trigger. `INVALID_CREDENTIALS` must not leak which of the two facts failed.

---

## 4. Endpoint index

| # | Method | Path | Roles | Purpose | FR |
|---|---|---|---|---|---|
| A1 | POST | `/api/auth/register/customer` | public | Create a customer account | FR-01 |
| A2 | POST | `/api/auth/register/farmer` | public | Create user + farm + membership atomically | FR-09 |
| A3 | POST | `/api/auth/login` | public | Start a session | FR-02, FR-03 |
| A4 | POST | `/api/auth/logout` | any | End the session | FR-07 |
| A5 | GET | `/api/auth/session` | any | Current user, role, member farms | FR-05 |
| A6 | PATCH | `/api/account` | any | Edit own name, phone, email, password | FR-76 |
| A7 | PATCH | `/api/users/{id}` | admin | Edit another account's name, phone and email, or reset its password | FR-39 |
| C1 | GET | `/api/products` | public | Catalog list (active products, active farms) | FR-11, FR-13, FR-14 |
| K1 | GET | `/api/cart` | customer | Cart with line and cart totals | FR-18, FR-20 |
| K2 | POST | `/api/cart/items` | customer | Add a product or increase its quantity | FR-15, FR-21 |
| K3 | PATCH | `/api/cart/items/{productId}` | customer | Change a line's quantity | FR-16 |
| K4 | DELETE | `/api/cart/items/{productId}` | customer | Remove a line | FR-17 |
| O1 | POST | `/api/orders` | customer | Checkout the cart | FR-23–FR-32 |
| O2 | GET | `/api/orders` | customer, admin | Order history (own / all), newest first | FR-59, FR-62 |
| O3 | GET | `/api/orders/{id}` | customer, admin | Order detail with per-leg status | FR-60, FR-61, FR-63 |
| L1 | GET | `/api/legs` | farmer, admin | Leg queue, scoped by membership | FR-33, FR-39 |
| L2 | GET | `/api/legs/{id}` | farmer, admin, owning customer | Leg detail: items, payment, history, pickup address | FR-53, FR-57 |
| L3 | POST | `/api/legs/{id}/transitions` | farmer, admin, owning customer (cancel only) | Single status-change entry point | FR-34–FR-41 |
| P1 | POST | `/api/products` | farmer, admin | Create a product for a farm | FR-43 |
| P2 | PATCH | `/api/products/{id}` | farmer, admin | Edit details, price, stock, `isActive` | FR-44, FR-45, FR-47 |
| P3 | POST | `/api/products/{id}/photo` | farmer, admin | Upload a local product photo | FR-77 |
| F1 | GET | `/api/farms` | farmer, admin | **Not built (Q35)** — farms the caller may act for | FR-04 |
| F2 | POST | `/api/farms` | farmer, admin | Create a farm; a farmer is joined to it in the same transaction | FR-04, Q41 |
| F4 | PATCH | `/api/farms/{id}` | farmer, admin | Edit a farm's name, address and phone (membership-scoped) | FR-54 |
| R1 | GET | `/api/reports/sales` | farmer, admin | Sales totals for a date range | FR-65, FR-67 |
| R2 | GET | `/api/reports/orders` | farmer, admin | Order list for a date range | FR-64, FR-67 |
| R3 | GET | `/api/reports/popular` | farmer, admin | Products ranked by quantity | FR-66, BR-26 |
| R4 | GET | `/api/reports/stock` | farmer, admin | Low-stock panel on its own | FR-67 |
| R5 | GET | `/api/reports/admin` | admin | The three subquery panels on their own | FR-71 |

---

## 5. Auth

### A1 · `POST /api/auth/register/customer`

```json
{ "email": "a@example.com", "fullName": "Ana Reyes", "phone": "09171234567", "password": "..." }
```

`201` → sets session cookie, returns `{ "user": { "id", "email", "fullName", "role": "customer" } }`.
`409 CONFLICT` duplicate email · `400 VALIDATION_ERROR`.
Role is always `customer`; a `role` field in the body is ignored (FR-08).

### A2 · `POST /api/auth/register/farmer`

```json
{ "email": "...", "fullName": "...", "phone": "...", "password": "...",
  "farmName": "Hilltop Farm", "farmAddress": "Brgy. 7, Baybay City", "farmPhone": "09181234567" }
```

`201` → session + `{ user, farm: { id, name } }`. One transaction creates `users`, `farms`, `farm_members`; a failure leaves no `users` row (FR-09). `farmAddress` and `farmPhone` are required (Q29, `farms.address/phone NOT NULL`).

### A3 · `POST /api/auth/login`

`{ "email", "password" }` → `200` session + user, or `401 INVALID_CREDENTIALS` with an identical body for unknown email and wrong password (FR-02). A seeded admin reaches the management screens (FR-03). Rate limiting is not in scope.

### A4 · `POST /api/auth/logout` → `204`, cookie cleared. A protected page then redirects to login (FR-07).

### A5 · `GET /api/auth/session`

`200` → `{ "user": { id, email, fullName, role }, "farms": [{ id, name }] }` where `farms` is the membership list (empty for customers). `401` when unauthenticated. This is the client's only source of role and scope (FR-05, FR-04).

### A6 · `PATCH /api/account`

```json
{ "fullName": "Ana Reyes", "phone": "09171234567", "email": "ana@example.com",
  "currentPassword": "...", "newPassword": "..." }
```

`200` → `{ user: { id, email, fullName, phone, role } }`. Name, phone and email are required on every call; `currentPassword` and `newPassword` are optional and only read together. A new password must be 8–72 bytes and the current one is verified with bcrypt; a wrong one is `400 VALIDATION_ERROR` with `fields.currentPassword`. A duplicate email is `409 CONFLICT` with `fields.email` (FR-76). The column grants stop the route at `role` and `is_active` (Q41).

### A7 · `PATCH /api/users/{id}` (admin)

`{ "fullName": "Ana Reyes", "phone": "09171234567", "email": "ana@example.com", "newPassword": "..." }`

`200` → `{ user: { id, fullName, phone, email } }`. Admin only (`403` for every other role, including the account's owner). Same validation as A6; `newPassword` is optional and, when sent, sets the password without the current one (a support reset, Lead order). A duplicate email is `409 EMAIL_TAKEN` with `fields.email`; sending the account's own current email is accepted. A missing id is `404 NOT_FOUND`. `role` and `is_active` are not editable here — the column grant refuses them (Q41).

---

## 6. Catalog

### C1 · `GET /api/products?q=&categoryId=&farmId=&page=`

`200` → `{ "items": [ ... ], "page": 1, "pageSize": 24, "total": 412, "totalPages": 18 }`, where each item is `{ id, name, description, unit, price, stockQty, imageUrl, available, isActive, category: { id, name }, farm: { id, name } }`. `page` defaults to 1; page size is fixed at 24 (D-7). `isActive` is always `true` here — the C1 filter only returns active products — but P1/P2 return the same item shape, retired included.

- `q` (Q37) keeps products whose name **or** farm name contains it, case-insensitive; a blank `q` is ignored. It is parameterised, so a payload is text; `%` and `_` are escaped to literal characters; longer than 100 characters is cut.

- Only `products.is_active = 1` on `farms.is_active = 1` (FR-13).
- `available` is `stockQty > 0`; a zero-stock product is still listed and marked unavailable (FR-12).
- Farm name is always present on the card (FR-14).
- Public: browsing needs no session; adding to the cart does (FR-22).

---

## 7. Cart (customer only)

Cart is persisted in the DB and survives navigation and re-login (FR-20). Stock is not reserved (BR-14).

### K1 · `GET /api/cart`

```json
{ "items": [ { "productId": 12, "name": "Tomatoes", "unit": "kg", "qty": 2,
               "unitPrice": "45.00", "lineTotal": "90.00", "stockQty": 5,
               "farm": { "id": 3, "name": "Hilltop Farm" } } ],
  "total": "90.00" }
```

Totals are computed from live `products` values, never stored (Q18, FR-18).

### K2 · `POST /api/cart/items`

`{ "productId": 12, "qty": 2 }` → `200` cart.

- One line per product; adding again increases quantity (FR-21).
- Resulting quantity above `stock_qty` → `409 INSUFFICIENT_STOCK`, cart unchanged (FR-19).
- Retired product, or inactive farm → `404 NOT_FOUND` (FR-45, FR-13).

### K3 · `PATCH /api/cart/items/{productId}` — `{ "qty": 3 }`; same stock rule; `qty` must be ≥ 1 (use K4 to remove).

### K4 · `DELETE /api/cart/items/{productId}` → `200` cart without the line (FR-17).

---

## 8. Pickup

There is no pickup endpoint: Q40 removed scheduling and fees, so a pickup order is collected at the farm. Checkout shows each farm's address and phone from the cart, and the leg detail repeats them (FR-49, FR-53).

---

## 9. Checkout and orders

### O1 · `POST /api/orders`

```json
{ "fulfillment": "delivery",
  "deliveryAddress": "123 Rizal St., Baybay City" }
```

`201`:

```json
{ "order": { "id": 9021, "reference": "ORD-009021", "fulfillment": "delivery",
             "createdAt": "2026-11-14 10:02:11",
             "total": "431.50",
             "legs": [ { "id": 15002, "farm": { "id": 3, "name": "Hilltop Farm" },
                         "status": "pending", "total": "250.00" } ] } }
```

Behaviour, all inside `sp_place_order` (Q20, FR-27, FR-28):

- Cart read from the DB inside the procedure; request prices and quantities after the fact are ignored.
- One leg per farm present in the cart; one `payments` row per leg, `status = unpaid` (FR-55, Q2b).
- Total = Σ(`qty × price`) over every leg; there is no fee (FR-24, Q40). Totals are derived, never stored (Q18).
- Stock checked and decremented in the same transaction; the cart cleared only on success (FR-26, FR-31).
- `reference` is the display reference derived from `orders.id` (`ORD-` + zero-padded id, D-6); the schema has no reference column and no separate code is stored (`ERD.md` §2.8).
- A line whose product is now retired, or whose farm is now inactive, refuses the whole order with `PRODUCT_UNAVAILABLE` rather than silently ordering the rest (FR-45, FR-13). The app cannot create that state — K2 checks both on add — so the check covers a line retired after it was added.

Errors: `EMPTY_CART`, `PRODUCT_UNAVAILABLE`, `INSUFFICIENT_STOCK`, `DELIVERY_ADDRESS_REQUIRED`, `INTERNAL`. Any failure leaves zero rows and unchanged stock (FR-27, NFR-04).

### O2 · `GET /api/orders`

`200` → array of order summaries, newest first: `{ id, reference, createdAt, fulfillment, total, legs: [{ id, farm, status, total }] }`. Customer sees only their own (FR-59); admin sees all (FR-39, Q7). Order roll-up is computed from legs, never stored (FR-63).

### O3 · `GET /api/orders/{id}`

Order detail with per-leg status, as-ordered line prices, pickup address (or delivery), payment status and history. `404` for another customer's order id (FR-62). No line total may change when a farmer later edits a price (FR-29, FR-47, FR-61).

---

## 10. Legs

### L1 · `GET /api/legs?status=&farmId=`

`200` → `{ legs, limit }`: the queue for the caller's farms (`farm_members`), or all farms for an admin (FR-33, FR-39). Filters: `status` (one of the seven), `farmId` (must be permitted). Farmer A never sees farm B (FR-04, BR-09). Oldest first, at most `limit` (100) rows. The S8 screen pages its own queue 10 at a time; this JSON endpoint still returns the newest `limit` rows without an `offset` (Q35).

### L2 · `GET /api/legs/{id}`

`200` → `{ id, orderId, farm, status, statusLabel, fulfillment, address, total, payment: { status, paidAt }, items: [{ productId, name, qty, unitPriceAtSale, lineTotal }], history: [{ from, to, changedBy, changedAt }] }`. A pickup leg carries the farm's name, address and phone instead of a window (Q40).
`statusLabel` renders `ready` as "Ready for Pickup" or "Ready for Delivery" from the order's fulfillment (BR-05). Access: member farmer, admin, or the owning customer — a customer sees their own leg only (FR-53, FR-57, FR-62).

### L3 · `POST /api/legs/{id}/transitions`

`{ "toStatus": "confirmed" }` → `200` updated leg. This is the **only** status-change entry point; it calls `sp_advance_leg` (FR-36).

| Caller | Allowed target | Guard |
|---|---|---|
| Farmer (member), admin | `confirmed`, `rejected` from `pending`; `rejected`, `preparing` from `confirmed`; `ready` from `preparing`; `delivered` from `ready` | Membership; graph (Q32) | 
| Customer (owner) | `cancelled`, from `pending` only | Ownership; graph | 

Every accepted transition writes old/new/actor/time through the trigger (FR-37) and applies the stock/payment consequences (FR-40, FR-41, BR-13, BR-24). Anything else → `409 ILLEGAL_TRANSITION`. `rejected`, `cancelled`, `delivered` are terminal (BR-03).

`sp_advance_leg` enforces this table and `POST /api/legs/{id}/transitions` (L3) calls it; the procedure landed in M4, the route in M5.

---

## 11. Product management — P1, P2 and P3 (built)

Q36 restored F6 after the freeze: S10 (`/staff/products`) and S11 (`/staff/products/[id]`, `new` creates) render these two routes, and `npm run products:check` is the evidence. A product is never deleted and `farmId` is not patchable, so a product never changes farm.

### P1 · `POST /api/products` (farmer, admin)

`{ "farmId": 3, "categoryId": 2, "name": "Kangkong", "description": "...", "unit": "bundle", "price": "15.00", "stockQty": 40, "imageUrl": "/produce/kangkong.jpg" }`

`201` → the same item shape as C1. A farmer may only target a farm they are a member of (FR-46); admin any (FR-39); another farm's `farmId` is `404 NOT_FOUND`, not `403`, so the response never confirms the farm exists. Appears in the catalog immediately (FR-43). `name` ≤ 150, `unit` ≤ 20, `price` a decimal string ≥ 0 with at most two decimals (Q12), `stockQty` a whole number ≥ 0, `categoryId` an existing id or `null`; a bad field is `400 VALIDATION_ERROR` with the per-field map.

### P2 · `PATCH /api/products/{id}` (farmer, admin)

Any subset of `name`, `description`, `unit`, `price`, `stockQty`, `categoryId`, `imageUrl`, `isActive`. `200` → the C1 item shape.

- A product outside the caller's farms, or one that does not exist, is `404 NOT_FOUND` (FR-46). A body with no known field is `400 VALIDATION_ERROR`; an invalid field is the same 400 with `fields`.
- `price`, `stockQty` changes never touch placed legs — the line keeps `unit_price_at_sale` (FR-47, BR-15).
- `isActive: false` retires the product: hidden from the catalog, unorderable, still visible on old orders (FR-45, Q10, BR-18). A retired product can still be edited and re-activated. **Products are never deleted**; no `DELETE` route exists.

### P3 · `POST /api/products/{id}/photo` (farmer, admin)

Multipart body with one `photo` file. `200` → `{ imageUrl: "/images/products/product-<id>-<timestamp>.<ext>" }`, and `products.image_url` is set to it. JPG, PNG or WebP up to 5 MB; anything else is `400 VALIDATION_ERROR` with `fields.photo`. The same farm scope as P2, and another farm's product is `404` (FR-77). The file is written to `public/images/products` — local disk, so this is not valid on a read-only or serverless deployment (Q41).

---

## 12. Farms (management) — F2 and F4 are built; F1 is not (Q35)

### F1 · `GET /api/farms` (farmer, admin) — **not built (Q35)**. `[{ id, name, address, phone, isActive }]`, membership-scoped; admin sees all.

### F2 · `POST /api/farms` (farmer, admin)

`{ "name": "Hilltop Farm", "address": "Brgy. 7, Baybay City", "phone": "09181234567" }`

`201` → `{ farm: { id, name, address, phone } }`. All three are required, with the F4 length limits; a bad field is `400 VALIDATION_ERROR` with `fields`. A farmer's new farm is joined to them in the same transaction, so it never lands in a state they cannot see; an admin creates a farm with no member attached and it becomes visible to whoever is added to it in the database (Q41).

### F4 · `PATCH /api/farms/{id}` (farmer, admin)

`{ "name": "Hilltop Farm", "address": "Brgy. 7, Baybay City", "phone": "09181234567" }`

`200` → `{ farm: { id, name, address, phone } }`. All three are required; `name` ≤ 120, `address` ≤ 255, `phone` ≤ 20; a bad field is `400 VALIDATION_ERROR` with `fields`. A farmer may edit only a farm they belong to, an admin any farm; another farm's id is `404 NOT_FOUND` (FR-54, Q41). The new address and phone are what a pickup customer is shown. `is_active` stays out of this route: the column grant refuses it, and the kill switch has no screen (Q35).

---

## 13. Reports

All five accept `?from=YYYY-MM-DD&to=YYYY-MM-DD`; without a range they default to the seeded window. Farmer reports cover the caller's farms; admin reports cover all farms. Each farmer's total equals the admin total restricted to their farms (FR-68); summing every farmer can double-count a farm with two members, which the seed has.

| Endpoint | Returns | Basis |
|---|---|---|
| R1 `GET /api/reports/sales` | `{ from, to, basis, legs: n, revenue: "…", byFarm: [...], days: [...], orders }` | Legs not in (`rejected`, `cancelled`), dated on the leg's `created_at`; revenue is items only; basis labelled in the response and on screen (Q23, Q40, BR-26/27). `byFarm[].revenue` is `fn_farm_revenue`; `days` is the latest 30 active days from `v_sales_by_day`, oldest first so a chart reads left to right; `orders` is `{ count }` from `v_order_summary` for an admin, `null` for a farmer (an order total would include another farm's legs) |
| R2 `GET /api/reports/orders` | `{ from, to, limit, rows: [...] }` — one row per leg: customer, date, leg status, amount | FR-64. A mixed order appears once per leg, with the leg's amount — the order-level amount is the sum of its legs. `rows` is the newest `limit` (100) legs in the range; the response says so |
| R3 `GET /api/reports/popular` | Products ranked by quantity sold, not by revenue; read from `v_product_popularity` so the view-only reporting principal reaches it (Q25) | FR-66, BR-26 |
| R4 `GET /api/reports/stock` | `[{ productId, farm, product, unit, stock }]`, low stock first | FR-67. The low-stock panel exists on its own so S13 can fetch it when it is shown; read from `v_product_stock_alert` |
| R5 `GET /api/reports/admin` | `{ inactiveCustomers: [...], neverOrdered: [...], bestSellers: [...] }` | FR-71, admin only (`403` otherwise). The three subquery panels, each limited to 20 rows; read from base tables, so the operational principal |

The `basis` field exists because Q23 requires the basis to be stated, not implied. R1–R4 read through the read-only principal over the reporting views and functions (Q25, NFR-01). The three subquery panels on S13 (customers inactive 30+ days, products never ordered, best seller per farm) are R5: they read base tables, so they run on the operational principal and only an admin may see them.

---

## 14. Invariants this contract must never leak

| # | Invariant | Why the contract enforces it |
|---|---|---|
| 1 | No price, total or stock figure accepted from a client | Q20, FR-29; a tampered body must be inert |
| 2 | No `role` accepted at registration | FR-08; `admin` is seed-only |
| 3 | No status write outside L3 | FR-36; one owner of the graph |
| 4 | No `DELETE` on products, orders or legs | FR-45, Q10, NFR-01; retirement only |
| 5 | No cross-customer id access | FR-62; 404, not 403 |
| 6 | No payment write endpoint | BR-24; payment is derived from the leg's state |
| 7 | No error detail from the database | FR-74; generic message plus a server log entry |

---

## 15. Open questions (not decided here)

| # | Question | Detail |
|---|---|---|
| OQ-1 | ~~Is `rejected` reachable after `confirmed`?~~ | **Resolved** (Q32): yes. `confirmed → rejected` is legal; `preparing`/`ready` cannot be rejected. |
| OQ-2 | ~~What is the customer-facing order reference?~~ | **Resolved** (Q30/D-6): display `ORD-000123`, derived from `orders.id`; no stored column and no schema change. The API returns the formatted string in `reference`. |
| OQ-3 | ~~When is `payments.status = refunded` actually reachable?~~ | **Resolved** (Q33): never — the value is removed. Payment is `unpaid` or `paid`. |

None of these blocks M1. OQ-2 is resolved by D-6; OQ-1 and OQ-3 by Q32 and Q33.
