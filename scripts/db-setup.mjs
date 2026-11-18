// db:setup / db:counts - the only setup path (CV-03, NFR-15).
// Drops and recreates DB_NAME, then runs db/*.sql in filename order.
// Usage: npm run db:setup   |   npm run db:counts
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const SYSTEM_SCHEMAS = new Set(["mysql", "sys", "information_schema", "performance_schema"]);
const dbName = process.env.DB_NAME ?? "agrifresh";
const countsOnly = process.argv.includes("--counts");

if (!/^[A-Za-z0-9_]+$/.test(dbName) || SYSTEM_SCHEMAS.has(dbName.toLowerCase())) {
  console.error(`refusing DB_NAME="${dbName}": system schema or invalid name`);
  process.exit(1);
}

const dbDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "db");

const conn = await mysql.createConnection({
  host: process.env.DB_HOST ?? "127.0.0.1",
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_SETUP_USER ?? "root",
  password: process.env.DB_SETUP_PASSWORD ?? "",
  multipleStatements: true,
});

async function printCounts() {
  const [tables] = await conn.query(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name`,
    [dbName],
  );
  if (tables.length === 0) {
    console.error(`database "${dbName}" has no tables`);
    process.exitCode = 1;
    return;
  }
  let total = 0;
  for (const { name } of tables) {
    const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${dbName}\`.\`${name}\``);
    total += Number(n);
    console.log(`${name.padEnd(24)} ${String(n).padStart(8)}`);
  }
  console.log(`${"TOTAL".padEnd(24)} ${String(total).padStart(8)}`);
}

try {
  if (countsOnly) {
    await printCounts();
  } else {
    console.log(`recreating database "${dbName}" on ${process.env.DB_HOST ?? "127.0.0.1"}`);
    await conn.query(
      `DROP DATABASE IF EXISTS \`${dbName}\`;
       CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;`,
    );
    await conn.query(`USE \`${dbName}\``);

    // 01..19 only: 99_benchmarks.sql is a M7 measurement run, not part of setup. Routines are
    // 09, triggers 10 and views/functions 11 because their definer is created in 07 (a routine
    // cannot name a missing user); the triggers are 10 so they see the seeded rows.
    const files = (await readdir(dbDir)).filter((f) => /^(0[1-9]|1[0-9])_.*\.sql$/.test(f)).sort();
    for (const file of files) {
      // 07 and 11 name the schema inside GRANTs, which cannot be parameterised; point them at DB_NAME.
      const sql = (await readFile(path.join(dbDir, file), "utf8")).replaceAll("`agrifresh`.", "`" + dbName + "`.");
      const started = performance.now();
      await conn.query(sql);
      console.log(`${file.padEnd(24)} ${Math.round(performance.now() - started)}ms`);
    }
    await printCounts();
  }
} catch (err) {
  console.error(`db:setup failed: ${err.code ?? ""} ${err.message}`);
  process.exit(1);
} finally {
  await conn.end();
}
