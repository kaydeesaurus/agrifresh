-- AgriFresh - 08_seed.sql
-- Synthetic demo data for M1 (CV-34..CV-39, FR-73/75). Runs after 01_schema.sql on an empty schema.
-- Deterministic: every value is derived from row numbers, never RAND()/UUID(), so repeated runs
-- produce identical row counts and distributions (CV-36). Dates are relative to CURDATE() so the
-- demo stays fresh; slots roll 30 days forward (CV-37).
--
-- Demo accounts (all share one bcryptjs cost-10 hash, plain password: Password123!)
--   admin@agrifresh.test        role admin
--   farmer1@agrifresh.test .. farmer10@agrifresh.test   role farmer (farmer N owns farm N)
--   customer0001@example.test .. customer5000@example.test   role customer
-- Synthetic names/emails/phones only (CV-34). No credentials beyond this documented demo password.
--
-- audit_log stays EMPTY on purpose: the only writer is trg_order_status_audit, added in M5 (Q26).
-- Seeding rows here would fabricate audit evidence.

SET NAMES utf8mb4;
SET SESSION cte_max_recursion_depth = 200000;

-- 0. Number generator (session-scoped; not part of the 14-table schema) ---------
CREATE TEMPORARY TABLE seq (n INT NOT NULL PRIMARY KEY);
INSERT INTO seq (n)
WITH RECURSIVE c (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c WHERE n < 20000)
SELECT n FROM c;

-- 1. Identity: users, farms, farm_members --------------------------------------
INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, created_at) VALUES
  (1, 'admin@agrifresh.test',
   '$2a$10$7vTQayABj9JatV7yEyso6ebxLDnTSYOJoDpJ4qaMX.4uoMKzFSNUi',
   'Platform Admin', '09170000001', 'admin', 1,
   TIMESTAMP(CURDATE() - INTERVAL 400 DAY, '07:00:00'));

-- Farmers: user id 2..11, farmer N is user N+1
INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, created_at)
SELECT n + 1,
       CONCAT('farmer', LPAD(n, 2, '0'), '@agrifresh.test'),
       '$2a$10$7vTQayABj9JatV7yEyso6ebxLDnTSYOJoDpJ4qaMX.4uoMKzFSNUi',
       CONCAT('Farmer ', LPAD(n, 2, '0')),
       CONCAT('0917', LPAD((n * 7919) % 10000000, 7, '0')),
       'farmer', 1,
       TIMESTAMP(CURDATE() - INTERVAL (365 - n) DAY, '07:00:00')
FROM seq WHERE n <= 10;

-- Customers: user id 12..5011
INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active, created_at)
SELECT 11 + n,
       CONCAT('customer', LPAD(n, 4, '0'), '@example.test'),
       '$2a$10$7vTQayABj9JatV7yEyso6ebxLDnTSYOJoDpJ4qaMX.4uoMKzFSNUi',
       CONCAT('Customer ', LPAD(n, 4, '0')),
       CONCAT('0917', LPAD((n * 7919) % 10000000, 7, '0')),
       'customer',
       IF(n % 20 = 0, 0, 1),
       TIMESTAMP(CURDATE() - INTERVAL (200 + (n * 37) % 165) DAY, SEC_TO_TIME(28800 + (n * 613) % 36000))
FROM seq WHERE n <= 5000;

