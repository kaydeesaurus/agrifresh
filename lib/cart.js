import { db } from "./db";

// K1. Totals come from live product prices and are never stored (Q18). Line and cart totals are
// computed by MySQL as DECIMAL, so they never pass through float arithmetic.
export async function cartFor(customerId) {
  const [rows] = await db.query(
    `SELECT ci.product_id, p.name, p.unit, p.price, p.stock_qty, ci.qty,
            CAST(ci.qty * p.price AS DECIMAL(14,2)) AS line_total,
            f.id AS farm_id, f.name AS farm_name
     FROM cart c
     JOIN cart_items ci ON ci.cart_id = c.id
     JOIN products p ON p.id = ci.product_id
     JOIN farms f ON f.id = p.farm_id
     WHERE c.customer_id = ?
     ORDER BY f.name, p.name`,
    [customerId],
  );

  const [[{ total }]] = await db.query(
    `SELECT CAST(COALESCE(SUM(ci.qty * p.price), 0) AS DECIMAL(14,2)) AS total
     FROM cart c JOIN cart_items ci ON ci.cart_id = c.id
     JOIN products p ON p.id = ci.product_id
     WHERE c.customer_id = ?`,
    [customerId],
  );

  return {
    items: rows.map((r) => ({
      productId: r.product_id,
      name: r.name,
      unit: r.unit,
      qty: r.qty,
      unitPrice: r.price,
      lineTotal: r.line_total,
      stockQty: r.stock_qty,
      farm: { id: r.farm_id, name: r.farm_name },
    })),
    total,
  };
}
