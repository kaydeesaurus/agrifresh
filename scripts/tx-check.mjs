// M4 evidence, re-runnable, no dev server needed: it drives the procedures on two connections.
//   A. sp_advance_leg, called as the app principal (the grant path the web app uses): the legal
//      walk, both reject edges, a customer cancel, terminal states, farm/ownership scoping, and
//      the stock and payment consequences.
//   B. Two customers check out the last unit at the same time: one leg, one INSUFFICIENT_STOCK.
//   C. REPEATABLE READ hides a concurrent commit, READ COMMITTED shows it, and an uncommitted
//      change is never visible (no dirty read).
//   D. The checkout locks the cart's lines: an edit held open by another session makes it wait
//      (and time out here) instead of writing an order from a cart that changes underneath it.
// The probe owns its rows: they are deleted and the seeded stock is put back in a finally, so a
// failed run does not leave the demo database changed.
// Usage: npm run db:setup  (the routines must exist), then  npm run tx:check
import mysql from "mysql2/promise";

const DB = process.env.DB_NAME ?? "agrifresh";
const connect = (user, password) =>
  mysql.createConnection({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    database: DB,
    user,
    password,
  });

const root = await connect(process.env.DB_SETUP_USER ?? "root", process.env.DB_SETUP_PASSWORD ?? "");
const app = await connect(process.env.DB_USER ?? "agrifresh_app", process.env.DB_PASSWORD ?? "");

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};
const num = (value) => Number(value);

const PROBE_EMAILS = ["tx-probe-a@example.test", "tx-probe-b@example.test"];

