# AgriFresh — 5-Minute Demo Run Sheet

The demo is the rubric's VII (key features tied to database operations, validation, failure
handling). Everything below was run against this repository; the click labels are the ones in the
code, and the SQL is copy-paste.

Target: **4:40 of content**, leaving a buffer. Two people is easier than one: one drives, one
narrates ("this order is two rows in `seller_orders`" while the other clicks).

## Before you start

| Check | Command / action |
|---|---|
| Database up and seeded | `npm run db:setup` (~25 s; 13 tables, 262,044 rows) |
| Dev server up | `npm run dev` → <http://localhost:3000> |
| Farm details current (only needed for the pickup aside) | the seed supplies each farm's address and phone; edit them at `/staff/farms` if needed |
| Customer cart is empty | reset below |
| Browser profiles | one normal window (customer), one incognito window (farmer01), admin in whichever is free — three logins in one window costs about 20 s of the 5 minutes |
| Zoom | 125–150% so the panel reads the statuses and totals |

**Reset the demo customer's cart** (the probes leave lines behind; a half-filled cart makes the
checkout beat unpredictable):

```sql
DELETE ci FROM cart_items ci JOIN cart c ON c.id = ci.cart_id WHERE c.customer_id = 12;
SELECT COUNT(*) FROM cart_items ci JOIN cart c ON c.id = ci.cart_id WHERE c.customer_id = 12; -- 0
```

**Reset after a rehearsal:** the cart empties itself on a successful checkout, so nothing is needed
for the cart. Two things do accumulate: pending legs and `audit_log` rows. Pending legs are the one
to watch — the queue shows the **oldest 100** of a status, and the new legs sit at the bottom. At 32
pending legs today there is room; after ~60 rehearsals the new leg falls off the list and you must
use the SQL route in step 7 (or re-seed). Check the number before you start, because it only grows:

```sql
SELECT status, COUNT(*) FROM seller_orders WHERE farm_id IN (1, 2) GROUP BY status; -- pending: 32
```

**Accounts**

| Role | Email | Password |
|---|---|---|
| customer | `customer0001@example.test` | `Password123!` |
| farmer (farms 1 and 2) | `farmer01@agrifresh.test` | `Password123!` |
| admin | `admin@agrifresh.test` | `Password123!` |

Do **not** run `npm run indexes:check` (5 minutes) or `npm run db:setup` while presenting, and do
not edit a file while recording — the dev server reloads the page mid-sentence.

## Run sheet

| Time | Beat | What to say (one line) |
|---|---|---|
| 0:00 | Catalog, signed out | "Public catalog, 24 products a page, no JavaScript needed to browse." |
| 0:15 | Sign in as the customer | "Prepared statement, bcrypt compare — the email is data." |
| 0:40 | Add Pechay (farm 1), then page 2, add Pechay (farm 2) | "Same vegetable, two farms, two prices, two stocks." |
| 1:00 | Cart | "Grouped by farm, because one farm becomes one leg." |
| 1:15 | Checkout: Delivery, address, Place order | "One order, two legs — the procedure does that, not the page. Delivery books no window, so no fee." |
| 2:00 | Confirmation `ORD-…` | "Two legs, two addresses, both unpaid COD. Total is the items alone." |
| 2:20 | Your orders → the new order | "The order is one row; the work is two rows." |
| 2:30 | Farmer window: Legs → pending, jump to bottom | "Only farms 1 and 2 — the queue is scoped by membership, in SQL." |
| 3:00 | Open the new leg, Confirm | "One legal edge; the trigger writes history and audit for me." |
| 3:30 | Customer tab, reload the order | "Farm 1 confirmed, farm 2 still pending — that is the whole point." |
| 3:40 | Reports (farmer window) | "Each panel names the view or subquery it reads." |
| 4:20 | Sign out, login `'OR'1'='1@mail.test` / `x` | "401. The payload is a string, not a predicate." |
| 4:35 | Done | — |

