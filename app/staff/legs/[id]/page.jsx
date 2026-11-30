import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import LegAction from "../../../leg-action";
import StatusChip from "../../../status-chip";
import { currentUser } from "@/lib/auth";
import { getLeg, NEXT_ACTIONS } from "@/lib/legs";
import { iso, slotWindow, when } from "@/lib/datetime";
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
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/staff/legs">← Legs</Link>
        <span aria-hidden="true">·</span>
        {user.role === "admin" ? (
          <Link href={`/orders/${leg.orderId}`}>Order #{leg.orderId}</Link>
        ) : (
          // Farmers have no order-level screen (O3 is customer/admin), so it is text, not a link.
          <span>Order #{leg.orderId}</span>
        )}
      </nav>

      <div className="page-head">
        <h1 className="row">
          Leg #{leg.id} <StatusChip status={leg.status} />
        </h1>
        <p className="page-lede">{leg.farm.name}</p>
      </div>

      <dl className="dl mb-16">
        <dt>Customer</dt>
        <dd>
          {leg.customer.name} · {leg.customer.phone}
        </dd>
        <dt>Fulfilment</dt>
        <dd>
          {leg.fulfillment === "delivery" ? (
            "Delivery to the customer's address"
          ) : (
            <>
              Pickup ·{" "}
              <time dateTime={iso(`${leg.slot.date} ${leg.slot.start}`)}>
                {slotWindow(leg.slot.date, leg.slot.start, leg.slot.end)}
              </time>
            </>
          )}
        </dd>
        {leg.fulfillment === "delivery" && (
          <>
            <dt>Address</dt>
            <dd>{leg.address}</dd>
          </>
        )}
        <dt>Payment</dt>
        <dd>
          COD ·{" "}
          {leg.payment.status === "paid"
            ? `Paid ${when(leg.payment.paidAt, { dateOnly: true })}`
            : "Unpaid"}
        </dd>
      </dl>

      <div className="table-wrap">
        <table className="table" aria-label="Leg items">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="num">
                Qty
              </th>
              <th scope="col" className="num">
                Price when ordered
              </th>
              <th scope="col" className="num">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {leg.items.map((item) => (
              <tr key={item.productId}>
                <td data-label="Item">{item.name}</td>
                <td className="num" data-label="Qty">
                  {item.qty}
                </td>
                <td className="num" data-label="Price when ordered">
                  {money(toCents(item.unitPriceAtSale))}
                </td>
                <td className="num" data-label="Total">
                  {money(toCents(item.lineTotal))}
                </td>
              </tr>
            ))}
            <tr>
              <td colSpan={3} className="num">
                {leg.slot ? "Pickup fee" : "Delivery fee"}
              </td>
              <td className="num">
                {money(toCents(leg.fee))}
              </td>
            </tr>
            <tr>
              <td colSpan={3} className="num">
                <strong>Leg total</strong>
              </td>
              <td className="num">
                <strong>{money(toCents(leg.total))}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <ol className="timeline mt-12">
        <li>
          <time dateTime={iso(leg.createdAt)}>{when(leg.createdAt)}</time> Placed
        </li>
        {leg.history.map((h) => (
          <li key={`${h.changedAt}-${h.to}`}>
            <time dateTime={iso(h.changedAt)}>{when(h.changedAt)}</time>{" "}
            <span className="status-word">{h.to}</span> by{" "}
            {h.changedBy ?? "Direct SQL / outside the app"}
          </li>
        ))}
      </ol>

      <div className="row mt-12">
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
