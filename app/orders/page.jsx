import Link from "next/link";
import { redirect } from "next/navigation";
import SignOut from "../sign-out";
import StatusChip from "../status-chip";
import { currentUser } from "@/lib/auth";
import { listOrders } from "@/lib/legs";
import { money, toCents } from "@/lib/money";

// S6. The customer's own orders, newest first. The roll-up is a list of legs, never a stored
// order status (FR-63); each leg keeps its own farm, status and total.
export default async function OrdersPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "farmer") redirect("/staff/legs");
  const orders = await listOrders(user);

  return (
    <main>
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          alignItems: "baseline",
          justifyContent: "space-between",
          borderBottom: "1px solid #d8e0d5",
          paddingBottom: 8,
        }}
      >
        <nav style={{ display: "flex", gap: 12 }}>
          <Link href="/">Catalog</Link>
        </nav>
        <span>
          {user.full_name} ({user.role}) · <SignOut />
        </span>
      </header>

      <h1>Your orders</h1>
      {orders.length === 0 ? (
        <p>
          No orders yet. <Link href="/">Start one from the catalog.</Link>
        </p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12 }}>
          {orders.map((order) => (
            <li
              key={order.id}
              style={{ border: "1px solid #d8e0d5", borderRadius: 8, padding: 12, display: "grid", gap: 8 }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between" }}>
                <Link href={`/orders/${order.id}`}>
                  <strong>{order.reference}</strong>
                </Link>
                <span>
                  {String(order.createdAt).slice(0, 16)} · {order.fulfillment}
                </span>
                <strong>{money(toCents(order.total))}</strong>
              </div>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexWrap: "wrap", gap: 12 }}>
                {order.legs.map((leg) => (
                  <li key={leg.id} style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                    {leg.farm.name} <StatusChip status={leg.status} /> {money(toCents(leg.total))}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
