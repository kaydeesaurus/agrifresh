# AgriFresh — Interface Design

Status: **approved for build**; the catalog, cart, checkout, customer order, staff leg, product, farm, account and public-chrome screens are implemented (M3–M7, Q36–Q41); S15 is not. Screens, copy and tokens are fixed by the Lead's rulings **D-1…D-8** (recorded as Q30 in `PROJECT-PLAN.md` §10), with Q40/Q41 amendments noted here; everything else is a design proposal that build may refine without re-approval.

What this document owns: screen inventory and page routes, navigation and shells, wireframes, components and their states, interaction states, user-facing copy, visual tokens, responsive rules, accessibility targets.
What it does **not** own — cite, never restate: requirements (`REQUIREMENTS.md`), schema (`ERD.md`), endpoints (`API-SPEC.md` C1…), journeys and the leg state machine (`APP-FLOWS.md` AF-1…AF-9), coding rules (`CONVENTIONS.md`).

---

## 1. Design principles

1. **The per-farm split is the product.** A cart can span several farms and becomes one order with one *leg* per farm, each with its own status and payment. A pickup leg names the farm it is collected from. The UI shows that **before** checkout, not after.
2. **The server owns the money.** Totals come from `v_leg_summary` / `v_order_summary`. No arithmetic on money in the browser (NFR-10, Q18).
3. **Every refusal is visible and local.** Stock and race refusals appear next to the cause — never a toast that can be missed, never a stack trace (FR-74, NFR-13).
4. **Each rubric artifact is ≤ 2 clicks from a nav item and demoable in under 30 seconds** (OBJ-5, CN-05, FR-71).
5. **Utility over storefront.** The grade is 85% database (plan §1). Restrained, dense, honest screens.

---

## 2. Actors → surfaces

Follows `REQUIREMENTS.md` §2 with the scoping rules from Q1/Q7. One staff shell; admin-only items appear in it.

| Surface | Customer | Farmer | Admin |
|---|---|---|---|
| Catalog | read + add | read | read |
| Cart, checkout, own orders | full | — | — |
| Legs | own, cancel while `pending` | own farms only | all farms |
| Products, farms | — | own farms only | all farms |
| Reports | — | own farms only | all farms + farm filter |
| Account | own | own | own |
| Audit / status history | — | — | yes (D-4) |

Farm scoping is enforced in the query and the grant, not by hiding nav items. Hiding is cosmetic; the server still refuses (FR-05).

---

## 3. Personas (working assumptions, not validated)

Gap **G-11** — the sources never characterise target users — remains open. These are extrapolated from the proposal's problem statement; no user research was performed.

| Persona | Goal | Constraint that shapes the design |
|---|---|---|
| Customer | Order the usual basket in a couple of minutes from a laptop or phone | Does not know which farm grows what; does not expect two deliveries from one order |
| Farmer | Check the queue between field work, confirm, mark ready | Will not read documentation; one obvious next action per leg |
| Admin | A proponent during the demo, wearing two hats | Same person as the presenter; the safest path must also be the shortest |
| Panel | Never logs in | Judges 85% database work through the screen |

---

## 4. Screens

Sixteen screens plus 4 system states. Fifteen ship (S1-S11, S13, S14, S16, S17), plus the four system states; S15 is the one declared gap. Journeys are in `APP-FLOWS.md` - the demo order (AF-9) and the nav order below match each other.