INSERT INTO farms (id, name, address, phone, is_active, created_at) VALUES
  ( 1, 'Abucay Fresh Harvest',      'Brgy. 91 Abucay, Tacloban City, Leyte',      '0533210001', 1, TIMESTAMP(CURDATE() - INTERVAL 399 DAY, '06:00:00')),
  ( 2, 'Palo Valley Growers',       'Brgy. San Jose, Palo, Leyte',                '0533210002', 1, TIMESTAMP(CURDATE() - INTERVAL 398 DAY, '06:00:00')),
  ( 3, 'Tanauan Green Farms',       'Brgy. Solano, Tanauan, Leyte',               '0533210003', 1, TIMESTAMP(CURDATE() - INTERVAL 397 DAY, '06:00:00')),
  ( 4, 'Dagami Highland Produce',   'Brgy. Cabañgan, Dagami, Leyte',              '0533210004', 1, TIMESTAMP(CURDATE() - INTERVAL 396 DAY, '06:00:00')),
  ( 5, 'Carigara Riverside Farms',  'Brgy. Ponong, Carigara, Leyte',              '0533210005', 1, TIMESTAMP(CURDATE() - INTERVAL 395 DAY, '06:00:00')),
  ( 6, 'Ormoc Sunrise Growers',     'Brgy. Alta Vista, Ormoc City, Leyte',        '0533210006', 1, TIMESTAMP(CURDATE() - INTERVAL 394 DAY, '06:00:00')),
  ( 7, 'Baybay Coastal Gardens',    'Brgy. Pomponan, Baybay City, Leyte',         '0533210007', 1, TIMESTAMP(CURDATE() - INTERVAL 393 DAY, '06:00:00')),
  ( 8, 'Burauen Organic Farm',      'Brgy. Libas, Burauen, Leyte',                '0533210008', 1, TIMESTAMP(CURDATE() - INTERVAL 392 DAY, '06:00:00')),
  ( 9, 'Jaro Mountain Harvest',     'Brgy. Hiagsam, Jaro, Leyte',                 '0533210009', 1, TIMESTAMP(CURDATE() - INTERVAL 391 DAY, '06:00:00')),
  (10, 'Pintuyan Island Produce',   'Brgy. Pusod, Pintuyan, Southern Leyte',      '0533210010', 1, TIMESTAMP(CURDATE() - INTERVAL 390 DAY, '06:00:00'));

-- One membership per farmer, plus one extra farm on farmer 1 so the M:N is real (Q1)
INSERT INTO farm_members (farm_id, user_id, joined_at)
SELECT n, n + 1, TIMESTAMP(CURDATE() - INTERVAL (365 - n) DAY, '08:00:00') FROM seq WHERE n <= 10;
INSERT INTO farm_members (farm_id, user_id, joined_at)
VALUES (2, 2, TIMESTAMP(CURDATE() - INTERVAL 300 DAY, '08:00:00'));

-- 2. Catalog -------------------------------------------------------------------
INSERT INTO categories (id, name) VALUES
  (1, 'Leafy Greens'), (2, 'Root Vegetables'), (3, 'Fruits'),
  (4, 'Herbs'), (5, 'Legumes'), (6, 'Squash & Gourds');

CREATE TEMPORARY TABLE catalog40 (
  n INT UNSIGNED NOT NULL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  category_id INT UNSIGNED NOT NULL,
  unit VARCHAR(20) NOT NULL,
  base_price DECIMAL(10,2) NOT NULL
);
INSERT INTO catalog40 (n, name, category_id, unit, base_price) VALUES
  ( 1,'Pechay',1,'bunch',25.00),        ( 2,'Kangkong',1,'bunch',20.00),
  ( 3,'Lettuce',1,'kg',120.00),         ( 4,'Cabbage',1,'kg',80.00),
  ( 5,'Mustard Greens',1,'bunch',30.00),( 6,'Spinach',1,'bunch',45.00),
  ( 7,'Carrot',2,'kg',90.00),           ( 8,'Radish',2,'kg',60.00),
  ( 9,'Sweet Potato',2,'kg',70.00),     (10,'Potato',2,'kg',95.00),
  (11,'Onion',2,'kg',130.00),           (12,'Garlic',2,'kg',150.00),
  (13,'Ginger',2,'kg',120.00),          (14,'Cassava',2,'kg',45.00),
  (15,'Taro',2,'kg',65.00),             (16,'Banana',3,'kg',55.00),
  (17,'Mango',3,'kg',140.00),           (18,'Papaya',3,'kg',60.00),
  (19,'Pineapple',3,'piece',80.00),     (20,'Watermelon',3,'piece',110.00),
  (21,'Calamansi',3,'kg',90.00),        (22,'Pomelo',3,'kg',130.00),
  (23,'Avocado',3,'kg',160.00),         (24,'Basil',4,'bunch',40.00),
  (25,'Mint',4,'bunch',35.00),          (26,'Lemongrass',4,'bunch',30.00),
  (27,'Spring Onion',4,'bunch',25.00),  (28,'Coriander',4,'bunch',35.00),
  (29,'String Beans',5,'kg',70.00),     (30,'Mongo Beans',5,'kg',110.00),
  (31,'Pechay Baguio',1,'kg',75.00),    (32,'Eggplant',6,'kg',65.00),
  (33,'Squash',6,'kg',50.00),           (34,'Bitter Gourd',6,'kg',75.00),
  (35,'Bottle Gourd',6,'kg',55.00),     (36,'Chayote',6,'kg',45.00),
  (37,'Okra',6,'kg',60.00),             (38,'Cucumber',6,'kg',55.00),
  (39,'Bell Pepper',6,'kg',180.00),     (40,'Tomato',6,'kg',70.00);

