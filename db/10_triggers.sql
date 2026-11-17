-- AgriFresh - 10_triggers.sql
-- The two M5 triggers (Q26, FR-37). Runs after 07 (the definer must exist) and after 08's seed, so
-- the seed's writes never pass through them: setup proves nothing about either trigger, and the
-- guards are checked by scripts/leg-check.mjs instead.
--
-- They run with the definer's rights: the app principal holds SELECT only on order_status_history
-- and audit_log (Q25), so the rows appear without the app writing them - which is the M5 evidence.

DROP TRIGGER IF EXISTS trg_items_farm_match;
DROP TRIGGER IF EXISTS trg_order_status_audit;

-- An item's product must belong to the leg's farm. sp_place_order already groups by farm, so this
-- only fires on a hand-written insert; the SIGNAL is the contract, not an HTTP error.
CREATE DEFINER='agrifresh_admin'@'localhost' TRIGGER trg_items_farm_match
BEFORE INSERT ON order_items
FOR EACH ROW
BEGIN
  IF (SELECT COUNT(*) FROM products p JOIN seller_orders so ON so.id = NEW.seller_order_id
      WHERE p.id = NEW.product_id AND p.farm_id = so.farm_id) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ITEM_FARM_MISMATCH';
  END IF;
END;

-- One history row and one audit row per real status change. The guard matters: the seed rewrites
-- every leg's updated_at (08_seed.sql), which is an UPDATE that must not look like a transition.
-- The actor comes from @app_actor_id, set by sp_advance_leg; a raw SQL change leaves it NULL,
-- which the interface shows as "Direct SQL / outside the app" (FR-72). MySQL triggers have no
-- WHEN clause, so the test is the first statement of the body.
CREATE DEFINER='agrifresh_admin'@'localhost' TRIGGER trg_order_status_audit
AFTER UPDATE ON seller_orders
FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status THEN
    INSERT INTO order_status_history (seller_order_id, from_status, to_status, changed_by)
    VALUES (NEW.id, OLD.status, NEW.status, @app_actor_id);

    INSERT INTO audit_log (actor_id, action, table_name, record_id, detail)
    VALUES (
      @app_actor_id,
      'LEG_STATUS_CHANGED',
      'seller_orders',
      NEW.id,
      JSON_OBJECT(
        'from', OLD.status,
        'to', NEW.status,
        'actor_role', (SELECT role FROM users WHERE id = @app_actor_id)
      )
    );
  END IF;
END;
