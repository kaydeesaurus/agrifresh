# AgriFresh — Requirements Baseline

Derived from `docs/AgriFresh.docx` (proposal) and `docs/Final System Presentation Outline.pdf` (rubric), read as text in `docs/_extracted/`. Written 2026-11-14 after the Lead ruled on Q1–Q33; Q34–Q35 (view/function file placement, S10–S12/S14 out of v1) followed and are equally binding; Q36 restored F6 (P1/P2, S10/S11), Q37 added the catalog search, Q38 brought S12 back as create-only, Q39 dropped the delivery window, Q40 removed pickup scheduling and fees entirely (pickup is at the farm) and Q41 added profile/farm editing, local product photos, the two-font wordmark and the shared public header/footer. Those rulings are recorded in `docs/PROJECT-PLAN.md` §10 and are binding here. Documentation index: `docs/README.md`.

**Source codes:** `P:nn` = line in `_extracted/proposal.md` · `O:nn` = line in `_extracted/outline.md` · `Qn` = Lead ruling, plan §10.

**Labels:** **Documented** (in a source, cited) · **Derived** (necessary consequence of a source or a ruling) · **Decision** (a Lead ruling that creates a requirement) · **Proposed** (recommendation, not yet binding).

IDs are stable from this version forward. They do not match the earlier analyst draft, which predates the rulings.

---

## 1. Objectives

| ID | Objective | Metric | Label |
|---|---|---|---|
| OBJ-1 | Make browsing and ordering convenient for customers (P:21, P:27) | First-time customer goes catalog → order in ≤ 6 interactions | Documented intent, proposed metric |
| OBJ-2 | Let farmers manage availability and orders (P:23, P:27) | Concurrent checkouts on the last unit: stock never negative, exactly one leg | Documented intent, proposed metric |
| OBJ-3 | Track sales transactions (P:27) | Report total equals Σ line totals, difference ₱0.00 | Documented intent, proposed metric |
| OBJ-4 | Organise delivery or pickup (P:27, P:61) | 100% of demo legs carry a fulfillment type, and a pickup leg names its farm's address, or the order is refused | Documented intent, proposed metric |
| OBJ-5 | Demonstrate database design, security, advanced SQL, transactions and optimisation (O:7, O:91–206) | Each of the six rubric criteria has a live artifact + captured evidence | Documented (O:91–206) |

OBJ-5 is the objective of the *deliverable*; OBJ-1..4 are the proposal's stated business purpose. They are not the same thing.

---

## 2. Actors and roles

| Actor | Source | Can see | Can change | Label |
|---|---|---|---|---|
| Customer | P:21, P:37 | catalog, own cart, own orders and legs | own account, own cart, own legs while `pending` | Documented |
| Farmer | P:23, P:53, P:57, P:73 | products, legs, reports for farms they are a member of (`farm_members`) | own farms' products and details, leg status | Documented + Q1 |
| Admin | P:37, P:57 | everything | every farm's products, legs, farms, reports | Documented + Q7 |
| Proponents (3) | P:13–17, O:10 | everything | everything | Documented |
| Instructor / panel | O:91–206 | whatever is demonstrated | nothing in the system | Documented |
| Peers | O:76 | presentation and system | nothing in the system | Documented |
| Delivery person | implied by F7 | not a system user | nothing | Derived — external |
| DBA / privileged operator | O:26–28 | grants, schema | grants, schema | Derived — the proponents during the demo |

**"Staff"** appears only as an example inside the rubric (O:27), not as a system requirement. Three app roles are the maximum the project needs; the rubric's intent is satisfied by demonstrating role separation, which three roles plus three DB principals do.

---

## 3. Functional requirements

### F1 — Registration and login