// Order rows have FK children, so they go bottom-up.
async function purge(customerId) {
  const [orders] = await root.query("SELECT id FROM orders WHERE customer_id = ?", [customerId]);
  for (const { id: orderId } of orders) {
    await root.query(
      "DELETE p FROM payments p JOIN seller_orders so ON so.id = p.seller_order_id WHERE so.order_id = ?",
      [orderId],
    );
    await root.query(
      "DELETE oi FROM order_items oi JOIN seller_orders so ON so.id = oi.seller_order_id WHERE so.order_id = ?",
      [orderId],
    );
    // The M5 trigger fills this table and its FK to seller_orders is ON DELETE RESTRICT.
    await root.query(
      "DELETE h FROM order_status_history h JOIN seller_orders so ON so.id = h.seller_order_id WHERE so.order_id = ?",
      [orderId],
    );
    await root.query("DELETE FROM seller_orders WHERE order_id = ?", [orderId]);
    await root.query("DELETE FROM orders WHERE id = ?", [orderId]);
  }
  await root.query(
    "DELETE ci FROM cart_items ci JOIN cart c ON c.id = ci.cart_id WHERE c.customer_id = ?",
    [customerId],
  );
  await root.query("DELETE FROM cart WHERE customer_id = ?", [customerId]);
  await root.query("DELETE FROM users WHERE id = ?", [customerId]);
  // shortcut: audit_log rows are left alone — it has no FK, so they cannot block the deletes,
  // and how to target them depends on the M5 trigger. Revisit when the trigger lands.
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
let product;
let product2;
let stockStart;
let stock2Start;
const probeIds = [];
const extra = []; // connections opened inside the run, closed in the finally
const stockOf = async (p = product) =>
  num((await root.query("SELECT stock_qty FROM products WHERE id = ?", [p.id]))[0][0].stock_qty);

try {
  // A crashed earlier run must not poison this one.
  for (const email of PROBE_EMAILS) {
    const [stale] = await root.query("SELECT id FROM users WHERE email = ?", [email]);
    for (const { id } of stale) await purge(id);
  }
  baseline = await counts();

  // Two probe customers with a seeded password hash, so they are ordinary accounts.
  for (const [suffix, email] of [["A", PROBE_EMAILS[0]], ["B", PROBE_EMAILS[1]]]) {
    const [inserted] = await root.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone)
       SELECT ?, ?, password_hash, 'customer', '09170000099' FROM users WHERE role = 'customer' ORDER BY id LIMIT 1`,
      [`Tx Probe ${suffix}`, email],
    );
    probeIds.push(inserted.insertId);
  }
  const [customerA, customerB] = probeIds;

  // The farm, its farmer, two products of it, and both kinds of window come from the seed;
  // nothing here is written except the probe rows and those products' stock.
  const [[farm]] = await root.query(
    `SELECT fm.farm_id, MIN(fm.user_id) AS farmer_id
     FROM farm_members fm JOIN users u ON u.id = fm.user_id
     WHERE u.role = 'farmer' GROUP BY fm.farm_id ORDER BY fm.farm_id LIMIT 1`,
  );
  const [[otherFarmer]] = await root.query(
    `SELECT fm.user_id FROM farm_members fm
     WHERE fm.farm_id <> ?
       AND fm.user_id NOT IN (SELECT user_id FROM farm_members WHERE farm_id = ?)
     ORDER BY fm.user_id LIMIT 1`,
    [farm.farm_id, farm.farm_id],
  );
  const [[admin]] = await root.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  const [[firstProduct]] = await root.query(
    "SELECT id, price, stock_qty FROM products WHERE farm_id = ? AND is_active = 1 ORDER BY id LIMIT 1",
    [farm.farm_id],
  );
  product = firstProduct;
  const [[secondProduct]] = await root.query(
    "SELECT id, price FROM products WHERE farm_id = ? AND is_active = 1 AND id <> ? ORDER BY id LIMIT 1",
    [farm.farm_id, product.id],
  );
  product2 = secondProduct;
  const [[pickupSlot]] = await root.query(
    `SELECT id FROM pickup_slots WHERE farm_id = ? AND is_active = 1 AND type = 'pickup'
     AND TIMESTAMP(slot_date, start_time) > NOW() ORDER BY slot_date, start_time LIMIT 1`,
    [farm.farm_id],
  );
  const [[deliverySlot]] = await root.query(
    `SELECT id FROM pickup_slots WHERE farm_id = ? AND is_active = 1 AND type = 'delivery'
     AND TIMESTAMP(slot_date, start_time) > NOW() ORDER BY slot_date, start_time LIMIT 1`,
    [farm.farm_id],
  );

  stockStart = await stockOf();
  stock2Start = await stockOf(product2);

  // A leg built straight in the database (root), so the walk does not depend on the checkout.
  // It takes the stock the way a placement does, so a returned quantity is a real return.
  async function makeLeg(customerId, lines = [{ product, qty: 3 }]) {
    const [order] = await root.query("INSERT INTO orders (customer_id, fulfillment) VALUES (?, 'pickup')", [customerId]);
    const [leg] = await root.query(
      "INSERT INTO seller_orders (order_id, farm_id, slot_id, fee) VALUES (?, ?, ?, 10.00)",
      [order.insertId, farm.farm_id, pickupSlot.id],
    );
    for (const { product: lineProduct, qty } of lines) {
      await root.query(
        "INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale) VALUES (?, ?, ?, ?)",
        [leg.insertId, lineProduct.id, qty, lineProduct.price],
      );
      await root.query("UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?", [qty, lineProduct.id]);
    }
    await root.query("INSERT INTO payments (seller_order_id) VALUES (?)", [leg.insertId]);
    return leg.insertId;
  }

  async function advance(legId, to, actorId, role) {
    try {
      await app.query("CALL sp_advance_leg(?, ?, ?, ?)", [legId, to, actorId, role]);
      return "ok";
    } catch (err) {
      return err.sqlState === "45000" ? err.sqlMessage : `${err.code}: ${err.sqlMessage}`;
    }
  }
  const paymentOf = async (legId) =>
    (await root.query("SELECT status, paid_at FROM payments WHERE seller_order_id = ?", [legId]))[0][0];

  check(
    "seed pieces exist for the probe",
    Boolean(farm && product && product2 && pickupSlot && deliverySlot && admin && otherFarmer),
    `farm ${farm?.farm_id}, products ${product?.id}/${product2?.id}`,
  );

  // A1. The documented walk, by a member farmer; COD is collected on delivery (Q24).
  const walk = await makeLeg(customerA);
  const step = (to, role = "farmer", actor = farm.farmer_id) => advance(walk, to, actor, role);
  check("pending → confirmed", (await step("confirmed")) === "ok");
  check("confirmed → preparing → ready → delivered", (await step("preparing")) === "ok" && (await step("ready")) === "ok" && (await step("delivered")) === "ok");
  check("delivered is terminal", (await step("confirmed")) === "ILLEGAL_TRANSITION");
  const paid = await paymentOf(walk);
  check("delivery collects COD", paid.status === "paid" && paid.paid_at !== null, `${paid.status}`);

  // A2/A3. Reject from pending (BR-02) and from confirmed (Q32); both return every line.
  let before = await stockOf();
  let before2 = await stockOf(product2);
  const rejectPending = await makeLeg(customerA, [
    { product, qty: 3 },
    { product: product2, qty: 2 },
  ]);
  check("reject is allowed from pending", (await advance(rejectPending, "rejected", farm.farmer_id, "farmer")) === "ok");
  check(
    "a pending reject returns every line",
    (await stockOf()) === before && (await stockOf(product2)) === before2,
    `${before}/${before2} -> ${await stockOf()}/${await stockOf(product2)}`,
  );
  check("rejected is terminal", (await advance(rejectPending, "confirmed", farm.farmer_id, "farmer")) === "ILLEGAL_TRANSITION");

  before = await stockOf();
  const rejectConfirmed = await makeLeg(customerA);
  await advance(rejectConfirmed, "confirmed", farm.farmer_id, "farmer");
  check("reject is allowed from confirmed too", (await advance(rejectConfirmed, "rejected", farm.farmer_id, "farmer")) === "ok");
  check("that reject returns the quantities as well", (await stockOf()) === before);

  // A4. The owner cancels while pending (FR-41); a non-owner sees nothing, with or without an id.
  before = await stockOf();
  const cancelled = await makeLeg(customerA);
  check("the owner cancels a pending leg", (await advance(cancelled, "cancelled", customerA, "customer")) === "ok");
  check("a cancel returns the quantities", (await stockOf()) === before);
  check("a customer who does not own the leg sees nothing", (await advance(walk, "cancelled", customerB, "customer")) === "NOT_FOUND");

  // A5. Edges and scoping on one leg that is walked to `ready`.
  const fresh = await makeLeg(customerA);
  check("pending cannot jump to delivered", (await advance(fresh, "delivered", farm.farmer_id, "farmer")) === "ILLEGAL_TRANSITION");
  check("pending cannot skip to preparing", (await advance(fresh, "preparing", farm.farmer_id, "farmer")) === "ILLEGAL_TRANSITION");
  check("a customer cannot confirm", (await advance(fresh, "confirmed", customerA, "customer")) === "ILLEGAL_TRANSITION");
  check("a farmer cannot cancel", (await advance(fresh, "cancelled", farm.farmer_id, "farmer")) === "ILLEGAL_TRANSITION");
  check("another farm's farmer cannot see the leg", (await advance(fresh, "confirmed", otherFarmer.user_id, "farmer")) === "NOT_FOUND");
  check("an admin acts on any farm's leg", (await advance(fresh, "confirmed", admin.id, "admin")) === "ok");
  await advance(fresh, "preparing", farm.farmer_id, "farmer");
  await advance(fresh, "ready", farm.farmer_id, "farmer");
  check("a ready leg cannot be rejected", (await advance(fresh, "rejected", farm.farmer_id, "farmer")) === "ILLEGAL_TRANSITION");
  check("a leg that does not exist is NOT_FOUND", (await advance(999999999, "confirmed", admin.id, "admin")) === "NOT_FOUND");
  check("a missing role is refused, not let through", (await advance(fresh, "delivered", admin.id, null)) === "ILLEGAL_TRANSITION");
  check("a missing actor cancels nothing", (await advance(walk, "cancelled", null, "customer")) === "NOT_FOUND");

  // B. The last unit, two checkouts at once.
  const appB = await connect(process.env.DB_USER ?? "agrifresh_app", process.env.DB_PASSWORD ?? "");
  extra.push(appB);
  await root.query("UPDATE products SET stock_qty = 1 WHERE id = ?", [product.id]);
  for (const id of [customerA, customerB]) {
    const [cart] = await root.query("INSERT INTO cart (customer_id) VALUES (?)", [id]);
    await root.query("INSERT INTO cart_items (cart_id, product_id, qty) VALUES (?, ?, 1)", [cart.insertId, product.id]);
  }
  const slots = JSON.stringify([{ farmId: farm.farm_id, slotId: deliverySlot.id }]);
  const [[legsBefore]] = await root.query("SELECT COUNT(*) AS n FROM seller_orders");
  const outcomes = (
    await Promise.allSettled([
      app.query("CALL sp_place_order(?, 'delivery', 'x', ?, @order_id)", [customerA, slots]),
      appB.query("CALL sp_place_order(?, 'delivery', 'x', ?, @order_id)", [customerB, slots]),
    ])
  ).map((r) => (r.status === "fulfilled" ? "ok" : r.reason.sqlState === "45000" ? r.reason.sqlMessage : `${r.reason.code}`));
  outcomes.sort();
  check("one checkout wins and the other is told INSUFFICIENT_STOCK", outcomes.join(",") === "INSUFFICIENT_STOCK,ok", outcomes.join(" / "));
  const [[legs]] = await root.query("SELECT COUNT(*) AS n FROM seller_orders");
  check("exactly one leg was written", num(legs.n) === num(legsBefore.n) + 1, `${legsBefore.n} -> ${legs.n}`);
  check("stock is exactly zero, never negative", (await stockOf()) === 0, `stock ${await stockOf()}`);
  const [[leftBehind]] = await root.query(
    "SELECT COUNT(*) AS n FROM cart_items ci JOIN cart c ON c.id = ci.cart_id WHERE c.customer_id IN (?, ?)",
    [customerA, customerB],
  );
  check("the losing cart keeps its line", leftBehind.n === 1, `${leftBehind.n} lines`);

  // C. Isolation: the same two sessions, three questions.
  const session = await connect(process.env.DB_SETUP_USER ?? "root", process.env.DB_SETUP_PASSWORD ?? "");
  extra.push(session);
  // The race above left the product at zero; give the isolation probes room to decrement.
  await root.query("UPDATE products SET stock_qty = 10 WHERE id = ?", [product.id]);
  const start = await stockOf();
  await session.query("START TRANSACTION");
  await session.query("UPDATE products SET stock_qty = stock_qty - 1 WHERE id = ?", [product.id]);
  check("an uncommitted change is not visible (no dirty read)", (await stockOf()) === start, `${start} vs ${await stockOf()}`);
  await session.query("ROLLBACK");
  await root.query("UPDATE products SET stock_qty = ? WHERE id = ?", [start, product.id]);

  await session.query("START TRANSACTION");
  const [[first]] = await session.query("SELECT stock_qty FROM products WHERE id = ?", [product.id]);
  await root.query("UPDATE products SET stock_qty = stock_qty + 1 WHERE id = ?", [product.id]);
  const [[second]] = await session.query("SELECT stock_qty FROM products WHERE id = ?", [product.id]);
  check("REPEATABLE READ keeps its snapshot", num(first.stock_qty) === num(second.stock_qty), `${first.stock_qty} vs ${second.stock_qty}`);
  await session.query("ROLLBACK");

  await session.query("SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED");
  await session.query("START TRANSACTION");
  const [[third]] = await session.query("SELECT stock_qty FROM products WHERE id = ?", [product.id]);
  await root.query("UPDATE products SET stock_qty = stock_qty + 1 WHERE id = ?", [product.id]);
  const [[fourth]] = await session.query("SELECT stock_qty FROM products WHERE id = ?", [product.id]);
  check("READ COMMITTED shows the committed change", num(fourth.stock_qty) === num(third.stock_qty) + 1, `${third.stock_qty} -> ${fourth.stock_qty}`);
  await session.query("ROLLBACK");

  // D. The checkout locks the cart's lines. A second session holding an edit on one line makes the
  // procedure wait — here it times out in one second instead of finishing — and the same call goes
  // through once the edit is released.
  await root.query("UPDATE products SET stock_qty = 5 WHERE id = ?", [product.id]);
  const [dcart] = await root.query(
    "INSERT INTO cart (customer_id) VALUES (?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)",
    [customerA],
  );
  const cartId = dcart.insertId;
  await root.query(
    `INSERT INTO cart_items (cart_id, product_id, qty) VALUES (?, ?, 1)
     ON DUPLICATE KEY UPDATE qty = 1`,
    [cartId, product.id],
  );
  const pickupSlots = JSON.stringify([{ farmId: farm.farm_id, slotId: pickupSlot.id }]);
  const place = () =>
    app
      .query("CALL sp_place_order(?, 'pickup', NULL, ?, @order_id)", [customerA, pickupSlots])
      .then(() => "ok")
      .catch((err) => err.sqlMessage ?? err.code);

  const locker = await connect(process.env.DB_SETUP_USER ?? "root", process.env.DB_SETUP_PASSWORD ?? "");
  extra.push(locker);
  await locker.query("START TRANSACTION");
  await locker.query("UPDATE cart_items SET qty = qty WHERE cart_id = ? AND product_id = ?", [cartId, product.id]);
  await app.query("SET SESSION innodb_lock_wait_timeout = 1");
  const blocked = await place();
  check("a cart line held by another session blocks the checkout", blocked.startsWith("Lock wait timeout"), blocked);
  await locker.query("ROLLBACK");
  await app.query("SET SESSION innodb_lock_wait_timeout = DEFAULT");
  check("the same checkout goes through once the edit is released", (await place()) === "ok");
} finally {
  // Probe rows first, then the seeded stock — on the failing path too, so a crash cannot leave the
  // demo with a sold-out product or a stray account.
  for (const id of probeIds) {
    await purge(id).catch((err) => {
      failures += 1;
      console.log(`FAIL  purge of probe customer ${id}  — ${err.sqlMessage ?? err.code}`);
    });
  }
  if (product) {
    await root.query("UPDATE products SET stock_qty = ? WHERE id = ?", [stockStart, product.id]).catch(() => {});
  }
  if (product2) {
    await root.query("UPDATE products SET stock_qty = ? WHERE id = ?", [stock2Start, product2.id]).catch(() => {});
  }
  if (baseline) {
    const after = await counts().catch(() => null);
    check("fixtures are gone (row counts back)", JSON.stringify(after) === JSON.stringify(baseline), JSON.stringify(after));
  }
  if (product) {
    const finalStock = await stockOf();
    const finalStock2 = await stockOf(product2);
    check(
      "stock is back where it started",
      finalStock === stockStart && finalStock2 === stock2Start,
      `${stockStart}/${stock2Start} -> ${finalStock}/${finalStock2}`,
    );
  }
  for (const conn of extra) await conn.end().catch(() => {});
  await app.end().catch(() => {});
  await root.end().catch(() => {});
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
