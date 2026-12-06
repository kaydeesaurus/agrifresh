-- AgriFresh - 07_grants.sql
-- Three MySQL principals (Q25, ARCHITECTURE.md §5). Runs on every db:setup, so it is idempotent.
--
-- agrifresh_app    operational. Reads every table, writes only what a screen writes directly.
--                  Transactional writes (orders, legs, items, payments, history, audit) are
--                  procedure calls: the app never holds INSERT/UPDATE/DELETE on them (CV-14).
-- agrifresh_ro     reporting. SELECT on the reporting views only (CV-15).
-- agrifresh_admin  schema owner, and DEFINER of every view, procedure and trigger (M4-M6).
--
-- Why there is no "REVOKE INSERT ON orders": MySQL refuses a table-level revoke over a
-- schema-level grant (error 1147), so the same guarantee is given by never granting it.
-- SHOW GRANTS then shows the exact ceiling instead of a grant plus a hidden exception.
--
-- Why the users are dropped rather than kept: a schema-level grant survives DROP DATABASE, so
-- re-running this file on an existing install would otherwise keep privileges that a later edit
-- removed. Dropping the user clears every grant with no error semantics to fight (REVOKE ALL
-- fails with 1141 when nothing is held).
--
-- shortcut: demo passwords are literals here and in .env.example; a real deployment
-- injects them from the environment.

DROP USER IF EXISTS 'agrifresh_admin'@'localhost';
DROP USER IF EXISTS 'agrifresh_app'@'localhost';
DROP USER IF EXISTS 'agrifresh_ro'@'localhost';
CREATE USER 'agrifresh_admin'@'localhost' IDENTIFIED BY 'agrifresh_admin_2026';
CREATE USER 'agrifresh_app'@'localhost'   IDENTIFIED BY 'agrifresh_app_2026';
CREATE USER 'agrifresh_ro'@'localhost'    IDENTIFIED BY 'agrifresh_ro_2026';

-- Privileged: owns the schema, runs DDL, defines the routines and triggers.
GRANT ALL PRIVILEGES ON `agrifresh`.* TO 'agrifresh_admin'@'localhost';

-- Operational: read everything, call every routine, write the tables a screen touches.
GRANT SELECT ON `agrifresh`.* TO 'agrifresh_app'@'localhost';
GRANT EXECUTE ON `agrifresh`.* TO 'agrifresh_app'@'localhost';
GRANT INSERT ON `agrifresh`.`users` TO 'agrifresh_app'@'localhost';
GRANT INSERT ON `agrifresh`.`farms` TO 'agrifresh_app'@'localhost';
GRANT INSERT ON `agrifresh`.`farm_members` TO 'agrifresh_app'@'localhost';
-- Profile and farm-details screens write these columns only; role, is_active and the farm
-- kill switch stay outside the app's reach (Q41).
GRANT UPDATE (email, password_hash, full_name, phone) ON `agrifresh`.`users` TO 'agrifresh_app'@'localhost';
GRANT UPDATE (name, address, phone) ON `agrifresh`.`farms` TO 'agrifresh_app'@'localhost';
GRANT INSERT, UPDATE ON `agrifresh`.`products` TO 'agrifresh_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON `agrifresh`.`cart` TO 'agrifresh_app'@'localhost';
GRANT INSERT, UPDATE, DELETE ON `agrifresh`.`cart_items` TO 'agrifresh_app'@'localhost';

-- Reporting: the grants are in 11_views.sql, next to the views they name. MySQL refuses a grant
-- that names an object which does not exist, and the views cannot be created before this file
-- (their definer is one of the users above).
