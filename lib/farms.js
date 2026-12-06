import { db } from "./db";

const COLUMNS = "f.id, f.name, f.address, f.phone, f.is_active";
const SCOPE = (user) =>
  user.role === "farmer"
    ? "JOIN farm_members m ON m.farm_id = f.id AND m.user_id = ?"
    : "";

// The list and its pager share one filter, so a page and its count cannot disagree.
function scope(user, q = "") {
  const params = user.role === "farmer" ? [user.id] : [];
  if (q) params.push(`%${q}%`);
  return { from: `farms f ${SCOPE(user)}`, where: q ? "WHERE f.name LIKE ?" : "", params };
}

// S14. The caller's farms: a farmer sees the farms they belong to, an admin every farm (FR-04).
// `q` searches the name, the same query S1 puts in the search box.
export async function countFarms(user, q = "") {
  const s = scope(user, q);
  const [rows] = await db.query(`SELECT COUNT(*) AS n FROM ${s.from} ${s.where}`, s.params);
  return Number(rows[0].n);
}

export async function listFarms(user, { q = "", limit, offset = 0 } = {}) {
  const s = scope(user, q);
  const [rows] = await db.query(
    `SELECT ${COLUMNS} FROM ${s.from} ${s.where} ORDER BY f.name${limit ? " LIMIT ? OFFSET ?" : ""}`,
    limit ? [...s.params, limit, offset] : s.params,
  );
  return rows;
}

// Another farm's id is null, so the page answers 404 without confirming it exists.
export async function getFarm(id, user) {
  const [rows] = await db.query(
    `SELECT ${COLUMNS} FROM farms f ${SCOPE(user)} WHERE f.id = ?`,
    user.role === "farmer" ? [user.id, id] : [id],
  );
  return rows[0] ?? null;
}