| ID | Requirement | Source | Label | Acceptance (evidenced at) |
|---|---|---|---|---|
| FR-01 | A customer creates an account with email, name, phone and password | P:37 | Documented | New email → login succeeds; duplicate email → field error |
| FR-02 | Login refuses bad credentials without revealing whether the account exists | P:37 | Documented | Wrong password and unknown email give an identical response |
| FR-03 | An admin logs in and reaches platform management | P:37 | Documented | Seeded admin reaches farm/product/leg/report screens |
| FR-04 | A farmer reaches only the farms they are a member of | Q1 | Derived | Farmer A cannot open farm B's product or leg by ID |
| FR-05 | Every protected action is authorised server-side by role | O:29–30 | Documented (rubric) | Customer calling an admin endpoint gets 403, no mutation |
| FR-06 | Passwords stored only as salted hashes | O:36, O:112 | Derived | `SELECT password_hash` shows a bcrypt hash; no plaintext in logs |
| FR-07 | Logout ends the session | P:37 | Derived | Protected page redirects to login after logout |
| FR-08 | Registration may grant `customer` or `farmer` only; `admin` is unreachable from the UI | Q3 | Decision | Forged `role=admin` payload ignored |
| FR-09 | Farmer registration creates user + farm + membership atomically; farm name, address and phone are required (Q29) | Q3, Q29 | Decision | Forced failure mid-registration leaves no `users` row; submitting without a farm address is refused |
| FR-10 | Admin accounts are created by seed/provisioning only | Q3 | Decision | No UI path exists; seed contains the only admin |

### F2 — Product catalog

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-11 | Catalog lists available products with name, image, description, price, stock | P:41 | Documented | ≥ 3 products render all five fields |
| FR-12 | Zero-stock products show as unavailable and cannot be ordered | P:41 | Derived | Add-to-cart on stock 0 is refused |
| FR-13 | Only active products of active farms appear | Q1, Q10 | Derived | Deactivating a farm removes its products from the catalog |
| FR-14 | Each product shows the farm it comes from | Q1 | Derived | Product card displays the farm name |

### F3 — Cart

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-15 | A customer adds a product with a chosen quantity | P:45 | Documented | Line appears with the chosen qty |
| FR-16 | A customer changes a cart line's quantity | P:45 | Documented | Total updates after the change |
| FR-17 | A customer removes a cart line | P:45 | Documented | Line disappears; total updates |
| FR-18 | The cart shows line totals and a cart total before checkout | P:45 | Documented | 3-line cart sums correctly to the cent |
| FR-19 | Quantity above available stock is refused | P:41 | Derived | qty 99 against stock 5 refused, stock unchanged |
| FR-20 | The cart persists across navigation and login sessions | Q6 | Decision | Cart survives a page reload and a re-login |
| FR-21 | One line per product; re-adding increases quantity | P:45 | Derived | Adding the same product twice gives one line, qty 2 |
| FR-22 | Add-to-cart requires a logged-in customer | Q6, P:37 | Derived | Anonymous add redirects to login |

### F4 — Checkout

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-23 | A customer submits an order from the cart | P:49 | Documented | Order appears in history and in each farm's queue |
| FR-24 | Order total = Σ (qty × price) of each leg; there is no fee (Q40) | P:49, Q5, Q40 | Documented + Decision | Screen total equals the stored view total |
| FR-25 | An empty cart cannot be submitted | P:49 | Derived | Refused with a message; no order row created |
| FR-26 | Submission is refused if any line's stock is insufficient | P:41 | Derived | Stock 1, qty 2 → refused, no partial order |
| FR-27 | Order creation is one transaction: order, N legs, items, N payments, stock decrement, cart clear | O:49–57 | Documented (rubric) | Forced failure leaves zero rows and unchanged stock |
| FR-28 | A mixed-farm cart becomes one leg per farm in a single order | Q2 | Decision | 2-farm cart → 1 order, 2 legs, 2 payments |
| FR-29 | The charged unit price is stored on the line | P:57, P:69 | Derived | Price edit later does not change a placed line |
| FR-30 | A new leg starts as `pending` | P:53 | Derived | New leg reads `pending` |
| FR-31 | The cart empties on success and survives failure | P:49 | Derived | Success → empty cart; refusal → cart intact |
| FR-32 | Confirmation shows an order reference and totals | P:69 | Derived | Reference is retrievable later from history |