| ID | Route | Shell | Purpose | FR |
|---|---|---|---|---|
| S1 | `/` | Public | Catalog: search box (produce or farm, Q37), category chips, pagination, qty + add, description disclosure | FR-11, 12, 13, 14, 15, 21, 22 |
| S2 | `/login` | Public | Login; one generic failure message | FR-02, 03, 04, 07 |
| S3 | `/register` | Public | Customer/farmer registration; farm fields on the farmer branch | FR-01, 08, 09, 10 |
| S4 | `/cart` | Customer | Farm-grouped lines, qty edit, remove, subtotal | FR-16…21 |
| S5 | `/checkout` | Customer | Fulfillment, delivery address, each farm's pickup address, place order | FR-23…32, 48…50, 55, 56 |
| S6 | `/orders` | Customer | Own orders newest-first, per-leg chips, empty state | FR-59, 60, 63 |
| S7 | `/orders/[id]` | Customer | Placement banner, per-leg pipeline, timeline, cancel a `pending` leg | FR-32, 41, 60, 61, 62 |
| S8 | `/staff/legs` | Staff | Leg queue: status dropdown, 10 per page, farm column, oldest-first when `pending` | FR-33, 39 |
| S9 | `/staff/legs/[id]` | Staff | Leg detail: customer, items, fulfilment with address or farm pickup details, payment, timeline, one legal action | FR-34…40, 53, 57 |
| S10 | `/staff/products` | Staff | Product list: search, farm column (admin), active/retired/all filter, 10 per page, link to the form | FR-43, 44, 45, 46 |
| S11 | `/staff/products/[id]` (`new` creates) | Staff | Product form including the retire toggle and a local photo upload | FR-43…47, 77 |
| S12 | — | — | **Removed by Q40** — pickup scheduling and fees are gone | — |
| S13 | `/staff/reports` | Staff | One date range feeding: sales totals and per-farm rows, sales by day, popular products, the orders table, low stock, and (admin only) the three subquery panels. Every table pages 10 rows at a time; charts restate the tables; an admin's panels all start hidden, and a panel that is shown is the one that fetches | FR-64…68, 27, 71 |
| S14 | `/staff/farms` | Staff | Farm list and search, 10 per page; add a farm (farmer: theirs from the first insert; admin: unowned); edit name, address and phone | FR-04, 54 |
| S15 | `/staff/audit` | Admin | **Not built — declared gap** — `order_status_history` + `audit_log` browser | FR-37, 72 |
| S16 | `/account` | Any signed-in | Edit full name, phone, email; change password with the current one | FR-76 |
| S17 | `/staff/users` (`/[id]`) | Admin | Account list with search, 10 per page; edit a profile's name, email and phone, and reset its password. Role and status are outside the app's grants (Q41) | FR-39 |
| — | `not-found` | All | "Doesn't exist, or isn't yours" — also the farmer's answer for another farm's leg (FR-04, FR-62) | FR-04, 62 |
| — | `forbidden` | All | Role refusal, reached only by role, not by scoping | FR-05 |
| — | error boundary | All | "Something went wrong. Try again." No stack trace | FR-74 |
| — | loading skeleton | All | Per-route skeleton shells | NFR-11 |

**Deliberately absent:** product detail page (D-1…D-8 bundle, T-1), password reset, notifications, ratings, wishlists, dashboards. Charts are the one addition: bars only, restating the table under them (FR-65…67), never the only place a figure appears. S12 was removed by Q40: there is no schedule or fee anywhere. S15 sits outside the ten required functionalities — it exists as a demonstration surface for FR-72 and must be introduced as such; it is the one declared gap.

---

## 5. Shell and navigation

```
Public shell (signed out, customer, farmer or admin browsing the catalog)
  AgriFresh ▸ Catalog                    [Cart (n)] [Orders] [Name ▾ → Account · Sign out]
  Signed out instead:                    [Log in] [Register]
  Staff browsing:                        [Staff Workspace → /staff/legs]
  Footer: brand line, then Log in · Register when signed out; nothing when signed in

Staff shell (farmer | admin)
  ┌ nav: left rail ≥1024px, top tabs below ┐
  │ AgriFresh                              │
  │  Legs        /staff/legs      (pending count)   ← landing for both roles
  │  Farms       /staff/farms
  │  Products    /staff/products
  │  Reports     /staff/reports
  │  Catalog     /
  │  ── admin only ──
  │  Accounts    /staff/users
  │  Audit       /staff/audit (declared gap)
  │  name · role badge · [Sign out]        │
  └────────────────────────────────────────┘
```

- **No dashboard page.** Farmers and admins land on `/staff/legs`, the only time-sensitive surface.
- Role-aware, not role-separate: one layout, items filtered by `requireRole()`.
- The pending count on **Legs** is the only "notification" — no SMS, no email, no sockets. It refreshes on navigation; the UI must not imply live push.
- Nav order mirrors the demo script (`APP-FLOWS.md` §11) so the presenter moves left to right.
- `/account` (S16) is a signed-in screen for any role, so it renders inside the public shell — the shared header and footer reach it; the staff rail does not.
- Breadcrumbs on staff detail pages only: `Legs ▸ #4521`.

