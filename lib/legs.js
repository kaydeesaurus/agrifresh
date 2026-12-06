import { db } from "./db";
import { toCents } from "./money";

// L1/L2 (the staff screens) and O2/O3 (the customer screens) share these queries, so the API and
// the pages can never disagree about what a leg is. A leg total is always the sum of its lines
// (Q18); there is no fee or schedule (Q40).
export const LEG_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "delivered",
  "rejected",
  "cancelled",
];

export const isStatus = (value) => LEG_STATUSES.includes(value);

// The one step each staff status offers (sp_advance_leg's graph, Q32). Reject is offered from
// pending and confirmed only; delivered, rejected and cancelled have no way out (BR-03).
export const NEXT_ACTIONS = {
  pending: [
    { to: "confirmed", label: "Confirm" },
    { to: "rejected", label: "Reject", danger: true },
  ],
  confirmed: [
    { to: "preparing", label: "Start preparing" },
    { to: "rejected", label: "Reject", danger: true },
  ],
  preparing: [{ to: "ready", label: "Mark ready" }],
  ready: [{ to: "delivered", label: "Mark delivered" }],
};

export const reference = (id) => `ORD-${String(id).padStart(6, "0")}`;
const decimal = (cents) => (cents / 100).toFixed(2);
const totalOf = (rows) => decimal(rows.reduce((sum, r) => sum + toCents(r.total), 0));