### F5 — Leg management (the proposal's "order management")

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-33 | A farmer views incoming legs for their farms only | P:53, Q1 | Documented + Derived | Farmer A's queue contains zero of farm B's legs |
| FR-34 | A farmer confirms or rejects a leg | P:53 | Documented | Confirm → `confirmed`; reject → `rejected` with actor logged |
| FR-35 | A farmer advances `pending → confirmed → preparing → ready → delivered` | P:53 | Documented | Walk one leg through all five; timeline shows each |
| FR-36 | Illegal transitions are refused | P:53 | Derived | `delivered → pending` and `pending → delivered` both refused |
| FR-37 | Every status change stores old, new, actor, timestamp | O:37, P:69 | Derived | History rows match the actions taken |
| FR-38 | Rejection is a distinct terminal outcome | P:53 | Derived | Rejected leg cannot be advanced |
| FR-39 | An admin can act on any farm's leg | P:57, Q7 | Derived | Admin sees and confirms legs from both seeded farms |
| FR-40 | Rejection returns the leg's quantities to stock | Q9 | Derived | Stock after reject equals stock before checkout |
| FR-41 | A customer cancels their own leg while `pending`; stock returns | Q11 | Decision | Cancel → `cancelled`, stock restored |
| FR-42 | Legs of one order are independent | Q2 | Decision | One leg delivered while another stays `pending` |

### F6 — Product management

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-43 | A farmer adds a product to their farm | P:57 | Documented | Appears in catalog immediately after save |
| FR-44 | A farmer edits details, price and stock | P:57 | Documented | Catalog reflects both edits |
| FR-45 | A farmer retires a product (`is_active = 0`) | P:57, Q10 | Documented + Decision | Hidden from catalog, unorderable, still on old orders |
| FR-46 | A farmer manages only their farms' products; admin manages all | Q1 | Derived | Farmer A cannot edit farm B's product by ID |
| FR-47 | Price and stock edits do not alter placed legs | P:69 | Derived | Old leg keeps its as-ordered price |

### F7 — Delivery and pickup scheduling

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-48 | A customer chooses delivery or farm pickup | P:61 | Documented | Choice stored on the order and shown to the farmer |
| FR-49 | A pickup order is collected at the farm; checkout names the farm's address and phone. There is no pickup window (Q40) | P:61, Q4, Q40 | Documented + Decision | Checkout shows each farm's address and no scheduling control exists |
| FR-50 | Delivery requires an address; pickup does not | P:61 | Derived | Delivery without address refused; pickup without succeeds |
| FR-51 | Withdrawn by Q40: there are no pickup windows | Q40 | Decision | No `pickup_slots` table or slot route exists |
| FR-52 | Withdrawn by Q40: pickup carries no fee; every leg total is its items | Q40 | Decision | No `fee` column or fee arithmetic exists |
| FR-53 | Fulfillment type and (for pickup) the farm's address and phone are visible to the farmer | P:61, Q40 | Derived | Leg detail shows the type and the collection address |
| FR-54 | A farmer edits the name, address and phone of their own farms; admin for any farm (Q41) | Q1, Q41 | Decision | A new address appears on pickup legs; another farm's id is 404 |

### F8 — Payment

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-55 | Payment is recorded per leg: method, status, `paid_at`; the amount is derived from the leg total | P:65, Q2b, Q21 | Documented + Decision | One payment row per leg; order paid = all legs paid |
| FR-56 | Cash on delivery is the supported method | P:65 | Documented | COD leg completes end to end |
| FR-57 | Payment status is visible on the order for both parties | P:65 | Documented | `paid` shown on customer and farmer views |
| FR-58 | No online payment is taken | Q5, scope | Decision | No gateway call exists; method list has one entry |

