import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "../site-chrome";
import StatusChip from "../status-chip";
import { currentUser } from "@/lib/auth";
import { listOrders } from "@/lib/legs";
import { when } from "@/lib/datetime";
import { money, toCents } from "@/lib/money";

// S6. The customer's own orders, newest first. The roll-up is a list of legs, never a stored
// order status (FR-63); each leg keeps its own farm, status and total.
export default async function OrdersPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "farmer") redirect("/staff/legs");
  const orders = await listOrders(user);

  return (
    <div className="app-page">
      <SiteHeader user={user} current="orders" />
      <main id="main" className="wrap page-main">
        <div className="page-head">
          <h1>Your orders</h1>
          <p className="page-lede">This page doesn&apos;t update by itself. Reload to see new statuses.</p>
        </div>

        {orders.length === 0 ? (
          <div className="empty">
            <h2>No orders yet</h2>
            <p>Start one from the catalog and it will appear here.</p>
            <Link className="btn btn-primary" href="/">
              Browse the catalog
            </Link>
          </div>
        ) : (
          <ul className="orders-list">
            {orders.map((order) => (
              <li className="panel" key={order.id}>
                <div className="order-head">
                  <div>
                    <Link className="order-ref" href={`/orders/${order.id}`}>
                      {order.reference}
                    </Link>
                    <span className="order-meta">
                      {when(order.createdAt)} · {order.fulfillment}
                    </span>
                  </div>
                  <strong className="num">{money(toCents(order.total))}</strong>
                </div>
                <ul className="leg-chips">
                  {order.legs.map((leg) => (
                    <li key={leg.id}>
                      <span>{leg.farm.name}</span>
                      <StatusChip status={leg.status} />
                      <span className="num">{money(toCents(leg.total))}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </main>
      <SiteFooter user={user} />
    </div>
  );
}
