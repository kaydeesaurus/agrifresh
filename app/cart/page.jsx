"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// S4. The cart is farm-grouped because one farm becomes one leg with its own schedule and fee.
export default function CartPage() {
  const [cart, setCart] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  async function send(path, method, payload) {
    setBusy(true);
    setError("");
    const res = await fetch(path, {
      method,
      headers: payload ? { "content-type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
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
      setError(body?.error?.message ?? "Could not update the cart.");
      return;
    }
    setCart(body);
  }

  if (error && !cart) {
    return (
      <main>
        <h1>Your cart</h1>
        <p role="alert">{error}</p>
        <p>
          <Link href="/">Back to the catalog</Link>
        </p>
      </main>
    );
  }
  if (!cart) return <main><p>Loading…</p></main>;

  if (cart.items.length === 0) {
    return (
      <main>
        <h1>Your cart</h1>
        <p>
          Your cart is empty. <Link href="/">Browse the catalog</Link>.
        </p>
      </main>
    );
  }

  const groups = Object.values(
    cart.items.reduce((acc, item) => {
      (acc[item.farm.id] ??= { farm: item.farm, items: [] }).items.push(item);
      return acc;
    }, {}),
  );

  return (
    <main>
      <h1>Your cart</h1>
      {error && <p role="alert">{error}</p>}

      {groups.map(({ farm, items }) => (
        <section key={farm.id} style={{ border: "1px solid #d8e0d5", borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <h2 style={{ fontSize: "1rem", margin: "0 0 8px" }}>{farm.name}</h2>
          {items.map((item) => (
            <div
              key={item.productId}
              style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", padding: "6px 0" }}
            >
              <span style={{ flex: "1 1 12rem" }}>
                {item.name} <small>(₱{item.unitPrice}/{item.unit})</small>
              </span>
              <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <button
                  type="button"
                  onClick={() => send(`/api/cart/items/${item.productId}`, "PATCH", { qty: item.qty - 1 })}
                  disabled={busy || item.qty <= 1}
                >
                  −
                </button>
                <span aria-live="polite">{item.qty}</span>
                <button
                  type="button"
                  onClick={() => send(`/api/cart/items/${item.productId}`, "PATCH", { qty: item.qty + 1 })}
                  disabled={busy || item.qty >= item.stockQty}
                >
                  +
                </button>
              </span>
              <span style={{ minWidth: "5rem", textAlign: "right" }}>₱{item.lineTotal}</span>
              <button
                type="button"
                onClick={() => send(`/api/cart/items/${item.productId}`, "DELETE")}
                disabled={busy}
              >
                Remove
              </button>
            </div>
          ))}
        </section>
      ))}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <p style={{ fontSize: "1.1rem" }}>
          <strong>Total ₱{cart.total}</strong>
        </p>
        <p style={{ display: "flex", gap: 12 }}>
          <Link href="/">Keep shopping</Link>
          <Link href="/checkout">Proceed to checkout</Link>
        </p>
      </div>
    </main>
  );
}