### F9 — Order history and tracking

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-59 | A customer lists their own orders, newest first | P:69 | Documented | ≥ 5 seeded orders listed, no other customer's |
| FR-60 | A customer sees the current status of each leg | P:69, Q2 | Documented + Decision | Status matches the farmer's latest change |
| FR-61 | Order detail shows as-ordered prices | P:69 | Derived | Same fixture as FR-29/FR-47 |
| FR-62 | A customer cannot reach another customer's order by changing an ID | O:112–118 | Derived | Foreign order ID → 404, no data |
| FR-63 | The customer-facing order status is rolled up from its legs | Q2 | Decision | Mixed order shows per-leg status, not a single stored value |

### F10 — Reports

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-64 | A report lists orders with customer, date, status, amount | P:73 | Documented | Renders from seed data |
| FR-65 | A report shows sales totals | P:73, Q23 | Documented + Decision | Equals Σ line totals for legs not rejected/cancelled (difference ₱0.00) |
| FR-66 | A report ranks popular products | P:73 | Documented | Top product matches a hand check |
| FR-67 | Reports accept a date range | P:73, O:58 | Derived | Range filter returns only in-range orders and reconciles |
| FR-68 | Farmer reports cover their farms; admin reports cover all | P:73, Q7 | Documented + Decision | Each farmer's total equals the admin total restricted to their farms. The seed gives farm 2 two members, so summing every farmer double-counts it (measured 17,014,301.00 vs 15,448,141.75 on the seeded window) |

### Rubric-derived system requirements

| ID | Requirement | Source | Label | Acceptance |
|---|---|---|---|---|
| FR-69 | Distinct database principals exist for the operational, reporting and privileged access paths (Q25), with showable `GRANT`/`REVOKE`; application roles are enforced in the app, not by one DB user per role | O:26–28, Q25 | Documented (rubric) | `SHOW GRANTS` per user; over-broad statement refused (err 1142) |
| FR-70 | All input-bearing SQL uses bound parameters | O:31–34, O:114–118 | Documented (rubric) | Injection payload refused and logged, no SQL error leaked |
| FR-71 | At least one real, used instance of subquery, view, stored procedure, trigger, function | O:39–46 | Documented (rubric) | One screen or report per feature, each < 30 s to demonstrate |
| FR-72 | Privileged changes are audited by the database, not only the app | O:37 | Derived | Direct SQL update still produces an `audit_log` row |
| FR-73 | Every index has a recorded before/after measurement | O:58–65 | Documented (rubric) | Timing table from seeded volume, with `EXPLAIN` |
| FR-74 | Failures are displayed, not crashed | O:72–74 | Documented (rubric) | Invalid input and refused checkout show a message, no stack trace |
| FR-75 | Seed volume is large enough for index differences to be measurable | O:62–64 | Derived | ≥ 10k orders; benchmark query shows a real delta |
| FR-76 | A signed-in user edits their own full name, phone, email and password; a password change requires the current password (Q41) | Q41 | Decision | Saved values survive a reload; a wrong current password is a field error |
| FR-77 | A product photo is uploaded from S11 and stored under `public/images/products`; `image_url` points at it (Q41) | Q41 | Decision | Uploaded image renders in C1; a non-image is refused |
| FR-78 | Every public page shares one header and footer; the staff rail is unchanged (Q41) | Q41 | Decision | Catalog, cart, checkout, auth and order pages render the same chrome once |
| FR-79 | The wordmark sets "Agri" and "Fresh" in different system fonts; no webfont is loaded (Q41) | Q41 | Decision | Two families in CSS; zero font requests |

---

## 4. Non-functional requirements

**The documents contain zero NFRs.** No performance target, availability, capacity, latency, accessibility, browser scope, retention, backup or privacy statement exists in either file. Everything below is therefore rubric-derived or proposed. Say this openly if asked; do not claim the proposal required it.

### Forced by the rubric (cannot score 85% without these)

