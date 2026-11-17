// M7 evidence, re-runnable: the nine candidate indexes (plan §6, Q28) measured on the seeded
// dataset by turning them invisible and back, so the before/after table is generated rather than
// typed. Invisible indexes still maintain themselves and satisfy foreign keys; the optimizer just
// stops using them, which is the only way to get a "before" without dropping an FK's index.
// Small tables are reported by plan shape; only their row count is claimed, never a speed-up.
// Usage: npm run indexes:check   (needs db:setup; ALTERs indexes, so it connects as root)
// A run takes about five minutes: the dormant-customers panel alone is ~36 s in the before phase.
import mysql from "mysql2/promise";

const DB = process.env.DB_NAME ?? "agrifresh";
const root = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: DB,
  user: process.env.DB_SETUP_USER ?? "root",
  password: process.env.DB_SETUP_PASSWORD ?? "",
});

const INDEXES = [
  ["farm_members", "idx_members_user"],
  ["products", "idx_products_active_farm"],
  ["products", "idx_products_category"],
  ["pickup_slots", "idx_slots_farm_active_date"],
  ["orders", "idx_orders_customer_date"],
  ["seller_orders", "idx_legs_farm_status_date"],
  ["order_items", "idx_items_product"],
  ["order_status_history", "idx_history_leg_date"],
  ["audit_log", "idx_audit_created"],
];

// farmer01 owns two farms, the case the queue's IN-subquery has to handle. Resolved by shape, so a
// reseed cannot silently point the probe at an account with no farms.
const [[farmer]] = await root.query(
  `SELECT user_id FROM farm_members GROUP BY user_id ORDER BY COUNT(*) DESC, user_id LIMIT 1`,
);
const FARMER = farmer.user_id;
const CUSTOMER = 12;
const FARM = 1;
const LEG = 1;

// The app's own SQL, with seed parameters. Kept verbatim so the plans are the ones the screens get.
const QUEUE = `SELECT so.id, so.status, so.created_at,
       f.id AS farm_id, f.name AS farm_name,
       o.id AS order_id, o.fulfillment,
       u.full_name AS customer_name,
       COUNT(oi.product_id) AS line_count,
       CAST(COALESCE(SUM(oi.line_total), 0) + so.fee AS DECIMAL(14,2)) AS total
FROM seller_orders so
JOIN farms f ON f.id = so.farm_id
JOIN orders o ON o.id = so.order_id
JOIN users u ON u.id = o.customer_id
LEFT JOIN order_items oi ON oi.seller_order_id = so.id
WHERE %WHERE%
GROUP BY so.id, so.status, so.created_at, f.id, f.name, o.id, o.fulfillment, u.full_name
ORDER BY so.created_at, so.id
LIMIT ?`;

const CATALOG = `SELECT p.id, p.name, p.stock_qty
FROM products p
JOIN farms f ON f.id = p.farm_id
LEFT JOIN categories c ON c.id = p.category_id
WHERE p.is_active = 1 AND f.is_active = 1 AND %AND%
ORDER BY p.id LIMIT 24`;

