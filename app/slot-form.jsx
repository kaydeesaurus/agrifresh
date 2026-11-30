"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// S12's create form. It sends the F2 body as typed; the rules (real date, clock, capacity, fee)
// live in app/api/slots/route.js, so a field message here is the route's message.
export default function SlotForm({ farms }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});

  async function submit(event) {
    event.preventDefault();
    const formEl = event.currentTarget;
    setBusy(true);
    setError("");
    setFields({});
    const body = { ...Object.fromEntries(new FormData(formEl)), type: "pickup" };
    const res = await fetch("/api/slots", {
      method: "POST",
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
      setError(payload?.error?.message ?? "Could not publish this window.");
      setFields(payload?.error?.fields ?? {});
      return;
    }
    setBusy(false);
    formEl.reset();
    router.refresh();
  }

  const describedBy = (key) => (fields[key] ? `sf-${key}-error` : undefined);

  const message = (key) =>
    fields[key] && (
      <span className="field-error" id={`sf-${key}-error`}>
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
        <span className="field-label">Farm *</span>
        <select
          className="input"
          id="sf-farmId"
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
        {message("farmId")}
      </label>

      <p className="field-hint">
        Pickup window — delivery orders need no window and go straight to the buyer&apos;s address.
      </p>

      <label className="field">
        <span className="field-label">Date *</span>
        <input
          className="input"
          id="sf-slotDate"
          name="slotDate"
          type="date"
          required
          aria-required="true"
          aria-describedby={describedBy("slotDate")}
        />
        {message("slotDate")}
      </label>

      <label className="field">
        <span className="field-label">Start *</span>
        <input
          className="input"
          id="sf-startTime"
          name="startTime"
          type="time"
          required
          aria-required="true"
          aria-describedby={describedBy("startTime")}
        />
        {message("startTime")}
      </label>

      <label className="field">
        <span className="field-label">End *</span>
        <input
          className="input"
          id="sf-endTime"
          name="endTime"
          type="time"
          required
          aria-required="true"
          aria-describedby={describedBy("endTime")}
        />
        {message("endTime")}
      </label>

      <label className="field">
        <span className="field-label">Capacity *</span>
        <input
          className="input"
          id="sf-capacity"
          name="capacity"
          type="number"
          min={1}
          step={1}
          defaultValue={10}
          required
          aria-required="true"
          aria-describedby={describedBy("capacity")}
        />
        {message("capacity")}
      </label>

      <label className="field">
        <span className="field-label">Fee (₱) *</span>
        <input
          className="input"
          id="sf-fee"
          name="fee"
          inputMode="decimal"
          defaultValue="0.00"
          required
          aria-required="true"
          aria-describedby={describedBy("fee")}
        />
        {message("fee")}
      </label>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Publishing…" : "Publish window"}
        </button>
      </div>
    </form>
  );
}
