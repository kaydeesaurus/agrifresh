"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

// S11's one form for create and edit. It sends only what P1/P2 document; the rules live in
// lib/catalog.js, so a field message here is the route's message, not a second copy of the rule.
// Required fields are marked in the label text and in aria-required (§12).
export default function ProductForm({ product, photo = false, farms, categories }) {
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
    const photo = event.currentTarget.elements.photo?.files?.[0];
    const body = {
      name: form.name,
      description: form.description,
      unit: form.unit,
      price: form.price,
      stockQty: form.stockQty,
      categoryId: form.categoryId || null,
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

    if (photo) {
      const saved = await res.json().catch(() => null);
      const id = editing ? product.id : saved?.id;
      const upload = new FormData();
      upload.append("photo", photo);
      const uploaded = id
        ? await fetch(`/api/products/${id}/photo`, { method: "POST", body: upload }).catch(() => null)
        : null;
      if (!uploaded?.ok) {
        const payload = await uploaded?.json().catch(() => null);
        setBusy(false);
        setError(
          payload?.error?.fields?.photo ??
            payload?.error?.message ??
            "The product was saved, but its photo could not be uploaded.",
        );
        return;
      }
    }

    router.push("/staff/products");
    router.refresh();
  }

  const describedBy = (key) => (fields[key] ? `pf-${key}-error` : undefined);

  const message = (key) =>
    fields[key] && (
      <span className="field-error" id={`pf-${key}-error`}>
        {fields[key]}
      </span>
    );

  return (
    <form onSubmit={submit} className="form">
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <label className="field">
        <span className="field-label">{editing ? "Farm" : "Farm *"}</span>
        {editing ? (
          <span>{product.farm.name}</span>
        ) : (
          <select
            className="input"
            id="pf-farmId"
            name="farmId"
            defaultValue={farms[0]?.id}
            required
            aria-required="true"
            aria-describedby={describedBy("farmId")}
          >
            {farms.map((farm) => (
              <option key={farm.id} value={farm.id}>
                {farm.name}
              </option>
            ))}
          </select>
        )}
        {message("farmId")}
      </label>

      <label className="field">
        <span className="field-label">Name *</span>
        <input
          className="input"
          id="pf-name"
          name="name"
          defaultValue={product?.name ?? ""}
          maxLength={150}
          required
          aria-required="true"
          aria-describedby={describedBy("name")}
        />
        {message("name")}
      </label>

      <label className="field">
        <span className="field-label">Description</span>
        <textarea
          className="input"
          id="pf-description"
          name="description"
          defaultValue={product?.description ?? ""}
          rows={3}
          aria-describedby={describedBy("description")}
        />
        {message("description")}
      </label>

      <label className="field">
        <span className="field-label">Unit *</span>
        <input
          className="input"
          id="pf-unit"
          name="unit"
          defaultValue={product?.unit ?? ""}
          maxLength={20}
          placeholder="bundle"
          required
          aria-required="true"
          aria-describedby={describedBy("unit")}
        />
        {message("unit")}
      </label>

      <label className="field">
        <span className="field-label">Price (₱) *</span>
        <input
          className="input"
          id="pf-price"
          name="price"
          inputMode="decimal"
          defaultValue={product?.price ?? ""}
          placeholder="15.00"
          required
          aria-required="true"
          aria-describedby={describedBy("price")}
        />
        {message("price")}
      </label>

      <label className="field">
        <span className="field-label">Stock *</span>
        <input
          className="input"
          id="pf-stockQty"
          name="stockQty"
          type="number"
          min={0}
          step={1}
          defaultValue={product?.stockQty ?? 0}
          required
          aria-required="true"
          aria-describedby={describedBy("stockQty")}
        />
        {message("stockQty")}
      </label>

      <label className="field">
        <span className="field-label">Category</span>
        <select
          className="input"
          id="pf-categoryId"
          name="categoryId"
          defaultValue={product?.category?.id ?? ""}
          aria-describedby={describedBy("categoryId")}
        >
          <option value="">No category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
        {message("categoryId")}
      </label>

      <label className="field">
        <span className="field-label">Photo</span>
        {photo && (
          <img className="photo-current" src={product.imageUrl} alt="" width={96} height={72} />
        )}
        <input
          className="input"
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-describedby="pf-photo-hint"
        />
        <span className="field-hint" id="pf-photo-hint">
          JPG, PNG or WebP, up to 5 MB. Saving uploads it to this server.
        </span>
      </label>

      {editing && (
        <label className="checkbox">
          <input
            type="checkbox"
            name="isActive"
            defaultChecked={product.isActive}
            aria-describedby={describedBy("isActive")}
          />{" "}
          Active (uncheck to retire)
        </label>
      )}
      {message("isActive")}

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save product" : "Add product"}
        </button>
        <Link className="btn btn-secondary" href="/staff/products">
          Cancel
        </Link>
      </div>
    </form>
  );
}
