-- AgriFresh - 11_views.sql
-- M6: the five reporting views, the two functions, and the reporting principal's grants.
-- Runs after 07, because a view or function cannot name a definer that does not exist yet
-- (ARCHITECTURE §5), and after the seed, so every read starts on the demo data.
--
-- Every view is DEFINER='agrifresh_admin'@'localhost': agrifresh_ro reads a roll-up without
-- holding SELECT on the base tables, which is what makes the reporting principal view-only
-- instead of a promise in a document (Q25, CV-15).

DROP VIEW IF EXISTS v_order_summary;
DROP VIEW IF EXISTS v_sales_by_day;
DROP VIEW IF EXISTS v_product_popularity;
DROP VIEW IF EXISTS v_product_stock_alert;
DROP VIEW IF EXISTS v_leg_summary;
DROP FUNCTION IF EXISTS fn_leg_total;
DROP FUNCTION IF EXISTS fn_farm_revenue;

-- One row per leg: the leg total is always items + fee (Q18), the same expression fn_leg_total
-- returns. Reports read this instead of joining order_items themselves.
CREATE DEFINER='agrifresh_admin'@'localhost' VIEW v_leg_summary AS
SELECT so.id          AS leg_id,
       so.order_id,
       so.farm_id,
       f.name         AS farm_name,
       o.customer_id,
       u.full_name    AS customer_name,
       so.status,
       so.created_at,
       so.fee,
       CAST(COALESCE(SUM(oi.line_total), 0) AS DECIMAL(14,2))       AS items_total,
       CAST(COALESCE(SUM(oi.line_total), 0) + so.fee AS DECIMAL(14,2)) AS total
FROM seller_orders so
JOIN orders o ON o.id = so.order_id
JOIN users u ON u.id = o.customer_id
JOIN farms f ON f.id = so.farm_id
LEFT JOIN order_items oi ON oi.seller_order_id = so.id
GROUP BY so.id, so.order_id, so.farm_id, f.name, o.customer_id, u.full_name,
         so.status, so.created_at, so.fee;

-- One row per order with its legs rolled up (FR-63). A mixed order reports 'mixed' rather than
-- inventing a single stored status.
CREATE DEFINER='agrifresh_admin'@'localhost' VIEW v_order_summary AS
SELECT o.id           AS order_id,
       o.customer_id,
       u.full_name    AS customer_name,
       o.fulfillment,
       o.created_at,
       COUNT(ls.leg_id) AS leg_count,
       CAST(SUM(ls.total) AS DECIMAL(14,2)) AS total,
       CASE WHEN COUNT(DISTINCT ls.status) = 1 THEN MIN(ls.status) ELSE 'mixed' END AS status
FROM orders o
JOIN users u ON u.id = o.customer_id
JOIN v_leg_summary ls ON ls.order_id = o.id
GROUP BY o.id, o.customer_id, u.full_name, o.fulfillment, o.created_at;

-- Active products a farm is about to run out of. 10 is the demo's low-stock line; the schema has
-- no per-product threshold (Q19 keeps the catalog simple). Move it to products.min_stock if a farm
-- ever needs its own.
CREATE DEFINER='agrifresh_admin'@'localhost' VIEW v_product_stock_alert AS
SELECT p.id       AS product_id,
       p.farm_id,
       f.name     AS farm_name,
       p.name     AS product_name,
       p.unit,
       p.stock_qty
FROM products p
JOIN farms f ON f.id = p.farm_id
WHERE p.is_active = 1 AND p.stock_qty < 10;

-- Revenue by day and farm on the reporting basis: legs not rejected or cancelled, dated on the
-- leg's created_at (Q23, BR-27). Built on v_leg_summary so the total has one definition.
CREATE DEFINER='agrifresh_admin'@'localhost' VIEW v_sales_by_day AS
SELECT DATE(ls.created_at) AS sale_date,
       ls.farm_id,
       ls.farm_name,
       COUNT(*) AS legs,
       CAST(SUM(ls.total) AS DECIMAL(14,2)) AS revenue
