// Post-freeze evidence for F6 (P1, P2, S10, S11): create, edit, retire, scope and the price
// snapshot. Needs the dev server, because every path under test is HTTP.
//   1. P1: a farmer creates on their own farm; the catalog and S10 show it at once.
//   2. P1 refusals: another farm is 404, bad bodies are 400 with the field, roles are 401/403.
//   3. P2: edit, empty patch, foreign product 404, no DELETE route.
//   4. Retire hides it from C1, refuses a new cart add and refuses a checkout that already held it.
//   5. FR-47: a later price edit leaves a placed line's unit_price_at_sale and line_total alone.
// Probe products are deleted and the touched seed price restored in a finally.
// Usage: npm run dev (in another shell), then  npm run products:check
import mysql from "mysql2/promise";
import { purgeCustomer } from "./fixtures.mjs";

const BASE = "http://localhost:3000";
const DB = process.env.DB_NAME ?? "agrifresh";
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? "Password123!";
const PROBE_PREFIX = "products-probe-";

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};
const cookieOf = (res) => (res.headers.get("set-cookie") ?? "").split(";")[0];
const get = (path, cookie) => fetch(`${BASE}${path}`, { headers: cookie ? { cookie } : undefined });
const send = (path, method, body, cookie) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: JSON.stringify(body ?? {}),
  });
const page = async (path, cookie) => {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
  return { status: res.status, html: await res.text() };
};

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

// C1 pages at 24, so a farm's catalog is scanned page by page.
async function catalogHas(farmId, id) {
  for (let pageNo = 1; ; pageNo += 1) {
    const body = await (await get(`/api/products?farmId=${farmId}&page=${pageNo}`)).json();
    if (body.items.some((item) => item.id === id)) return true;
    if (pageNo >= body.totalPages) return false;
  }
}

// A crashed earlier run must not poison this one.
const [stale] = await root.query("SELECT id FROM users WHERE email LIKE ?", [`${PROBE_PREFIX}%`]);
for (const { id } of stale) await purgeCustomer(root, id);
const baseline = await totalRows();

const created = [];
let customerId = null;
let seedProduct = null;
let seedPrice = null;