// expect: [alias, table, key or keys] the optimizer must pick after, or null when a scan is the
// right plan. EXPLAIN names the SQL alias, not the table, hence both.
const QUERIES = [
  {
    label: "queue: farmer01 (L1)",
    sql: QUEUE.replace("%WHERE%", "so.farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)"),
    params: [FARMER, 100],
    expect: ["so", "seller_orders", "idx_legs_farm_status_date"],
  },
  {
    label: "queue: admin, unfiltered (L1)",
    sql: QUEUE.replace("%WHERE%", "1 = 1"),
    params: [100],
    // No single index can serve "every farm, any status, oldest first" through a GROUP BY.
    expect: null,
  },
  {
    label: "queue: admin, farm 1 + pending (L1)",
    sql: QUEUE.replace("%WHERE%", "so.farm_id = ? AND so.status = ?"),
    params: [FARM, "pending", 100],
    expect: ["so", "seller_orders", "idx_legs_farm_status_date"],
  },
  {
    label: "orders: customer 12 (O2)",
    sql: `SELECT o.id, o.fulfillment, o.created_at FROM orders o WHERE o.customer_id = ?
          ORDER BY o.created_at DESC, o.id DESC LIMIT 50`,
    params: [CUSTOMER],
    expect: ["o", "orders", "idx_orders_customer_date"],
  },
  {
    label: "orders: admin, newest 50 (O2)",
    sql: `SELECT o.id, o.fulfillment, o.created_at FROM orders o
          ORDER BY o.created_at DESC, o.id DESC LIMIT 50`,
    params: [],
    // Orders has no created_at index (Q28): the admin list sorts all 20,000 rows every time.
    expect: null,
  },
  {
    label: "leg history (S9)",
    sql: `SELECT h.from_status, h.to_status, h.changed_at, u.full_name AS changed_by
          FROM order_status_history h LEFT JOIN users u ON u.id = h.changed_by
          WHERE h.seller_order_id = ? ORDER BY h.changed_at, h.id`,
    params: [LEG],
    expect: ["h", "order_status_history", "idx_history_leg_date"],
  },
  {
    label: "catalog: page 1 (C1)",
    sql: CATALOG.replace("%AND%", "1 = 1"),
    params: [],
    expect: ["p", "products", "idx_products_active_farm"],
  },
  {
    label: "catalog: farm 1 (C1)",
    sql: CATALOG.replace("%AND%", "p.farm_id = ?"),
    params: [FARM],
    expect: ["p", "products", "idx_products_active_farm"],
  },
  {
    label: "catalog: category (C1)",
    sql: CATALOG.replace("%AND%", "p.category_id = ?"),
    params: [1],
    // Either products index keeps this off a full scan. At 400 rows the optimizer picks the
    // active/farm one, so the category index is retained on Q28's authority, not a measured win.
    expect: ["p", "products", ["idx_products_category", "idx_products_active_farm"]],
  },
  {
    label: "future slots, farm 1 (checkout)",
    sql: `SELECT id, type, slot_date, start_time, end_time, fee, capacity
          FROM pickup_slots
          WHERE farm_id = ? AND is_active = 1 AND TIMESTAMP(slot_date, start_time) > NOW()
          ORDER BY slot_date, start_time, type`,
    params: [FARM],
    expect: ["pickup_slots", "pickup_slots", "idx_slots_farm_active_date"],
  },
  {
    label: "low stock (S13)",
    sql: `SELECT product_id, farm_name, product_name, unit, stock_qty
          FROM v_product_stock_alert ORDER BY stock_qty, product_name LIMIT 20`,
    params: [],
    expect: null,
  },
  {
    label: "R2 report rows",
    sql: `SELECT ls.leg_id, ls.order_id, ls.customer_name, ls.farm_name, ls.status,
                 ls.created_at, ls.total
          FROM v_leg_summary ls
          WHERE ls.created_at >= ? AND ls.created_at < DATE_ADD(?, INTERVAL 1 DAY)
          ORDER BY ls.created_at DESC, ls.leg_id DESC LIMIT ?`,
    params: ["2026-05-21", "2026-11-17", 100],
    expect: null,
  },
  {
    label: "R3 popular",
    sql: `SELECT vp.product_id, vp.product_name, vp.farm_id, vp.farm_name,
                 SUM(vp.qty_sold) AS qty_sold, CAST(SUM(vp.revenue) AS DECIMAL(14,2)) AS revenue
          FROM v_product_popularity vp
          WHERE vp.sale_date BETWEEN ? AND ?
          GROUP BY vp.product_id, vp.product_name, vp.farm_id, vp.farm_name
          ORDER BY qty_sold DESC, vp.product_name LIMIT ?`,
    params: ["2026-05-21", "2026-11-17", 10],
    expect: null,
  },
  {
    label: "panel: never ordered",
    sql: `SELECT p.id, p.name, f.name AS farm_name, p.price, p.stock_qty
          FROM products p JOIN farms f ON f.id = p.farm_id
          WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id)
          ORDER BY f.name, p.name LIMIT 20`,
    params: [],
    expect: ["oi", "order_items", "idx_items_product"],
  },
  {
    label: "panel: dormant customers",
    sql: `SELECT u.id, u.full_name, u.email,
                 (SELECT MAX(o.created_at) FROM orders o WHERE o.customer_id = u.id) AS last_order
          FROM users u
          WHERE u.role = 'customer' AND u.is_active = 1
            AND NOT EXISTS (SELECT 1 FROM orders o
                            WHERE o.customer_id = u.id AND o.created_at >= NOW() - INTERVAL 30 DAY)
          ORDER BY last_order, u.id LIMIT 20`,
    params: [],
    expect: ["o", "orders", "idx_orders_customer_date"],
  },
  {
    label: "panel: best seller per farm",
    sql: `SELECT f.id AS farm_id, f.name AS farm_name, sold.product_name, sold.qty
          FROM farms f
          JOIN (
            SELECT p.id AS product_id, p.farm_id, p.name AS product_name, SUM(oi.qty) AS qty
            FROM products p JOIN order_items oi ON oi.product_id = p.id
            GROUP BY p.id, p.farm_id, p.name
          ) sold ON sold.farm_id = f.id
          WHERE NOT EXISTS (
            SELECT 1 FROM (
              SELECT p2.id AS product_id, p2.farm_id, SUM(oi2.qty) AS qty
              FROM products p2 JOIN order_items oi2 ON oi2.product_id = p2.id
              GROUP BY p2.id, p2.farm_id
            ) better
            WHERE better.farm_id = sold.farm_id AND better.qty > sold.qty
          )
          ORDER BY f.id, sold.qty DESC, sold.product_id`,
    params: [],
    expect: null,
  },
  {
    label: "audit range (S15, not built)",
    sql: `SELECT id, action, table_name, record_id FROM audit_log
          WHERE created_at >= ? ORDER BY created_at DESC LIMIT 50`,
    params: ["2026-01-01"],
    // 60 rows: the optimizer scans either way, and that is the correct plan at this size.
    expect: null,
  },
];

