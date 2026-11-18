// Security evidence, re-runnable: the operational principal must be refused every transactional
// write, and must still be allowed the writes a screen performs directly. Everything runs inside
// one transaction that is rolled back, so row counts do not move.
// Usage: npm run grant:check   (needs db:setup to have run; connects as DB_USER from .env)
import mysql from "mysql2/promise";

const refused = [
  ["INSERT orders", "INSERT INTO orders (customer_id, fulfillment, delivery_address) VALUES (12, 'pickup', NULL)"],
  ["UPDATE seller_orders", "UPDATE seller_orders SET status = 'delivered' WHERE id = 1"],
  ["DELETE order_items", "DELETE FROM order_items WHERE seller_order_id = 1"],
  ["INSERT order_status_history", "INSERT INTO order_status_history (seller_order_id, from_status, to_status) VALUES (1, 'confirmed', 'preparing')"],
  ["INSERT audit_log", "INSERT INTO audit_log (action, table_name, record_id) VALUES ('x', 'users', 1)"],
  ["DELETE payments", "DELETE FROM payments WHERE id = 1"],
];

const allowed = [
  ["UPDATE pickup_slots", "UPDATE pickup_slots SET fee = fee WHERE id = 1"],
  [
    "INSERT cart",
    `INSERT INTO cart (customer_id)
     SELECT u.id FROM users u WHERE u.role = 'customer'
       AND NOT EXISTS (SELECT 1 FROM cart c WHERE c.customer_id = u.id) LIMIT 1`,
  ],
];

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};

// A refused statement is expected to fail with 1142 (command denied for table); anything else
// -- allowed, or a different error -- is a failure.
const expectRefused = async (conn, label, sql) => {
  try {
    await conn.query(sql);
    check(label, false, "the statement was allowed");
  } catch (err) {
    check(label, err.errno === 1142, `${err.code} ${err.sqlMessage ?? ""}`);
  }
};

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: process.env.DB_NAME ?? "agrifresh",
  user: process.env.DB_USER ?? "agrifresh_app",
  password: process.env.DB_PASSWORD ?? "",
});
console.log(`connected as ${process.env.DB_USER ?? "agrifresh_app"}\n`);

await conn.beginTransaction();
for (const [label, sql] of refused) await expectRefused(conn, `${label} refused`, sql);
for (const [label, sql] of allowed) {
  try {
    await conn.query(sql);
    check(`${label} allowed`, true);
  } catch (err) {
    check(`${label} allowed`, false, `${err.code} ${err.sqlMessage ?? ""}`);
  }
}
await conn.rollback();

// DDL runs last: even a denied statement triggers the implicit commit that precedes it, which
// would otherwise commit the allowed writes above. The name does not exist on purpose: a
// privileged DB_USER would otherwise drop a real table while "checking" the refusal.
await expectRefused(conn, "DROP TABLE refused", "DROP TABLE IF EXISTS no_such_privilege_probe");

await conn.end();

console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
