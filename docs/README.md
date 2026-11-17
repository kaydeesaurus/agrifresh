# AgriFresh — Documentation Index

**Project:** AgriFresh — web-based farm-produce ordering system (IT 313, Eastern Visayas State University).
**Stage:** M6 implemented — 14 tables, 266,264 seeded rows, 5 views and 2 functions. M2 built auth, roles and grants; M3 the catalog, cart and checkout (C1, K1–K4, S1, O1) plus `sp_place_order` in `db/09_routines.sql`; M4 `sp_advance_leg` with the two-session transaction/isolation evidence (`npm run tx:check`, 34/34); M5 both triggers (`db/10_triggers.sql`), the leg and order routes (L1–L3, O2, O3) and the screens S6–S9 (`npm run legs:check`, 38/38); M6 `db/11_views.sql` (five views, two functions, the reporting principal's grants), R1–R3 and screen S13 (`npm run reports:check`, 37/37) alongside `checkout:check` (31/31), `auth:check` (14/14) and `grant:check` (9). No staff product/slot screens (out of v1, Q35) and no audit screen (S15, the declared gap); no rubric evidence captured outside M1–M6. Status claims in these documents mean "designed and approved for build" until a milestone's evidence is recorded in `PROJECT-PLAN.md` §6.
**Date of this revision:** 2026-11-17.

This index is the entry point. Read it before editing any document.

---

## 1. Authority order

Facts are settled in this order. A lower-ranked document never overrides a higher-ranked one.

1. System/safety instructions and the Lead's written rulings.
2. **Lead rulings Q1–Q35** — `PROJECT-PLAN.md` §10. Binding.
3. **`REQUIREMENTS.md`** — requirement IDs, labels and acceptance criteria.
4. **`ERD.md`** — the physical data model. Normative for the schema.
5. The remaining design documents (architecture, API, flows, design, conventions), which must not contradict 1–4.
6. **`_extracted/*.md`** — read-only text dumps of the proposal and the rubric. Evidence of what the sources say, not of what was decided.

Where a document cannot be reconciled with a higher-ranked one, the document is wrong and must be corrected — not reinterpreted.

---

## 2. Documents

| Document | Answers | Authority | Status |
|---|---|---|---|
| [`REQUIREMENTS.md`](REQUIREMENTS.md) | What must the system do? 75 FRs, 9 rubric-forced NFRs, 27 business rules, constraints, conflicts, gaps | Binding | Authored, traced to sources |
| [`ERD.md`](ERD.md) | What is the schema? 14 tables, keys, constraints, indexes, 1NF→3NF, invariant map | Normative for schema | Authored; `01_schema.sql` matches it (M1) |
| [`PROJECT-PLAN.md`](PROJECT-PLAN.md) | How is it built and graded? Rubric reframe, scope, milestones M1–M8, risks, rulings Q1–Q35, deviations | Binding for plan and rulings | M1–M6 implemented; M7–M8 not started |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | How is the system structured? Components, layers, principals, trust boundaries, transaction design, advanced-SQL inventory | Design; derives from 2–4 | Authored; §5 principals, §8 advanced-SQL inventory and §12 quality rows verified through M6 |
| [`API-SPEC.md`](API-SPEC.md) | What is the HTTP contract? Proposed route handlers, roles, errors, FR traceability | **Proposed** — names may change without changing requirements | Auth (A1–A5), F2, K1–K4, S1, O1–O3, L1–L3 and R1–R3 implemented (M2–M6); product and slot routes designed only |
| [`APP-FLOWS.md`](APP-FLOWS.md) | How do users and legs move through the system? Journeys, leg state machine, checkout sequence, payment lifecycle | Design; derives from 2–4 | Authored; journeys as built through M6 |
| [`DESIGN.md`](DESIGN.md) | What does the interface look like and say? 15 screens, routes, navigation, wireframes, components, states, copy, tokens, responsiveness, accessibility | Approved for build by Q30 (D-1…D-8); S10–S12/S14 out of v1 by Q35 | Authored; S1–S9 and S13 built |
| [`CONVENTIONS.md`](CONVENTIONS.md) | How is the code written? SQL/app/naming/money/evidence rules | Binding where marked *Approved*, default elsewhere | Authored (design only) |
| [`_extracted/proposal.md`](_extracted/proposal.md) | Verbatim proposal text (`P:nn` citations) | Evidence only | Generated dump — do not hand-edit |
| [`_extracted/outline.md`](_extracted/outline.md) | Verbatim rubric/outline text (`O:nn` citations) | Evidence only | Generated dump — do not hand-edit |
| `AgriFresh.docx` · `Final System Presentation Outline.pdf` | Originals | Evidence only | Never modified |

Superseded or rejected material belongs in `_extracted/` or is recorded as a deviation in `PROJECT-PLAN.md` §11 — never silently deleted.

---

## 3. Single owner of each fact

Duplication is the main source of contradiction in a pack this size. Each fact is written **once**:

| Fact | Owner | Everywhere else |
|---|---|---|
| Requirement text, IDs, labels, acceptance criteria | `REQUIREMENTS.md` | cite the `FR-`/`BR-`/`NFR-` id |
| Lead rulings | `PROJECT-PLAN.md` §10 | cite `Qn` |
| Table/column/constraint/index design | `ERD.md` | cite the table name; do not restate columns |
| Component, layer, principal and transaction design | `ARCHITECTURE.md` | cite the component or procedure name |
| HTTP surface | `API-SPEC.md` | cite the route |
| User journeys, leg state graph, payment lifecycle | `APP-FLOWS.md` | cite the flow id (`AF-n`) or state name |
| Screens, page routes, layout, components, user-facing copy, visual tokens, accessibility targets | `DESIGN.md` | cite the screen id (`Sn`) or decision (`D-n`) |
| Coding rules | `CONVENTIONS.md` | cite the rule id (`CV-n`) |
| Milestones, evidence map, risks, deviations | `PROJECT-PLAN.md` §6–§11 | cite the milestone (`Mn`) |

Adding detail is allowed; contradicting the owner is not.

---

## 4. Where to look for what

| Task | Start at |
|---|---|
| Defend a rubric section | `PROJECT-PLAN.md` §7 verification map → the named artifact |
| Change the schema | `ERD.md` first, then `REQUIREMENTS.md` if an FR moves, then `01_schema.sql` |
| Add a screen or route | `DESIGN.md` (screen inventory) + `API-SPEC.md` (propose the route) + `APP-FLOWS.md` (propose the flow) |
| Resolve "what did the proposal actually say?" | `_extracted/proposal.md` with `P:nn` citations |
| Resolve "what does the rubric require?" | `_extracted/outline.md` with `O:nn` citations |
| Brief a new contributor | `README.md` → `ARCHITECTURE.md` → `CONVENTIONS.md` |
| Prepare the deck | `PROJECT-PLAN.md` M8 + `APP-FLOWS.md` (transaction and state-machine slides) |

---

## 5. Project snapshot

| Item | Value | Source |
|---|---|---|
| Application roles | 3 — `customer`, `farmer`, `admin` | Q1, Q3 |
| DB principals | 3 — operational (app), reporting (read-only views), privileged (setup/seed/owner) | Q25 |
| Tables | 14 | `ERD.md` |
| Functional requirements | 75 (34 documented, 31 derived, 10 decisions) | `REQUIREMENTS.md` §10 |
| Rubric-forced NFRs | 9 (`NFR-01`–`09`); 7 further NFRs are proposed, not required | `REQUIREMENTS.md` §4 |
| Business rules | 27 (`BR-01`–`27`) | `REQUIREMENTS.md` §5 |
| Lead rulings | 35 (`Q1`–`Q35`) | `PROJECT-PLAN.md` §10 |
| Milestones | M1–M8, rubric-weighted | `PROJECT-PLAN.md` §6 |
| Rubric weights | DB 20, Security 25, Advanced SQL 15, Transactions 15, Indexing 10, Presentation 15 | O:92–206 |
| Implementation evidence | M1: 14 tables, 266,264 rows, setup re-runnable. M2: 3 principals, 14/14 auth probes, 7 DB refusals (`1142`) via `grant:check`. M3: mixed-farm checkout, 31/31 probes via `checkout:check` (one order, two legs, totals to the cent, five refusals writing nothing, a two-line leg, bad ids refused, cleanup asserted). M4: transition graph, stock restore, COD on delivery and scoping, 34/34 via `tx:check` (one leg from a two-customer race, dirty read blocked, `REPEATABLE READ` vs `READ COMMITTED`, a held cart line blocks the checkout, stock and rows restored). M5: both triggers, 38/38 via `legs:check` (farm scope and the 404s, the walk with COD, stock returned on cancel, history and audit rows written by the trigger with the actor's name, no row for a non-status update, a raw SQL change logged without an actor, a cross-farm item refused, order list/detail and the four screens rendered). M6: 5 views + 2 functions, 37/37 via `reports:check` (reporting principal reads the views and is refused the base tables, every view `DEFINER=agrifresh_admin`, both functions equal the views, R1/R2/R3 match hand SQL and farm scope with per-farm equality on all ten farms, an impossible date is a 400, S13 renders the subquery panels for an admin only and keeps the dates on an error) | `PROJECT-PLAN.md` §6 |

---

## 6. Documentation revision log

| Date | Change |
|---|---|
| 2026-11-14 | `REQUIREMENTS.md`, `ERD.md`, `PROJECT-PLAN.md` authored (Q1–Q29 rulings recorded). |
| 2026-11-14 | Created `README.md`, `ARCHITECTURE.md`, `API-SPEC.md`, `APP-FLOWS.md`, `CONVENTIONS.md`. Corrected stale ruling ranges (`Q1–Q19`/`Q1–Q26` → `Q1–Q29`) in the three earlier documents; aligned plan M2 grants with Q25; corrected the business-rule count in `PROJECT-PLAN.md` §11 (26 → 27); corrected the injection-test target in M2 (product search → catalog category filter, since product search is out of scope). |
| 2026-11-14 | Authored `DESIGN.md` and recorded Q30 (D-1…D-8). `APP-FLOWS.md` §2 route map aligned to it: `/staff/*` replaces `/farmer` + `/admin`, product detail and dashboard pages removed. Ruling range widened to Q1–Q30. |
| 2026-11-14 | Recorded Q31 (OI-7 accepted): status history starts at the first transition; no AFTER INSERT trigger. `01_schema.sql` is now unblocked. Ranges widened to Q1–Q31. |
| 2026-11-14 | Consistency pass: aligned `API-SPEC.md` catalog pagination with D-7 and the order reference with D-6 (OQ-2 resolved); added Q27–Q31 to `ERD.md` §7; corrected the staff post-login landing, checkout `CALL` signature and no-product-detail return path in `APP-FLOWS.md` (no dashboard, Q30); deferred checkout re-pricing to `sp_place_order` in `PROJECT-PLAN.md` M3 (Q20) and cross-referenced the flow open questions in plan §9; widened the remaining stale ruling ranges and clarified page-level authorisation and principal-mapping wording (`ARCHITECTURE.md`, `REQUIREMENTS.md` §6); aligned FR-69 with Q25's three access-path principals and `FORBIDDEN`/`NOT_FOUND` with the farm-scope 404 rule; flagged the missing view-only path for R3 in `ARCHITECTURE.md` §8; logged the DESIGN refund-copy conflict in `DESIGN.md` §16 pending a Lead ruling. |
| 2026-11-15 | Consistency pass (evidence: `DESIGN.md` S5/S7/S9 arithmetic; `ARCHITECTURE.md` §8 gap note; Q25 view-only reporting principal). Corrected the S9 leg total ₱155.00 → ₱185.00 and the matching "Mark delivered" copy in §9 (items ₱155.00 + fee ₱30.00; the figure quoted as `v_leg_summary` was the item subtotal, contradicting Q18/BR-17). Named `v_product_popularity` (**Proposed**) to close the standing R3 gap: added to `ARCHITECTURE.md` §8 inventory and `PROJECT-PLAN.md` M6, and cited in `API-SPEC.md` R3. No requirement, ruling, schema or scope change. |
| 2026-11-15 | Recorded Q32 (reject allowed from `confirmed`, not from `preparing`/`ready`) and Q33 (`refunded` dropped; payment is `unpaid`\|`paid`). Updated the leg graph and guards (`APP-FLOWS.md` §8.1, §8.2, §12, §14), the `payments` enum and OI-8 (`ERD.md` §2.12, §6, §7, §8), BR-24/BR-25 (`REQUIREMENTS.md`), the transition table and OQ rows (`API-SPEC.md`), and the payment chip plus reject copy (`DESIGN.md`). Ranges widened to Q1–Q33. |
| 2026-11-15 | **M1 implemented**: `db/01_schema.sql` (14 tables), `db/08_seed.sql`, `scripts/db-setup.mjs`, `npm run db:setup` / `db:counts` (266,264 rows, ~16 s). Seed defects found in review and fixed before the data was treated as evidence: the fee back-fill no longer bumps `updated_at`, `paid_at` matches the delivery timestamp, expired slots are `is_active = 0`, accounts predate their orders, the order date uses `mod 179` so a day's orders hit all ten farms instead of one, live legs are booked 2–4 days out (no expired window, no over-booked one), `updated_at` mirrors the last status change, and no order is dated later than the seed clock. Stage line, document table and §5 evidence row updated; plan §6 M1 marked PASSED. |
| 2026-11-15 | **M2 implemented**: `db/07_grants.sql` (three principals), `lib/{db,http,session,auth}.js`, A1–A5 + F2 route handlers, login/register pages, `scripts/auth-check.mjs`, `npm run dev` / `auth:check`. Two plan assumptions failed against MySQL and were corrected rather than worked around: a table-level `REVOKE` over a schema-level grant is rejected (`ERROR 1147`), so the exclusion is a per-table grant matrix (`PROJECT-PLAN.md` §11.7) with `REVOKE` demonstrated live instead; and `GRANT SELECT` on a view name fails before the view exists, so `agrifresh_ro` holds `USAGE` until M6 creates the views. The three users are dropped and recreated on every run — a schema-level grant survives `DROP DATABASE`, so keeping the users would let a removed privilege linger. `db:setup` stays on `root` (bootstrap needs `CREATE USER`/`GRANT`); the app connects only as `agrifresh_app`. CV-09's TypeScript default was dropped for plain JavaScript. M2 marked PASSED in §6. |
| 2026-11-15 | **M2 review fixes**: A1/A2 now sign the new account in (API-SPEC says the 201 sets the session), A5 returns `farms: [{ id, name }]` at the top level instead of ids nested in `user`, and the F2 farm-scope check follows that shape. `lib/session.js` refuses a `SESSION_SECRET` under 32 characters (a guessable key means forgeable sessions) and `.env.example` no longer ships a working one; capacity and fee are bounded to their MySQL columns (1e21 and 1e30 used to return 500), times are limited to a real clock, `dateStrings` keeps DATE values as strings, and registration rejects passwords bcrypt would truncate at 72 bytes. New `npm run grant:check` re-runs the privilege refusals inside a rolled-back transaction (a denied `DROP TABLE` still triggers MySQL's implicit commit, so DDL runs after the rollback); `auth:check` grew the farm-scope 404 probe (14 checks). |
| 2026-11-16 | **M3 implemented**: catalog (C1), cart (K1–K4), slots (S1), checkout (O1) and `sp_place_order`; S1 + cart/checkout routes and the S1/S4/S5 screens. `sp_place_order` is `db/09_routines.sql` — the definer is created in `07_grants.sql`, so routines cannot live at `04` (deviation §11.8) — and `db:setup` now runs `01..09`. Doc corrections that followed the code: S1's path is the implemented `/api/slots?farmId=` (the documented `/api/farms/{farmId}/slots` never matched F2 either), and C2 was removed because Q30 deleted the product-detail page, so the endpoint would have no caller. `checkout:check` passes 24/24 twice with row counts back at 266,264; M3 marked PASSED in §6. |
| 2026-11-16 | **M3 review fixes**: the stock test moved inside `sp_place_order`'s decrementing `UPDATE` — a locking read that only locked the *short* lines (verified with two sessions: a sufficient cart line stayed writable by the other session) left a check-then-write window whose loser tripped `ck_products_stock` and returned a 500 instead of `INSUFFICIENT_STOCK`; the cart is now cleared only of the lines that were ordered, so a line added from another tab mid-checkout is no longer silently deleted; `cartFor` returns lines and total from one query (`SUM … OVER ()`) so they cannot disagree; K3/K4 reject a non-numeric product id (`Number("abc")` reached MySQL as `NaN` and returned 500); the checkout page shows the error instead of "Loading…" when the cart request fails (a farmer got a permanent spinner), and every client fetch now has a failure path instead of leaving a button disabled forever. `checkout:check` grew five probes (bad ids, a two-line leg) and passes 29/29; `CONVENTIONS.md` and `ARCHITECTURE.md` were corrected to `09_routines.sql`. |
| 2026-11-16 | **M3 review follow-up**: `ARCHITECTURE.md` §7.1 said the procedure locks the cart *and its lines*; it locks the cart row only — verified with two sessions, where a `cart_items` edit went through while the cart row was held. The text now says what the code does, and `09_routines.sql` carries a `shortcut:` note naming the limit (an edit from a second tab inside the transaction can surface as `INSUFFICIENT_STOCK`) and the upgrade point (M4's concurrency work). `checkout:check` now asserts that the products it touched had their stock restored, not just that the row count matches — 30/30. |
| 2026-11-16 | **M4**: `sp_advance_leg` in `db/09_routines.sql` (graph + role, `NOT_FOUND` for out-of-scope reads, stock restore on `rejected`/`cancelled`, COD `paid` on `delivered`; history left to the M5 trigger), and `scripts/tx-check.mjs` as the two-session evidence — 34/34, no dev server, re-runnable. The first run caught a real defect: a customer could confirm, because the edge list ignored the role. The cart row's lines are now locked with it (`SELECT COUNT(*) … FOR UPDATE`), closing the same-customer edit window the M3 follow-up left open; `tx:check` holds an edit on one line and the checkout waits instead of writing, then succeeds once the edit is released. Docs updated: `PROJECT-PLAN.md` §6/§7, `ARCHITECTURE.md` §7.1–§7.3 and §12. |
| 2026-11-16 | **M4 review fixes**: a NULL actor id bypassed the ownership check in `sp_advance_leg` (verified: it cancelled another customer's leg), so an actorless call is now `NOT_FOUND` before the scoping check, and the probe covers it. `tx:check` restores stock and deletes its rows in a `finally`, so a crash no longer leaves the demo with a sold-out product (the failing path is tested by injecting a throw: 42/71 → 42/71, 266,264 rows). Its purge deletes `order_status_history` first, because the M5 trigger's FK is `ON DELETE RESTRICT`. One reject leg now carries two lines, so the multi-row stock return is covered. `sp_place_order`'s unused `actor_id` parameter is gone (signature, route, 4 docs). `ARCHITECTURE.md` §7.1 step 5 now lists the procedure's real order. |
| 2026-11-16 | **M4 review follow-up**: the NULL-actor test now uses a pending leg (it used a delivered one, where the graph already refuses a cancel) and then confirms that leg as the farmer, so the exploit path itself is covered. `sp_advance_leg` sets `@app_actor_id` before its status `UPDATE` — that is the session variable the M5 trigger reads for `changed_by`/`actor_id`, and nothing set it before, so every app action would have been recorded as "Direct SQL". The two probes' identical cleanup moved to `scripts/fixtures.mjs`, so an FK added in M5 is added once. `PROJECT-PLAN.md` §6 now describes the checkout that exists (cart row *and* lines locked, items inserted after the decrement) and the two-line reject leg. Re-run `npm run db:setup` after pulling this — the 09 routine changed. |
| 2026-11-17 | **M5**: `db/10_triggers.sql` (`trg_items_farm_match`, `trg_order_status_audit`), with `db:setup` now running `01..10`. MySQL has no trigger `WHEN` clause, so the status-change test is the body's first `IF` — without it the seed's `updated_at` rewrite (`08_seed.sql`) would forge 30,000 transitions; setup still lands on 266,264 rows with `audit_log` empty and history at 116,595. `lib/legs.js` (L1/L2/O2/O3 share its queries), routes L1–L3 and O2/O3, screens S6–S9 server-rendered from those same queries with one client component for the transition button, and `scripts/leg-check.mjs` — 35/35, re-runnable, asserting the rendered pages as well as the JSON. The first run failed on two probe bugs, not app bugs: it assumed the farm it picked had one farmer and that any other farm id was out of scope, but seed farmer 1 belongs to farms 1 and 2, so "outside the caller's scope" is now "a farm the farmer is not a member of". The queue renders the oldest 100 of a status because L1 has no paging (`shortcut:` in the page). M5 marked PASSED in §6, §7 verification note and the `ARCHITECTURE.md` auditability row updated. |
| 2026-11-17 | **M5 review fixes** (five findings, no new features): S9 linked "Order #N" to `/orders/{id}`, which only a customer or an admin may read, so every farmer got a 404 — the link is now admin-only and plain text otherwise. The status buttons were keyed by target status, so after Confirm the reused Reject button kept its "Updated" state and could not be clicked, blocking the reject-from-confirmed flow (Q32); the key now includes the leg's status. `legs:check` grew from 35 to 38: a non-status update must write no history or audit row, a raw status `UPDATE` must write both with a NULL actor (which also renders as "Direct SQL / outside the app" on S7), and the status-filter check can no longer pass on an empty list. Corrected three texts that credited `db:setup` with proving the triggers: the seed runs before `10_triggers.sql` exists, so it proves neither guard — `leg-check.mjs` does. `/staff/legs` now asks L1 for 100 rows (`listLegs` gained an optional `limit`) instead of loading all 6,001–30,000 and slicing; the page dropped from ~2.1 s to ~1.2 s, and the rest is the missing `seller_orders` index, which is M7's measurement. |
| 2026-11-17 | **M6**: `db/11_views.sql` — five views (`v_leg_summary`, `v_order_summary`, `v_product_stock_alert`, `v_sales_by_day`, `v_product_popularity`), two functions (`fn_leg_total`, `fn_farm_revenue`) and the `agrifresh_ro` grants, all `DEFINER='agrifresh_admin'`. One file at `11`, because a view cannot name a definer that `07_grants.sql` has not created yet and MySQL refuses a grant naming a missing object (Q34) — which also exposed a setup bug: the runner only matched `01..10`, so a file numbered 11 would have been skipped silently. `lib/db.js` gained the reporting pool, `lib/reports.js` the R1–R3 queries, stock alerts and the three subquery panels, `lib/legs.js` now calls `fn_leg_total` instead of duplicating the sum, and S13 renders every panel from one date range. `scripts/reports-check.mjs` passes 33/33 and is read-only. Doc changes: plan §6 M6 status, §7, §10 Q34/Q35, §11.7/§11.8/§11.9; `ARCHITECTURE.md` §5, §8, §9, §12; `API-SPEC.md` §13; S10–S12/S14 marked out of v1 (Q35) and S13 rewritten to the built panels in `DESIGN.md`. The best-seller subquery was rewritten from a per-candidate correlated `GROUP BY` (7.8 s) to two derived aggregates (0.9 s); the rest of the timing is M7's baseline. |
| 2026-11-17 | **M6 review fixes** (four findings, one reverted attempt): `parseRange` now rejects a well-shaped but impossible date (`2026-02-31`) with the same `400 VALIDATION_ERROR` it uses for an inverted range — MySQL's `ERROR 1525` used to reach the client as a 500, on the page as an error screen. The admin "average order value" is gone: it averaged every order while the revenue beside it excludes rejected/cancelled legs, so the two screen numbers disagreed by 16.56 per order (788.97 vs 772.41); `orders` is now `{ count }`. `reports-check` grew to 37/37 and its by-farm check now compares every farm's revenue with `fn_farm_revenue` instead of asserting it is positive; it also asserts the low-stock row, that sales-by-day rows stay in range, that an impossible date is a 400, and that S13 keeps the typed dates on an error. `listOrders` now calls `fn_leg_total`; the same change in `listLegs` was measured and reverted — the function is evaluated per scanned row before grouping, which took the queue from 3.4 s to 8.0 s, so the queue keeps its inline aggregate under a `shortcut:` naming the upgrade point. FR-68's acceptance test was restated in `REQUIREMENTS.md`, `API-SPEC.md` and `APP-FLOWS.md` to the invariant that actually holds (per-farmer equality); the old "sum of farmer totals" wording is false on the seed because farm 2 has two members (17,014,301.00 vs 15,448,141.75). |

---

## 7. Maintenance rules

1. **Design changes:** when a Lead ruling is issued, update `PROJECT-PLAN.md` §10 first, then every document listed in §3 that the ruling touches, then this index if the document set changes.
2. **Implementation changes:** a merged change that alters a table, route, flow or rule updates its owner document in the same change. No "docs later".
3. **Status honesty:** never mark a milestone, requirement or artifact complete without captured evidence. Use **PASSED / FAILED / NOT RUN / BLOCKED / NOT APPLICABLE**, and name the artifact that proves it.
4. **Labels:** keep `REQUIREMENTS.md` labels (Documented / Derived / Decision / Proposed). New material that is neither sourced nor ruled is **Proposed** and cannot be cited as a requirement.
5. **No silent deletion:** removing a ruling, requirement or deviation requires the Lead's approval; record the removal in the revision log instead.
6. **Source dumps stay untouched.** Regenerate from the `.docx`/`.pdf`; never edit `_extracted/` by hand.
