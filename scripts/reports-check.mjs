// M6 evidence, re-runnable: the five views, the two functions, the reporting principal's
// boundaries, the three subquery panels and R1-R5 over HTTP. Read-only, so nothing is cleaned up.
//   1. agrifresh_ro reads every view and function, and is refused every base table (Q25).
//   2. Each view's DEFINER is agrifresh_admin (ARCHITECTURE §5).
//   3. fn_leg_total and fn_farm_revenue agree with the views they duplicate.
//   4. R1 matches a hand SUM on the reporting basis, scoped for a farmer (FR-65, FR-68).
//   5. R2's amounts are the legs' totals and every row is in the range (FR-64).
//   6. R3 is ranked by quantity and its top row is the hand-computed maximum (FR-66).
//   7. The range is validated, the role is enforced, and S13 renders for both staff roles; the
//      admin's panels fetch on show, so their rows are asserted on R4/R5.
// Usage: npm run dev (in another shell), then  npm run reports:check
import mysql from "mysql2/promise";

const BASE = "http://localhost:3000";
const DB = process.env.DB_NAME ?? "agrifresh";
const SEED_PASSWORD = process.env.SEED_PASSWORD ?? "Password123!";

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  - ${detail}` : ""}`);
};
const num = (value) => Number(value);
const cents = (value) => Math.round(Number(value) * 100);
const iso = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const root = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: DB,
  user: process.env.DB_SETUP_USER ?? "root",
  password: process.env.DB_SETUP_PASSWORD ?? "",
});
const ro = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: DB,
  user: process.env.DB_RO_USER ?? "agrifresh_ro",
  password: process.env.DB_RO_PASSWORD ?? "",
});

const login = async (email) => {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: SEED_PASSWORD }),
  });
  if (!res.ok) throw new Error(`login ${email}: ${res.status}`);
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
};
const api = (path, cookie) => fetch(`${BASE}${path}`, { headers: { cookie } });
const page = async (path, cookie) => {
  const res = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" });
  return { status: res.status, html: await res.text() };
};

const VIEWS = [
  "v_leg_summary",
  "v_order_summary",
  "v_product_stock_alert",
  "v_sales_by_day",
  "v_product_popularity",
];
const from = iso(-180);
const to = iso(0);

