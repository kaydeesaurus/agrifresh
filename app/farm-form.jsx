"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

// S14's one form for create and edit. The rules live in the F4 route, so a field message here is
// the route's message, not a second copy of the rule.
export default function FarmForm({ farm }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const editing = Boolean(farm);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const res = await fetch(editing ? `/api/farms/${farm.id}` : "/api/farms", {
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
      setError(payload?.error?.message ?? "Could not save this farm.");
      setFields(payload?.error?.fields ?? {});
      return;
    }
    router.push("/staff/farms");
    router.refresh();
  }

  const describedBy = (key) => (fields[key] ? `ff-${key}-error` : undefined);
  const message = (key) =>
    fields[key] && (
      <span className="field-error" id={`ff-${key}-error`}>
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
        <span className="field-label">Farm name *</span>
        <input
          className="input"
          name="name"
          defaultValue={farm?.name ?? ""}
          maxLength={120}
          required
          aria-required="true"
          aria-describedby={describedBy("name")}
        />
        {message("name")}
      </label>

      <label className="field">
        <span className="field-label">Pickup address *</span>
        <textarea
          className="input"
          name="address"
          defaultValue={farm?.address ?? ""}
          rows={3}
          maxLength={255}
          required
          aria-required="true"
          aria-describedby={describedBy("address")}
        />
        {message("address")}
      </label>

      <label className="field">
        <span className="field-label">Phone *</span>
        <input
          className="input"
          name="phone"
          type="tel"
          defaultValue={farm?.phone ?? ""}
          maxLength={20}
          required
          aria-required="true"
          aria-describedby={describedBy("phone")}
        />
        {message("phone")}
      </label>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save farm" : "Add farm"}
        </button>
        <Link className="btn btn-secondary" href="/staff/farms">
          Cancel
        </Link>
      </div>
    </form>
  );
}
