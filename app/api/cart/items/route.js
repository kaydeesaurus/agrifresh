import { requireRole } from "@/lib/auth";
import { cartFor } from "@/lib/cart";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";

// K2. One line per product; adding again increases the quantity (FR-21). A retired product or an
// inactive farm is 404, so the catalog and the cart agree about what is orderable.
export const POST = route(async (req) => {
  const user = await requireRole("customer");
  const body = await jsonBody(req);
  const productId = Number(body.productId);
  const qty = Number(body.qty ?? 1);

  if (!Number.isInteger(productId) || productId < 1) {
    throw new ApiError(400, "VALIDATION_ERROR", "Choose a product.", { productId: "Required." });
  }
  if (!Number.isInteger(qty) || qty < 1) {
    throw new ApiError(400, "VALIDATION_ERROR", "Quantity must be at least 1.", { qty: "At least 1." });
  }

  // The product is read (active, on an active farm) before the line is written, so a retired id is a
  // 404. The qty-vs-stock check is below, after the cart row exists, so an INSUFFICIENT_STOCK refusal
  // can leave an empty cart row behind.
  const [products] = await db.query(
    `SELECT p.stock_qty FROM products p JOIN farms f ON f.id = p.farm_id
     WHERE p.id = ? AND p.is_active = 1 AND f.is_active = 1`,
    [productId],
  );
  if (products.length === 0) throw new ApiError(404, "NOT_FOUND", "Product not found.");

  // LAST_INSERT_ID(id) makes insertId the existing cart id when one is already there, so this is
  // one statement instead of a check-then-write race.
  const [cart] = await db.query(
    "INSERT INTO cart (customer_id) VALUES (?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)",
    [user.id],
  );

  const [lines] = await db.query(
    "SELECT qty FROM cart_items WHERE cart_id = ? AND product_id = ?",
    [cart.insertId, productId],
  );
  const next = (lines[0]?.qty ?? 0) + qty;
  if (next > products[0].stock_qty) {
    throw new ApiError(409, "INSUFFICIENT_STOCK", `Only ${products[0].stock_qty} left of that product.`);
  }

  await db.query(
    `INSERT INTO cart_items (cart_id, product_id, qty) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE qty = ?`,
    [cart.insertId, productId, next, next],
  );
  return Response.json(await cartFor(user.id));
});
