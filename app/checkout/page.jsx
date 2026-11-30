"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../site-chrome";
import StatusChip from "../status-chip";
import { slotWindow, when } from "@/lib/datetime";
import { money, toCents } from "@/lib/money";

// S5. The per-farm split is the leg model made visible: two farms means two fees, two statuses and,
// for pickup, two windows. No payment control — COD is static (FR-58). No fulfilment is
// preselected (D-2), and the button stays disabled until the request is complete.
export default function CheckoutPage() {
  const [cart, setCart] = useState(null);
  const [fulfillment, setFulfillment] = useState("");
  const [address, setAddress] = useState("");
  const [slots, setSlots] = useState({});
  const [picked, setPicked] = useState({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState(null);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/cart").catch(() => null);
      if (!res) {
        setError("Could not reach the server. Reload the page.");
        return;
      }
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(body?.error?.message ?? "Could not load your cart.");
        return;
      }
      setCart(body);
    })();
  }, []);

  const farms = useMemo(() => {
    const seen = new Map();
    for (const item of cart?.items ?? []) if (!seen.has(item.farm.id)) seen.set(item.farm.id, item.farm);
    return [...seen.values()];
  }, [cart]);

  // Pickup is the only fulfilment with a window to choose (Q39). Delivery goes to the address,
  // so the delivery branch asks the server for nothing.
  useEffect(() => {
    if (fulfillment !== "pickup" || farms.length === 0) return;
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        farms.map(async (farm) => {
          const res = await fetch(`/api/slots?farmId=${farm.id}&type=pickup`).catch(() => null);
          const rows = res ? await res.json().catch(() => []) : [];
          return [farm.id, Array.isArray(rows) ? rows : []];
        }),
      );
      if (cancelled) return;
      setSlots(Object.fromEntries(entries));
      setPicked(Object.fromEntries(entries.map(([id, rows]) => [id, rows[0] ? String(rows[0].id) : ""])));
    })();
    return () => {
      cancelled = true;
    };
  }, [fulfillment, farms]);

  const slotOf = (farmId) => (slots[farmId] ?? []).find((s) => String(s.id) === picked[farmId]);
  const feesCents = fulfillment === "pickup" ? farms.reduce((sum, f) => sum + toCents(slotOf(f.id)?.fee ?? 0), 0) : 0;
  const totalCents = toCents(cart?.total ?? 0) + feesCents;
  const ready =
    fulfillment === "delivery"
      ? farms.length > 0 && address.trim() !== ""
      : fulfillment === "pickup" && farms.length > 0 && farms.every((f) => picked[f.id]);

  async function place(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fulfillment,
        deliveryAddress: fulfillment === "delivery" ? address : undefined,
        slots:
          fulfillment === "pickup"
            ? farms.map((f) => ({ farmId: f.id, slotId: Number(picked[f.id]) }))
            : [],
      }),
    }).catch(() => null);
    if (!res) {
      setBusy(false);
      setError("Could not reach the server. Try again.");
      return;
    }
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    const body = await res.json().catch(() => null);
    setBusy(false);
    if (!res.ok) {
      setError(body?.error?.message ?? "Could not place the order.");
      return;
    }
    setOrder(body.order);
  }

  if (order) {
    return (
      <div className="app-page">
        <SiteHeader signedIn current="orders" />
        <main id="main" className="wrap page-main">
          <div className="page-head">
            <p className="eyebrow">Order placed</p>
            <h1>{order.reference}</h1>
            <p className="page-lede">
              Placed {when(order.createdAt, { dateOnly: true })} · {order.legs.length} leg
              {order.legs.length === 1 ? "" : "s"} · {money(toCents(order.total))}
            </p>
          </div>

          <p className="notice" role="status">
            Order placed. Nothing is sent by email or SMS — keep the reference for updates.
          </p>

          <div className="stack">
            {order.legs.map((leg) => (
              <section className="panel" key={leg.id}>
                <div className="panel-head">
                  <h2 className="panel-title">{leg.farm.name}</h2>
                  <StatusChip status={leg.status} />
                </div>
                <div className="panel-foot">
                  <span className="muted">Fee {money(toCents(leg.fee))}</span>
                  <strong className="num">Leg total {money(toCents(leg.total))}</strong>
                </div>
              </section>
            ))}

            <p className="row">
              <Link className="btn btn-primary" href="/orders">
                View your orders
              </Link>
              <Link className="btn btn-secondary" href="/">
                Back to the catalog
              </Link>
            </p>
          </div>
        </main>
        <SiteFooter signedIn />
      </div>
    );
  }

  const shell = (children) => (
    <div className="app-page">
      <SiteHeader signedIn current="cart" />
      <main id="main" className="wrap page-main">
        <div className="page-head">
          <h1>Checkout</h1>
        </div>
        {children}
      </main>
      <SiteFooter signedIn />
    </div>
  );

  // A 403 (a farmer or admin opening checkout) or a 500 also leaves cart null, so the message
  // replaces the spinner instead of waiting forever.
  if (!cart) {
    return shell(
      error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : (
        <p className="muted">Loading checkout…</p>
      ),
    );
  }
  if (cart.items.length === 0) {
    return shell(
      <div className="empty">
        <h2>Your cart is empty</h2>
        <p>Browse the catalog and add produce before checking out.</p>
        <Link className="btn btn-primary" href="/">
          Browse the catalog
        </Link>
      </div>,
    );
  }

  return (
    <div className="app-page">
      <SiteHeader signedIn cartCount={cart.items.length} current="cart" />
      <main id="main" className="wrap page-main">
        <div className="page-head">
          <h1>Checkout</h1>
          <p className="page-lede">
            Choose how you receive the order, then place it. Cash is paid on delivery or pickup.
          </p>
        </div>

        {error && (
          <p className="alert" role="alert">
            {error}
          </p>
        )}

        <div className="checkout-layout">
          <form id="checkout-form" className="checkout-form" onSubmit={place}>
            <fieldset className="fieldset" disabled={busy}>
              <legend>How do you want to receive your order?</legend>
              <div className="radio-cards">
                <label className="radio-card">
                  <input
                    type="radio"
                    name="fulfillment"
                    value="delivery"
                    checked={fulfillment === "delivery"}
                    onChange={() => {
                      setFulfillment("delivery");
                      setPicked({});
                    }}
                  />
                  <span>
                    <strong>Delivery</strong>
                    <span className="radio-hint">Each farm delivers its part to your address.</span>
                  </span>
                </label>
                <label className="radio-card">
                  <input
                    type="radio"
                    name="fulfillment"
                    value="pickup"
                    checked={fulfillment === "pickup"}
                    onChange={() => {
                      setFulfillment("pickup");
                      setPicked({});
                    }}
                  />
                  <span>
                    <strong>Farm pickup</strong>
                    <span className="radio-hint">Collect from each farm in its own window.</span>
                  </span>
                </label>
              </div>
              <p className="field-hint">Changing this clears your chosen pickup windows.</p>
            </fieldset>

            {fulfillment === "delivery" && (
              <label className="field">
                <span className="field-label">Delivery address *</span>
                <input
                  className="input"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  maxLength={255}
                  required
                  aria-required="true"
                  autoComplete="street-address"
                />
              </label>
            )}

            {fulfillment !== "" && farms.length > 1 && (
              <p className="notice">
                This order comes from {farms.length} farms.{" "}
                {fulfillment === "pickup"
                  ? "Each farm has its own window, fee and status."
                  : "Each farm delivers its own part; all of it goes to the address above."}
              </p>
            )}

            {fulfillment !== "" &&
              farms.map((farm) => {
                const lines = cart.items.filter((item) => item.farm.id === farm.id);
                const row = slotOf(farm.id);
                return (
                  <section className="panel" key={farm.id} aria-labelledby={`leg-${farm.id}`}>
                    <h2 className="panel-title" id={`leg-${farm.id}`}>
                      {farm.name}
                    </h2>
                    <ul className="lines">
                      {lines.map((item) => (
                        <li className="line" key={item.productId}>
                          <p className="line-name">
                            {item.name} · {item.qty} {item.unit}
                          </p>
                          <p className="line-total num">{money(toCents(item.lineTotal))}</p>
                        </li>
                      ))}
                    </ul>

                    {fulfillment === "delivery" ? (
                      <p className="muted small">Delivered by this farm to your address. No delivery fee.</p>
                    ) : (slots[farm.id] ?? []).length === 0 ? (
                      <p className="alert" role="alert">
                        {farm.name} has no pickup windows in the next 30 days.
                      </p>
                    ) : (
                      <label className="field">
                        <span className="field-label">Collection schedule</span>
                        <select
                          className="input"
                          value={picked[farm.id] ?? ""}
                          onChange={(event) =>
                            setPicked((prev) => ({ ...prev, [farm.id]: event.target.value }))
                          }
                          required
                          aria-required="true"
                        >
                          {(slots[farm.id] ?? []).map((slot) => (
                            <option key={slot.id} value={slot.id}>
                              {slotWindow(slot.slotDate, slot.startTime, slot.endTime)} ·{" "}
                              {money(toCents(slot.fee))}
                            </option>
                          ))}
                        </select>
                        <span className="field-hint">Times are the farm&apos;s local time.</span>
                      </label>
                    )}

                    {fulfillment === "pickup" && (
                      <div className="panel-foot">
                        <span className="muted">Pickup fee</span>
                        <strong className="num">{row ? money(toCents(row.fee)) : "—"}</strong>
                      </div>
                    )}
                  </section>
                );
              })}
          </form>

          <aside className="summary" aria-labelledby="checkout-summary">
            <h2 id="checkout-summary">
              Your order <span className="muted small">· {farms.length} farm{farms.length === 1 ? "" : "s"}</span>
            </h2>

            {farms.map((farm) => (
              <div className="summary-group" key={farm.id}>
                <h3>{farm.name}</h3>
                <ul className="lines">
                  {cart.items
                    .filter((item) => item.farm.id === farm.id)
                    .map((item) => (
                      <li className="line" key={item.productId}>
                        <p className="line-name">
                          {item.name} · {item.qty} {item.unit}
                        </p>
                        <p className="line-total num">{money(toCents(item.lineTotal))}</p>
                      </li>
                    ))}
                </ul>
                {fulfillment === "pickup" && (
                  <p className="summary-line muted small">
                    <span>Pickup fee</span>
                    <span className="num">{slotOf(farm.id) ? money(toCents(slotOf(farm.id).fee)) : "—"}</span>
                  </p>
                )}
              </div>
            ))}

            <p className="summary-line">
              <span>Items</span>
              <span className="num">{money(toCents(cart.total))}</span>
            </p>
            <p className="summary-line">
              <span>Fees</span>
              <span className="num">{money(feesCents)}</span>
            </p>
            <p className="summary-line summary-total">
              <span>Total</span>
              <span className="num" aria-label={`Total ${money(totalCents)}`}>
                {money(totalCents)}
              </span>
            </p>
            <p className="muted small">Cash on delivery. Pay the farmer when you receive this leg.</p>

            <button className="btn btn-primary" type="submit" form="checkout-form" disabled={busy || !ready}>
              {busy ? "Placing order…" : "Place order"}
            </button>
            <Link className="btn btn-secondary" href="/cart">
              Back to cart
            </Link>
          </aside>
        </div>
      </main>
      <SiteFooter signedIn />
    </div>
  );
}