If you are ahead, add the farm-scope 404 (step 7b) — it is the strongest single authorization beat.

## Steps in detail

### 1. Catalog (0:00)

`/` — signed out. Point at the category chips, the stock badge, and the farm name on each card
("Abucay Fresh Harvest"). Scroll to prove the grid is server-rendered: no spinner.

### 2. Sign in (0:15)

`/login` → `customer0001@example.test` / `Password123!`. The button says **Sign in**.

### 3. Build a mixed-farm cart (0:40)

- On page 1, find **Pechay** (₱28.75, farm 1) → **Add**. The control becomes "Added. View cart".
- Click **Next** at the bottom of the page → scroll to the 17th card: **Pechay** (₱25.00, farm 2) →
  **Add**. It is the only Pechay on that page; page 1's Pechay was farm 1.
- The two Pechays are the same name and a different price: that is the mixed-farm point in one
  glance. One priced item per farm is enough; do not add more.

### 4. Cart (1:00)

`/cart` — two sections, "Abucay Fresh Harvest" and the second farm. Say the sentence about legs
here, then click **Proceed to checkout**.

### 5. Checkout and transaction (1:15)

`/checkout`:

1. **Delivery** (radio). The address box appears.
2. Type any address, e.g. `123 Demo St, Abucay`.
3. Two farm sections appear, each listing its items and "Delivered by this farm to your address." Say
   why: delivery is the address alone — there is no schedule and no fee (Q40).
4. **Place order**. The totals block shows Items = Total and "Payment: Cash on Delivery".

While it submits, narrate the procedure: cart locked `FOR UPDATE`, one leg per farm, guarded stock
`UPDATE … WHERE stock_qty >= qty`, price snapshot, payment row, one `COMMIT`. If a grader asks about
pickup, switch the radio to **Farm pickup**: each farm's collection address and phone appear, with
no schedule and no fee (Q40).

### 6. Confirmation (2:00)

The confirmation replaces the form in place (no redirect) at `/checkout`: **Order ORD-…**, "2 legs",
each leg with its farm, status and total. Say the reference out loud — it is `ORD-` plus the
zero-padded order id, and it is the only handle the customer gets ("nothing is sent by email or SMS").

Then, at 2:20, **Catalog → Your orders** and open the newest order (`/orders/<id>`): two cards, each
with "Delivery to your address", its leg total, "Unpaid — cash on delivery", and a
timeline that starts at "Placed" (no history row until the first transition, Q31). Keep this tab; you return to it in
step 7.

### 7. Farmer confirms one leg (2:30)

In the incognito window, sign in as `farmer01@agrifresh.test`.

**Primary route:** **Legs** → the **pending** tab. The list is oldest-first; press `End` to reach
the bottom, where the two new legs are. (32 pending legs for farms 1–2 today, so both are on the
page.)

**Fallback if the leg is not on the page** — the cap is 100 oldest, and rehearsals add legs:

```sql
SELECT so.id, so.farm_id, so.status
FROM seller_orders so
JOIN orders o ON o.id = so.order_id
WHERE o.customer_id = 12 AND so.status = 'pending'
ORDER BY so.id DESC;
```

Open `/staff/legs/<id>`. Say why you needed it: "the queue is oldest-first with a 100 cap; paging
is a declared limit."

On the leg page, press **Confirm**. Then:

- the timeline gains "Confirmed" with the actor's name — written by `trg_order_status_audit`;
- switch to the customer tab and reload: farm 1 is **Confirmed**, farm 2 is still **Pending** —
  one order, two realities. This is the beat to leave on screen while you talk.
- `audit_log` gains a row (before/after count is a nice 10-second aside):

```sql
SELECT COUNT(*) FROM audit_log;                      -- 0 on a fresh db:setup; +1 per transition
SELECT action, actor_id, record_id, detail FROM audit_log ORDER BY id DESC LIMIT 1;
```