FROM v_leg_summary ls
WHERE ls.status NOT IN ('rejected', 'cancelled')
GROUP BY DATE(ls.created_at), ls.farm_id, ls.farm_name;

-- Quantity sold per product per day per farm (FR-66, BR-26). The day is part of the grouping so a
-- report can ask for a range; the reporting principal cannot reach order_items itself (Q25).
CREATE DEFINER='agrifresh_admin'@'localhost' VIEW v_product_popularity AS
SELECT DATE(ls.created_at) AS sale_date,
       oi.product_id,
       p.name     AS product_name,
       p.farm_id,
       f.name     AS farm_name,
       SUM(oi.qty) AS qty_sold,
       CAST(SUM(oi.line_total) AS DECIMAL(14,2)) AS revenue
FROM order_items oi
JOIN v_leg_summary ls ON ls.leg_id = oi.seller_order_id
JOIN products p ON p.id = oi.product_id
JOIN farms f ON f.id = p.farm_id
WHERE ls.status NOT IN ('rejected', 'cancelled')
GROUP BY DATE(ls.created_at), oi.product_id, p.name, p.farm_id, f.name;

-- The leg total as a function, so one expression is callable from the app and from a report.
-- READS SQL DATA is also what lets a non-SUPER principal create it under binary logging.
CREATE DEFINER='agrifresh_admin'@'localhost' FUNCTION fn_leg_total(p_leg_id BIGINT UNSIGNED)
RETURNS DECIMAL(14,2)
READS SQL DATA
RETURN (
  SELECT CAST(COALESCE(SUM(oi.line_total), 0) + so.fee AS DECIMAL(14,2))
  FROM seller_orders so
  LEFT JOIN order_items oi ON oi.seller_order_id = so.id
  WHERE so.id = p_leg_id
  GROUP BY so.id, so.fee
);

-- Revenue for one farm in a date range, on the same basis as v_sales_by_day (FR-65, FR-68).
-- Reads the base tables and filters by farm_id first, so it stays cheap when called per farm.
CREATE DEFINER='agrifresh_admin'@'localhost' FUNCTION fn_farm_revenue(
  p_farm_id BIGINT UNSIGNED, p_from DATE, p_to DATE
)
RETURNS DECIMAL(14,2)
READS SQL DATA
RETURN (
  SELECT CAST(COALESCE(SUM(t.total), 0) AS DECIMAL(14,2))
  FROM (
    SELECT COALESCE(SUM(oi.line_total), 0) + so.fee AS total
    FROM seller_orders so
    LEFT JOIN order_items oi ON oi.seller_order_id = so.id
    WHERE so.farm_id = p_farm_id
      AND so.status NOT IN ('rejected', 'cancelled')
      AND so.created_at >= p_from
      AND so.created_at < DATE_ADD(p_to, INTERVAL 1 DAY)
    GROUP BY so.id, so.fee
  ) t
);

-- The reporting principal: the five views and the two functions, nothing else (Q25). These grants
-- cannot live in 07 because MySQL refuses a grant that names an object which does not exist yet.
GRANT SELECT ON `agrifresh`.`v_leg_summary`           TO 'agrifresh_ro'@'localhost';
GRANT SELECT ON `agrifresh`.`v_order_summary`          TO 'agrifresh_ro'@'localhost';
GRANT SELECT ON `agrifresh`.`v_product_stock_alert`    TO 'agrifresh_ro'@'localhost';
GRANT SELECT ON `agrifresh`.`v_sales_by_day`           TO 'agrifresh_ro'@'localhost';
GRANT SELECT ON `agrifresh`.`v_product_popularity`     TO 'agrifresh_ro'@'localhost';
GRANT EXECUTE ON FUNCTION `agrifresh`.`fn_leg_total`    TO 'agrifresh_ro'@'localhost';
GRANT EXECUTE ON FUNCTION `agrifresh`.`fn_farm_revenue` TO 'agrifresh_ro'@'localhost';