---

## 6. Wireframes

### S1 — Catalog

```
┌────────────────────────────────────────────────────────────────────────────┐
│ AgriFresh   Catalog                            Cart (2)   Orders   Karl ▾  │
├────────────────────────────────────────────────────────────────────────────┤
│ Search [ produce or farm            ] [Search]                             │
│ Fresh from the farm                                       24 of 412 products│
│ (All) (Leafy greens) (Roots & tubers) (Fruits) (Herbs)      ← chips, 1 row │
│ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐                        │
│ │  image   │ │  image   │ │  image   │ │  image   │                        │
│ │ Tomatoes │ │ Kangkong │ │ Carrots  │ │ Lakatan  │                        │
│ │ Sta. Rosa│ │ Sta. Rosa│ │ Baybay   │ │ Baybay   │  ← farm name (FR-14)   │
│ │ ₱65.00/kg│ │ ₱25.00/bu│ │ ₱80.00/kg│ │ ₱50.00/kg│                        │
│ │ 120 in   │ │ 0 in     │ │ 8 in     │ │ 60 in    │                        │
│ │ stock    │ │ stock    │ │ stock    │ │ stock    │                        │
│ │ [-] 1[+] │ │ —        │ │ [-] 1[+] │ │ [-] 1[+] │                        │
│ │ [  Add ] │ │Unavailable│ │ [  Add ] │ │ [  Add ] │                        │
│ └──────────┘ └──────────┘ └──────────┘ └──────────┘                        │
│                                                       ◀ 1 2 3 … 18 ▶       │
└────────────────────────────────────────────────────────────────────────────┘
```

- Card: 4:3 image (`image_url`, else a deterministic placeholder), name (2-line clamp), farm name, price/unit, stock figure, stepper, Add.
- Description opens in a **"Details" disclosure inside the card** — no product route (T-1, Q30). The disclosure renders the description already present in the catalog payload.
- Stock `0` → stepper and Add disabled with an "Unavailable" label; the card stays visible so FR-11's stock field renders for every product.
- 24 per page (D-7), server-rendered. The search form and category chips are plain GET controls that reset to page 1 — they work without client JS, and the `q` box is the text input used for the injection test (Q37, plan M2).
- Retired products and inactive farms are absent (FR-13, FR-45).

### S5 — Checkout

```
┌──────────────────────────────────────────────────┬───────────────────────────┐
│ Checkout                                         │ Your order  2 farms       │
│                                                  │                           │
│ How do you want to receive your order?           │ Sta. Rosa Farm            │
│ ┌ Delivery ─────────┐ ┌ Farm pickup ────────┐    │  Tomatoes 2 kg   ₱130.00  │
│ │ •                 │ │ •                   │    │  Kangkong 1 bu    ₱25.00  │
│ └───────────────────┘ └─────────────────────┘    │                           │
│ Delivery address *                               │ Baybay Farm               │
│ [____________________________________]           │  Carrots 1 kg     ₱80.00  │
│                                                  │ ───────────────────────── │
│ Farm pickup: collect from each farm              │ Total             ₱235.00 │
│ ┌ Sta. Rosa Farm ──────────────────────────┐     │ Payment: Cash on Delivery │
│ │ Brgy. 7, Baybay City · 0917 123 4567     │     │ (paid when a leg arrives) │
│ └──────────────────────────────────────────┘     │                           │
│ ┌ Baybay Farm ─────────────────────────────┐     │ [      Place order      ] │
│ │ Brgy. 2, Baybay City · 0918 765 4321     │     │                           │
│ └──────────────────────────────────────────┘     │                           │
└──────────────────────────────────────────────────┴───────────────────────────┘
```

