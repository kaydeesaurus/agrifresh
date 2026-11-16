// Shared by the probes: everything one throwaway customer owns, deleted bottom-up because the
// order rows have FK children.
export async function purgeCustomer(root, customerId) {
  const [orders] = await root.query("SELECT id FROM orders WHERE customer_id = ?", [customerId]);
  for (const { id: orderId } of orders) {
    await root.query(
      "DELETE p FROM payments p JOIN seller_orders so ON so.id = p.seller_order_id WHERE so.order_id = ?",
      [orderId],
    );
    // The M5 trigger fills this table and its FK to seller_orders is ON DELETE RESTRICT.
    await root.query(
      "DELETE h FROM order_status_history h JOIN seller_orders so ON so.id = h.seller_order_id WHERE so.order_id = ?",
      [orderId],
    );
    await root.query(
      "DELETE oi FROM order_items oi JOIN seller_orders so ON so.id = oi.seller_order_id WHERE so.order_id = ?",
      [orderId],
    );
    await root.query("DELETE FROM seller_orders WHERE order_id = ?", [orderId]);
    await root.query("DELETE FROM orders WHERE id = ?", [orderId]);
  }
  await root.query(
    "DELETE ci FROM cart_items ci JOIN cart c ON c.id = ci.cart_id WHERE c.customer_id = ?",
    [customerId],
  );
  await root.query("DELETE FROM cart WHERE customer_id = ?", [customerId]);
  await root.query("DELETE FROM users WHERE id = ?", [customerId]);
  // shortcut: audit_log rows are left alone — it has no FK, so they cannot block the deletes,
  // and how to target them depends on the M5 trigger. Revisit when the trigger lands.
}
