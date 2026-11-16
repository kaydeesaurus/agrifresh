import { db } from "./db";

// C1 and the S1 catalog page share this query, so the API and the server-rendered grid can never
// disagree about which products exist. Page size is fixed at 24 (D-7).
const PAGE_SIZE = 24;

export async function listProducts({ categoryId, farmId, page } = {}) {
  const where = ["p.is_active = 1", "f.is_active = 1"];
  const params = [];
  if (categoryId) {
    where.push("p.category_id = ?");
    params.push(categoryId);
  }
  if (farmId) {
    where.push("p.farm_id = ?");
    params.push(farmId);
  }
  const from = `FROM products p
    JOIN farms f ON f.id = p.farm_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE ${where.join(" AND ")}`;

  const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total ${from}`, params);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(Math.max(1, Number(page) || 1), totalPages);

  const [rows] = await db.query(
    `SELECT p.id, p.name, p.description, p.unit, p.price, p.stock_qty, p.image_url,
            c.id AS category_id, c.name AS category_name, f.id AS farm_id, f.name AS farm_name
     ${from} ORDER BY p.id LIMIT ? OFFSET ?`,
    [...params, PAGE_SIZE, (current - 1) * PAGE_SIZE],
  );

  return {
    items: rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      unit: r.unit,
      price: r.price,
      stockQty: r.stock_qty,
      imageUrl: r.image_url,
      available: r.stock_qty > 0,
      category: r.category_id ? { id: r.category_id, name: r.category_name } : null,
      farm: { id: r.farm_id, name: r.farm_name },
    })),
    page: current,
    pageSize: PAGE_SIZE,
    total,
    totalPages,
  };
}

export async function listCategories() {
  const [rows] = await db.query("SELECT id, name FROM categories ORDER BY id");
  return rows;
}