- Delivery asks for the address and nothing else; pickup lists each farm's address and phone. There is no schedule and no fee (Q40, FR-49, FR-50).
- The farm grouping in the summary is the **primary teaching device** for the leg model: two farms ⇒ two legs, two statuses, two collection points when pickup is chosen. One line above the cards states it: "This order comes from 2 farms. Each farm delivers its own part; all of it goes to the address above." (pickup: "Each farm has its own collection point and status.")
- No fulfilment is pre-selected (D-2), so the address field cannot be flagged before the choice is made.
- No payment control: COD is static text, not a one-option select (FR-58). Amount is never editable.
- Place order stays disabled until fulfilment is chosen and the address exists for delivery. While pending, the button is disabled and relabelled — a duplicate order is worse than a slow one.
- The wordmark in the header is two fonts: "Agri" serif italic, "Fresh" heavy sans (Q41, FR-79).

### S7 — Order detail (also the placement confirmation)

```
Order ORD-000123                      Placed 14 Nov 2026 · 2 legs · ₱235.00
✔ Order placed. Nothing is sent by email or SMS — check this page for updates.

┌ Sta. Rosa Farm ─────────────────────────────────────────────────────────────┐
│ Items ₱155.00 · Delivery to your address                                     │
│ ✔Placed ─ ✔Confirmed ─ ○Preparing ─ ○Ready ─ ○Delivered                      │
│ Payment: Unpaid — cash on delivery                                           │
│ 14 Nov 09:12  Placed     14 Nov 10:02  Confirmed by Sta. Rosa Farm           │
│                                          [ Cancel this leg ]                 │
└─────────────────────────────────────────────────────────────────────────────┘
┌ Baybay Farm ────────────────────────────────────────────────────────────────┐
│ 1 item · ₱80.00 · Delivery to your address                                   │
│ ✔Placed ─ ○Confirmed ─ ○Preparing ─ ○Ready ─ ○Delivered                      │
│ Payment: Unpaid — cash on delivery                                           │
└─────────────────────────────────────────────────────────────────────────────┘
Delivering to: 123 Real St, Tacloban City
```

- One card per leg. **No order-level status badge** — the roll-up is a count ("2 of 3 legs delivered"), never a stored value (FR-63).
- The timeline's first row is synthesised from `seller_orders.created_at`; every later row comes from `order_status_history`. This keeps the schema as approved — see OI-7 in §12.
- Cancel renders only while the leg is `pending`; otherwise a hint line explains why (BR-20).
- Prices are the as-ordered snapshots, footnoted "price when ordered" (FR-61, BR-15).

### S9 — Staff leg detail

```
Legs ▸ #4521                                      Sta. Rosa Farm · Pending
─────────────────────────────────────────────────────────────────────────────
Customer   Karl de Paz · 0917… · order ORD-000123 · 2 previous orders
Fulfilment Delivery to the customer's address
Address    123 Real St, Tacloban City
─────────────────────────────────────────────────────────────────────────────
Item                    Qty      Price      Total
Tomatoes                 2     ₱65.00    ₱130.00
Kangkong                 1     ₱25.00     ₱25.00
Leg total                                 ₱155.00     ← v_leg_summary
Payment  COD · Unpaid
─────────────────────────────────────────────────────────────────────────────
Timeline  14 Nov 09:12 Placed · (no status changes yet)
[ Reject ]                                              [ Confirm ]
```

- Exactly one primary action per status; Reject is outline-danger. The delivered action names the money: "Mark delivered — collect ₱155.00 (cash on delivery)".
- The S9 fixture is the Sta. Rosa leg of S7: ₱155.00 of items = the ₱155.00 leg total; the whole order totals ₱235.00 (S5). A leg total is always Σ line totals (Q18, BR-17). A pickup leg shows the farm's address and phone instead of a delivery address (FR-53, Q40).
- Admin variant adds a Farm column on S8 and a farm line here. A farmer opening another farm's leg gets **404, not 403** (FR-33).
- No rejection-reason field: the schema has none and adding one is a schema change (T-6).

---

## 7. Components

Anything not listed is a one-off inline element. No component library beyond this.

