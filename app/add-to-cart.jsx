"use client";

import { useState } from "react";

// The catalog is server-rendered; only the stepper and the add call need the browser. A stale
// price is impossible because the request carries a product id and a quantity, never money.
export default function AddToCart({ productId, max, available, role }) {
  const [qty, setQty] = useState(1);
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  if (!role) {
    return (
      <p style={{ margin: 0 }}>
        <a href="/login">Sign in</a> to add this.
      </p>
    );
  }
  if (role !== "customer") {
    return <p style={{ margin: 0, color: "#6b6b6b" }}>Customer accounts only</p>;
  }
  if (!available) {
    return (
      <p style={{ margin: 0 }}>
        <strong>Unavailable</strong>
      </p>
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
      <p style={{ margin: 0 }}>
        Added. <a href="/cart">View cart</a>
      </p>
    );
  }

  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1}>
          −
        </button>
        <span aria-live="polite">{qty}</span>
        <button type="button" onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={qty >= max}>
          +
        </button>
      </div>
      <button type="button" onClick={add} disabled={state === "busy"}>
        {state === "busy" ? "Adding…" : "Add"}
      </button>
      {error && <p role="alert" style={{ margin: 0, color: "#a3271f" }}>{error}</p>}
    </div>
  );
}