| ID | NFR | Basis | Evidence |
|---|---|---|---|
| NFR-01 | Least-privilege DB access; app principal cannot `DROP` or delete orders; reports read via a `SELECT`-only principal | O:26–28 | `GRANT`/`REVOKE` script + a refused statement captured |
| NFR-02 | Credential confidentiality: slow salted hash, never logged or returned | O:36, O:112 | Hash shown in a `SELECT`; wrong password refused |
| NFR-03 | Injection resistance: 100% parameterised, attempt logged | O:31–34, O:116–118 | Payload rejected live in login and search |
| NFR-04 | Transactional integrity: no leg without items, payment and stock decrement | O:49–57 | Forced failure → rollback with row counts |
| NFR-05 | Concurrency correctness: no oversell, loser gets a clear error | O:53–57 | Two sessions on stock 1 → one leg, one refusal |
| NFR-06 | Isolation level chosen and justified, dirty/phantom reads demonstrated | O:55–57 | Side-by-side transcript + written rationale |
| NFR-07 | Measurable query performance: every index has before/after timing | O:58–65 | `EXPLAIN ANALYZE` table |
| NFR-08 | Auditability: DB-level, attributable to actor and time | O:37 | Trigger-written audit rows |
| NFR-09 | Schema–ERD fidelity: deployed schema matches the presented ERD; 3NF demonstrable | O:15–24, O:93–109 | `SHOW CREATE TABLE` against the ERD slide |

### Proposed (good practice, cheap; not graded)

| ID | NFR | Target |
|---|---|---|
| NFR-10 | Exact money | `DECIMAL(10,2)`, no floats |
| NFR-11 | Responsiveness | Catalog and leg lists under 1 s at seed volume |
| NFR-12 | Browser scope | Current Chrome/Edge/Firefox at 1366×768+ |
| NFR-13 | Usability floor | Labelled inputs; errors shown next to the field |
| NFR-14 | No real personal data | Synthetic seed only |
| NFR-15 | Reproducible setup | One command rebuilds DB to demo-ready |
| NFR-16 | Secrets hygiene | `.env` and dumps never committed |

Do not present NFR-10..16 as requirements; defend NFR-01..09.

---

## 5. Business rules

| ID | Rule | Basis | Label |
|---|---|---|---|
| BR-01 | `pending → confirmed → preparing → ready → delivered` only | P:53 | Derived |
| BR-02 | `pending` may go to `rejected` instead of `confirmed` | P:53 ("or reject") | Derived |
| BR-03 | `delivered`, `rejected`, `cancelled` are terminal | P:53 | Derived |
| BR-04 | A leg's status may be changed by a member farmer of its farm or an admin | P:53, Q1 | Derived |
| BR-05 | `ready` is labelled "Ready for Pickup" or "Ready for Delivery" by fulfillment type | P:53, P:61, Q8 | Decision |
| BR-06 | Status changes are never destructive; history is retained | O:37 | Derived |
| BR-07 | **One leg belongs to exactly one farm; an order may hold several legs** | Q2 | Decision |
| BR-08 | Every item in a leg must come from that leg's farm (DB-enforced) | Q2 | Decision |
| BR-09 | A farmer sees no product, leg or revenue figure from a farm they do not belong to | Q1, Q7 | Derived |
| BR-10 | One order = one customer, one fulfillment type, one address; address required for delivery | P:61 | Derived |
| BR-11 | Stock is decremented once, at checkout, inside the transaction | Q9 | Decision |
| BR-12 | Stock may never go below zero; the database refuses it | O:152–156 | Derived |
| BR-13 | Rejected or cancelled legs return their quantities to stock | Q9, Q11 | Derived |
| BR-14 | Stock is not reserved by cart contents | Q6 | Decision |
| BR-15 | The price charged is the price at placement, stored on the line | P:57, P:69 | Derived |
| BR-16 | Pickup carries no fee: every leg's value is its items (Q40) | Q40 | Decision |
| BR-17 | Leg totals are derived: leg total = Σ line_total; order total = Σ leg totals. Nothing is stored twice | Q2, design | Decision |
| BR-18 | Products are retired, never deleted once ordered | Q10 | Decision |
| BR-19 | `price >= 0`, `stock_qty >= 0`, `qty > 0` are DB constraints | design | Derived |
| BR-20 | Customers cannot modify a submitted order; they may cancel a `pending` leg only | Q11 | Decision |
| BR-21 | A customer's session reaches only their own cart, orders and legs | O:112–118 | Derived |
| BR-22 | Registration can create `customer` or `farmer`; `admin` is seed-only | Q3 | Decision |
| BR-23 | A farmer's account is linked to a farm only through `farm_members` | Q1 | Decision |
| BR-24 | Payment becomes `paid` only when the leg is `delivered` (COD collected). A cancelled or rejected leg was never paid and stays `unpaid`; there is no refund state | P:65, Q24, Q33 | Decision |
| BR-25 | A cancelled or rejected leg records its payment state; nothing is silently dropped | P:65 | Proposed |
| BR-26 | Revenue totals are items only — there is no fee; product popularity is measured on quantities | P:73, Q40 | Decision |
| BR-27 | Report revenue counts legs not in (`rejected`, `cancelled`), dated on the leg's `created_at`; the basis is labelled on screen | P:73, Q23 | Decision |