| # | Component | States | Notes |
|---|---|---|---|
| C1 | Public header and footer | signed in / signed out; current page | Cart badge with accessible count text; one chrome for every public page (Q41) |
| C2 | Staff nav | expanded / collapsed (<1024) / admin extras | Badge on Legs = pending count |
| C3 | Product card | available / low stock / unavailable / retired-absent / add-pending | Add success = toast + count change |
| C4 | Qty stepper | default / min 1 / max stock / pending / invalid | Shared by catalog and cart; 40×40 targets |
| C5 | Category chips | all / active / count-zero | Links, not JS filters |
| C6 | Stock badge | in-stock / unavailable | Text + colour, never colour alone |
| C7 | Money display | — | `₱1,234.56`, tabular numerals, `aria-label` with the full value |
| C8 | Status chip | 7 statuses; `ready` renders two labels | Icon + text; label from `orders.fulfillment` |
| C9 | Payment chip | unpaid / paid | "Unpaid — cash on delivery" |
| C10 | Leg panel | pending / in progress / terminal / mixed | Groups items, address or farm pickup details, payment, actions |
| C11 | Timeline | just placed / with events | Semantic `<ol>`, timestamps in `<time>` |
| C12 | (removed by Q40) | — | There is no schedule to pick |
| C13 | Radio card group | unselected / selected / error | Fulfilment |
| C14 | Form field | idle / focused / invalid / required / hint | Label, hint and error bound via `aria-describedby` |
| C15 | Data table | populated / empty / filtered-empty / narrow (stacked) | Fixed sort per screen; no column sorting in v1 |
| C16 | Empty state | — | One sentence and one action |
| C17 | Inline alert | info / warning / error | Errors are also announced |
| C18 | Toast / live region | success / failure | `aria-live="polite"`; anything needing action goes inline, not in a toast |
| C19 | Confirm dialog | default / destructive / working | Focus trapped, Esc closes, focus returns to the trigger |
| C20 | Sticky order summary | desktop rail / mobile bottom bar | Server-computed totals only |
| C21 | Pagination | single page / many pages | Server-side, 24 per page |
| C22 | Farm selector (staff) | one farm / several / all (admin) | Shared by products, farms, reports |
| C23 | Audit row detail | collapsed / expanded | JSON rendered as key/value, never raw |

---

## 8. Interaction states

Global: every submit has idle → pending (label change + disabled) → success or inline error. Every list has empty, filtered-empty and error states. **No optimistic money, no silent success, no double submit.**

| Screen | Empty | Failure (inline) | Success |
|---|---|---|---|
| S1 | "No products in this category yet." + All categories | Catalog query failed → alert with Retry; add refused → "Only 3 left in stock" / "This product is no longer available" | Toast "Added · Cart (3)", count increments, no navigation |
| S2 | — | **"Email or password is incorrect."** — identical for an unknown email (FR-02) | Redirect to `next` or the role landing |
| S3 | — | Field-level; duplicate email; farm address or phone missing (Q29) | Both roles → `/`; the dashboard sends a farmer on to `/staff/legs` |
| S4 | "Your cart is empty" + Browse catalog | Line retired → "Remove to continue"; qty above stock → clamped with a message | Totals update, announced |
| S5 | Redirect to cart | Stock race (names product **and** farm), address missing (delivery), empty cart | Order created → S7 with banner |
| S6 | "No orders yet" + Browse catalog | Query failed → alert | — |
| S7 | — | Cancel refused because the status moved on → re-render with the reason | Chip becomes `cancelled`, stock copy shown |
| S8 | "No pending legs" | Query failed | Row updates after a transition |
| S9 | — | Illegal transition → the server's message ("That status change is not allowed.") inline, the page unchanged until a legal step succeeds | Chip and timeline row update |
| S13 | "No sales in this range", "No products sold in this range", "No orders in this range", "No product is low on stock"; a farmer also gets no subquery panels | Invalid range (from > to) → inline message under the form, no tables; query failed → error boundary | Every panel renders with the basis label and the range visible; each panel names its view/function |
| S15 | "No audit rows" | — | Actor `NULL` renders as "Direct SQL / outside the app" (FR-72) |

A refused checkout is the demo's error-handling evidence (FR-74): a styled inline alert with a cause and a next step, never an HTTP error page.

---

## 9. Copy that matters

