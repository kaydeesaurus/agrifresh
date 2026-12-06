import { db } from "./db";

const COLUMNS = "id, email, full_name, phone, role, is_active, created_at";

// S17. The admin's account list. `q` searches the name, email or phone a support call starts with.
function userScope(q = "") {
  if (!q) return { where: "", params: [] };
  return {
    where: "WHERE full_name LIKE ? OR email LIKE ? OR phone LIKE ?",
    params: [`%${q}%`, `%${q}%`, `%${q}%`],
  };
}

export async function countUsers(q = "") {
  const s = userScope(q);
  const [rows] = await db.query(`SELECT COUNT(*) AS n FROM users ${s.where}`, s.params);
  return Number(rows[0].n);
}

export async function searchUsers(q = "", { limit, offset = 0 } = {}) {
  const s = userScope(q);
  const [rows] = await db.query(
    `SELECT ${COLUMNS} FROM users ${s.where} ORDER BY full_name, id${limit ? " LIMIT ? OFFSET ?" : ""}`,
    limit ? [...s.params, limit, offset] : s.params,
  );
  return rows;
}

export async function getUserById(id) {
  const [rows] = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = ?`, [id]);
  return rows[0] ?? null;
}
