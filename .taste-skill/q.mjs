import mysql from "mysql2/promise";
const c = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_SETUP_USER, password: process.env.DB_SETUP_PASSWORD, database: process.env.DB_NAME });
for (const t of ["cart_items", "order_items"]) {
  try {
    const [[r]] = await c.query(`SELECT COUNT(*) n FROM ${t} WHERE product_id = 410`);
    console.log(t, r.n);
  } catch (e) { console.log(t, "n/a", e.code); }
}
await c.end();