-- 400 products: farm f owns product ids (f-1)*40+1 .. f*40 (explicit ids keep that block stable)
INSERT INTO products (id, farm_id, category_id, name, description, unit, price, stock_qty,
                      image_url, is_active, created_at)
SELECT (f.n - 1) * 40 + c.n,
       f.n, c.category_id, c.name,
       CONCAT('Fresh ', LOWER(c.name), ' from ', fa.name, '.'),
       c.unit,
       ROUND(c.base_price * (1 + ((f.n * 7 + c.n) % 5) * 0.05), 2),
       (f.n * 13 + c.n * 29) % 201,
       CONCAT('/images/products/', LOWER(REPLACE(c.name, ' ', '-')), '.jpg'),
       IF((f.n * 40 + c.n) % 20 = 0, 0, 1),
       TIMESTAMP(CURDATE() - INTERVAL ((f.n * 40 + c.n) % 300) DAY, '06:00:00')
FROM seq f CROSS JOIN catalog40 c JOIN farms fa ON fa.id = f.n;

-- Single-use slices of the generator, so a query never reopens the same temporary table
CREATE TEMPORARY TABLE t_farms AS SELECT n FROM seq WHERE n <= 10;
CREATE TEMPORARY TABLE t_days  AS SELECT n FROM seq WHERE n <= 211;

-- 3. Scheduling -----------------------------------------------------------------
-- 10 farms x 211 days (180 back .. 30 forward) x 2 windows. Past days exist because every seeded
-- leg needs a slot of its own farm/type on/after its order date (Q22). The forward pickup windows
-- are what a live checkout can choose (CV-37); the forward delivery rows stay for the seeded legs
-- only - since Q39 a new order never books one, delivery goes straight to the address. Expired
-- slots are is_active = 0 so a checkout query that filters on is_active cannot offer last month.
INSERT INTO pickup_slots (id, farm_id, type, slot_date, start_time, end_time, capacity, fee, is_active)
SELECT ((f.n - 1) * 211 + d.n) * 2 + 1,
       f.n, 'delivery', CURDATE() + INTERVAL (d.n - 180) DAY,
       '09:00:00', '12:00:00', 30, IF(d.n % 3 = 0, 40.00, 30.00), IF(d.n >= 180, 1, 0)
FROM t_farms f CROSS JOIN t_days d;

-- Separate statement: a temporary table cannot be referenced twice in one statement,
-- and CROSS JOIN of the same generator via two aliases counts as a reopen.
INSERT INTO pickup_slots (id, farm_id, type, slot_date, start_time, end_time, capacity, fee, is_active)
SELECT ((f.n - 1) * 211 + d.n) * 2 + 2,
       f.n, 'pickup', CURDATE() + INTERVAL (d.n - 180) DAY,
       '14:00:00', '17:00:00', 40, 0.00, IF(d.n >= 180, 1, 0)
FROM t_farms f CROSS JOIN t_days d;

-- 4. Orders ----------------------------------------------------------------------
CREATE TEMPORARY TABLE tmp_orders (
  id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  fulfillment VARCHAR(10) NOT NULL,
  created_at DATETIME NOT NULL,
  delivery_address VARCHAR(255) NULL
);
-- created_at is clamped to NOW(): an order placed "today" must not carry a time later than
-- the seed run, or it predates its own history and outlives its updated_at.
INSERT INTO tmp_orders (id, customer_id, fulfillment, created_at, delivery_address)
SELECT n,
       12 + ((n * 7919) % 5000),
       IF(n % 3 = 0, 'pickup', 'delivery'),
       LEAST(TIMESTAMP(CURDATE() - INTERVAL ((n * 97) % 179) DAY,
                       SEC_TO_TIME(21600 + (n * 331) % 64800)), NOW()),
       IF(n % 3 = 0, NULL,
          CONCAT('Brgy. ', LPAD(((n * 13) % 100) + 1, 2, '0'), ', ',
                 ELT(1 + (n % 5), 'Tacloban City', 'Palo', 'Tanauan', 'Dagami', 'Carigara'),
                 ', Leyte'))