---

## 6. Constraints

| ID | Constraint | Source | Label |
|---|---|---|---|
| CN-01 | MySQL database | P:81 | Documented |
| CN-02 | Next.js for frontend and backend | P:85 | Documented |
| CN-03 | TypeORM was approved as a resource but is **dropped** (Q15); the deviation is accepted (Q17) | P:89, Q15, Q17 | Documented + Decision |
| CN-04 | Grading weights: DB 20, Security 25, Advanced SQL 15, Transactions 15, Indexing 10, Presentation 15 | O:92–206 | Documented |
| CN-05 | Evidence must be shown, not asserted (screenshots, live demos, `EXPLAIN`) | O:46, O:64, O:71 | Documented |
| CN-06 | Peer-feedback integration must be evidenced from checkpoints | O:75–78 | Documented |
| CN-07 | Presentation is time-boxed per section and each section must be separately demonstrable | O:8–83 | Documented |
| CN-08 | Multi-farm marketplace with per-farm legs | Q1, Q2 | Decision |
| CN-09 | No fixed defense date | Lead | Decision |
| CN-10 | Greenfield; no pre-existing code | Lead | Decision |
| CN-11 | Three students build, seed, demo and defend | P:13–17 | Documented |
| CN-12 | Single-machine demo; no deployment criterion in the rubric | O:66–74 | Derived |
| CN-13 | No real customer PII; synthetic seed only (RA 10173 would otherwise apply) | — | Proposed |
| CN-14 | Seven statuses, PHP currency, free-text unit | Q8, Q12, Q13 | Decision |
| CN-15 | MySQL **8.0.16+** required: earlier 8.0 parses and silently ignores `CHECK` constraints. Verified locally: 8.0.42 | O:15–24, Q22 | Derived |

The physical model — 13 tables, keys, `CHECK`/`UNIQUE`/`ON DELETE` behaviour, indexes, cardinality — is normative in `docs/ERD.md` and reflects Q20–Q31 plus Q40. No table or column is defined anywhere else. Interface screens, page routes and user-facing copy are normative in `docs/DESIGN.md` (Q30, Q41); requirement IDs stay here.

---

## 7. Out of scope

**Absent from the documents** (no source mentions them): online payment gateway, SMS/email notifications, courier tracking or maps, mobile app, reviews/ratings, promos or vouchers, multi-currency, tax computation, wishlists, farmer onboarding/verification, returns workflow.

**Excluded by decision** (state as decisions, not gaps): single-farm model (superseded by CN-08), pickup scheduling and fees (dropped by Q40), slot capacity enforcement, delivery-fee logic, route planning, dashboards/charts beyond tabular totals, public deployment/CI, abandoned-cart cleanup, password reset, farm approval workflow.

**Never cut:** anything in the rubric table — DB design, grants/roles, injection defence, the five advanced-SQL features, transaction and isolation demos, index measurements, feedback evidence.

---

## 8. Conflicts between the two documents

