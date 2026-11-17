import mysql from "mysql2/promise";

// The operational principal (Q25). It can read everything and write only cart, users,
// farms, farm_members, products and pickup_slots; every transactional write is a CALL.
export const db = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: process.env.DB_NAME ?? "agrifresh",
  user: process.env.DB_USER ?? "agrifresh_app",
  password: process.env.DB_PASSWORD ?? "",
  // DATE columns come back as strings ("2031-06-01"); as JS dates they serialise as the day
  // before in UTC+8 and every screen that formats them disagrees.
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
});

// The reporting principal (Q25, lib/reports.js). It holds SELECT on the five views and EXECUTE on
// the two functions, nothing else: a report that reaches a base table fails here instead of
// quietly widening the app's reach.
export const reportDb = mysql.createPool({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  database: process.env.DB_NAME ?? "agrifresh",
  user: process.env.DB_RO_USER ?? "agrifresh_ro",
  password: process.env.DB_RO_PASSWORD ?? "",
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 5,
});
