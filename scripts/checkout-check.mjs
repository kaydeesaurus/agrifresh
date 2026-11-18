// M3 evidence, re-runnable: mixed-farm cart -> one order with the right legs and totals, every
// refusal leaving no rows, and the cart cleared only on success.
// Usage: npm run dev   (in another shell), then  npm run checkout:check
// The probe registers its own throwaway customer, because a seeded customer already owns order
// history that must not be touched. The procedure commits, so cleanup runs as DB_SETUP_USER
// (root) and the script checks that the total row count is back where it started.
import mysql from "mysql2/promise";
import { purgeCustomer } from "./fixtures.mjs";

const BASE = "http://localhost:3000";
const PROBE_PREFIX = "checkout-probe-";
const DB = process.env.DB_NAME ?? "agrifresh";

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};
const cents = (value) => Math.round(Number(value) * 100);
const cookieOf = (res) => (res.headers.get("set-cookie") ?? "").split(";")[0];

const get = (path, cookie) => fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : undefined });
const post = (path, body, cookie) =>
  fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: JSON.stringify(body ?? {}),
  });

const root = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: DB,
  user: process.env.DB_SETUP_USER ?? "root",
  password: process.env.DB_SETUP_PASSWORD ?? "",
});

async function totalRows() {
  const [tables] = await root.query(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name`,
    [DB],
  );
  let total = 0;
  for (const { name } of tables) {
    const [[{ n }]] = await root.query(`SELECT COUNT(*) AS n FROM \`${name}\``);
    total += n;
  }
  return total;
}

// A crashed earlier run must not poison this one.
const [stale] = await root.query("SELECT id FROM users WHERE email LIKE ?", [`${PROBE_PREFIX}%`]);
for (const { id } of stale) await purgeCustomer(root, id);
const baseline = await totalRows();

const originalStock = {};
let a;
let b;
let customerId = null;
let deactivated = null;
let farmOff = null;

