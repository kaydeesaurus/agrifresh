-- AgriFresh - 09_routines.sql
-- The transactional core (Q20, FR-27, ARCHITECTURE.md §7.1). Runs after 07_grants.sql because the
-- definer has to exist: the app calls this procedure as agrifresh_app and it executes with the
-- schema owner's rights, which is how the app holds EXECUTE but no write grant on the tables.
--
-- One CALL = one order. Everything it needs comes from the database: the cart, its quantities and
-- its prices are read here, so nothing is trusted from the request beyond the customer id, the
-- fulfillment choice, an address and the per-farm slot ids.
--
-- Numbered 09 rather than 04: the definer is created in 07, and a routine cannot name a user that
-- does not exist yet. scripts/db-setup.mjs runs 01..09 in filename order.

DROP PROCEDURE IF EXISTS sp_place_order;

CREATE DEFINER='agrifresh_admin'@'localhost' PROCEDURE sp_place_order(
  IN  p_customer_id BIGINT UNSIGNED,
  IN  p_fulfillment ENUM('delivery','pickup'),
  IN  p_address     VARCHAR(255),
  IN  p_slots       JSON,
  IN  p_actor_id    BIGINT UNSIGNED,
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

  START TRANSACTION;

  -- The only row that serialises two checkouts by the same customer.
  -- shortcut: cart_items is not locked along with the cart row, so a second tab that edits a line
  -- inside this transaction can disagree with what is written (the guarded UPDATE below then
  -- refuses with INSUFFICIENT_STOCK). Upgrade when M4 records the contested cases.
  SELECT id INTO v_cart_id FROM cart WHERE customer_id = p_customer_id FOR UPDATE;
  IF v_cart_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'EMPTY_CART';
  END IF;

  SELECT COUNT(*) INTO v_lines FROM cart_items WHERE cart_id = v_cart_id;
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

  SELECT COUNT(*) INTO v_entries
  FROM JSON_TABLE(p_slots, '$[*]' COLUMNS (
    farm_id BIGINT PATH '$.farmId',
    slot_id BIGINT PATH '$.slotId'
  )) AS j;

  -- One entry per farm, no more and no fewer (API-SPEC O1).
  IF v_entries <> v_legs THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'SLOT_INVALID';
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
    SET v_leg_id = LAST_INSERT_ID();

    -- The price snapshot (Q18): later edits to products.price never touch a placed order.
    INSERT INTO order_items (seller_order_id, product_id, qty, unit_price_at_sale)
    SELECT v_leg_id, ci.product_id, ci.qty, p.price
    FROM cart_items ci JOIN products p ON p.id = ci.product_id
    WHERE ci.cart_id = v_cart_id AND p.farm_id = v_farm_id;

    -- Guarded decrement: the stock test is part of the write, so two checkouts of the last unit
    -- cannot both pass it. Anything skipped here means the line was short.
    SET v_n = (SELECT COUNT(*) FROM order_items WHERE seller_order_id = v_leg_id);
    UPDATE products p JOIN cart_items ci ON ci.product_id = p.id
    SET p.stock_qty = p.stock_qty - ci.qty
    WHERE ci.cart_id = v_cart_id AND p.farm_id = v_farm_id AND p.stock_qty >= ci.qty;
    IF ROW_COUNT() <> v_n THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INSUFFICIENT_STOCK';
    END IF;

    -- COD, unpaid: the payment row exists from placement, its state follows the leg (Q24, Q33).
    INSERT INTO payments (seller_order_id) VALUES (v_leg_id);
  END LOOP;
  CLOSE farm_cursor;

  -- Only the lines that were ordered leave the cart. Clearing the whole cart would also delete a
  -- line added from another tab while this transaction was running (cart_items is not covered by
  -- the cart row lock), losing it silently.
  DELETE ci FROM cart_items ci
  JOIN order_items oi ON oi.product_id = ci.product_id
  JOIN seller_orders so ON so.id = oi.seller_order_id
  WHERE ci.cart_id = v_cart_id AND so.order_id = v_order_id;

  COMMIT;

  SET p_order_id = v_order_id;
END;
