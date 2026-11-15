import mysql from "mysql2/promise";

// The operational principal (Q25). It can read everything and write only cart, users,
// farms, farm_members, products and pickup_slots; every transactional write is a CALL.
// The reporting principal is opened separately in M6, when the views exist.
export const db = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: process.env.DB_NAME ?? "agrifresh",
  user: process.env.DB_USER ?? "agrifresh_app",
  password: process.env.DB_PASSWORD ?? "",
  waitForConnections: true,
  connectionLimit: 10,
});
