"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
      <main>
        <h1>Order {order.reference}</h1>
        <p>
          Order placed. Nothing is sent by email or SMS — keep the reference for updates.
        </p>
        <p>Placed {order.createdAt} · {order.legs.length} leg{order.legs.length === 1 ? "" : "s"} · ₱{order.total}</p>
        {order.legs.map((leg) => (
          <section key={leg.id} style={{ border: "1px solid #d8e0d5", borderRadius: 8, padding: 12, marginBottom: 12 }}>
            <h2 style={{ fontSize: "1rem", margin: "0 0 4px" }}>{leg.farm.name}</h2>
            <p style={{ margin: 0 }}>
              Status {leg.status} · Fee ₱{leg.fee} · Total ₱{leg.total}
            </p>
          </section>
        ))}
        <p>
          <Link href="/">Back to the catalog</Link>
        </p>
      </main>
    );
  }

  // A 403 (a farmer or admin opening checkout) or a 500 also leaves cart null, so the message
  // replaces the spinner instead of waiting forever.
  if (!cart) return <main><p role="alert">{error || "Loading…"}</p></main>;
  if (cart.items.length === 0) {
    return (
      <main>
        <h1>Checkout</h1>
        <p>
          Your cart is empty. <Link href="/">Browse the catalog</Link>.
        </p>
      </main>
    );
  }

  return (
    <main>
      <h1>Checkout</h1>
      {error && <p role="alert">{error}</p>}

      <form onSubmit={place} style={{ display: "grid", gap: 16 }}>
        <fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>
            <strong>How do you want to receive your order?</strong>
          </legend>
          <label style={{ marginRight: 16 }}>
            <input
              type="radio"
              name="fulfillment"
              value="delivery"
              checked={fulfillment === "delivery"}
              onChange={() => {
                setFulfillment("delivery");
                setPicked({});
              }}
            />{" "}
            Delivery
          </label>
          <label>
            <input
              type="radio"
              name="fulfillment"
              value="pickup"
              checked={fulfillment === "pickup"}
              onChange={() => {
                setFulfillment("pickup");
                setPicked({});
              }}
            />{" "}
            Farm pickup
          </label>
        </fieldset>

        {fulfillment === "delivery" && (
          <label>
            Delivery address *
            <br />
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              maxLength={255}
              size={48}
              required
            />
          </label>
        )}

        {fulfillment !== "" && farms.length > 1 && (
          <p>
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
              <section key={farm.id} style={{ border: "1px solid #d8e0d5", borderRadius: 8, padding: 12 }}>
                <h2 style={{ fontSize: "1rem", margin: "0 0 8px" }}>{farm.name}</h2>
                <ul style={{ margin: "0 0 8px", paddingLeft: 18 }}>
                  {lines.map((item) => (
                    <li key={item.productId}>
                      {item.name} {item.qty} {item.unit} — ₱{item.lineTotal}
                    </li>
                  ))}
                </ul>
                {fulfillment === "delivery" ? (
                  <p style={{ margin: 0 }}>Delivered by this farm to your address. No delivery fee.</p>
                ) : (slots[farm.id] ?? []).length === 0 ? (
                  <p role="alert">No pickup slots for this farm right now.</p>
                ) : (
                  <label>
                    Collection schedule
                    <br />
                    <select
                      value={picked[farm.id] ?? ""}
                      onChange={(event) => setPicked((prev) => ({ ...prev, [farm.id]: event.target.value }))}
                      required
                    >
                      {(slots[farm.id] ?? []).map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          {slot.slotDate} {slot.startTime.slice(0, 5)}–{slot.endTime.slice(0, 5)} · ₱{slot.fee}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {fulfillment === "pickup" && (
                  <p style={{ margin: "8px 0 0" }}>Fee {row ? `₱${row.fee}` : "—"}</p>
                )}
              </section>
            );
          })}

        <section style={{ background: "#f4f7f2", borderRadius: 8, padding: 12 }}>
          <p style={{ display: "flex", justifyContent: "space-between", margin: "0 0 4px" }}>
            <span>Items</span>
            <span>₱{cart.total}</span>
          </p>
          <p style={{ display: "flex", justifyContent: "space-between", margin: "0 0 4px" }}>
            <span>Fees</span>
            <span>{money(feesCents)}</span>
          </p>
          <p style={{ display: "flex", justifyContent: "space-between", margin: "8px 0", fontSize: "1.1rem" }}>
            <strong>Total</strong>
            <strong>{money(totalCents)}</strong>
          </p>
          <p style={{ margin: 0 }}>Payment: Cash on Delivery (paid when a leg arrives)</p>
        </section>

        <p>
          <button type="submit" disabled={busy || !ready}>
            {busy ? "Placing order…" : "Place order"}
          </button>{" "}
          <Link href="/cart">Back to cart</Link>
        </p>
      </form>
    </main>
  );
}
