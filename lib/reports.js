import { db, reportDb } from "./db";
import { toCents } from "./money";

// R1-R3 and S13. The view-backed reports run on the reporting principal, which holds SELECT on
// the five views and EXECUTE on the two functions, nothing else (Q25). The three subquery panels
// read base tables, where the reporting principal has no grant, so they run on the operational
// principal -- which can read everything and write only what a screen writes directly.

// The seed spans the last 179 days, so an unqualified report covers it (API-SPEC §13).
export const RANGE_DAYS = 180;
export const BASIS =
  "Items + pickup fees; legs not rejected or cancelled; dated on the leg's created_at (Q23, BR-27, Q39).";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Shape is not enough: MySQL rejects 2026-02-31 with ERROR 1525, which would surface as a 500.
const isDay = (s) => {
  if (!DATE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const isoDate = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(
    2,
    "0",
  )}`;
};

// Returns { error } instead of throwing: the route turns it into a 400, the screen into an inline
// message under the range form. from/to come back with the error so the form can keep them.
export function parseRange(input = {}) {
  const from = String(input.from ?? "").trim() || isoDate(-RANGE_DAYS);
  const to = String(input.to ?? "").trim() || isoDate(0);
  if (!isDay(from) || !isDay(to)) return { from, to, error: "Use a real date like 2026-11-17." };
  if (from > to) return { from, to, error: "The start date is after the end date." };
  return { from, to };
}

const farmIds = (user) => (user.role === "farmer" ? user.farms.map((f) => Number(f.id)) : null);
const sum = (rows, key) => (rows.reduce((cents, row) => cents + toCents(row[key]), 0) / 100).toFixed(2);

// R1 / S13. Totals and the per-farm breakdown. Each farm's revenue comes from fn_farm_revenue so
// the function has a live caller; the view's own total is the same number, and reports:check
// asserts they agree (FR-65, FR-68).
export async function salesReport(user, { from, to }) {
  const farms = farmIds(user);
  // One query per panel, in parallel; per-farm revenue is the function call inside the grouping,
  // so ten farms cost one round trip instead of eleven.
  const [farmQuery, dayQuery, orderQuery] = [
    reportDb.query(
      `SELECT ls.farm_id, ls.farm_name,
              COUNT(*) AS legs,
              CAST(SUM(ls.items_total) AS DECIMAL(14,2)) AS items,
              CAST(SUM(ls.fee) AS DECIMAL(14,2)) AS fees,
              fn_farm_revenue(ls.farm_id, ?, ?) AS revenue
       FROM v_leg_summary ls
       WHERE ls.status NOT IN ('rejected', 'cancelled')
         AND ls.created_at >= ? AND ls.created_at < DATE_ADD(?, INTERVAL 1 DAY)
         ${farms ? "AND ls.farm_id IN (?)" : ""}
       GROUP BY ls.farm_id, ls.farm_name
       ORDER BY ls.farm_name`,
      farms ? [from, to, from, to, farms] : [from, to, from, to],
    ),
    reportDb.query(
      `SELECT sd.sale_date, SUM(sd.legs) AS legs, CAST(SUM(sd.revenue) AS DECIMAL(14,2)) AS revenue
       FROM v_sales_by_day sd
       WHERE sd.sale_date BETWEEN ? AND ?
         ${farms ? "AND sd.farm_id IN (?)" : ""}
       GROUP BY sd.sale_date
       ORDER BY sd.sale_date DESC
       LIMIT 30`,
      farms ? [from, to, farms] : [from, to],
    ),
    // Order-level figures only exist for an admin: a farmer's legs are part of orders they do
    // not own, so an order total would include another farm's money (FR-68).
    farms
      ? null
      : reportDb.query(
          `SELECT COUNT(*) AS orders
           FROM v_order_summary
           WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`,
          [from, to],
        ),
  ];

  const [[rows], [days]] = await Promise.all([farmQuery, dayQuery]);
  const byFarm = rows.map((row) => ({
    farmId: row.farm_id,
    farm: row.farm_name,
    legs: Number(row.legs),
    items: row.items,
    fees: row.fees,
    revenue: row.revenue,
  }));

  let orders = null;
  if (orderQuery) {
    const [[row]] = await orderQuery;
    orders = { count: Number(row.orders) };
  }

  return {
    from,
    to,
    basis: BASIS,
    legs: byFarm.reduce((n, farm) => n + farm.legs, 0),
    revenue: sum(byFarm, "revenue"),
    byFarm,
    days: days.map((d) => ({ date: d.sale_date, legs: Number(d.legs), revenue: d.revenue })),
    orders,
  };
}

// R2 / S13. One row per leg with that leg's amount, as API-SPEC §13 documents: a mixed order
// appears once per leg, so a farmer never sees another farm's share.
// shortcut: the newest 100 legs in the range, no paging. Add offset paging when a whole range
// has to be browsed rather than sampled.
export const ORDERS_LIMIT = 100;

export async function ordersReport(user, { from, to }) {
  const farms = farmIds(user);
  const [rows] = await reportDb.query(
    `SELECT ls.leg_id, ls.order_id, ls.customer_name, ls.farm_name, ls.status,
            ls.created_at, ls.total
     FROM v_leg_summary ls
     WHERE ls.created_at >= ? AND ls.created_at < DATE_ADD(?, INTERVAL 1 DAY)
       ${farms ? "AND ls.farm_id IN (?)" : ""}
     ORDER BY ls.created_at DESC, ls.leg_id DESC
     LIMIT ?`,
    farms ? [from, to, farms, ORDERS_LIMIT] : [from, to, ORDERS_LIMIT],
  );

  return {
    from,
    to,
    limit: ORDERS_LIMIT,
    rows: rows.map((r) => ({
      legId: r.leg_id,
      orderId: r.order_id,
      customer: r.customer_name,
      farm: r.farm_name,
      status: r.status,
      createdAt: r.created_at,
      total: r.total,
    })),
  };
}

// R3 / S13. Ranked by quantity, not by fee revenue (FR-66, BR-26).
export async function popularReport(user, { from, to }, limit = 10) {
  const farms = farmIds(user);
  const [rows] = await reportDb.query(
    `SELECT vp.product_id, vp.product_name, vp.farm_id, vp.farm_name,
            SUM(vp.qty_sold) AS qty_sold,
            CAST(SUM(vp.revenue) AS DECIMAL(14,2)) AS revenue
     FROM v_product_popularity vp
     WHERE vp.sale_date BETWEEN ? AND ?
       ${farms ? "AND vp.farm_id IN (?)" : ""}
     GROUP BY vp.product_id, vp.product_name, vp.farm_id, vp.farm_name
     ORDER BY qty_sold DESC, vp.product_name
     LIMIT ?`,
    farms ? [from, to, farms, limit] : [from, to, limit],
  );

  return {
    from,
    to,
    by: "quantity",
    products: rows.map((r) => ({
      productId: r.product_id,
      product: r.product_name,
      farm: r.farm_name,
      qtySold: Number(r.qty_sold),
      revenue: r.revenue,
    })),
  };
}

// S13's low-stock panel: the view, scoped to the caller's farms.
export async function stockAlerts(user, limit = 20) {
  const farms = farmIds(user);
  const [rows] = await reportDb.query(
    `SELECT product_id, farm_name, product_name, unit, stock_qty
     FROM v_product_stock_alert
     ${farms ? "WHERE farm_id IN (?)" : ""}
     ORDER BY stock_qty, product_name
     LIMIT ?`,
    farms ? [farms, limit] : [limit],
  );
  return rows.map((r) => ({
    productId: r.product_id,
    farm: r.farm_name,
    product: r.product_name,
    unit: r.unit,
    stock: Number(r.stock_qty),
  }));
}

// The three subquery panels (FR-71, admin only). Base tables, so the operational principal.
export async function adminPanels() {
  const [[inactive], [neverOrdered], [best]] = await Promise.all([
    db.query(
      `SELECT u.id, u.full_name, u.email,
              (SELECT MAX(o.created_at) FROM orders o WHERE o.customer_id = u.id) AS last_order
       FROM users u
       WHERE u.role = 'customer' AND u.is_active = 1
         AND NOT EXISTS (
           SELECT 1 FROM orders o
           WHERE o.customer_id = u.id AND o.created_at >= NOW() - INTERVAL 30 DAY
         )
       ORDER BY last_order, u.id
       LIMIT 20`,
    ),
    db.query(
      `SELECT p.id, p.name, f.name AS farm_name, p.price, p.stock_qty
       FROM products p
       JOIN farms f ON f.id = p.farm_id
       WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id)
       ORDER BY f.name, p.name
       LIMIT 20`,
    ),
    // No greater quantity on the same farm (the classic correlated subquery). The per-product
    // aggregate is computed twice as a derived table instead of once per candidate, which is the
    // difference between ~0.9 s and ~8 s at seed volume. Ties are collapsed below, keeping the
    // first row per farm, and product_id breaks the tie so the pick is the same on every run.
    db.query(
      `SELECT f.id AS farm_id, f.name AS farm_name, sold.product_name, sold.qty
       FROM farms f
       JOIN (
         SELECT p.id AS product_id, p.farm_id, p.name AS product_name, SUM(oi.qty) AS qty
         FROM products p
         JOIN order_items oi ON oi.product_id = p.id
         GROUP BY p.id, p.farm_id, p.name
       ) sold ON sold.farm_id = f.id
       WHERE NOT EXISTS (
         SELECT 1 FROM (
           SELECT p2.id AS product_id, p2.farm_id, SUM(oi2.qty) AS qty
           FROM products p2
           JOIN order_items oi2 ON oi2.product_id = p2.id
           GROUP BY p2.id, p2.farm_id
         ) better
         WHERE better.farm_id = sold.farm_id AND better.qty > sold.qty
       )
       ORDER BY f.id, sold.qty DESC, sold.product_id`,
    ),
  ]);
  const seen = new Set();
  const bestSellers = best
    .filter((r) => !seen.has(r.farm_id) && seen.add(r.farm_id))
    .map((r) => ({ farm: r.farm_name, product: r.product_name, qtySold: Number(r.qty) }));

  return {
    inactiveCustomers: inactive.map((r) => ({
      id: r.id,
      name: r.full_name,
      email: r.email,
      lastOrder: r.last_order,
    })),
    neverOrdered: neverOrdered.map((r) => ({
      id: r.id,
      product: r.name,
      farm: r.farm_name,
      price: r.price,
      stock: Number(r.stock_qty),
    })),
    bestSellers,
  };
}