try {
  const [[farm]] = await root.query(
    `SELECT fm.farm_id, MIN(fm.user_id) AS farmer_id
     FROM farm_members fm JOIN users u ON u.id = fm.user_id
     WHERE u.role = 'farmer' GROUP BY fm.farm_id ORDER BY fm.farm_id LIMIT 1`,
  );
  const [[farmer]] = await root.query("SELECT id, email FROM users WHERE id = ?", [farm.farmer_id]);
  const [[otherFarmer]] = await root.query(
    `SELECT u.id, u.email FROM farm_members fm JOIN users u ON u.id = fm.user_id
     WHERE fm.farm_id <> ? AND u.role = 'farmer'
       AND u.id NOT IN (SELECT user_id FROM farm_members WHERE farm_id = ?)
     ORDER BY u.id LIMIT 1`,
    [farm.farm_id, farm.farm_id],
  );
  const [[admin]] = await root.query("SELECT id, email FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  const [memberships] = await root.query("SELECT farm_id FROM farm_members WHERE user_id = ?", [farmer.id]);
  const ownFarmIds = memberships.map((m) => Number(m.farm_id));
  const [[otherFarm]] = await root.query(
    "SELECT id FROM farms WHERE id NOT IN (?) AND is_active = 1 ORDER BY id LIMIT 1",
    [ownFarmIds],
  );

  const login = async (email) => {
    const res = await send("/api/auth/login", "POST", { email, password: SEED_PASSWORD });
    return { cookie: cookieOf(res), status: res.status };
  };
  const farmerSession = await login(farmer.email);
  const otherSession = await login(otherFarmer.email);
  const adminSession = await login(admin.email);
  check(
    "the seed gives a member farmer, a non-member farmer and an admin",
    farmerSession.status === 200 && otherSession.status === 200 && adminSession.status === 200,
    `${farmerSession.status}/${otherSession.status}/${adminSession.status}`,
  );

  const email = `${PROBE_PREFIX}${Date.now()}@example.test`;
  const registered = await send("/api/auth/register/customer", "POST", {
    email,
    password: "Password123!",
    fullName: "Products Probe",
    phone: "09170000097",
  });
  const customer = cookieOf(registered);
  const who = await registered.json();
  customerId = who.user?.id;
  check("a throwaway customer is created", registered.status === 201 && Boolean(customer), `HTTP ${registered.status}`);

  // 1. P1 as the member farmer.
  const name = `Probe Kangkong ${Date.now()}`;
  const body = {
    farmId: farm.farm_id,
    categoryId: null,
    name,
    description: "A probe product.",
    unit: "bundle",
    price: "15.50",
    stockQty: 5,
  };
  let res = await send("/api/products", "POST", body, farmerSession.cookie);
  const product = await res.json();
  created.push(product.id);
  check(
    "P1 creates the product and returns the catalog shape",
    res.status === 201 &&
      product.name === name &&
      product.price === "15.50" &&
      product.stockQty === 5 &&
      product.isActive === true &&
      product.available === true &&
      Number(product.farm.id) === Number(farm.farm_id),
    `HTTP ${res.status}, id ${product.id}`,
  );
  check("C1 lists the new product immediately", await catalogHas(farm.farm_id, product.id));
  const list = await page("/staff/products", farmerSession.cookie);
  check(
    "S10 lists it and links to the edit form",
    list.status === 200 && list.html.includes(name) && list.html.includes(`/staff/products/${product.id}`),
    `${list.status}`,
  );
  const edit = await page(`/staff/products/${product.id}`, farmerSession.cookie);
  check(
    "S11 renders the product in the form",
    edit.status === 200 && edit.html.includes(name) && edit.html.includes('name="price"'),
    `${edit.status}`,
  );

  // 2. P1 refusals.
  res = await send("/api/products", "POST", { ...body, farmId: otherFarm.id }, farmerSession.cookie);
  check("P1 refuses another farm's id with 404", res.status === 404, `HTTP ${res.status}`);
  res = await send("/api/products", "POST", { ...body, name: "" }, farmerSession.cookie);
  check(
    "P1 refuses a missing name with 400 and the field",
    res.status === 400 && Boolean((await res.json()).error.fields.name),
    `HTTP ${res.status}`,
  );
  res = await send("/api/products", "POST", { ...body, price: "12.345" }, farmerSession.cookie);
  check("P1 refuses a third decimal place", res.status === 400, `HTTP ${res.status}`);
  res = await send("/api/products", "POST", { ...body, stockQty: -1 }, farmerSession.cookie);
  check("P1 refuses negative stock", res.status === 400, `HTTP ${res.status}`);
  res = await send("/api/products", "POST", { ...body, categoryId: 999999 }, farmerSession.cookie);
  check("P1 refuses an unknown category", res.status === 400, `HTTP ${res.status}`);
  res = await send("/api/products", "POST", body);
  check("P1 without a session is 401", res.status === 401, `HTTP ${res.status}`);
  res = await send("/api/products", "POST", body, customer);
  check("P1 as a customer is 403", res.status === 403, `HTTP ${res.status}`);

  res = await send(
    "/api/products",
    "POST",
    { ...body, farmId: otherFarm.id, name: `${name} admin` },
    adminSession.cookie,
  );
  const adminProduct = await res.json();
  created.push(adminProduct.id);
  check(
    "P1 lets an admin target any farm",
    res.status === 201 && Number(adminProduct.farm.id) === Number(otherFarm.id),
    `HTTP ${res.status}, farm ${adminProduct?.farm?.id}`,
  );

  // 3. P2.
  res = await send(`/api/products/${product.id}`, "PATCH", { price: "99.50" }, farmerSession.cookie);
  const patched = await res.json();
  check("P2 edits the price", res.status === 200 && patched.price === "99.50", `HTTP ${res.status}`);
  res = await send(`/api/products/${product.id}`, "PATCH", {}, farmerSession.cookie);
  check("P2 with an empty body is 400", res.status === 400, `HTTP ${res.status}`);
  res = await send(`/api/products/${product.id}`, "PATCH", { price: "1.00" }, otherSession.cookie);
  check("P2 from a non-member is 404", res.status === 404, `HTTP ${res.status}`);
  res = await fetch(`${BASE}/api/products/${product.id}`, { method: "DELETE", headers: { cookie: farmerSession.cookie } });
  check("there is no DELETE route", res.status === 405, `HTTP ${res.status}`);

  // 4. Retire: hidden from C1 and S10 active, still listed as retired, refused for a new add, and
  // refused at checkout when the line was added before the retirement (FR-45).
  res = await send("/api/cart/items", "POST", { productId: product.id, qty: 1 }, customer);
  check("K2 accepts the active product", res.status === 200, `HTTP ${res.status}`);
  res = await send(`/api/products/${product.id}`, "PATCH", { isActive: false }, adminSession.cookie);
  check("P2 retires the product", res.status === 200 && (await res.json()).isActive === false, `HTTP ${res.status}`);
  check("C1 hides a retired product", !(await catalogHas(farm.farm_id, product.id)));
  const activeList = await page("/staff/products", farmerSession.cookie);
  const retiredList = await page("/staff/products?show=retired", farmerSession.cookie);
  check(
    "S10 moves it from Active to Retired",
    !activeList.html.includes(name) && retiredList.html.includes(name),
    `${activeList.status}/${retiredList.status}`,
  );
  res = await send("/api/cart/items", "POST", { productId: product.id, qty: 1 }, customer);
  check("K2 refuses a retired product", res.status === 404, `HTTP ${res.status}`);

  const slots = await (await get(`/api/slots?farmId=${farm.farm_id}&type=pickup`)).json();
  if (slots.length === 0) {
    check("the seed has a future pickup window on the probe farm", false, "run db:setup first");
  } else {
    res = await send(
      "/api/orders",
      "POST",
      { fulfillment: "pickup", slots: [{ farmId: farm.farm_id, slotId: slots[0].id }] },
      customer,
    );
    check(
      "checkout refuses a line retired after the add with PRODUCT_UNAVAILABLE",
      res.status === 409 && (await res.json()).error.code === "PRODUCT_UNAVAILABLE",
      `HTTP ${res.status}`,
    );
  }
  await send(`/api/products/${product.id}`, "PATCH", { isActive: true }, farmerSession.cookie);
  check("un-retiring puts it back in C1", await catalogHas(farm.farm_id, product.id));

  // 5. FR-47, the price snapshot: a placed line keeps what it was sold at.
  const [[line]] = await root.query(
    `SELECT oi.product_id, oi.unit_price_at_sale, oi.line_total, p.price
     FROM order_items oi JOIN products p ON p.id = oi.product_id ORDER BY oi.seller_order_id, oi.product_id LIMIT 1`,
  );
  seedProduct = line.product_id;
  seedPrice = line.price;
  const nextPrice = (Number(seedPrice) + 1).toFixed(2);
  res = await send(`/api/products/${seedProduct}`, "PATCH", { price: nextPrice }, adminSession.cookie);
  const [[lineAfter]] = await root.query(
    "SELECT unit_price_at_sale, line_total FROM order_items WHERE product_id = ? ORDER BY seller_order_id LIMIT 1",
    [seedProduct],
  );
  check(
    "FR-47: a price edit leaves the placed line's snapshot alone",
    res.status === 200 &&
      lineAfter.unit_price_at_sale === line.unit_price_at_sale &&
      lineAfter.line_total === line.line_total,
    `${line.unit_price_at_sale} -> ${lineAfter.unit_price_at_sale}`,
  );
  await send(`/api/products/${seedProduct}`, "PATCH", { price: seedPrice }, adminSession.cookie);
} finally {
  if (customerId) await purgeCustomer(root, customerId).catch(() => {});
  if (seedProduct) await root.query("UPDATE products SET price = ? WHERE id = ?", [seedPrice, seedProduct]).catch(() => {});
  const ids = created.filter(Number.isInteger);
  if (ids.length) await root.query("DELETE FROM products WHERE id IN (?)", [ids]).catch(() => {});
  for (const id of ids) {
    const [[row]] = await root.query("SELECT COUNT(*) AS n FROM products WHERE id = ?", [id]);
    if (row.n !== 0) {
      failures += 1;
      console.log(`FAIL  probe product ${id} was not deleted`);
    }
  }
  const after = await totalRows().catch(() => null);
  check("row counts are back to the baseline", after === baseline, `${baseline} -> ${after}`);
  await root.end().catch(() => {});
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
