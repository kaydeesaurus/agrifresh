import { db } from "./db";

// K1. Totals come from live product prices and are never stored (Q18). Line and cart totals are
// computed by MySQL as DECIMAL, so they never pass through float arithmetic.
// One query: lines and total come from the same snapshot, so they cannot disagree if another tab
// writes between two round trips.
export async function cartFor(customerId) {
  const [rows] = await db.query(
    `SELECT ci.product_id, p.name, p.unit, p.price, p.stock_qty, ci.qty,
            CAST(ci.qty * p.price AS DECIMAL(14,2)) AS line_total,
            CAST(SUM(ci.qty * p.price) OVER () AS DECIMAL(14,2)) AS cart_total,
            f.id AS farm_id, f.name AS farm_name, f.address AS farm_address, f.phone AS farm_phone
     FROM cart c
     JOIN cart_items ci ON ci.cart_id = c.id
     JOIN products p ON p.id = ci.product_id
     JOIN farms f ON f.id = p.farm_id
     WHERE c.customer_id = ?
     ORDER BY f.name, p.name`,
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
      farm: {
        id: r.farm_id,
        name: r.farm_name,
        address: r.farm_address,
        phone: r.farm_phone,
      },
    })),
    total: rows[0]?.cart_total ?? "0.00",
  };
}
