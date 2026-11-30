"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../site-chrome";
import { money, toCents } from "@/lib/money";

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

  const shell = (children, cartCount = 0) => (
    <div className="app-page">
      <SiteHeader signedIn cartCount={cartCount} current="cart" />
      <main id="main" className="wrap page-main">
        <div className="page-head">
          <h1>Your cart</h1>
          <p className="page-lede">
            Prices and totals are recalculated when you place the order. Items are not reserved
            until then.
          </p>
        </div>
        {children}
      </main>
      <SiteFooter signedIn />
    </div>
  );

  if (error && !cart) {
    return shell(
      <>
        <p className="alert" role="alert">
          {error}
        </p>
        <p>
          <Link className="btn btn-secondary" href="/">
            Back to the catalog
          </Link>
        </p>
      </>,
    );
  }
  if (!cart) return shell(<p className="muted">Loading your cart…</p>);

  if (cart.items.length === 0) {
    return shell(
      <div className="empty">
        <h2>Your cart is empty</h2>
        <p>Browse the catalog and add produce from a Leyte farm.</p>
        <Link className="btn btn-primary" href="/">
          Browse the catalog
        </Link>
      </div>,
    );
  }

  const groups = Object.values(
    cart.items.reduce((acc, item) => {
      (acc[item.farm.id] ??= { farm: item.farm, items: [] }).items.push(item);
      return acc;
    }, {}),
  );

  return shell(
    <>
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="cart-layout">
        <div className="stack" aria-busy={busy}>
          {groups.map(({ farm, items }) => (
            <section className="panel" key={farm.id} aria-labelledby={`farm-${farm.id}`}>
              <h2 className="panel-title" id={`farm-${farm.id}`}>
                {farm.name}
              </h2>
              <ul className="lines">
                {items.map((item) => (
                  <li className="cart-line" key={item.productId}>
                    <div className="line-main">
                      <p className="line-name">{item.name}</p>
                      <p className="line-meta">
                        {money(toCents(item.unitPrice))} / {item.unit}
                      </p>
                    </div>
                    <div
                      className="stepper"
                      role="group"
                      aria-label={`${item.name} quantity, 1 to ${item.stockQty}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          send(`/api/cart/items/${item.productId}`, "PATCH", { qty: item.qty - 1 })
                        }
                        disabled={busy || item.qty <= 1}
                        aria-label={`Decrease ${item.name} quantity`}
                      >
                        −
                      </button>
                      <output aria-live="polite">{item.qty}</output>
                      <button
                        type="button"
                        onClick={() =>
                          send(`/api/cart/items/${item.productId}`, "PATCH", { qty: item.qty + 1 })
                        }
                        disabled={busy || item.qty >= item.stockQty}
                        aria-label={`Increase ${item.name} quantity`}
                      >
                        +
                      </button>
                    </div>
                    <p className="line-sum">{money(toCents(item.lineTotal))}</p>
                    <button
                      type="button"
                      className="btn btn-quiet"
                      onClick={() => send(`/api/cart/items/${item.productId}`, "DELETE")}
                      disabled={busy}
                      aria-label={`Remove ${item.name}`}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="summary" aria-labelledby="cart-summary">
          <h2 id="cart-summary">Summary</h2>
          <p className="summary-line">
            <span>Items</span>
            <span className="num">
              {cart.items.length} line{cart.items.length === 1 ? "" : "s"} · {groups.length} farm
              {groups.length === 1 ? "" : "s"}
            </span>
          </p>
          <p className="summary-line summary-total">
            <span>Total</span>
            <span className="num" aria-label={`Total ${money(toCents(cart.total))}`}>
              {money(toCents(cart.total))}
            </span>
          </p>
          <p className="muted small">Cash on delivery. Pay each farmer when the leg arrives.</p>
          <Link className="btn btn-primary" href="/checkout">
            Proceed to checkout
          </Link>
          <Link className="btn btn-secondary" href="/">
            Keep shopping
          </Link>
        </aside>
      </div>
    </>,
    cart.items.length,
  );
}
