-- AgriFresh - 01_schema.sql
-- Physical schema. Normative source: docs/ERD.md (Q1-Q33). 14 tables, no views,
-- no procedures, no triggers, no grants - those live in 07..11 (docs/CONVENTIONS.md).
-- Target: MySQL 8.0.16+ (CHECK constraints are enforced from 8.0.16, CN-15).
-- Money: DECIMAL(10,2), PHP (Q12). No stored totals (Q18).
-- DATETIME is server-local (CV-23). Ids: BIGINT UNSIGNED, categories.id INT UNSIGNED.

SET NAMES utf8mb4;

-- 2.1 users ---------------------------------------------------------------
CREATE TABLE users (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email         VARCHAR(255)    NOT NULL,
  password_hash VARCHAR(60)     NOT NULL,
  full_name     VARCHAR(120)    NOT NULL,
  phone         VARCHAR(20)     NOT NULL,
  role          ENUM('customer','farmer','admin') NOT NULL DEFAULT 'customer',
  is_active     TINYINT(1)      NOT NULL DEFAULT 1,
  created_at    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.2 farms ---------------------------------------------------------------
CREATE TABLE farms (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name       VARCHAR(120)    NOT NULL,
  address    VARCHAR(255)    NOT NULL,
  phone      VARCHAR(20)     NOT NULL,
  is_active  TINYINT(1)      NOT NULL DEFAULT 1,
  created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.3 farm_members --------------------------------------------------------
CREATE TABLE farm_members (
  farm_id   BIGINT UNSIGNED NOT NULL,
  user_id   BIGINT UNSIGNED NOT NULL,
  joined_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (farm_id, user_id),
  KEY idx_members_user (user_id),
  CONSTRAINT fk_members_farm FOREIGN KEY (farm_id) REFERENCES farms (id) ON DELETE RESTRICT,
  CONSTRAINT fk_members_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.4 categories ----------------------------------------------------------
CREATE TABLE categories (
  id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(60)  NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.5 products ------------------------------------------------------------
CREATE TABLE products (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farm_id     BIGINT UNSIGNED NOT NULL,
  category_id INT UNSIGNED    NULL,
  name        VARCHAR(150)    NOT NULL,
  description TEXT            NULL,
  unit        VARCHAR(20)     NOT NULL,
  price       DECIMAL(10,2)   NOT NULL,
  stock_qty   INT             NOT NULL DEFAULT 0,
  image_url   VARCHAR(255)    NULL,
  is_active   TINYINT(1)      NOT NULL DEFAULT 1,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_products_active_farm (is_active, farm_id),
  KEY idx_products_category (category_id),
  CONSTRAINT fk_products_farm FOREIGN KEY (farm_id) REFERENCES farms (id) ON DELETE RESTRICT,
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  CONSTRAINT ck_products_price CHECK (price >= 0),
  CONSTRAINT ck_products_stock CHECK (stock_qty >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.6 pickup_slots --------------------------------------------------------
CREATE TABLE pickup_slots (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  farm_id    BIGINT UNSIGNED NOT NULL,
  type       ENUM('delivery','pickup') NOT NULL,
  slot_date  DATE            NOT NULL,
  start_time TIME            NOT NULL,
  end_time   TIME            NOT NULL,
  capacity   INT             NOT NULL,
  fee        DECIMAL(10,2)   NOT NULL DEFAULT 0.00,
  is_active  TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_slots_window (farm_id, slot_date, start_time, type),
  KEY idx_slots_farm_active_date (farm_id, is_active, slot_date),
  CONSTRAINT fk_slots_farm FOREIGN KEY (farm_id) REFERENCES farms (id) ON DELETE RESTRICT,
  CONSTRAINT ck_slots_time CHECK (end_time > start_time),
  CONSTRAINT ck_slots_capacity CHECK (capacity > 0),
  CONSTRAINT ck_slots_fee CHECK (fee >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.7 cart ----------------------------------------------------------------
CREATE TABLE cart (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id BIGINT UNSIGNED NOT NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cart_customer (customer_id),
  CONSTRAINT fk_cart_customer FOREIGN KEY (customer_id) REFERENCES users (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.8 cart_items ----------------------------------------------------------
CREATE TABLE cart_items (
  cart_id    BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  qty        INT             NOT NULL,
  added_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (cart_id, product_id),
  CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES cart (id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT,
  CONSTRAINT ck_cart_items_qty CHECK (qty > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.9 orders --------------------------------------------------------------
CREATE TABLE orders (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id      BIGINT UNSIGNED NOT NULL,
  fulfillment      ENUM('delivery','pickup') NOT NULL,
  delivery_address VARCHAR(255)    NULL,
  created_at       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_orders_customer_date (customer_id, created_at),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES users (id) ON DELETE RESTRICT,
  CONSTRAINT ck_orders_delivery_address CHECK (fulfillment = 'pickup' OR delivery_address IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.10 seller_orders (the leg, Q2) ---------------------------------------
CREATE TABLE seller_orders (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id   BIGINT UNSIGNED NOT NULL,
  farm_id    BIGINT UNSIGNED NOT NULL,
  status     ENUM('pending','confirmed','preparing','ready','delivered','rejected','cancelled')
             NOT NULL DEFAULT 'pending',
  -- NULL on a delivery leg: delivery goes straight to the address and books no window (Q39).
  -- Pickup legs still carry their window and its snapshotted fee.
  slot_id    BIGINT UNSIGNED NULL,
  fee        DECIMAL(10,2)   NOT NULL,
  created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_legs_order_farm (order_id, farm_id),
  KEY idx_legs_farm_status_date (farm_id, status, created_at),
  CONSTRAINT fk_legs_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_legs_farm FOREIGN KEY (farm_id) REFERENCES farms (id) ON DELETE RESTRICT,
  CONSTRAINT fk_legs_slot FOREIGN KEY (slot_id) REFERENCES pickup_slots (id) ON DELETE RESTRICT,
  CONSTRAINT ck_legs_fee CHECK (fee >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.11 order_items --------------------------------------------------------
CREATE TABLE order_items (
  seller_order_id    BIGINT UNSIGNED NOT NULL,
  product_id         BIGINT UNSIGNED NOT NULL,
  qty                INT             NOT NULL,
  unit_price_at_sale DECIMAL(10,2)   NOT NULL,
  line_total         DECIMAL(14,2)   GENERATED ALWAYS AS (qty * unit_price_at_sale) VIRTUAL,
  PRIMARY KEY (seller_order_id, product_id),
  KEY idx_items_product (product_id),
  CONSTRAINT fk_items_leg FOREIGN KEY (seller_order_id) REFERENCES seller_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT,
  CONSTRAINT ck_items_qty CHECK (qty > 0),
  CONSTRAINT ck_items_price CHECK (unit_price_at_sale >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.12 payments -----------------------------------------------------------
CREATE TABLE payments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  seller_order_id BIGINT UNSIGNED NOT NULL,
  method          ENUM('cod') NOT NULL DEFAULT 'cod',
  status          ENUM('unpaid','paid') NOT NULL DEFAULT 'unpaid',
  paid_at         DATETIME    NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_leg (seller_order_id),
  CONSTRAINT fk_payments_leg FOREIGN KEY (seller_order_id) REFERENCES seller_orders (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.13 order_status_history ----------------------------------------------
CREATE TABLE order_status_history (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  seller_order_id BIGINT UNSIGNED NOT NULL,
  from_status     ENUM('pending','confirmed','preparing','ready','delivered','rejected','cancelled') NOT NULL,
  to_status       ENUM('pending','confirmed','preparing','ready','delivered','rejected','cancelled') NOT NULL,
  changed_by      BIGINT UNSIGNED NULL,
  changed_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_history_leg_date (seller_order_id, changed_at),
  CONSTRAINT fk_history_leg FOREIGN KEY (seller_order_id) REFERENCES seller_orders (id) ON DELETE RESTRICT,
  CONSTRAINT fk_history_actor FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2.14 audit_log ----------------------------------------------------------
CREATE TABLE audit_log (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_id   BIGINT UNSIGNED NULL,
  action     VARCHAR(30)     NOT NULL,
  table_name VARCHAR(64)     NOT NULL,
  record_id  BIGINT UNSIGNED NOT NULL,
  detail     JSON            NULL,
  created_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_audit_created (created_at),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
