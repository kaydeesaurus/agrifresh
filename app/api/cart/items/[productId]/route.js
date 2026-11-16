import { requireRole } from "@/lib/auth";
import { cartFor } from "@/lib/cart";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";

// K3. Change a line's quantity. Same stock rule as K2; qty must be at least 1 (K4 removes).
export const PATCH = route(async (req, { params }) => {
  const user = await requireRole("customer");
  const { productId } = await params;
  const id = Number(productId);
  const qty = Number((await jsonBody(req)).qty);

  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, "NOT_FOUND", "Product not in your cart.");
  if (!Number.isInteger(qty) || qty < 1) {
    throw new ApiError(400, "VALIDATION_ERROR", "Quantity must be at least 1.", { qty: "At least 1." });
  }

  const [lines] = await db.query(
    `SELECT p.stock_qty FROM cart c
     JOIN cart_items ci ON ci.cart_id = c.id
     JOIN products p ON p.id = ci.product_id
     WHERE c.customer_id = ? AND ci.product_id = ?`,
    [user.id, id],
  );
  if (lines.length === 0) throw new ApiError(404, "NOT_FOUND", "Product not in your cart.");
  if (qty > lines[0].stock_qty) {
    throw new ApiError(409, "INSUFFICIENT_STOCK", `Only ${lines[0].stock_qty} left of that product.`);
  }

  await db.query(
    `UPDATE cart_items ci JOIN cart c ON c.id = ci.cart_id
     SET ci.qty = ? WHERE c.customer_id = ? AND ci.product_id = ?`,
    [qty, user.id, id],
  );
  return Response.json(await cartFor(user.id));
});

// K4. Remove a line. Removing a line that is not there is a no-op, not a failure.
export const DELETE = route(async (req, { params }) => {
  const user = await requireRole("customer");
  const { productId } = await params;
  const id = Number(productId);
  if (!Number.isInteger(id)) return Response.json(await cartFor(user.id));
  await db.query(
    `DELETE ci FROM cart_items ci JOIN cart c ON c.id = ci.cart_id
     WHERE c.customer_id = ? AND ci.product_id = ?`,
    [user.id, id],
  );
  return Response.json(await cartFor(user.id));
});
