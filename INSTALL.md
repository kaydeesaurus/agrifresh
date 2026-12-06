# AgriFresh — Install

Two prerequisites, three commands. Windows.

## 1. Install

- **Node.js 20.9 or newer** — <https://nodejs.org> (LTS installer).
- **MySQL Server 8.x** — <https://dev.mysql.com/downloads/mysql/>.
  Do **not** use XAMPP, Laragon or MariaDB: the schema needs MySQL 8 (collation
  `utf8mb4_0900_ai_ci`, stored procedures, triggers) and `db:setup` fails on MariaDB.
  Remember the `root` password you set.

## 2. Run

Open a terminal **in the project folder** (the one with `package.json`). Not as administrator.

```bash
npm install

copy .env.example .env
```

Edit `.env`: set `DB_SETUP_PASSWORD` to your MySQL `root` password, and `SESSION_SECRET` to
the value printed by the command in the file.

```bash
npm run db:setup
npm run dev
```

Open <http://localhost:3000>.

## 3. Sign in

| Role | Email | Password |
|---|---|---|
| customer | `customer0001@example.test` | `Password123!` |
| farmer | `farmer01@agrifresh.test` | `Password123!` |
| admin | `admin@agrifresh.test` | `Password123!` |

## If it fails

- `db:setup failed: ER_PARSE_ERROR` or unknown collation → you are on MariaDB/XAMPP; install MySQL 8.
- `ER_ACCESS_DENIED_ERROR` → `DB_SETUP_PASSWORD` in `.env` is not the MySQL root password.
- `SESSION_SECRET must be 32+ random characters` → fill it in `.env`.
- Re-running `npm run db:setup` is safe: it drops and rebuilds the `agrifresh` database.