try {
  // 1. The reporting principal's ceiling.
  for (const view of VIEWS) {
    try {
      const [[row]] = await ro.query(`SELECT COUNT(*) AS n FROM ${view}`);
      check(`agrifresh_ro reads ${view}`, num(row.n) > 0, `${row.n} rows`);
    } catch (err) {
      check(`agrifresh_ro reads ${view}`, false, `${err.code} ${err.sqlMessage ?? ""}`);
    }
  }
  for (const table of ["seller_orders", "order_items", "users"]) {
    try {
      await ro.query(`SELECT COUNT(*) FROM ${table}`);
      check(`agrifresh_ro is refused ${table}`, false, "the read was allowed");
    } catch (err) {
      check(`agrifresh_ro is refused ${table}`, err.errno === 1142, err.code);
    }
  }
  const [[fnAsRo]] = await ro.query("SELECT fn_farm_revenue(1, ?, ?) AS revenue", [from, to]);
  check("agrifresh_ro may call fn_farm_revenue", cents(fnAsRo.revenue) > 0, fnAsRo.revenue);

  // 2. Definers.
  const [views] = await root.query(
    `SELECT table_name AS name, definer AS definer_name FROM information_schema.views
     WHERE table_schema = ? AND table_name IN (?)`,
    [DB, VIEWS],
  );
  check(
    "every view is defined by agrifresh_admin",
    views.length === VIEWS.length && views.every((v) => v.definer_name === "agrifresh_admin@localhost"),
    views.map((v) => `${v.name}=${v.definer_name}`).join(", "),
  );

  // 3. The functions agree with the views.
  const [[sample]] = await root.query(
    `SELECT leg_id, total FROM v_leg_summary
     WHERE total > 0 ORDER BY leg_id LIMIT 1`,
  );
  const [[fnLeg]] = await root.query("SELECT fn_leg_total(?) AS total", [sample.leg_id]);
  check(
    "fn_leg_total equals v_leg_summary.total",
    cents(fnLeg.total) === cents(sample.total),
    `${fnLeg.total} vs ${sample.total}`,
  );

  const [[viewFarm]] = await root.query(
    `SELECT CAST(SUM(total) AS DECIMAL(14,2)) AS revenue FROM v_leg_summary
     WHERE farm_id = 1 AND status NOT IN ('rejected','cancelled')
       AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [from, to],
  );
  const [[fnFarm]] = await root.query("SELECT fn_farm_revenue(1, ?, ?) AS revenue", [from, to]);
  check(
    "fn_farm_revenue equals the view's farm sum",
    cents(fnFarm.revenue) === cents(viewFarm.revenue),
    `${fnFarm.revenue} vs ${viewFarm.revenue}`,
  );

  // 4. R1.
  const admin = await login("admin@agrifresh.test");
  const farmer = await login("farmer01@agrifresh.test");

  const sales = await (await api(`/api/reports/sales?from=${from}&to=${to}`, admin)).json();
  const [[hand]] = await root.query(
    `SELECT CAST(SUM(total) AS DECIMAL(14,2)) AS revenue, COUNT(*) AS legs
     FROM v_leg_summary
     WHERE status NOT IN ('rejected','cancelled')
       AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [from, to],
  );
  check(
    "R1 revenue equals the hand SUM",
    cents(sales.revenue) === cents(hand.revenue),
    `${sales.revenue} vs ${hand.revenue}`,
  );
  check("R1 leg count equals the hand COUNT", sales.legs === num(hand.legs), `${sales.legs} vs ${hand.legs}`);
  check(
    "R1 states its basis",
    /not rejected or cancelled/.test(sales.basis ?? ""),
    sales.basis,
  );

  const [[included]] = await root.query(
    `SELECT CAST(SUM(total) AS DECIMAL(14,2)) AS revenue FROM v_leg_summary
     WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [from, to],
  );
  check(
    "R1 leaves rejected and cancelled legs out",
    cents(included.revenue) > cents(sales.revenue),
    `${included.revenue} with them, ${sales.revenue} without`,
  );

  const [farms] = await root.query("SELECT farm_id FROM farm_members WHERE user_id = 2 ORDER BY farm_id");
  const farmList = farms.map((f) => num(f.farm_id));
  const [[farmerHand]] = await root.query(
    `SELECT CAST(SUM(total) AS DECIMAL(14,2)) AS revenue, COUNT(*) AS legs FROM v_leg_summary
     WHERE status NOT IN ('rejected','cancelled') AND farm_id IN (?)
       AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [farmList, from, to],
  );
  const farmerSales = await (await api(`/api/reports/sales?from=${from}&to=${to}`, farmer)).json();
  check(
    "R1 scopes a farmer to their farms",
    cents(farmerSales.revenue) === cents(farmerHand.revenue) && farmerSales.legs === num(farmerHand.legs),
    `farms ${farmList.join(",")}: ${farmerSales.revenue} vs ${farmerHand.revenue}`,
  );
  check(
    "R1 gives a farmer no order-level figures",
    farmerSales.orders === null,
    String(farmerSales.orders),
  );
  const farmRevenues = [];
  for (const row of sales.byFarm) {
    const [[fn]] = await root.query("SELECT fn_farm_revenue(?, ?, ?) AS revenue", [row.farmId, from, to]);
    farmRevenues.push([row, fn]);
  }
  check(
    "R1 byFarm revenue equals fn_farm_revenue on every row",
    farmRevenues.length > 0 &&
      farmRevenues.every(([row, fn]) => cents(row.revenue) === cents(fn.revenue)),
    farmRevenues.map(([row, fn]) => `${row.farm}: ${row.revenue}/${fn.revenue}`).join(", "),
  );
  check(
    "R1 sales-by-day rows stay inside the range",
    sales.days.length > 0 && sales.days.every((d) => d.date >= from && d.date <= to),
    `${sales.days.length} days`,
  );

  const [[orderCount]] = await root.query(
    `SELECT COUNT(*) AS n FROM v_order_summary
     WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [from, to],
  );
  check(
    "R1 order count comes from v_order_summary",
    sales.orders.count === num(orderCount.n),
    `${sales.orders.count} vs ${orderCount.n}`,
  );

  // 5. R2.
  const orders = await (await api(`/api/reports/orders?from=${from}&to=${to}`, admin)).json();
  check(
    "R2 returns at most its documented limit",
    orders.rows.length > 0 && orders.rows.length <= orders.limit,
    `${orders.rows.length} of ${orders.limit}`,
  );
  check(
    "R2 rows are inside the range",
    orders.rows.every((r) => String(r.createdAt).slice(0, 10) >= from && String(r.createdAt).slice(0, 10) <= to),
  );
  const [[firstTotal]] = await root.query("SELECT fn_leg_total(?) AS total", [orders.rows[0].legId]);
  check(
    "R2 amounts are the legs' totals",
    cents(orders.rows[0].total) === cents(firstTotal.total),
    `${orders.rows[0].total} vs ${firstTotal.total}`,
  );

  const [[farmerLegs]] = await root.query(
    `SELECT COUNT(*) AS n FROM v_leg_summary WHERE farm_id IN (?)
       AND created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
    [farmList, from, to],
  );
  const farmerOrdersApi = await (await api(`/api/reports/orders?from=${from}&to=${to}`, farmer)).json();
  check(
    "R2 scopes a farmer to their farms",
    farmerOrdersApi.rows.length === Math.min(orders.limit, num(farmerLegs.n)),
    `${farmerOrdersApi.rows.length} rows, ${farmerLegs.n} legs in scope`,
  );

  // 6. R3.
  const popular = await (await api(`/api/reports/popular?from=${from}&to=${to}`, admin)).json();
  check(
    "R3 is ranked by quantity",
    popular.products.length > 0 &&
      popular.products.every((p, i) => i === 0 || popular.products[i - 1].qtySold >= p.qtySold),
    `${popular.products[0]?.qtySold} top`,
  );
  const [[topHand]] = await root.query(
    `SELECT MAX(qty) AS qty FROM (
       SELECT SUM(oi.qty) AS qty FROM order_items oi
       JOIN seller_orders so ON so.id = oi.seller_order_id
       WHERE so.status NOT IN ('rejected','cancelled')
         AND so.created_at >= ? AND so.created_at < DATE_ADD(?, INTERVAL 1 DAY)
       GROUP BY oi.product_id
     ) t`,
    [from, to],
  );
  check(
    "R3's top quantity is the hand maximum",
    popular.products[0]?.qtySold === num(topHand.qty),
    `${popular.products[0]?.qtySold} vs ${topHand.qty}`,
  );

  // 7. Refusals and screens.
  const badRange = await api(`/api/reports/sales?from=${to}&to=${from}`, admin);
  const badBody = await badRange.json();
  check(
    "an inverted range is a 400",
    badRange.status === 400 && badBody.error?.code === "VALIDATION_ERROR",
    `${badRange.status} ${badBody.error?.code}`,
  );

  const badDate = await api("/api/reports/sales?from=2026-02-31&to=2026-03-01", admin);
  const badDateBody = await badDate.json();
  check(
    "an impossible date is a 400, not a 500",
    badDate.status === 400 && badDateBody.error?.code === "VALIDATION_ERROR",
    `${badDate.status} ${badDateBody.error?.code}`,
  );

  const customer = await login("customer0001@example.test");
  const asCustomer = await api("/api/reports/sales", customer);
  check("a customer is refused the reports API", asCustomer.status === 403, `${asCustomer.status}`);

  const defaults = await (await api("/api/reports/sales", admin)).json();
  check(
    "no range defaults to the seeded window",
    defaults.from === from && defaults.to === to,
    `${defaults.from} .. ${defaults.to}`,
  );

  const adminPage = await page("/staff/reports", admin);
  check(
    "S13 renders for an admin with all three subquery panels",
    adminPage.status === 200 &&
      ["Customers with no order in 30 days", "Products never ordered", "Best seller per farm"].every((s) =>
        adminPage.html.includes(s),
      ),
    `${adminPage.status}`,
  );

  const farmerPage = await page("/staff/reports", farmer);
  check(
    "S13 withholds the subquery panels from a farmer",
    farmerPage.status === 200 && !farmerPage.html.includes("Best seller per farm"),
    `${farmerPage.status}`,
  );
  check(
    "S13 shows the basis label",
    farmerPage.html.includes("not rejected or cancelled"),
  );

  const [[lowStock]] = await root.query(
    "SELECT product_name FROM v_product_stock_alert ORDER BY stock_qty, product_name LIMIT 1",
  );
  // S13's admin panels load when shown, so the rows are asserted on R4, the endpoint behind them.
  const stock = await (await api("/api/reports/stock", admin)).json();
  check(
    "the low-stock panel's data starts with the view's most urgent row",
    adminPage.html.includes("Low stock") && stock[0]?.product === lowStock.product_name,
    `${lowStock.product_name} / ${stock[0]?.product}`,
  );

  const panels = await api("/api/reports/admin", admin);
  const panelBody = await panels.json();
  const asFarmer = await api("/api/reports/admin", farmer);
  check(
    "R5 serves the three subquery panels to an admin only",
    panels.status === 200 &&
      ["inactiveCustomers", "neverOrdered", "bestSellers"].every((k) => Array.isArray(panelBody[k])) &&
      asFarmer.status === 403,
    `${panels.status} / ${asFarmer.status}`,
  );

  const badPage = await page(`/staff/reports?from=${to}&to=${from}`, admin);
  check(
    "S13 reports an inverted range inline",
    badPage.status === 200 && badPage.html.includes("start date is after the end date"),
    `${badPage.status}`,
  );
  check(
    "S13 keeps the dates on an error",
    badPage.html.includes(`value="${to}"`) && badPage.html.includes(`value="${from}"`),
  );
} finally {
  await root.end();
  await ro.end();
}

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
