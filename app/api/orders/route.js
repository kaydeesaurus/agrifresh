import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";
import { listOrders } from "@/lib/legs";

// O2. The caller's own orders, newest first; an admin sees all (FR-39, Q7).
export const GET = route(async () => {
  const user = await requireRole("customer", "admin");
  return Response.json({ orders: await listOrders(user) });
});


// Documented refusals raised by sp_place_order (API-SPEC §3). Anything else is an unexpected 500
// and its detail stays in the server log (FR-74).
const REFUSALS = {
  EMPTY_CART: [409, "Your cart is empty."],
  INSUFFICIENT_STOCK: [409, "A product in your cart no longer has enough stock."],
  SLOT_INVALID: [409, "Choose an available pickup window for every farm."],
  SLOT_TYPE_MISMATCH: [409, "The chosen window does not match how you want to receive the order."],
  PRODUCT_UNAVAILABLE: [409, "A product in your cart is no longer available. Remove it to continue."],
  DELIVERY_ADDRESS_REQUIRED: [400, "Enter a delivery address."],
};

// O1. The handler validates the shape; every price, quantity, farm grouping and stock check
// lives inside the procedure (Q20, FR-27). A duplicate submit is a second order, so the client
// must disable the button while it waits -- the server has no idempotency key (stated in DESIGN).
export const POST = route(async (req) => {
  const user = await requireRole("customer");
  const body = await jsonBody(req);

  const fulfillment = String(body.fulfillment ?? "");
  const address = String(body.deliveryAddress ?? "").trim();
  // Pickup needs one window per farm; delivery books none and ignores anything sent here (Q39).
  const slots = Array.isArray(body.slots) ? body.slots : [];

  const fields = {};
  if (!["delivery", "pickup"].includes(fulfillment)) fields.fulfillment = "Delivery or pickup.";
  const slotsOk = slots.every((s) => Number.isInteger(Number(s?.farmId)) && Number.isInteger(Number(s?.slotId)));
  if (fulfillment === "pickup" && (slots.length === 0 || !slotsOk)) fields.slots = "One pickup window per farm.";
  if (address.length > 255) fields.deliveryAddress = "Up to 255 characters.";
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }
  if (fulfillment === "delivery" && !address) {
    throw new ApiError(400, "DELIVERY_ADDRESS_REQUIRED", "Enter a delivery address.");
  }

  const conn = await db.getConnection();
  try {
    const cleanSlots = fulfillment === "pickup" ? slots.map((s) => ({ farmId: Number(s.farmId), slotId: Number(s.slotId) })) : [];
    await conn.query("CALL sp_place_order(?, ?, ?, ?, @order_id)", [
      user.id,
      fulfillment,
      fulfillment === "delivery" ? address : null,
      JSON.stringify(cleanSlots),
    ]);
    const [[created]] = await conn.query("SELECT @order_id AS id");
    const orderId = created.id;

    const [orders] = await conn.query(
      "SELECT id, fulfillment, created_at FROM orders WHERE id = ?",
      [orderId],
    );
    const [legs] = await conn.query(
      `SELECT so.id, so.farm_id, f.name AS farm_name, so.status, so.fee,
              CAST(COALESCE(SUM(oi.line_total), 0) + so.fee AS DECIMAL(14,2)) AS total
       FROM seller_orders so
       JOIN farms f ON f.id = so.farm_id
       LEFT JOIN order_items oi ON oi.seller_order_id = so.id
       WHERE so.order_id = ?
       GROUP BY so.id, so.farm_id, f.name, so.status, so.fee
       ORDER BY so.id`,
      [orderId],
    );
    const [[{ total }]] = await conn.query(
      `SELECT CAST(
         COALESCE((SELECT SUM(oi.line_total) FROM order_items oi
                   JOIN seller_orders so ON so.id = oi.seller_order_id
                   WHERE so.order_id = ?), 0)
         + COALESCE((SELECT SUM(fee) FROM seller_orders WHERE order_id = ?), 0)
       AS DECIMAL(14,2)) AS total`,
      [orderId, orderId],
    );

    return Response.json(
      {
        order: {
          id: orderId,
          reference: `ORD-${String(orderId).padStart(6, "0")}`,
          fulfillment: orders[0].fulfillment,
          createdAt: orders[0].created_at,
          total,
          legs: legs.map((l) => ({
            id: l.id,
            farm: { id: l.farm_id, name: l.farm_name },
            status: l.status,
            fee: l.fee,
            total: l.total,
          })),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    const refusal = err?.sqlState === "45000" && REFUSALS[err.sqlMessage];
    if (refusal) throw new ApiError(refusal[0], err.sqlMessage, refusal[1]);
    throw err;
  } finally {
    conn.release();
  }
});