| Where | Wording | Why |
|---|---|---|
| Catalog masthead | "Fresh from the farm" / "Tikang han mga manaragna, tikada ha imo lamesa" / "Order fresh produce directly from the beloved farms of Leyte" | The Waray line is the local voice; the English lede below keeps the plain description |
| Login failure | "Email or password is incorrect." | One string for both cases (FR-02) |
| Cart | "Prices and totals are recalculated when you place the order. Items are not reserved until then." | Stock is not reserved before checkout (BR-14) |
| Checkout | "This order comes from 2 farms. Each farm delivers its own part; all of it goes to the address above." | States the leg model once, where it lands (pickup: "Each farm has its own collection point and status.") |
| Farm pickup | "Collect each farm's part from the address shown. Bring your order reference." | There is no schedule and no fee (Q40) |
| Account | "Leave both password fields blank to keep your current password." | A password change needs the current one (FR-76) |
| Product photo | "JPG, PNG or WebP, up to 5 MB." | Local disk upload (FR-77, Q41) |
| Payment | "Cash on delivery. Pay the farmer when you receive this leg." | One method (FR-58) |
| Retire product | "Retire this product? It disappears from the catalog. Existing orders keep their items." | FR-45, FR-47 |
| Reject leg | "Reject this leg? The items go back to stock and the customer is not charged. This cannot be undone." | BR-13, Q24, Q33 |
| Cancel leg | "Cancel this leg? The items go back to stock. This cannot be undone." | Q11 |
| Mark delivered | "Mark delivered — collect ₱155.00 (cash on delivery)." | The money consequence is in the confirm |
| Orders page | "This page doesn't update by itself. Reload to see new statuses." | No notification channel exists |
| Reports basis | "Items only; legs not rejected or cancelled; dated on the leg's created_at (Q23, BR-27, Q40)." | The Q23 basis label, required on screen |

---

## 10. Visual system

**Direction:** a farm-market shelf, not a lifestyle brand. Warm off-white canvas, deep leaf green for primary actions, dense but calm type, money always tabular and right-aligned. No gradients, no hero imagery, no illustration beyond placeholders.

| Token | Value | Use |
|---|---|---|
| `--brand-800` | `#1F4F26` | Primary button background, active nav |
| `--brand-700` | `#2C6B33` | Links, accent |
| `--brand-50` | `#EFF5EC` | Tinted rows, selected chips |
| `--canvas` | `#F7F8F5` | Page background |
| `--surface` | `#FFFFFF` | Cards, tables |
| `--border` | `#DFE3DA` | Dividers, inputs |
| `--ink` | `#1A1D19` | Body text |
| `--ink-muted` | `#5A615A` | Secondary text, hints |
| `--pending` | `#8A5A00` on `#FFF4D6` | Pending |
| `--progress` | `#1B4E7A` on `#E8F1F9` | Confirmed, preparing, ready |
| `--success` | `#1F5C33` on `#E7F3EA` | Delivered, paid |
| `--danger` | `#8E2A22` on `#FBECEA` | Rejected, cancelled, destructive actions |
| `--focus` | `#1B4E7A`, 2px, 2px offset | Every focusable element |

Targets: body text ≥ 4.5:1, UI borders and focus ring ≥ 3:1 against both white and tinted chips. **The hexes were chosen to meet those targets but were never measured (D-3); verify in build and change the value, not the target.**

Type: system UI stack (`-apple-system, "Segoe UI", Roboto, sans-serif`) — no webfont request on a demo laptop. The wordmark is the one exception to a single family: "Agri" is Georgia serif italic and "Fresh" is Segoe UI heavy, both system fonts, so the two-font rule costs zero font requests (Q41, FR-79). Scale 12/14/16/20/24/30, body 16/1.5, headings 600. Money uses `font-variant-numeric: tabular-nums`, right-aligned.

Spacing 4px base (4/8/12/16/24/32/48). Radii 6px controls, 10px cards, pill chips. One elevation level, used only by the sticky summary and dialogs. 12-column grid, max width 1280px, 24px gutters, 24px page padding (16px below 768px).

---

## 11. Responsive behaviour

Baseline is NFR-12: current Chrome, Edge or Firefox at 1366×768 and above. Mobile is not a target; it degrades cheaply because the grid and table patterns are shared.