It is 0 because the seed writes no audit rows on purpose — the trigger is the only writer (`08_seed.sql`).
It grows as the demo runs, and the repository probes also leave rows behind; a probe's raw `UPDATE`
writes them with a `NULL` actor, which renders like outside tampering. So do not read the count as
"changes made today" — read the action, the record and the actor.

### 7b. Optional: the farm-scope 404 (15 s)

Log out, sign in as `farmer03@agrifresh.test` (farm 3 — not farmer02, who owns farm 2 and would be
allowed), open the same `/staff/legs/<id>` URL →
**404**. "A leg outside your farms is not forbidden, it does not exist." Do not explain the code;
the 404 is the explanation.

### 7c. Optional: the Q41 surfaces (20 s)

Open **Farms** in the staff window (`/staff/farms`) and change a farm's phone, or open `/account`
as any role and change the full name; on the product form, upload a small image. One line: "edits are
column-granted — `role`, `is_active` and any other column are outside the app's reach." Every public
page already shows the shared header, footer and two-font wordmark.

### 8. Reports (3:40)

`/staff/reports` in the farmer window — the panels are scoped to farms 1 and 2. Each panel heading
names the view or subquery it reads; say that, not the SQL. If an admin window is already signed in,
switch to it for the **Advanced SQL** section (dormant customers, never ordered, best-seller per
farm); otherwise describe those panels from the deck rather than burning 30 s on a login.

If a report takes a second or two, that is honest: R2/R3 aggregate 30,000 legs — the measured
numbers are in the deck (slide VI.2), and the slow ones are reported, not hidden.

### 9. Injection (4:20)

Sign out → `/login` → email `'OR'1'='1@mail.test`, password `x` → **401**. Then close on the
sentence: "the query is prepared; there is no string concatenation to escape."

Do not type `' OR 1=1 --` here: the email field is `<input type="email">`, so the browser refuses a
payload with spaces before it is ever sent, and the panel sees a validation bubble instead of the
401. The quotes-only form is accepted by the field and rejected by the server — which is the point.
(Checked on the running app: 401 `INVALID_CREDENTIALS`.)

Type it once in the browser you will present from during rehearsal: the server half is verified, but
whether the field accepts the quotes is the browser's email rule, which no probe here tests.

## Failure handling — what to show if something goes wrong

| If this happens | Show instead | Line |
|---|---|---|
| dev server is down | run `npm run dev`, reload | "One process to start." |
| catalog empty | `npm run db:setup` (25 s) | "The seed is re-runnable." |
| cart has leftovers | the reset SQL above | — |
| pickup shows the wrong address | edit it at `/staff/farms`, reload checkout | "The collection point is farm data, not a constant." |
| the new leg is not in the queue | SQL leg id, step 7 fallback | "Oldest-first, capped at 100 — a declared limit." |
| a report is slow | let it run, name the row counts | "Aggregation, not access — measured in M7." |
| the injected login unexpectedly succeeds | do not hide it — it would be a real finding; the probe `npm run auth:check` says otherwise | — |

## Screenshots

The capture list, with the commands, is `PRESENTATION.md` §Asset checklist. The demo itself needs
only the browser.

## Video shot list (one take, ~5 minutes)

Record the run sheet in order, no cuts:

1. catalog signed out → sign in;
2. add both Pechays → cart → checkout → place order;
3. confirmation (`ORD-…`, two legs);
4. farmer window → pending → leg → Confirm → order page showing one confirmed, one pending;
5. reports;
6. injection `401`.

Record on the same machine with the same window sizes as the presentation, so the video can be
played as the live demo's substitute without the panel noticing a different system. Stop the
recording before any reset command and start it after, so no terminal noise appears mid-take.

## Why a video, in one line

A live `REVOKE`, a two-session race or a deadlock timing can fail in front of the panel for reasons
that have nothing to do with the system; the recording is the transaction evidence that cannot be
interrupted. The live demo stays the primary, the video is the backup for beats 5, 7 and 9.
