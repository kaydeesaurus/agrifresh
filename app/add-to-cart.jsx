"use client";

import { useState } from "react";

// The catalog is server-rendered; only the stepper and the add call need the browser. A stale
// price is impossible because the request carries a product id and a quantity, never money.
export default function AddToCart({ productId, name, max, available, role }) {
  const [qty, setQty] = useState(1);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  if (!role) {
    return (
      <div className="add">
        <a className="add-link" href="/login">
          Sign in to add <span aria-hidden="true">→</span>
        </a>
      </div>
    );
  }
  if (role !== "customer") {
    return <p className="add-note">Customer accounts only</p>;
  }
  if (!available) {
    return (
      <div className="add">
        <button className="btn btn-secondary" type="button" disabled>
          Unavailable
        </button>
      </div>
    );
  }

  async function add() {
    setState("busy");
    setError("");
    const res = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ productId, qty }),
    }).catch(() => null);
    if (!res) {
      setState("idle");
      setError("Could not reach the server. Try again.");
      return;
    }
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      setState("idle");
      setError(body?.error?.message ?? "Could not add that.");
      return;
    }
    setState("added");
  }

  if (state === "added") {
    return (
      <div className="add">
        <p className="add-note" role="status">
          Added to cart.
        </p>
        <a className="btn btn-secondary" href="/cart">
          View cart
        </a>
      </div>
    );
  }

  return (
    <div className="add">
      <div className="stepper" role="group" aria-label={`${name} quantity`}>
        <button
          type="button"
          onClick={() => setQty((q) => Math.max(1, q - 1))}
          disabled={qty <= 1}
          aria-label={`Decrease ${name} quantity`}
        >
          −
        </button>
        <output aria-live="polite">{qty}</output>
        <button
          type="button"
          onClick={() => setQty((q) => Math.min(max, q + 1))}
          disabled={qty >= max}
          aria-label={`Increase ${name} quantity`}
        >
          +
        </button>
      </div>
      <button className="btn btn-primary" type="button" onClick={add} disabled={state === "busy"}>
        {state === "busy" ? "Adding…" : "Add to cart"}
      </button>
      {error && (
        <p className="add-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
