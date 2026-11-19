import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import LegAction from "../../../leg-action";
import StatusChip from "../../../status-chip";
import { currentUser } from "@/lib/auth";
import { getLeg, NEXT_ACTIONS } from "@/lib/legs";
import { money, toCents } from "@/lib/money";

// S9. Staff leg detail: who, what, when and how much, then the one step the graph allows next.
// A leg outside the caller's farms is 404, not 403 (FR-33); getLeg decides that.
export default async function StaffLegPage({ params }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  const id = Number((await params).id);
  const leg = Number.isInteger(id) && id > 0 ? await getLeg(id, user) : null;
  if (!leg) notFound();

  return (
    <main>
      <nav style={{ display: "flex", gap: 12, marginBottom: 8 }}>
        <Link href="/staff/legs">← Legs</Link>
        {user.role === "admin" ? (
          <Link href={`/orders/${leg.orderId}`}>Order #{leg.orderId}</Link>
        ) : (
          // Farmers have no order-level screen (O3 is customer/admin), so it is text, not a link.
          <span>Order #{leg.orderId}</span>
        )}
      </nav>

      <h1 style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        Leg #{leg.id} <StatusChip status={leg.status} />
      </h1>

      <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "4px 12px", margin: "0 0 16px" }}>
        <dt>Farm</dt>
        <dd style={{ margin: 0 }}>{leg.farm.name}</dd>
        <dt>Customer</dt>
        <dd style={{ margin: 0 }}>
          {leg.customer.name} · {leg.customer.phone}
        </dd>
        <dt>Fulfilment</dt>
        <dd style={{ margin: 0 }}>
          {leg.fulfillment === "delivery"
            ? "Delivery to the customer's address"
            : `Pickup · ${leg.slot.date} ${leg.slot.start.slice(0, 5)}–${leg.slot.end.slice(0, 5)}`}
        </dd>
        {leg.fulfillment === "delivery" && (
          <>
            <dt>Address</dt>
            <dd style={{ margin: 0 }}>{leg.address}</dd>
          </>
        )}
        <dt>Payment</dt>
        <dd style={{ margin: 0 }}>
          COD · {leg.payment.status === "paid" ? `Paid ${String(leg.payment.paidAt).slice(0, 10)}` : "Unpaid"}
        </dd>
      </dl>

      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.95em" }}>
        <thead>
          <tr>
            <th align="left">Item</th>
            <th align="right">Qty</th>
            <th align="right">Price when ordered</th>
            <th align="right">Total</th>
          </tr>
        </thead>
        <tbody>
          {leg.items.map((item) => (
            <tr key={item.productId} style={{ borderTop: "1px solid #e3e9e0" }}>
              <td>{item.name}</td>
              <td align="right">{item.qty}</td>
              <td align="right">{money(toCents(item.unitPriceAtSale))}</td>
              <td align="right">{money(toCents(item.lineTotal))}</td>
            </tr>
          ))}
          <tr style={{ borderTop: "1px solid #e3e9e0" }}>
            <td colSpan={3} align="right">
              {leg.slot ? "Pickup fee" : "Delivery fee"}
            </td>
            <td align="right">{money(toCents(leg.fee))}</td>
          </tr>
          <tr style={{ borderTop: "1px solid #e3e9e0" }}>
            <td colSpan={3} align="right">
              <strong>Leg total</strong>
            </td>
            <td align="right">
              <strong>{money(toCents(leg.total))}</strong>
            </td>
          </tr>
        </tbody>
      </table>

      <p style={{ fontSize: "0.9em", color: "#4a5f45", marginTop: 12 }}>
        {String(leg.createdAt).slice(0, 16)} Placed
        {leg.history.length === 0 && " (no status changes yet)"}
        {leg.history.map((h) => (
          <span key={`${h.changedAt}-${h.to}`}>
            {" → "}
            {String(h.changedAt).slice(0, 16)} <span style={{ textTransform: "capitalize" }}>{h.to}</span> by{" "}
            {h.changedBy ?? "Direct SQL / outside the app"}
          </span>
        ))}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {(NEXT_ACTIONS[leg.status] ?? []).map((action) => (
          <LegAction
            key={`${leg.status}-${action.to}`}
            legId={leg.id}
            to={action.to}
            danger={action.danger}
            label={
              action.to === "delivered"
                ? `Mark delivered — collect ${money(toCents(leg.total))} (cash on delivery)`
                : action.label
            }
          />
        ))}
      </div>
    </main>
  );
}
