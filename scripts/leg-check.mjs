// M5 evidence, re-runnable: the leg queue, the leg detail and the transition route over HTTP, the
// two triggers, and the customer order pages' routes. Needs the dev server (L1-L3 are HTTP).
//   1. L1/L2 scope: a member farmer sees their leg, another farm's farmer gets nothing and 404.
//   2. L3: the graph and the role refuse what they should; a legal walk writes history + audit
//      rows through the trigger with the caller as the actor, and COD is collected on delivery.
//   3. A customer cancel returns stock; another customer cannot see or cancel the order.
//   4. trg_items_farm_match refuses an item whose product is not from the leg's farm.
//   5. The customer order routes and the S6/S7 screens (O2/O3).
//   6. The guards the seed cannot prove: a non-status update writes nothing, and a status change
//      made outside the app has no actor (FR-72).
// Probe rows are deleted and the touched stock is put back in a finally.
// Usage: npm run dev (in another shell), then  npm run legs:check
import mysql from "mysql2/promise";
import { purgeCustomer } from "./fixtures.mjs";

const BASE = "http://localhost:3000";
const DB = process.env.DB_NAME ?? "agrifresh";
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? "Password123!";
const PROBE_EMAILS = ["leg-probe-a@example.test", "leg-probe-b@example.test"];

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};
const num = (value) => Number(value);
const cents = (value) => Math.round(Number(value) * 100);

const root = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: DB,
  user: process.env.DB_SETUP_USER ?? "root",
  password: process.env.DB_SETUP_PASSWORD ?? "",
});

const cookieOf = (res) => (res.headers.get("set-cookie") ?? "").split(";")[0];
const get = (path, cookie) => fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : undefined });
const post = (path, body, cookie) =>
  fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: JSON.stringify(body ?? {}),
  });

async function register(email) {
  const res = await post("/api/auth/register/customer", {
    email,
    password: "ProbePass123!",
    fullName: `Leg Probe ${email.slice(-6)}`,
    phone: "09170000098",
  });
  return { cookie: cookieOf(res), status: res.status };
}

async function login(email) {
  const res = await post("/api/auth/login", { email, password: SEED_PASSWORD });
  return { cookie: cookieOf(res), status: res.status };
}

const TABLES = ["orders", "seller_orders", "order_items", "payments", "cart", "cart_items"];
async function counts() {
  const out = {};
  for (const table of TABLES) {
    const [[{ n }]] = await root.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
    out[table] = n;
  }
  return out;
}

let baseline;
let stockA = null;
let stockB = null;
let productA = null;
let productB = null;
const probeIds = [];