try {
  // 1. A throwaway account, registered through the same route a visitor uses.
  const email = `${PROBE_PREFIX}${Date.now()}@example.test`;
  const registered = await post("/api/auth/register/customer", {
    email,
    password: "Password123!",
    fullName: "Checkout Probe",
    phone: "09170000099",
  });
  const cookie = cookieOf(registered);
  const who = await registered.json();
  customerId = who.user?.id;
  check("a throwaway customer is created and signed in", registered.status === 201 && Boolean(cookie), `HTTP ${registered.status}`);

  // 2. Catalog: 24 per page, availability derived from stock, and the Q37 search box (name or
  //    farm name, wildcards literal, an injected payload inert).
  const page1 = await (await get("/api/products?page=1")).json();
  check(
    "C1 returns 24 of the total",
    page1.items.length === 24 && page1.pageSize === 24 && page1.total > 24,
    `${page1.items?.length} items of ${page1.total}`,
  );
  check("C1 availability follows stock", page1.items.every((i) => i.available === (i.stockQty > 0)));

  // Q37: one box searches product names and farm names over the same C1 contract.
  const seed = page1.items[0];
  const byName = await (await get(`/api/products?q=${encodeURIComponent(seed.name)}`)).json();
  check(
    "C1 search matches a product name",
    byName.total >= 1 && byName.items.some((i) => i.name === seed.name),
    `${byName.total} for "${seed.name}"`,
  );
  const farmName = seed.farm.name;
  const byFarm = await (await get(`/api/products?q=${encodeURIComponent(farmName)}`)).json();
  check(
    "C1 search matches a farm name",
    byFarm.total >= 1 && byFarm.items.every((i) => i.farm.name === farmName),
    `${byFarm.total} for "${farmName}"`,
  );
  const category = seed.category;
  const narrow = category
    ? await (await get(`/api/products?q=${encodeURIComponent(seed.name)}&categoryId=${category.id}`)).json()
    : null;
  check(
    "C1 search combines with the category filter",
    !category || (narrow.total >= 1 && narrow.items.every((i) => i.category?.id === category.id)),
  );
  const wildcard = await (await get("/api/products?q=%25")).json();
  const injection = await (await get(`/api/products?q=${encodeURIComponent("' OR 1=1 --")}`)).json();
  check(
    "C1 search treats wildcards and SQL as text",
    wildcard.total === 0 && injection.total === 0,
    `% -> ${wildcard.total}, payload -> ${injection.total}`,
  );

  // Two products from different farms, so one order has two legs.
  a = page1.items.find((i) => i.stockQty >= 2);
  const page2 = await (await get("/api/products?page=2")).json();
  b = page2.items.find((i) => i.farm.id !== a?.farm.id && i.stockQty >= 1);
  check("two farms are available to order from", Boolean(a && b), `${a?.farm.name} / ${b?.farm.name}`);
  if (!a || !b) throw new Error("seed has no two orderable farms with stock");
  originalStock[a.id] = a.stockQty;
  originalStock[b.id] = b.stockQty;

  // 3. Cart: one line per product, adding again increases it (K2), quantity edit (K3).
  await post("/api/cart/items", { productId: a.id, qty: 2 }, cookie);
  const added = await (await post("/api/cart/items", { productId: b.id, qty: 1 }, cookie)).json();
  const subtotal = (cents(a.price) * 2 + cents(b.price)) / 100;
  check(
    "K2 keeps one line per product with a correct total",
    added.items.length === 2 && added.total === subtotal.toFixed(2),
    `${added.items.length} lines, total ${added.total}`,
  );

  let res = await post("/api/cart/items", { productId: a.id, qty: 1 }, cookie);
  const increased = await res.json();
  check(
    "K2 increases an existing line",
    increased.items.find((i) => i.productId === a.id).qty === 3,
    `qty ${increased.items.find((i) => i.productId === a.id).qty}`,
  );
  res = await fetch(`${BASE}/api/cart/items/${a.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ qty: 2 }),
  });
  const patched = await res.json();
  check("K3 sets the quantity", patched.items.find((i) => i.productId === a.id).qty === 2);

  // 4. Slots: future, active, matching the fulfilment type.
  const slotsA = await (await get(`/api/slots?farmId=${a.farm.id}&type=delivery`)).json();
  const slotsB = await (await get(`/api/slots?farmId=${b.farm.id}&type=delivery`)).json();
  check(
    "S1 lists future delivery slots for both farms",
    slotsA.length > 0 && slotsB.length > 0 && slotsA.every((s) => s.type === "delivery"),
    `${slotsA.length} + ${slotsB.length} windows`,
  );
  if (slotsA.length === 0 || slotsB.length === 0) throw new Error("seed has no future delivery slots");
  const slotA = slotsA[0];
  const slotB = slotsB[0];

  // 5. Checkout: one order, one leg per farm, total to the cent.
  const expectedTotal = (cents(subtotal) + cents(slotA.fee) + cents(slotB.fee)) / 100;
  res = await post(
    "/api/orders",
    {
      fulfillment: "delivery",
      deliveryAddress: "123 Rizal St., Baybay City",
      slots: [
        { farmId: a.farm.id, slotId: slotA.id },
        { farmId: b.farm.id, slotId: slotB.id },
      ],
    },
    cookie,
  );
  const placed = await res.json();
  const order = placed.order;
  check("O1 returns 201 with one leg per farm", res.status === 201 && order?.legs?.length === 2, `HTTP ${res.status}`);
  check("O1 reference is derived from the id", /^ORD-\d{6}$/.test(order?.reference ?? ""), order?.reference);
  check(
    "O1 total reconciles to the cent",
    order?.total === expectedTotal.toFixed(2),
    `${order?.total} vs ${expectedTotal.toFixed(2)} (items ${subtotal.toFixed(2)} + fees)`,
  );
  check(
    "O1 legs start pending and each carries its own fee",
    order?.legs.every((l) => l.status === "pending") &&
      order.legs.some((l) => l.fee === slotA.fee) &&
      order.legs.some((l) => l.fee === slotB.fee),
  );

  // 6. Consequences of a successful checkout.
  const emptied = await (await get("/api/cart", cookie)).json();
  check("cart is cleared only after success", emptied.items.length === 0 && emptied.total === "0.00", `total ${emptied.total}`);
  const [[stockA]] = await root.query("SELECT stock_qty FROM products WHERE id = ?", [a.id]);
  check(
    "stock decremented by the ordered quantity",
    stockA.stock_qty === originalStock[a.id] - 2,
    `${originalStock[a.id]} -> ${stockA.stock_qty}`,
  );
  const [[paid]] = await root.query(
    `SELECT COUNT(*) AS n, SUM(p.status = 'unpaid') AS unpaid
     FROM payments p JOIN seller_orders so ON so.id = p.seller_order_id WHERE so.order_id = ?`,
    [order.id],
  );
  check("one unpaid payment per leg", paid.n === 2 && Number(paid.unpaid) === 2, `${paid.n} rows`);

  // 7. Refusals leave no rows. An empty cart refuses before anything is read.
  res = await post("/api/orders", { fulfillment: "pickup", slots: [] }, cookie);
  check("EMPTY_CART", res.status === 409 && (await res.json()).error.code === "EMPTY_CART", `HTTP ${res.status}`);

  await post("/api/cart/items", { productId: a.id, qty: 1 }, cookie);
  const [[ordersBefore]] = await root.query("SELECT COUNT(*) AS n FROM orders WHERE customer_id = ?", [customerId]);

  res = await post("/api/orders", { fulfillment: "delivery", slots: [{ farmId: a.farm.id, slotId: slotA.id }] }, cookie);
  check(
    "DELIVERY_ADDRESS_REQUIRED",
    res.status === 400 && (await res.json()).error.code === "DELIVERY_ADDRESS_REQUIRED",
    `HTTP ${res.status}`,
  );

  res = await post(
    "/api/orders",
    { fulfillment: "delivery", deliveryAddress: "x", slots: [{ farmId: a.farm.id, slotId: slotB.id }] },
    cookie,
  );
  check(
    "SLOT_INVALID (another farm's slot)",
    res.status === 409 && (await res.json()).error.code === "SLOT_INVALID",
    `HTTP ${res.status}`,
  );

  const pickupA = await (await get(`/api/slots?farmId=${a.farm.id}&type=pickup`)).json();
  if (pickupA.length > 0) {
    res = await post(
      "/api/orders",
      { fulfillment: "delivery", deliveryAddress: "x", slots: [{ farmId: a.farm.id, slotId: pickupA[0].id }] },
      cookie,
    );
    check(
      "SLOT_TYPE_MISMATCH (pickup window on a delivery order)",
      res.status === 409 && (await res.json()).error.code === "SLOT_TYPE_MISMATCH",
      `HTTP ${res.status}`,
    );
  }

  // The cart cannot hold more than stock (K2/K3), so the only way to exercise the checkout
  // guard is to sell the last unit between the add and the order.
  await root.query("UPDATE products SET stock_qty = 0 WHERE id = ?", [a.id]);
  res = await post(
    "/api/orders",
    { fulfillment: "delivery", deliveryAddress: "x", slots: [{ farmId: a.farm.id, slotId: slotA.id }] },
    cookie,
  );
  const refused = await res.json();
  check(
    "INSUFFICIENT_STOCK with no rows written",
    res.status === 409 && refused.error.code === "INSUFFICIENT_STOCK",
    `HTTP ${res.status}`,
  );
  const [[stockZero]] = await root.query("SELECT stock_qty FROM products WHERE id = ?", [a.id]);
  check("refused checkout left stock unchanged", stockZero.stock_qty === 0, `stock ${stockZero.stock_qty}`);
  await root.query("UPDATE products SET stock_qty = ? WHERE id = ?", [originalStock[a.id], a.id]);

  // A product retired, or a farm switched off, after the line was added. The app refuses both on
  // add (K2), so only SQL reaches this state — and the procedure must still refuse the order
  // rather than place a partial one (FR-45, FR-13).
  await root.query("UPDATE products SET is_active = 0 WHERE id = ?", [a.id]);
  deactivated = a.id;
  res = await post(
    "/api/orders",
    { fulfillment: "delivery", deliveryAddress: "x", slots: [{ farmId: a.farm.id, slotId: slotA.id }] },
    cookie,
  );
  check(
    "PRODUCT_UNAVAILABLE when the product was retired after the add",
    res.status === 409 && (await res.json()).error.code === "PRODUCT_UNAVAILABLE",
    `HTTP ${res.status}`,
  );
  await root.query("UPDATE products SET is_active = 1 WHERE id = ?", [a.id]);
  deactivated = null;

  await root.query("UPDATE farms SET is_active = 0 WHERE id = ?", [a.farm.id]);
  farmOff = a.farm.id;
  res = await post(
    "/api/orders",
    { fulfillment: "delivery", deliveryAddress: "x", slots: [{ farmId: a.farm.id, slotId: slotA.id }] },
    cookie,
  );
  check(
    "PRODUCT_UNAVAILABLE when the farm is switched off after the add",
    res.status === 409 && (await res.json()).error.code === "PRODUCT_UNAVAILABLE",
    `HTTP ${res.status}`,
  );
  await root.query("UPDATE farms SET is_active = 1 WHERE id = ?", [a.farm.id]);
  farmOff = null;

  const [[ordersAfter]] = await root.query("SELECT COUNT(*) AS n FROM orders WHERE customer_id = ?", [customerId]);
  check("every refusal wrote no order", ordersAfter.n === ordersBefore.n, `${ordersBefore.n} -> ${ordersAfter.n}`);

  // 8. K4 removes the line.
  res = await fetch(`${BASE}/api/cart/items/${a.id}`, { method: "DELETE", headers: { cookie } });
  const removed = await res.json();
  check("K4 removes the line", removed.items.length === 0, `${removed.items.length} lines left`);

  // 9. A non-numeric id is a refusal, not a 500.
  res = await fetch(`${BASE}/api/cart/items/abc`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ qty: 1 }),
  });
  check("K3 rejects a non-numeric id with 404", res.status === 404 && (await res.json()).error.code === "NOT_FOUND", `HTTP ${res.status}`);
  res = await fetch(`${BASE}/api/cart/items/abc`, { method: "DELETE", headers: { cookie } });
  check("K4 treats a non-numeric id as a no-op", res.status === 200 && (await res.json()).items.length === 0, `HTTP ${res.status}`);

  // 10. Two lines from one farm: the guarded decrement compares ROW_COUNT() with the leg's line
  // count, so a many-line leg must still come back 201 rather than INSUFFICIENT_STOCK.
  const farmItems = (await (await get(`/api/products?farmId=${a.farm.id}`)).json()).items
    .filter((i) => i.stockQty >= 1)
    .slice(0, 2);
  const pickupSlots = await (await get(`/api/slots?farmId=${a.farm.id}&type=pickup`)).json();
  check(
    "the seed has two orderable products and a pickup window on one farm",
    farmItems.length === 2 && pickupSlots.length > 0,
    `${farmItems.length} products, ${pickupSlots.length} windows`,
  );
  if (farmItems.length === 2 && pickupSlots.length > 0) {
    for (const p of farmItems) {
      originalStock[p.id] = p.stockQty;
      await post("/api/cart/items", { productId: p.id, qty: 1 }, cookie);
    }
    res = await post(
      "/api/orders",
      { fulfillment: "pickup", slots: [{ farmId: a.farm.id, slotId: pickupSlots[0].id }] },
      cookie,
    );
    const multi = await res.json();
    check("O1 accepts a two-line leg", res.status === 201 && multi.order?.legs?.length === 1, `HTTP ${res.status}`);
    let movedBoth = true;
    for (const p of farmItems) {
      const [[row]] = await root.query("SELECT stock_qty FROM products WHERE id = ?", [p.id]);
      if (row.stock_qty !== p.stockQty - 1) movedBoth = false;
    }
    check("both lines of that leg decremented stock", movedBoth);
    const [[left]] = await root.query(
      "SELECT COUNT(*) AS n FROM cart_items ci JOIN cart c ON c.id = ci.cart_id WHERE c.customer_id = ?",
      [customerId],
    );
    check("the ordered lines left the cart", left.n === 0, `${left.n} lines`);
  }
} finally {
  let restored = true;
  if (deactivated) await root.query("UPDATE products SET is_active = 1 WHERE id = ?", [deactivated]).catch(() => {});
  if (farmOff) await root.query("UPDATE farms SET is_active = 1 WHERE id = ?", [farmOff]).catch(() => {});
  for (const [id, qty] of Object.entries(originalStock)) {
    await root.query("UPDATE products SET stock_qty = ? WHERE id = ?", [qty, id]).catch(() => {});
    const [[row]] = await root.query("SELECT stock_qty FROM products WHERE id = ?", [id]);
    if (row?.stock_qty !== qty) restored = false;
  }
  if (customerId) await purgeCustomer(root, customerId);
  const after = await totalRows();
  check("stock is back where it started", restored, `${Object.keys(originalStock).length} products checked`);
  check("row counts are back to the baseline", after === baseline, `${baseline} -> ${after}`);
  await root.end();
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