| # | Conflict | Status |
|---|---|---|
| C-1 | SQL-injection prevention is headed "(optional)" (O:31) but graded as required (O:114–118) | **Resolved: mandatory.** The rubric governs. Highest-risk misreading in the pack |
| C-2 | Hashing and audit logs are under "(optional) Additional Security Measures" (O:35–38) yet 25% presupposes them | **Resolved: mandatory** (FR-06, FR-72) |
| C-3 | F5 gives confirm/reject to farmers (P:53); F1 gives order management to administrators (P:37) | **Resolved** by Q1/Q7: farmer acts, admin may override |
| C-4 | F6 says "farmers or administrators" as if interchangeable (P:57) | **Resolved**: admin is a superset; farmers are farm-scoped |
| C-5 | "Ready for Pickup" is the only pre-delivery state, but delivery exists (P:61) | **Resolved** by BR-05 (label varies, one internal status) |
| C-6 | F5 says "confirm or reject" but no rejected state is listed (P:53) | **Resolved** by Q8 (`rejected` added; "such as" licenses it) |
| C-7 | Problem statement reads as a marketplace (P:21); solution reads as one farm (P:23) | **Resolved** by CN-08 (multi-farm) — recorded as a deviation |
| C-8 | Feedback "during checkpoints" is graded, but no schedule exists | **Open** — log starts now (Q14) |
| C-9 | F2/F6 display stock but never say ordering reduces it | **Resolved** by BR-11/12 |
| C-10 | F8 says payment "methods" plural but names only COD | **Resolved**: one method (FR-56) |

## 9. Gaps — demanded by the rubric, absent from the proposal

| # | Gap | Status |
|---|---|---|
| G-1 | ERD, 1NF→3NF, keys/constraints, `CREATE TABLE` (20%) | **Authored**: `docs/ERD.md` (Mermaid ERD, 14-table spec, cardinality, indexes, 1NF→3NF, invariant map); `CREATE TABLE` shipped in M1 |
| G-2 | Role types, `GRANT`/`REVOKE`, per-role access | **Authored (M2)**: `db/07_grants.sql` (three principals), `lib/auth.js` `requireRole()`; refusals captured with `ERROR 1142` (`PROJECT-PLAN.md` §6) |
| G-3 | Prepared statements, validation, injection demo | **Authored (M2)**: every query parameterised, per-field validation, injection probe in `scripts/auth-check.mjs` |
| G-4 | Subqueries, views, procedures, triggers, functions | To be authored in M6 |
| G-5 | Commit/rollback, locking, isolation level and why | To be authored in M4 |
| G-6 | Index list, before/after, `EXPLAIN`, justification | To be authored in M7 |
| G-7 | Error-handling demonstration | To be authored with M3/M5 |
| G-8 | Peer-feedback evidence | Log opens now (Q14) |
| G-9 | No performance target exists anywhere | Proposed: ≥ 2× improvement on the benchmark query, `EXPLAIN` type moving from `ALL` to `ref`/`range` |
| G-10 | No data volume exists anywhere | Proposed: ≥ 10k orders, ≥ 30k legs |
| G-11 | Target users are never characterised (O:12) | To be authored for the deck |
| G-12 | Nobody creates the schedules F7 depends on | Closed by Q40: scheduling is dropped, pickup is at the farm |
| G-13 | No field captures a delivery address | Resolved by FR-50 |
| G-14 | Categories appear only in the plan, not in the proposal | **Resolved** (Q16): kept as a lookup table, justified by 3NF — the category string would otherwise repeat on every product row |
| G-15 | A DB cart removes the easiest 1NF example | Resolved: cart/items split *is* the 1NF example, strengthened by per-leg `order_items` |

---

## 10. Traceability summary

- 79 functional requirements: **34 documented** (7 of them rubric-sourced), **31 derived**, **14 decisions**.
- 9 rubric-forced NFRs; 7 proposed NFRs; 0 documented.
- 27 business rules; all derived or decided — the documents state none.
- Every rubric criterion maps to at least one FR (see acceptance columns).

Verified against the built system in `PROJECT-PLAN.md` §6: M1–M7 and the Q36–Q41 additions carry probe evidence. The S15 audit screen (FR-72's UI) remains unbuilt, and slides, screenshots, video and feedback rows are still Lead actions.