// The pending count on the Legs nav item (DESIGN.md §5): the only "notification", refreshed on
// navigation. Same farm scope as the queue itself (FR-33, FR-39).
export async function pendingLegCount(user) {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS n FROM seller_orders so
     WHERE so.status = 'pending'
       ${user.role === "farmer" ? "AND so.farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)" : ""}`,
    user.role === "farmer" ? [user.id] : [],
  );
  return Number(rows[0].n);
}

// The queue and its pager share one filter builder, so a farmer's page and its count can never
// disagree about which legs they may see (FR-33).
function legScope(user, { status, farmId } = {}) {
  const where = [];
  const params = [];
  if (user.role === "farmer") {
    where.push("so.farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)");
    params.push(user.id);
  }
  if (farmId) {
    where.push("so.farm_id = ?");
    params.push(farmId);
  }
  if (status) {
    where.push("so.status = ?");
    params.push(status);
  }
  return { clause: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

// S8's pager needs the size of the queue, not just one page of it.
export async function countLegs(user, options = {}) {
  const scope = legScope(user, options);
  const [rows] = await db.query(
    `SELECT COUNT(*) AS n FROM seller_orders so ${scope.clause}`,
    scope.params,
  );
  return Number(rows[0].n);
}

// L1 / S8. Farmers see their farms only, an admin sees every farm (FR-33, FR-39). Oldest first:
// the queue is worked from the front. Returns null when the requested farm is outside the caller's
// scope, so the route can answer 404 without confirming that the farm exists.
// shortcut: the total is aggregated inline here, not via fn_leg_total: the function is evaluated
// per scanned row before grouping, which made this page ~8 s instead of ~1.2 s. If the money basis
// changes, update this expression with v_leg_summary and fn_leg_total.
export async function listLegs(user, { status, farmId, limit, offset = 0 } = {}) {
  if (farmId && user.role === "farmer" && !user.farms.some((f) => Number(f.id) === farmId)) {
    return null;
  }
  const scope = legScope(user, { status, farmId });

  const [rows] = await db.query(
    `SELECT so.id, so.status, so.created_at,
            f.id AS farm_id, f.name AS farm_name,
            o.id AS order_id, o.fulfillment,
            u.full_name AS customer_name,
            COUNT(oi.product_id) AS line_count,
            CAST(COALESCE(SUM(oi.line_total), 0) AS DECIMAL(14,2)) AS total
     FROM seller_orders so
     JOIN farms f ON f.id = so.farm_id
     JOIN orders o ON o.id = so.order_id
     JOIN users u ON u.id = o.customer_id
     LEFT JOIN order_items oi ON oi.seller_order_id = so.id
     ${scope.clause}
     GROUP BY so.id, so.status, so.created_at, f.id, f.name, o.id, o.fulfillment, u.full_name
     ORDER BY so.created_at, so.id${limit ? " LIMIT ? OFFSET ?" : ""}`,
    limit ? [...scope.params, limit, offset] : scope.params,
  );

  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    createdAt: r.created_at,
    farm: { id: r.farm_id, name: r.farm_name },
    orderId: r.order_id,
    fulfillment: r.fulfillment,
    customer: { name: r.customer_name },
    lineCount: Number(r.line_count),
    total: r.total,
  }));
}

// L2 / S9 / S7. Returns null when the leg is missing or outside the caller's scope: a farmer who
// is not a member of the leg's farm and a customer who does not own the order both get 404, never
// 403 (API-SPEC L2, FR-33). The staff screen and the customer screen use the same shape.
export async function getLeg(id, user) {
  const [rows] = await db.query(
    `SELECT so.id, so.status, so.created_at,
            f.id AS farm_id, f.name AS farm_name, f.address AS farm_address, f.phone AS farm_phone,
            o.id AS order_id, o.fulfillment, o.delivery_address, o.customer_id,
            u.full_name AS customer_name, u.phone AS customer_phone,
            p.status AS payment_status, p.paid_at,
            fn_leg_total(so.id) AS total
     FROM seller_orders so
     JOIN farms f ON f.id = so.farm_id
     JOIN orders o ON o.id = so.order_id
     JOIN users u ON u.id = o.customer_id
     LEFT JOIN payments p ON p.seller_order_id = so.id
     WHERE so.id = ?`,
    [id],
  );
  const leg = rows[0];
  if (!leg) return null;

  const allowed =
    user.role === "admin" ||
    (user.role === "customer" && Number(leg.customer_id) === Number(user.id)) ||
    (user.role === "farmer" && (user.farms ?? []).some((f) => Number(f.id) === Number(leg.farm_id)));
  if (!allowed) return null;

  const [items] = await db.query(
    `SELECT oi.product_id, pr.name, oi.qty, oi.unit_price_at_sale, oi.line_total
     FROM order_items oi JOIN products pr ON pr.id = oi.product_id
     WHERE oi.seller_order_id = ? ORDER BY pr.name`,
    [id],
  );
  const [history] = await db.query(
    `SELECT h.from_status, h.to_status, h.changed_at, u.full_name AS changed_by
     FROM order_status_history h LEFT JOIN users u ON u.id = h.changed_by
     WHERE h.seller_order_id = ? ORDER BY h.changed_at, h.id`,
    [id],
  );

  return {
    id: leg.id,
    status: leg.status,
    createdAt: leg.created_at,
    orderId: leg.order_id,
    fulfillment: leg.fulfillment,
    address: leg.delivery_address,
    customer: { id: leg.customer_id, name: leg.customer_name, phone: leg.customer_phone },
    farm: {
      id: leg.farm_id,
      name: leg.farm_name,
      address: leg.farm_address,
      phone: leg.farm_phone,
    },
    total: leg.total,
    payment: { status: leg.payment_status, paidAt: leg.paid_at },
    items: items.map((i) => ({
      productId: i.product_id,
      name: i.name,
      qty: i.qty,
      unitPriceAtSale: i.unit_price_at_sale,
      lineTotal: i.line_total,
    })),
    history: history.map((h) => ({
      from: h.from_status,
      to: h.to_status,
      changedBy: h.changed_by,
      changedAt: h.changed_at,
    })),
  };
}

// O2 / S6. Newest first. Two queries for any number of orders rather than one query per order.
// The leg total comes from fn_leg_total: at most 50 orders means a few hundred function calls,
// measured at 238 ms against 333 ms for the inline aggregate (M7 will re-measure both).
export async function listOrders(user) {
  const [orders] = await db.query(
    `SELECT o.id, o.fulfillment, o.created_at
     FROM orders o ${user.role === "admin" ? "" : "WHERE o.customer_id = ?"}
     ORDER BY o.created_at DESC, o.id DESC LIMIT 50`,
    user.role === "admin" ? [] : [user.id],
  );
  if (orders.length === 0) return [];

  const [legs] = await db.query(
    `SELECT so.id, so.order_id, so.status, f.name AS farm_name, fn_leg_total(so.id) AS total
     FROM seller_orders so
     JOIN farms f ON f.id = so.farm_id
     WHERE so.order_id IN (?)
     ORDER BY so.id`,
    [orders.map((o) => o.id)],
  );

  return orders.map((order) => {
    const own = legs.filter((l) => l.order_id === order.id);
    return {
      id: order.id,
      reference: reference(order.id),
      createdAt: order.created_at,
      fulfillment: order.fulfillment,
      total: totalOf(own),
      legs: own.map((l) => ({
        id: l.id,
        farm: { name: l.farm_name },
        status: l.status,
        total: l.total,
      })),
    };
  });
}

// O3 / S7. The order row plus its legs, each in the L2 shape. A customer sees their own only; a
// farmer has no order-level screen and gets 404 here.
export async function getOrder(id, user) {
  const [rows] = await db.query(
    "SELECT id, customer_id, fulfillment, delivery_address, created_at FROM orders WHERE id = ?",
    [id],
  );
  const order = rows[0];
  if (!order) return null;
  if (user.role !== "admin" && (user.role !== "customer" || Number(order.customer_id) !== Number(user.id))) {
    return null;
  }

  const [legRows] = await db.query("SELECT id FROM seller_orders WHERE order_id = ? ORDER BY id", [id]);
  const legs = [];
  for (const { id: legId } of legRows) legs.push(await getLeg(legId, user));

  return {
    id: order.id,
    reference: reference(order.id),
    createdAt: order.created_at,
    fulfillment: order.fulfillment,
    address: order.delivery_address,
    total: totalOf(legs),
    legs,
  };
}