| Breakpoint | Rules |
|---|---|
| ≥1280 | Catalog 4-up; checkout 2-column (form + 340px sticky summary); staff left rail 240px; full tables |
| 1024–1279 | Catalog 3-up; summary rail 300px; rail 200px |
| 768–1023 | Catalog 2-up; checkout 1-column, summary becomes a sticky bottom bar; staff nav becomes top tabs; tables scroll horizontally inside their card |
| <768 | Catalog 1-up; tables become stacked labelled cards (label above value, no horizontal scroll); nav is a scrolling tab strip; dialogs become full-width sheets |

At 1366×768 verify concretely: ≥ 8 catalog cards without scrolling, the checkout summary fits without internal scroll, and the leg detail's action buttons sit above the fold (demo timing depends on it).

---

## 12. Accessibility

No accessibility NFR exists in the sources; the target is **WCAG 2.2 AA** (proposed, accepted as the usability floor behind NFR-13).

| Area | Requirement |
|---|---|
| Forms | Programmatic label on every input — never a placeholder as label; required marked in text and `aria-required`; errors linked via `aria-describedby`; an error summary at the top of the long forms (S3, S5) linking to each field |
| Errors | Cause and fix in text; colour never the only signal; announced with `role="alert"` |
| Status | Chips carry icon + text; status changes announced (`"Leg status updated to Confirmed"`) |
| Money | Full value in `aria-label`; alignment is decoration, not meaning |
| Qty stepper | Accessible names ("Decrease Tomatoes quantity"); min/max announced; keyboard operable |
| Dialogs | Focus trapped, Esc closes, focus returns to the trigger, destructive action is not the default focus |
| Navigation | Skip-to-content link; `aria-current="page"`; one `h1` per screen; no skipped heading levels |
| Tables | `<caption>` or a labelled heading, `<th scope>`; the stacked fallback keeps label/value association |
| Times | Readable text ("Mon 17 Nov 2026, 08:00–10:00") inside `<time datetime>`; never icon-only |
| Targets | 40×40 minimum for steppers; every link and control outside running text is 44×44 at touch widths (below 768px) |
| Motion | Nothing beyond a 120ms opacity fade; respect `prefers-reduced-motion` |
| Zoom | Usable at 200% zoom and a 320px-wide viewport (reflow) |
| Live regions | Toast and inline alert are separate regions, so a failure is never queued behind a success |
| Images | `alt` = product name + farm; decorative placeholders `alt=""` |

---

## 13. Traceability

| Requirement group | Screens | Status |
|---|---|---|
| F1 registration/login (FR-01…10) | S2, S3 | Covered |
| F2 catalog (FR-11…14) | S1 | Covered; description via disclosure |
| F3 cart (FR-15…22) | S1, S4 | Covered; login gate before add (Q6) |
| F4 checkout (FR-23…32) | S5, S7 | Covered; per-farm grouping and the farm pickup address make FR-24/49 visible |
| F5 legs (FR-33…42) | S8, S9, S7 | Covered; terminal statuses render no action |
| F6 products (FR-43…47) | S10, S11 | Built after the freeze (Q36): list, form, retire toggle, P1/P2; S11 also uploads a photo (P3, Q41) |
| F7 fulfillment (FR-48…54) | S5, S14 | Covered on S5: delivery asks for the address, pickup names each farm's address and phone; there is no schedule or fee (Q40). S14 keeps those details current (F4, Q41) |
| F8 payment (FR-55…58) | S5, S7, S9, S13 | Read-only by design; no method control |
| F9 history (FR-59…63) | S6, S7 | Covered; no order-level status |
| F10 reports (FR-64…68) | S13 | Covered; basis label mandatory |
| FR-69…70, 73, 75 (grants, parameters, indexes, seed) | — | No UI by design; evidenced from SQL/CLI |
| FR-71 advanced SQL | S13 | Covered (M6): five views, two functions and three subquery panels all read by S13 and R1-R5 |
| FR-72 audit | S7, S9 | Trigger-written history renders on the timelines; the `audit_log` browser (S15) is the declared gap |
| FR-74 error handling | All | Inline alerts + error boundary |
| FR-76 profile (Q41) | S16 | Account form; password change needs the current one |
| FR-77 photo (Q41) | S11 | Local upload, JPG/PNG/WebP up to 5 MB |
| FR-78/79 chrome and wordmark (Q41) | All public | One header/footer from the `(site)` layout; two system fonts, no webfont |
| OBJ-1 (≤ 6 interactions to order) | S1 → S7 | 5: Add, Cart, Checkout, Fulfilment, Place order — login is a one-time gate, counted as 6 |