FROM seq WHERE n <= 20000;

INSERT INTO orders (id, customer_id, fulfillment, delivery_address, created_at)
SELECT id, customer_id, fulfillment, delivery_address, created_at FROM tmp_orders;

-- 5. Legs: one per order, a second leg on even orders (~50%) -> 30,000 legs ----------
CREATE TEMPORARY TABLE tmp_leg_rows (
  leg_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  farm_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL,
  fulfillment VARCHAR(10) NOT NULL
);
INSERT INTO tmp_leg_rows (leg_id, order_id, farm_id, created_at, fulfillment)
SELECT o.id, o.id, ((o.id * 7) % 10) + 1, o.created_at, o.fulfillment FROM tmp_orders o;

-- Second leg per even order, always a different farm (UNIQUE (order_id, farm_id), Q2)
INSERT INTO tmp_leg_rows (leg_id, order_id, farm_id, created_at, fulfillment)
SELECT 20000 + (o.id / 2), o.id, ((((o.id * 7) % 10) + 1) % 10) + 1, o.created_at, o.fulfillment
FROM tmp_orders o WHERE o.id % 2 = 0;

-- The live legs (age < 4, statuses below) are booked 2-4 days out, spread so no single
-- window takes the whole set; older ones collected the day after ordering. So no slot opens
-- before its order, no live leg misses its window, and no delivered leg (+2 days) collects
-- after it.
CREATE TEMPORARY TABLE tmp_legs AS
SELECT b.leg_id AS id, b.order_id, b.farm_id, b.created_at,
       ((b.farm_id - 1) * 211
        + 180 - DATEDIFF(CURDATE(), DATE(b.created_at))
        + IF(DATEDIFF(CURDATE(), DATE(b.created_at)) < 4,
             DATEDIFF(CURDATE(), DATE(b.created_at)) + 2 + (b.leg_id % 3), 1)) * 2
        + IF(b.fulfillment = 'delivery', 1, 2) AS slot_id,
       CASE
         WHEN DATEDIFF(CURDATE(), DATE(b.created_at)) < 4
           THEN ELT(1 + (b.leg_id % 4), 'pending', 'confirmed', 'preparing', 'ready')
         WHEN b.leg_id % 97 = 0 THEN 'rejected'
         WHEN b.leg_id % 89 = 0 THEN 'cancelled'
         ELSE 'delivered'
       END AS status
FROM tmp_leg_rows b;

ALTER TABLE tmp_legs ADD PRIMARY KEY (id);

-- Fee is the slot's fee snapshotted onto the leg (Q5, BR-16), set in the insert: a later
-- UPDATE would fire ON UPDATE CURRENT_TIMESTAMP and overwrite the seeded updated_at.
INSERT INTO seller_orders (id, order_id, farm_id, status, slot_id, fee, created_at, updated_at)
SELECT l.id, l.order_id, l.farm_id, l.status, l.slot_id, ps.fee, l.created_at, l.created_at
FROM tmp_legs l JOIN pickup_slots ps ON ps.id = l.slot_id;

-- 6. Order items: 2 per leg = 60,000, always from the leg's own farm (BR-08) -------
-- Offsets stay in 1..39 so the 40th product of each farm is never ordered: the M6
-- "products never ordered" subquery needs real rows too.
-- shortcut: seeded orders do not decrement products.stock_qty, so seeded stock is a restocked
-- snapshot, unrelated to what this history sold. The BR-11 invariant holds for orders the app
-- writes (checkout:check, tx:check). Upgrade only if seed stock must be read as "stock now".
INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale)
SELECT l.id, p.id, 1 + (l.id % 5), p.price
FROM tmp_legs l
JOIN products p ON p.id = (l.farm_id - 1) * 40 + ((l.id * 17) % 39) + 1;

INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale)
SELECT l.id, p.id, 1 + ((l.id + 2) % 5), p.price
FROM tmp_legs l
JOIN products p ON p.id = (l.farm_id - 1) * 40 + ((((l.id * 17) % 39) + 1) % 39) + 1;

-- 7. Payments: exactly one per leg, paid only on delivery (Q33) --------------------
INSERT INTO payments (seller_order_id, method, status, paid_at)
SELECT id, 'cod', IF(status = 'delivered', 'paid', 'unpaid'),
       IF(status = 'delivered', created_at + INTERVAL 48 HOUR, NULL)
FROM tmp_legs;

-- 8. Status history: starts at the first transition (Q31), true chains only --------
-- One INSERT per step: a temporary table cannot be referenced twice in one statement.
INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by, changed_at)
SELECT l.id, 'pending', 'confirmed', l.farm_id + 1, LEAST(l.created_at + INTERVAL 12 HOUR, NOW())
FROM tmp_legs l
WHERE l.status IN ('confirmed', 'preparing', 'ready', 'delivered')
   OR (l.status = 'rejected' AND l.id % 2 = 1);

INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by, changed_at)
SELECT l.id, 'confirmed', 'preparing', l.farm_id + 1, LEAST(l.created_at + INTERVAL 24 HOUR, NOW())
FROM tmp_legs l WHERE l.status IN ('preparing', 'ready', 'delivered');

INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by, changed_at)
SELECT l.id, 'preparing', 'ready', l.farm_id + 1, LEAST(l.created_at + INTERVAL 36 HOUR, NOW())
FROM tmp_legs l WHERE l.status IN ('ready', 'delivered');

INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by, changed_at)
SELECT l.id, 'ready', 'delivered', l.farm_id + 1, LEAST(l.created_at + INTERVAL 48 HOUR, NOW())
FROM tmp_legs l WHERE l.status = 'delivered';

INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by, changed_at)
SELECT l.id, 'pending', 'rejected', l.farm_id + 1, LEAST(l.created_at + INTERVAL 18 HOUR, NOW())
FROM tmp_legs l WHERE l.status = 'rejected' AND l.id % 2 = 0;

INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by, changed_at)
SELECT l.id, 'confirmed', 'rejected', l.farm_id + 1, LEAST(l.created_at + INTERVAL 18 HOUR, NOW())
FROM tmp_legs l WHERE l.status = 'rejected' AND l.id % 2 = 1;

INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by, changed_at)
SELECT l.id, 'pending', 'cancelled', o.customer_id, LEAST(l.created_at + INTERVAL 12 HOUR, NOW())
FROM tmp_legs l JOIN orders o ON o.id = l.order_id
WHERE l.status = 'cancelled';

-- "Last changed" is whatever the history says. Explicit assignment overrides ON UPDATE
-- CURRENT_TIMESTAMP, which would otherwise write the seed's clock instead.
UPDATE seller_orders so
  JOIN (SELECT seller_order_id, MAX(changed_at) AS mx
        FROM order_status_history GROUP BY seller_order_id) h
    ON h.seller_order_id = so.id
SET so.updated_at = h.mx;

-- 9. A few live carts for the demo customers --------------------------------------
INSERT INTO cart (id, customer_id, created_at, updated_at) VALUES
  (1, 12, NOW() - INTERVAL 3 HOUR, NOW() - INTERVAL 2 HOUR),
  (2, 13, NOW() - INTERVAL 5 HOUR, NOW() - INTERVAL 1 HOUR),
  (3, 14, NOW() - INTERVAL 1 DAY,  NOW() - INTERVAL 6 HOUR);

INSERT INTO cart_items (cart_id, product_id, qty, added_at) VALUES
  (1,  1, 2, NOW() - INTERVAL 3 HOUR),
  (1,  3, 1, NOW() - INTERVAL 2 HOUR),
  (1, 45, 1, NOW() - INTERVAL 2 HOUR),
  (2, 16, 3, NOW() - INTERVAL 4 HOUR),
  (2, 57, 2, NOW() - INTERVAL 3 HOUR),
  (3, 29, 1, NOW() - INTERVAL 1 DAY),
  (3, 70, 2, NOW() - INTERVAL 20 HOUR),
  (3, 82, 1, NOW() - INTERVAL 10 HOUR);
