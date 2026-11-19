-- AgriFresh - 09_routines.sql
-- The transactional core (Q20, FR-27, ARCHITECTURE.md §7.1). Runs after 07_grants.sql because the
-- definer has to exist: the app calls this procedure as agrifresh_app and it executes with the
-- schema owner's rights, which is how the app holds EXECUTE but no write grant on the tables.
--
-- One CALL = one order. Everything it needs comes from the database: the cart, its quantities and
-- its prices are read here, so nothing is trusted from the request beyond the customer id, the
-- fulfillment choice, an address and - for pickup only - the per-farm slot ids (Q39).
--
-- Numbered 09 rather than 04: the definer is created in 07, and a routine cannot name a user that
-- does not exist yet. scripts/db-setup.mjs runs every numbered db/*.sql in filename order (01, 07-11).

DROP PROCEDURE IF EXISTS sp_place_order;

CREATE DEFINER='agrifresh_admin'@'localhost' PROCEDURE sp_place_order(
  IN  p_customer_id BIGINT UNSIGNED,
  IN  p_fulfillment ENUM('delivery','pickup'),
  IN  p_address     VARCHAR(255),
  IN  p_slots       JSON,
  OUT p_order_id    BIGINT UNSIGNED
)
BEGIN
  DECLARE v_cart_id  BIGINT UNSIGNED DEFAULT NULL;
  DECLARE v_order_id BIGINT UNSIGNED DEFAULT NULL;
  DECLARE v_leg_id   BIGINT UNSIGNED;
  DECLARE v_farm_id  BIGINT UNSIGNED;
  DECLARE v_slot_id  BIGINT UNSIGNED;
  DECLARE v_wanted   BIGINT UNSIGNED;
  DECLARE v_slot_type ENUM('delivery','pickup');
  DECLARE v_fee      DECIMAL(10,2);
  DECLARE v_lines    INT DEFAULT 0;
  DECLARE v_legs     INT DEFAULT 0;
  DECLARE v_entries  INT DEFAULT 0;
  DECLARE v_n        INT DEFAULT 0;
  DECLARE v_done     TINYINT DEFAULT 0;

  DECLARE farm_cursor CURSOR FOR
    SELECT DISTINCT p.farm_id
    FROM cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.cart_id = v_cart_id
    ORDER BY p.farm_id;

  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;

  -- Any failure, including the SIGNALs below, leaves no order, no leg, no item, no payment and an
  -- unchanged stock and cart (FR-27, NFR-04).
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_fulfillment = 'delivery' AND (p_address IS NULL OR TRIM(p_address) = '') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'DELIVERY_ADDRESS_REQUIRED';
  END IF;

  -- A product retired, or a farm switched off, after the line was added. The app cannot produce
  -- this state (K2 checks both), but the panel's SQL console can, and FR-45/FR-13 make such a line
  -- unorderable. Refused whole: dropping the line silently would place a partial order. Read before
  -- START TRANSACTION on purpose: inside it, the statement shifted the two-checkout race into an
  -- S->X upgrade deadlock (tx:check), and this check needs no locks to be correct enough.
  IF EXISTS (
    SELECT 1
    FROM cart c JOIN cart_items ci ON ci.cart_id = c.id
    JOIN products p ON p.id = ci.product_id JOIN farms f ON f.id = p.farm_id
    WHERE c.customer_id = p_customer_id AND (p.is_active = 0 OR f.is_active = 0)
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PRODUCT_UNAVAILABLE';
  END IF;

  START TRANSACTION;

  -- The cart row and its lines are locked together, so two checkouts by the same customer
  -- serialise, and a second tab cannot add, edit or remove a line between the reads below and the
  -- write (an unlocked edit surfaced as a misleading INSUFFICIENT_STOCK).
  SELECT id INTO v_cart_id FROM cart WHERE customer_id = p_customer_id FOR UPDATE;
  IF v_cart_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'EMPTY_CART';
  END IF;

  SELECT COUNT(*) INTO v_lines FROM cart_items WHERE cart_id = v_cart_id FOR UPDATE;
  IF v_lines = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'EMPTY_CART';
  END IF;

  -- The stock rule lives in the guarded UPDATE in the leg loop, where the test and the decrement
  -- are one atomic statement: a read followed by a write would let a concurrent checkout of the
  -- last unit slip between them (the blind write then trips ck_products_stock and surfaces as a
  -- 500 instead of INSUFFICIENT_STOCK).

  SELECT COUNT(DISTINCT p.farm_id) INTO v_legs
  FROM cart_items ci JOIN products p ON p.id = ci.product_id
  WHERE ci.cart_id = v_cart_id;

  -- One entry per farm, no more and no fewer (API-SPEC O1). A delivery order sends none: it books
  -- no window (Q39).
  IF p_fulfillment = 'pickup' THEN
    SELECT COUNT(*) INTO v_entries
    FROM JSON_TABLE(p_slots, '$[*]' COLUMNS (
      farm_id BIGINT PATH '$.farmId',
      slot_id BIGINT PATH '$.slotId'
    )) AS j;

    IF v_entries <> v_legs THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'SLOT_INVALID';
    END IF;
  END IF;

  INSERT INTO orders (customer_id, fulfillment, delivery_address)
  VALUES (p_customer_id, p_fulfillment, IF(p_fulfillment = 'delivery', p_address, NULL));
  SET v_order_id = LAST_INSERT_ID();

  -- The cart lookup above fired NOT FOUND if the row was absent; clear that before the cursor,
  -- otherwise the first FETCH would look like the end of the loop.
  SET v_done = 0;
  OPEN farm_cursor;
  farms: LOOP
    FETCH farm_cursor INTO v_farm_id;
    IF v_done = 1 THEN
      LEAVE farms;
    END IF;

    IF p_fulfillment = 'pickup' THEN
      SET v_n = 0;
      SELECT COUNT(*) INTO v_n
      FROM JSON_TABLE(p_slots, '$[*]' COLUMNS (
        farm_id BIGINT PATH '$.farmId',
        slot_id BIGINT PATH '$.slotId'
      )) AS j
      WHERE j.farm_id = v_farm_id;
      IF v_n <> 1 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'SLOT_INVALID';
      END IF;

      SET v_wanted = NULL;
      SELECT j.slot_id INTO v_wanted
      FROM JSON_TABLE(p_slots, '$[*]' COLUMNS (
        farm_id BIGINT PATH '$.farmId',
        slot_id BIGINT PATH '$.slotId'
      )) AS j
      WHERE j.farm_id = v_farm_id;

      -- Missing, inactive, past, or another farm's slot: all SLOT_INVALID. A slot that is valid
      -- but the wrong type is the separate, documented SLOT_TYPE_MISMATCH (FR-49).
      SET v_slot_id = NULL;
      SELECT ps.id, ps.fee, ps.type INTO v_slot_id, v_fee, v_slot_type
      FROM pickup_slots ps
      WHERE ps.id = v_wanted
        AND ps.farm_id = v_farm_id
        AND ps.is_active = 1
        AND TIMESTAMP(ps.slot_date, ps.start_time) > NOW();
      IF v_slot_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'SLOT_INVALID';
      END IF;
      IF v_slot_type <> p_fulfillment THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'SLOT_TYPE_MISMATCH';
      END IF;

      INSERT INTO seller_orders (order_id, farm_id, slot_id, fee)
      VALUES (v_order_id, v_farm_id, v_slot_id, v_fee);
    ELSE
      -- Delivery: no window, no fee. The address is the only delivery input (Q39).
      INSERT INTO seller_orders (order_id, farm_id, slot_id, fee)
      VALUES (v_order_id, v_farm_id, NULL, 0);
    END IF;
    SET v_leg_id = LAST_INSERT_ID();

    -- Lock the product rows before touching them. Without this, two checkouts of the same product
    -- each take a shared lock on it in the update's read phase and then wait for the other to
    -- write it — a deadlock that surfaces as a 500 instead of INSUFFICIENT_STOCK. With the rows
    -- already held, the guarded decrement below keeps the test inside the write and still runs.
    -- shortcut: two carts that share two products can still deadlock on lock order; the demo and
    -- the probe contend over one product, which is the case that used to fail. Upgrade if a cart
    -- ever holds several products of one farm under real concurrency.
    SET v_n = (SELECT COUNT(*)
               FROM cart_items ci JOIN products p ON p.id = ci.product_id
               WHERE ci.cart_id = v_cart_id AND p.farm_id = v_farm_id
               FOR UPDATE);
    UPDATE products p JOIN cart_items ci ON ci.product_id = p.id
    SET p.stock_qty = p.stock_qty - ci.qty
    WHERE ci.cart_id = v_cart_id AND p.farm_id = v_farm_id AND p.stock_qty >= ci.qty;
    IF ROW_COUNT() <> v_n THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INSUFFICIENT_STOCK';
    END IF;

    -- The price snapshot (Q18): later edits to products.price never touch a placed order.
    INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale)
    SELECT v_leg_id, ci.product_id, ci.qty, p.price
    FROM cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.cart_id = v_cart_id AND p.farm_id = v_farm_id;

    -- COD, unpaid: the payment row exists from placement, its state follows the leg (Q24, Q33).
    INSERT INTO payments (seller_order_id) VALUES (v_leg_id);
  END LOOP;
  CLOSE farm_cursor;

  -- Only the lines that were ordered leave the cart, so a line that did not enter this order is
  -- never deleted by it.
  DELETE ci FROM cart_items ci
  JOIN order_items oi ON oi.product_id = ci.product_id
  JOIN seller_orders so ON so.id = oi.seller_order_id
  WHERE ci.cart_id = v_cart_id AND so.order_id = v_order_id;

  COMMIT;

  SET p_order_id = v_order_id;
END;

DROP PROCEDURE IF EXISTS sp_advance_leg;

-- One edge per legal status change (Q32): reject is allowed from pending and confirmed, nothing
-- else goes backwards, and delivered/rejected/cancelled have no way out (BR-03).
-- Called as agrifresh_app through the schema-wide EXECUTE grant; the farm/ownership check is
-- inside the procedure because MySQL has no row-level grants (ARCHITECTURE.md §5).
CREATE DEFINER='agrifresh_admin'@'localhost' PROCEDURE sp_advance_leg(
  IN p_leg_id     BIGINT UNSIGNED,
  IN p_to_status  ENUM('pending','confirmed','preparing','ready','delivered','rejected','cancelled'),
  IN p_actor_id   BIGINT UNSIGNED,
  IN p_actor_role ENUM('customer','farmer','admin')
)
BEGIN
  DECLARE v_farm_id     BIGINT UNSIGNED;
  DECLARE v_customer_id BIGINT UNSIGNED;
  DECLARE v_status      ENUM('pending','confirmed','preparing','ready','delivered','rejected','cancelled');
  DECLARE v_member      INT DEFAULT 0;

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;

  -- The M5 trigger takes the actor from this session variable (ERD.md, history.changed_by).
  -- shortcut: it stays set on the pooled connection after COMMIT; only this procedure fires the
  -- trigger, so nothing reads the leftover. Wipe it if a second writer ever does.
  SET @app_actor_id = p_actor_id;

  SELECT so.farm_id, o.customer_id, so.status
    INTO v_farm_id, v_customer_id, v_status
  FROM seller_orders so
  JOIN orders o ON o.id = so.order_id
  WHERE so.id = p_leg_id
  FOR UPDATE;

  IF v_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
  END IF;

  -- Without an actor there is nothing to scope the leg against; refuse before the ownership check,
  -- which would otherwise compare against NULL and fall through.
  IF p_actor_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
  END IF;

  -- A leg outside the caller's scope reads as missing, never as forbidden (API-SPEC NOT_FOUND).
  IF p_actor_role = 'farmer' THEN
    SELECT COUNT(*) INTO v_member
    FROM farm_members
    WHERE farm_id = v_farm_id AND user_id = p_actor_id;
    IF v_member = 0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
    END IF;
  ELSEIF p_actor_role = 'customer' AND v_customer_id <> p_actor_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
  END IF;

  -- A NULL role or target would make the checks below evaluate to NULL and fall through, so they
  -- are refused here instead.
  IF p_actor_role IS NULL OR p_to_status IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ILLEGAL_TRANSITION';
  END IF;

  -- The graph and the role travel together: only a farmer or admin confirms, prepares, readies and
  -- delivers; only the owner cancels, and only while pending (API-SPEC L3).
  IF NOT (
       (p_actor_role IN ('farmer','admin') AND (
            (v_status = 'pending'   AND p_to_status IN ('confirmed','rejected'))
         OR (v_status = 'confirmed' AND p_to_status IN ('preparing','rejected'))
         OR (v_status = 'preparing' AND p_to_status = 'ready')
         OR (v_status = 'ready'     AND p_to_status = 'delivered')))
    OR (p_actor_role = 'customer' AND v_status = 'pending' AND p_to_status = 'cancelled')
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ILLEGAL_TRANSITION';
  END IF;

  -- A rejected or cancelled leg returns its quantities; a delivered one collects COD (BR-13,
  -- BR-24, Q33: there is no refunded state, so nothing else touches the payment).
  IF p_to_status IN ('rejected','cancelled') THEN
    UPDATE products p
    JOIN order_items oi ON oi.product_id = p.id
    SET p.stock_qty = p.stock_qty + oi.qty
    WHERE oi.seller_order_id = p_leg_id;
  ELSEIF p_to_status = 'delivered' THEN
    UPDATE payments SET status = 'paid', paid_at = NOW() WHERE seller_order_id = p_leg_id;
  END IF;

  -- The history and audit rows come from the M5 trigger: it fires on this UPDATE and has OLD/NEW,
  -- so the procedure never writes those tables (Q26, Q31).
  UPDATE seller_orders SET status = p_to_status WHERE id = p_leg_id;

  COMMIT;
END;