const counts = Object.fromEntries(
  await Promise.all(
    ["users", "farms", "farm_members", "products", "pickup_slots", "orders", "seller_orders",
     "order_items", "order_status_history", "audit_log"]
      .map(async (t) => [t, Number((await root.query(`SELECT COUNT(*) AS n FROM ${t}`))[0][0].n)]),
  ),
);
console.log(
  "seed rows: " +
    Object.entries(counts).map(([t, n]) => `${t} ${n}`).join(", "),
);

// EXPLAIN ANALYZE executes the statement, so its output is the real plan and the real timings;
// the root line names the access path and its actual time, which is what the rubric asks for.
const planOf = async ({ sql, params }) => {
  const [[row]] = await root.query(`EXPLAIN ANALYZE ${sql}`, params);
  return row.EXPLAIN.split("\n");
};

// The root operator is usually a Limit and says nothing about access, so print the lines that name
// a scan or an index lookup instead - that is the evidence the rubric asks for, and it is what a
// screenshot has to show.
const ACCESS = /(Table scan on|Index lookup on|Index scan on|Covering index|Single-row index lookup)/;
const show = (plan) => {
  const lines = plan.map((l) => l.replace(/^\s*->\s*/, "").trim()).filter((l) => ACCESS.test(l));
  return lines.length ? lines.slice(0, 4).join("  |  ") : plan[0].replace(/^\s*->\s*/, "").trim();
};

const timeOf = async ({ sql, params }) => {
  // The EXPLAIN ANALYZE above already executed the query, so the first timed run is warm.
  let best = Infinity;
  for (let i = 0; i < 2; i += 1) {
    const started = performance.now();
    await root.query(sql, params);
    best = Math.min(best, performance.now() - started);
  }
  return best;
};

const setVisible = async (visible) => {
  for (const [table, index] of INDEXES) {
    await root.query(`ALTER TABLE ${table} ALTER INDEX ${index} ${visible ? "VISIBLE" : "INVISIBLE"}`);
  }
  // ALTER INDEX refreshes stats; ANALYZE makes the two phases' plans directly comparable.
  await root.query(`ANALYZE TABLE ${[...new Set(INDEXES.map(([t]) => t))].join(", ")}`);
};

const measure = async () => {
  const out = [];
  for (const q of QUERIES) out.push({ plan: await planOf(q), ms: await timeOf(q) });
  return out;
};

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  - ${detail}` : ""}`);
};

let before;
let after;
try {
  await setVisible(false);
  before = await measure();
} finally {
  await setVisible(true);
}
after = await measure();

console.log(`\n${"query".padEnd(36)} ${"before".padStart(10)} ${"after".padStart(10)}  plan before -> after`);
QUERIES.forEach((q, i) => {
  console.log(
    `${q.label.padEnd(36)} ${`${before[i].ms.toFixed(0)} ms`.padStart(10)} ${`${after[i].ms.toFixed(0)} ms`.padStart(10)}  ` +
      `${show(before[i].plan)} -> ${show(after[i].plan)}`,
  );
});

// The claim this script exists to test: with the indexes visible, each query that should use one
// does, and the ones where a scan is correct are unchanged. Timings are reported, not asserted:
// they depend on the machine and the cache.
QUERIES.forEach((q, i) => {
  if (!q.expect) return;
  const [alias, table, keys] = q.expect;
  const list = Array.isArray(keys) ? keys : [keys];
  const used = (phase) => list.some((k) => phase.join("\n").includes(`on ${alias} using ${k}`));
  check(`${q.label} reads ${table} by index`, used(after[i].plan), show(after[i].plan));
  // The premise of the whole table: an invisible index must not be used, or "before" is a lie.
  check(`${q.label} cannot use ${table}'s index while it is invisible`, !used(before[i].plan));
});
for (const [table, index] of INDEXES) {
  const [[row]] = await root.query(
    `SELECT is_visible AS v FROM information_schema.statistics
     WHERE table_schema = ? AND table_name = ? AND index_name = ? LIMIT 1`,
    [DB, table, index],
  );
  check(`${table}.${index} is visible again`, row?.v === "YES", String(row?.v));
}

await root.end();
console.log(`\nindexes:check  ${failures === 0 ? "PASS" : "FAIL"} (${failures} failed)`);
process.exitCode = failures === 0 ? 0 : 1;
