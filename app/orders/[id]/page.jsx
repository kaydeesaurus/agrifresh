import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import LegAction from "../../leg-action";
import StatusChip from "../../status-chip";
import { currentUser } from "@/lib/auth";
import { getOrder } from "@/lib/legs";
import { money, toCents } from "@/lib/money";

// S7. One card per leg: as-ordered prices, its own fee (and its pickup window when it has one), its
// own timeline. Cancel is only offered while the leg is pending (BR-20); every other leg explains
// why it cannot be.
export default async function OrderPage({ params }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const id = Number((await params).id);
  const order = Number.isInteger(id) && id > 0 ? await getOrder(id, user) : null;
  if (!order) notFound();

  return (
    <main>
      <nav style={{ display: "flex", gap: 12, marginBottom: 8 }}>
        <Link href="/orders">← Your orders</Link>
        <Link href="/">Catalog</Link>
      </nav>

      <h1>{order.reference}</h1>
      <p style={{ marginTop: 0 }}>
        Placed {String(order.createdAt).slice(0, 16)} · {order.fulfillment} · {money(toCents(order.total))}
      </p>
      {order.fulfillment === "delivery" && <p>Delivering to: {order.address}</p>}

      <div style={{ display: "grid", gap: 12 }}>
        {order.legs.map((leg) => (
          <section
            key={leg.id}
            style={{ border: "1px solid #d8e0d5", borderRadius: 8, padding: 12, display: "grid", gap: 8 }}
          >
            <h2
              style={{
                margin: 0,
                fontSize: "1.05rem",
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              {leg.farm.name} <StatusChip status={leg.status} />
            </h2>

            <p style={{ margin: 0 }}>
              {leg.items.reduce((n, item) => n + item.qty, 0)} item(s) ·{" "}
              {leg.slot
                ? `Pickup · ${leg.slot.date} ${leg.slot.start.slice(0, 5)}–${leg.slot.end.slice(0, 5)}`
                : "Delivery to your address"}{" "}
              · Fee {money(toCents(leg.fee))}
            </p>

            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 2 }}>
              {leg.items.map((item) => (
                <li key={item.productId} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>
                    {item.name} × {item.qty} <small>(price when ordered)</small>
                  </span>
                  <span>{money(toCents(item.lineTotal))}</span>
                </li>
              ))}
            </ul>

            <p style={{ margin: 0, display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between" }}>
              <span>
                Payment:{" "}
                {leg.payment.status === "paid"
                  ? `Paid ${String(leg.payment.paidAt).slice(0, 10)}`
                  : "Unpaid — cash on delivery"}
              </span>
              <strong>Leg total {money(toCents(leg.total))}</strong>
            </p>

            <p style={{ margin: 0, fontSize: "0.9em", color: "#4a5f45" }}>
              {String(leg.createdAt).slice(0, 16)} Placed
              {leg.history.map((h) => (
                <span key={`${h.changedAt}-${h.to}`}>
                  {" → "}
                  {String(h.changedAt).slice(0, 16)} <span style={{ textTransform: "capitalize" }}>{h.to}</span> by{" "}
                  {h.changedBy ?? "Direct SQL / outside the app"}
                </span>
              ))}
            </p>

            {user.role !== "customer" ? null : leg.status === "pending" ? (
              <LegAction legId={leg.id} to="cancelled" label="Cancel this leg" danger />
            ) : (
              <p style={{ margin: 0, fontSize: "0.9em", color: "#6b6b6b" }}>
                Only a pending leg can be cancelled.
              </p>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}
