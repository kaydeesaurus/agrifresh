import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "../../site-chrome";
import LegAction from "../../leg-action";
import StatusChip from "../../status-chip";
import { currentUser } from "@/lib/auth";
import { getOrder } from "@/lib/legs";
import { iso, slotWindow, when } from "@/lib/datetime";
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
    <div className="app-page">
      <SiteHeader user={user} current="orders" />
      <main id="main" className="wrap page-main">
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link href="/orders">← Your orders</Link>
          <span aria-hidden="true">·</span>
          <Link href="/">Catalog</Link>
        </nav>

        <div className="page-head">
          <h1>{order.reference}</h1>
          <p className="page-lede">
            Placed {when(order.createdAt, { dateOnly: true })} · {order.legs.length} leg
            {order.legs.length === 1 ? "" : "s"} · {money(toCents(order.total))}
          </p>
          {order.fulfillment === "delivery" && (
            <p className="muted small">Delivering to: {order.address}</p>
          )}
        </div>

        <div className="stack">
          {order.legs.map((leg) => (
            <section className="panel" key={leg.id} aria-labelledby={`leg-${leg.id}`}>
              <div className="panel-head">
                <h2 className="panel-title" id={`leg-${leg.id}`}>
                  {leg.farm.name}
                </h2>
                <StatusChip status={leg.status} />
              </div>

              <p className="muted small">
                {leg.items.reduce((n, item) => n + item.qty, 0)} item
                {leg.items.reduce((n, item) => n + item.qty, 0) === 1 ? "" : "s"} ·{" "}
                {leg.slot ? (
                  <>
                    Pickup ·{" "}
                    <time dateTime={iso(`${leg.slot.date} ${leg.slot.start}`)}>
                      {slotWindow(leg.slot.date, leg.slot.start, leg.slot.end)}
                    </time>
                  </>
                ) : (
                  "Delivery to your address"
                )}{" "}
                · Fee {money(toCents(leg.fee))}
              </p>

              <ul className="lines">
                {leg.items.map((item) => (
                  <li className="line" key={item.productId}>
                    <p className="line-name">
                      {item.name} × {item.qty}
                    </p>
                    <p className="line-total num">{money(toCents(item.lineTotal))}</p>
                  </li>
                ))}
              </ul>
              <p className="muted small">Prices are the price when ordered.</p>

              <div className="panel-foot">
                <span>
                  Payment:{" "}
                  {leg.payment.status === "paid"
                    ? `Paid ${when(leg.payment.paidAt, { dateOnly: true })}`
                    : "Unpaid — cash on delivery"}
                </span>
                <strong className="num">Leg total {money(toCents(leg.total))}</strong>
              </div>

              <ol className="timeline">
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

              {user.role !== "customer" ? null : leg.status === "pending" ? (
                <LegAction legId={leg.id} to="cancelled" label="Cancel this leg" danger />
              ) : (
                <p className="muted small">Only a pending leg can be cancelled.</p>
              )}
            </section>
          ))}
        </div>
      </main>
      <SiteFooter user={user} />
    </div>
  );
}
