"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const input = { display: "block", width: "100%", marginBottom: "0.75rem" };
const alert = { color: "#a3271f", margin: "-0.5rem 0 0.75rem" };

// S11's one form for create and edit. It sends only what P1/P2 document; the rules live in
// lib/catalog.js, so a field message here is the route's message, not a second copy of the rule.
export default function ProductForm({ product, farms, categories }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const editing = Boolean(product);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const body = {
      name: form.name,
      description: form.description,
      unit: form.unit,
      price: form.price,
      stockQty: form.stockQty,
      categoryId: form.categoryId || null,
      imageUrl: form.imageUrl,
      ...(editing ? { isActive: form.isActive === "on" } : { farmId: form.farmId }),
    };
    const res = await fetch(editing ? `/api/products/${product.id}` : "/api/products", {
      method: editing ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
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
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      setBusy(false);
      setError(payload?.error?.message ?? "Could not save this product.");
      setFields(payload?.error?.fields ?? {});
      return;
    }
    router.push("/staff/products");
    router.refresh();
  }

  const message = (key) =>
    fields[key] && (
      <p role="alert" style={alert}>
        {fields[key]}
      </p>
    );

  return (
    <form onSubmit={submit} style={{ maxWidth: "32rem" }}>
      <label>
        Farm
        {editing ? (
          <p style={{ margin: "0 0 0.75rem" }}>{product.farm.name}</p>
        ) : (
          <select name="farmId" defaultValue={farms[0]?.id} required style={input}>
            {farms.map((farm) => (
              <option key={farm.id} value={farm.id}>
                {farm.name}
              </option>
            ))}
          </select>
        )}
      </label>
      {message("farmId")}

      <label>
        Name
        <input name="name" defaultValue={product?.name ?? ""} maxLength={150} required style={input} />
      </label>
      {message("name")}

      <label>
        Description
        <textarea name="description" defaultValue={product?.description ?? ""} rows={3} style={input} />
      </label>
      {message("description")}

      <label>
        Unit
        <input name="unit" defaultValue={product?.unit ?? ""} maxLength={20} placeholder="bundle" required style={input} />
      </label>
      {message("unit")}

      <label>
        Price (₱)
        <input
          name="price"
          inputMode="decimal"
          defaultValue={product?.price ?? ""}
          placeholder="15.00"
          required
          style={input}
        />
      </label>
      {message("price")}

      <label>
        Stock
        <input
          name="stockQty"
          type="number"
          min={0}
          step={1}
          defaultValue={product?.stockQty ?? 0}
          required
          style={input}
        />
      </label>
      {message("stockQty")}

      <label>
        Category
        <select name="categoryId" defaultValue={product?.category?.id ?? ""} style={input}>
          <option value="">No category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      {message("categoryId")}

      <label>
        Image URL
        <input name="imageUrl" defaultValue={product?.imageUrl ?? ""} maxLength={255} style={input} />
      </label>
      {message("imageUrl")}

      {editing && (
        <label style={{ display: "block", marginBottom: "0.75rem" }}>
          <input type="checkbox" name="isActive" defaultChecked={product.isActive} /> Active (uncheck to retire)
        </label>
      )}
      {message("isActive")}

      {error && (
        <p role="alert" style={alert}>
          {error}
        </p>
      )}

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button type="submit" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save product" : "Add product"}
        </button>
        <Link href="/staff/products">Cancel</Link>
      </div>
    </form>
  );
}