---

## 14. Approved decisions

| # | Decision | Consequence carried by this document |
|---|---|---|
| D-1 | (withdrawn by Q40) there is no pickup schedule to select | Checkout states each farm's collection point instead of a picker |
| D-2 | No fulfilment pre-selected | Address validation cannot fire before the choice exists |
| D-3 | Palette in §10 approved | Contrast ratios must be verified in build; the targets, not the hexes, are the requirement |
| D-4 | S15 audit screen included, labelled a demonstration surface | It sits outside F1–F10 and must be introduced as evidence for FR-72; not built in v1 (Q35), the one declared gap |
| D-5 | Advanced-SQL subquery panels live on S13 | Each panel names the view or function it reads (FR-71) |
| D-6 | Order reference `ORD-000123`, display-only from `orders.id` | No new column; no stored reference |
| D-7 | Catalog page size 24 | Server-side pagination; 4×6 at 1366×768 |
| D-8 | **No** print stylesheet | Report evidence is screenshots in the deck |
| D-9 | Account is S16 `/account`; the header name links there | One page for every role; no separate farmer/admin profile route (Q41) |
| D-10 | Wordmark sets "Agri" and "Fresh" in two system fonts | Zero webfont requests; the two families are a brand decision, not a typographic scale (Q41) |

---

## 15. Assumptions and trade-offs

**Assumptions:** English UI, PHP currency, server-local times, no locale switching. Desktop-first. One staff shell for farmer and admin. Demo-readiness is a design requirement (OBJ-5, CN-05, CN-07). Product images come from `image_url`, which S11 can point at a local upload (Q41), with a deterministic placeholder for the null case.

| # | Trade-off | Gained | Lost |
|---|---|---|---|
| T-1 | No product detail page; description in a card disclosure | Catalog → order stays at ~5 interactions; one less route | Long descriptions are cramped; no per-product deep link |
| T-2 | (withdrawn by Q40) no pickup window to auto-select | — | — |
| T-3 | One generic login error | FR-02 | The familiar "no such account" hint |
| T-4 | Leg-grouped order detail, no order status | Honest to the model (FR-63) | Customers read N chips instead of one badge |
| T-5 | (withdrawn by Q40) no capacity to display | — | — |
| T-6 | No rejection reason | No schema change, no scope creep | A customer sees `Rejected` with no explanation |
| T-7 | No live updates | No websockets or polling | Status changes need a reload; the copy says so |
| T-8 | One reports route holding the SQL surfaces as sections | One route instead of five | Denser than a business report needs |

---

## 16. Open items

| # | Item | Owner |
|---|---|---|
| OI-7 | ~~History starts at the first transition, timeline synthesises "Placed"~~ | **Resolved** (Q31): accepted by the Lead. `01_schema.sql` is unblocked |
| OQ-3 | ~~§9 reject copy promised a refund that never occurred~~ | **Resolved** (Q33): `refunded` removed; the copy now says the customer is not charged. No refund is ever claimed | resolved |
| G-11 | Target users are never characterised in the sources; §3 personas are assumptions | `REQUIREMENTS.md` §9 |
| D-3 | Contrast ratios are unmeasured | Build |
| — | The `/staff` route set replaces the `/farmer` + `/admin` split proposed earlier in `APP-FLOWS.md` §2; that table was corrected in the same pass | corrected |

---

## 17. Risks

1. **Leg-model confusion** is the top product risk. Mitigations are the farm grouping in cart and checkout plus the one-liner above the farm cards. It has not been tested with a real customer.
2. **Catalog size and search**: 400 products are reachable by category paging and the Q37 name/farm search; a leading-wildcard `LIKE` scans the table (1-3 ms at this size) and would need FULLTEXT at scale.
3. **No notifications** means a customer's status only moves when they look; the copy admits this rather than implying live tracking.
4. **Demo timing** — checkout and leg detail must be operable without scrolling at 1366×768; verify in build, not on the slide.