try {
  for (const email of PROBE_EMAILS) {
    for (const { id } of (await root.query("SELECT id FROM users WHERE email = ?", [email]))[0]) {
      await purgeCustomer(root, id);
    }
  }
  baseline = await counts();

  // Farm 1, a farmer of it, a farmer of another farm, an admin, and two of its products.
  const [[farm]] = await root.query(
    `SELECT fm.farm_id, MIN(fm.user_id) AS farmer_id
     FROM farm_members fm JOIN users u ON u.id = fm.user_id
     WHERE u.role = 'farmer' GROUP BY fm.farm_id ORDER BY fm.farm_id LIMIT 1`,
  );
  const [[farmer]] = await root.query("SELECT id, email, full_name FROM users WHERE id = ?", [farm.farmer_id]);
  const [[otherFarmer]] = await root.query(
    `SELECT u.id, u.email FROM farm_members fm JOIN users u ON u.id = fm.user_id
     WHERE fm.farm_id <> ? AND u.role = 'farmer'
       AND u.id NOT IN (SELECT user_id FROM farm_members WHERE farm_id = ?)
     ORDER BY u.id LIMIT 1`,
    [farm.farm_id, farm.farm_id],
  );
  const [[admin]] = await root.query("SELECT id, email FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  // The seed puts some farmers in two farms, so "outside the caller's scope" means a farm the
  // chosen farmer is not a member of, not merely a different id.
  const [farmerFarms] = await root.query("SELECT farm_id FROM farm_members WHERE user_id = ?", [farmer.id]);
  const ownFarmIds = farmerFarms.map((f) => num(f.farm_id));
  const [[secondFarm]] = await root.query(
    "SELECT id FROM farms WHERE id NOT IN (?) ORDER BY id LIMIT 1",
    [ownFarmIds],
  );
  const [[product1]] = await root.query(
    "SELECT id, price, stock_qty FROM products WHERE farm_id = ? AND is_active = 1 ORDER BY id LIMIT 1",
    [farm.farm_id],
  );
  const [[product2]] = await root.query(
    "SELECT id, price, stock_qty FROM products WHERE farm_id = ? AND is_active = 1 ORDER BY id LIMIT 1",
    [secondFarm.id],
  );
  const [[foreignProduct]] = await root.query(
    "SELECT id FROM products WHERE farm_id = ? AND is_active = 1 ORDER BY id LIMIT 1",
    [secondFarm.id],
  );
  const [[slot1]] = await root.query(
    `SELECT id, fee FROM pickup_slots WHERE farm_id = ? AND type = 'pickup' AND is_active = 1
     ORDER BY slot_date DESC, start_time LIMIT 1`,
    [farm.farm_id],
  );
  const [[slot2]] = await root.query(
    `SELECT id, fee FROM pickup_slots WHERE farm_id = ? AND type = 'pickup' AND is_active = 1
     ORDER BY slot_date DESC, start_time LIMIT 1`,
    [secondFarm.id],
  );
  productA = product1;
  productB = product2;
  stockA = num(product1.stock_qty);
  stockB = num(product2.stock_qty);

  // Two throwaway customers, one order with two legs (one per farm), stock taken as a placement does.
  const customerA = await register(PROBE_EMAILS[0]);
  const customerB = await register(PROBE_EMAILS[1]);
  const [[aRow]] = await root.query("SELECT id FROM users WHERE email = ?", [PROBE_EMAILS[0]]);
  const [[bRow]] = await root.query("SELECT id FROM users WHERE email = ?", [PROBE_EMAILS[1]]);
  probeIds.push(aRow.id, bRow.id);

  const [order] = await root.query("INSERT INTO orders (customer_id, fulfillment) VALUES (?, 'pickup')", [aRow.id]);
  const [legA] = await root.query(
    "INSERT INTO seller_orders (order_id, farm_id, slot_id, fee) VALUES (?, ?, ?, ?)",
    [order.insertId, farm.farm_id, slot1.id, slot1.fee],
  );
  const [legB] = await root.query(
    "INSERT INTO seller_orders (order_id, farm_id, slot_id, fee) VALUES (?, ?, ?, ?)",
    [order.insertId, secondFarm.id, slot2.id, slot2.fee],
  );
  await root.query(
    "INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale) VALUES (?, ?, 2, ?)",
    [legA.insertId, product1.id, product1.price],
  );
  await root.query(
    "INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale) VALUES (?, ?, 1, ?)",
    [legB.insertId, product2.id, product2.price],
  );
  await root.query("UPDATE products SET stock_qty = stock_qty - 2 WHERE id = ?", [product1.id]);
  await root.query("UPDATE products SET stock_qty = stock_qty - 1 WHERE id = ?", [product2.id]);
  await root.query("INSERT INTO payments (seller_order_id) VALUES (?), (?)", [legA.insertId, legB.insertId]);

  const farmerSession = await login(farmer.email);
  const otherSession = await login(otherFarmer.email);
  const adminSession = await login(admin.email);
  check(
    "the seed gives a farmer, an admin and three signed-in sessions",
    farmerSession.status === 200 && otherSession.status === 200 && adminSession.status === 200,
    `${farmerSession.status}/${otherSession.status}/${adminSession.status}`,
  );

  // 1. L1 and L2 scope. L1 caps at a page (oldest 100), so every query here is narrowed by status
  // or farm: an unfiltered queue would return the 100 oldest rows of 30,000 and cut the probes.
  const queue = async (cookie, query = "") => (await get(`/api/legs${query}`, cookie)).json();
  const farmerQueue = await queue(farmerSession.cookie, "?status=pending");
  const ids = (farmerQueue.legs ?? []).map((l) => l.id);
  check(
    "L1 gives the farmer their own farms' legs and no other farm's",
    ids.includes(legA.insertId) &&
      !ids.includes(legB.insertId) &&
      (farmerQueue.legs ?? []).every((l) => ownFarmIds.includes(num(l.farm.id))),
    `${ids.length} legs, ${(farmerQueue.legs ?? []).length} visible, farms ${JSON.stringify(ownFarmIds)}`,
  );
  check("L1 reports the page size it applied", farmerQueue.limit === 100, `${farmerQueue.limit}`);
  check(
    "L1 hides another farm's leg from a non-member",
    !(await queue(otherSession.cookie, "?status=pending")).legs.some((l) => l.id === legA.insertId),
  );
  const adminQueue = await queue(adminSession.cookie, `?farmId=${farm.farm_id}&status=pending`);
  const adminOther = await queue(adminSession.cookie, `?farmId=${secondFarm.id}&status=pending`);
  check(
    "L1 gives an admin every farm",
    adminQueue.legs.some((l) => l.id === legA.insertId) && adminOther.legs.some((l) => l.id === legB.insertId),
  );
  const deliveredLegs = (await queue(farmerSession.cookie, "?status=delivered")).legs;
  check(
    "L1 filters by status",
    deliveredLegs.length > 0 && deliveredLegs.every((l) => l.status === "delivered"),
    `${deliveredLegs.length} legs`,
  );
  const wrongFarm = await get(`/api/legs?farmId=${secondFarm.id}`, farmerSession.cookie);
  check("L1 refuses a farm outside the caller's scope with 404", wrongFarm.status === 404, `${wrongFarm.status}`);

  const legGet = async (cookie, id = legA.insertId) => {
    const res = await get(`/api/legs/${id}`, cookie);
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const farmerLeg = await legGet(farmerSession.cookie);
  check("L2 returns the leg with its items and an unpaid payment", farmerLeg.status === 200 &&
    farmerLeg.body.leg.items.length === 1 && farmerLeg.body.leg.payment.status === "unpaid");
  check("L2 has no history before the first transition", farmerLeg.body.leg.history.length === 0, `${farmerLeg.body.leg.history.length} rows`);
  check("L2 refuses a farmer who is not a member with 404", (await legGet(otherSession.cookie)).status === 404);
  check("L2 lets the owning customer read it", (await legGet(customerA.cookie)).status === 200);
  check("L2 hides it from another customer with 404", (await legGet(customerB.cookie)).status === 404);

  // The M5 screens read through the same queries, so they are checked here while both legs are
  // still pending: the customer gets a cancel on the leg, the farmer gets the one legal step.
  const page = async (path, cookie) => {
    const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
    return { status: res.status, html: await res.text() };
  };
  const orderPage = await page(`/orders/${order.insertId}`, customerA.cookie);
  check(
    "S7 offers cancel on the pending leg",
    orderPage.status === 200 && orderPage.html.includes("Cancel this leg"),
    `${orderPage.status}`,
  );
  const staffPage = await page(`/staff/legs/${legA.insertId}`, farmerSession.cookie);
  check(
    "S9 offers Confirm and Reject on a pending leg",
    staffPage.status === 200 && staffPage.html.includes(">Confirm<") && staffPage.html.includes(">Reject<"),
    `${staffPage.status}`,
  );
  const queuePage = await page("/staff/legs?status=pending", farmerSession.cookie);
  check(
    "S8 links to the leg detail",
    queuePage.status === 200 && queuePage.html.includes(`/staff/legs/${legA.insertId}`),
    `${queuePage.status}`,
  );

  // 2. L3: refusals, then the walk, then the trigger's rows.
  const move = async (cookie, toStatus, id = legA.insertId) => {
    const res = await post(`/api/legs/${id}/transitions`, { toStatus }, cookie);
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  check("a customer cannot confirm", (await move(customerA.cookie, "confirmed")).status === 409);
  check("a farmer cannot cancel", (await move(farmerSession.cookie, "cancelled")).status === 409);
  check("a farmer from another farm gets 404", (await move(otherSession.cookie, "confirmed")).status === 404);
  check("an unknown status is a 400", (await move(farmerSession.cookie, "teleported")).status === 400);

  const confirmed = await move(farmerSession.cookie, "confirmed");
  check("the member farmer confirms", confirmed.status === 200 && confirmed.body.leg.status === "confirmed", `${confirmed.status}`);
  const afterConfirm = await legGet(farmerSession.cookie);
  const first = afterConfirm.body.leg.history[0];
  check(
    "the trigger wrote the history row with the actor",
    afterConfirm.body.leg.history.length === 1 &&
      first.from === "pending" &&
      first.to === "confirmed" &&
      first.changedBy === farmer.full_name,
    `${first?.from} -> ${first?.to} by ${first?.changedBy}`,
  );
  const [[audit]] = await root.query(
    "SELECT actor_id, action, detail FROM audit_log WHERE table_name = 'seller_orders' AND record_id = ? ORDER BY id DESC LIMIT 1",
    [legA.insertId],
  );
  check(
    "the trigger wrote the audit row with the actor and role",
    num(audit?.actor_id) === num(farmer.id) &&
      audit?.action === "LEG_STATUS_CHANGED" &&
      audit?.detail?.from === "pending" && audit?.detail?.to === "confirmed" && audit?.detail?.actor_role === "farmer",
    JSON.stringify(audit?.detail),
  );

  check("preparing is accepted", (await move(farmerSession.cookie, "preparing")).status === 200);
  check("ready is accepted", (await move(farmerSession.cookie, "ready")).status === 200);
  check("a ready leg cannot be rejected", (await move(farmerSession.cookie, "rejected")).status === 409);
  const delivered = await move(adminSession.cookie, "delivered");
  check(
    "an admin delivers and COD is collected",
    delivered.status === 200 && delivered.body.leg.payment.status === "paid" && delivered.body.leg.history.length === 4,
    `${delivered.body?.leg?.payment?.status}, ${delivered.body?.leg?.history?.length} history rows`,
  );

  // 3. The customer cancels the other leg while it is pending; stock comes back.
  const [[beforeB]] = await root.query("SELECT stock_qty FROM products WHERE id = ?", [product2.id]);
  const cancelled = await move(customerA.cookie, "cancelled", legB.insertId);
  const [[afterB]] = await root.query("SELECT stock_qty FROM products WHERE id = ?", [product2.id]);
  check("the owner cancels a pending leg", cancelled.status === 200 && cancelled.body.leg.status === "cancelled", `${cancelled.status}`);
  check("the cancel returned the stock", num(afterB.stock_qty) === num(beforeB.stock_qty) + 1, `${beforeB.stock_qty} -> ${afterB.stock_qty}`);
  check("another customer cannot cancel it", (await move(customerB.cookie, "cancelled", legA.insertId)).status === 404);
  const [[cancelAudit]] = await root.query(
    "SELECT actor_id FROM audit_log WHERE table_name = 'seller_orders' AND record_id = ? ORDER BY id DESC LIMIT 1",
    [legB.insertId],
  );
  check("the cancel audit names the customer", num(cancelAudit?.actor_id) === num(aRow.id));

  // 4. trg_items_farm_match: a product from the other farm cannot join this leg.
  let guard = "accepted";
  try {
    await root.query(
      "INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale) VALUES (?, ?, 1, 10.00)",
      [legA.insertId, foreignProduct.id],
    );
    await root.query("DELETE FROM order_items WHERE seller_order_id = ? AND product_id = ?", [legA.insertId, foreignProduct.id]);
  } catch (err) {
    guard = err.sqlMessage;
  }
  check("a cross-farm item is refused by the trigger", guard === "ITEM_FARM_MISMATCH", guard);

  // 5. The customer's order screens (O2/O3).
  const orders = await (await get("/api/orders", customerA.cookie)).json();
  check("O2 lists the order with its two legs", orders.orders.length === 1 && orders.orders[0].legs.length === 2, `${orders.orders?.length} orders`);
  const otherOrders = await (await get("/api/orders", customerB.cookie)).json();
  check("O2 gives another customer nothing", otherOrders.orders.length === 0, `${otherOrders.orders.length} orders`);
  const detail = await (await get(`/api/orders/${order.insertId}`, customerA.cookie)).json();
  const expected =
    cents(product1.price) * 2 + cents(product2.price) * 1 + cents(slot1.fee) + cents(slot2.fee);
  check(
    "O3 totals items + both fees",
    cents(detail.order.total) === expected,
    `${detail.order?.total} vs ${(expected / 100).toFixed(2)}`,
  );
  const foreignOrder = await get(`/api/orders/${order.insertId}`, customerB.cookie);
  check("O3 hides another customer's order with 404", foreignOrder.status === 404, `${foreignOrder.status}`);

  // 6. The guards setup cannot prove: the triggers are created after the seed, so the seed never
  // passes through them. A non-status update must write nothing; a raw status change has no actor.
  const guardCounts = async () => {
    const [[row]] = await root.query(
      `SELECT (SELECT COUNT(*) FROM order_status_history WHERE seller_order_id = ?) AS history,
              (SELECT COUNT(*) FROM audit_log WHERE table_name = 'seller_orders' AND record_id = ?) AS audit`,
      [legA.insertId, legA.insertId],
    );
    return row;
  };
  const beforeGuard = await guardCounts();
  const [[feeRow]] = await root.query("SELECT fee FROM seller_orders WHERE id = ?", [legA.insertId]);
  await root.query("UPDATE seller_orders SET fee = fee + 0.01 WHERE id = ?", [legA.insertId]);
  await root.query("UPDATE seller_orders SET fee = ? WHERE id = ?", [feeRow.fee, legA.insertId]);
  const afterGuard = await guardCounts();
  check(
    "a non-status update writes no history or audit row",
    num(afterGuard.history) === num(beforeGuard.history) && num(afterGuard.audit) === num(beforeGuard.audit),
    `history ${beforeGuard.history} -> ${afterGuard.history}, audit ${beforeGuard.audit} -> ${afterGuard.audit}`,
  );

  await root.query("UPDATE seller_orders SET status = 'cancelled' WHERE id = ?", [legA.insertId]);
  const [[rawHistory]] = await root.query(
    "SELECT changed_by FROM order_status_history WHERE seller_order_id = ? ORDER BY id DESC LIMIT 1",
    [legA.insertId],
  );
  const [[rawAudit]] = await root.query(
    "SELECT actor_id FROM audit_log WHERE table_name = 'seller_orders' AND record_id = ? ORDER BY id DESC LIMIT 1",
    [legA.insertId],
  );
  check(
    "a status change made outside the app records no actor",
    rawHistory?.changed_by === null && rawAudit?.actor_id === null,
    `changed_by ${rawHistory?.changed_by}, actor_id ${rawAudit?.actor_id}`,
  );
  const rawPage = await page(`/orders/${order.insertId}`, customerA.cookie);
  check(
    "S7 shows a change made outside the app as such",
    rawPage.html.includes("Direct SQL / outside the app"),
    `${rawPage.status}`,
  );
} finally {
  for (const id of probeIds) {
    await purgeCustomer(root, id).catch((err) => {
      failures += 1;
      console.log(`FAIL  purge of probe customer ${id}  — ${err.sqlMessage ?? err.code}`);
    });
  }
  if (productA) await root.query("UPDATE products SET stock_qty = ? WHERE id = ?", [stockA, productA.id]).catch(() => {});
  if (productB) await root.query("UPDATE products SET stock_qty = ? WHERE id = ?", [stockB, productB.id]).catch(() => {});
  if (baseline) {
    const after = await counts().catch(() => null);
    check("fixtures are gone (row counts back)", JSON.stringify(after) === JSON.stringify(baseline), JSON.stringify(after));
  }
  await root.end().catch(() => {});
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
