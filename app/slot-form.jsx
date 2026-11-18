"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const input = { display: "block", width: "100%", marginBottom: "0.75rem" };
const alert = { color: "#a3271f", margin: "-0.5rem 0 0.75rem" };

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
    const body = Object.fromEntries(new FormData(formEl));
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
        <select name="farmId" defaultValue={farms[0]?.id} required style={input}>
          {farms.map((farm) => (
            <option key={farm.id} value={farm.id}>
              {farm.name}
            </option>
          ))}
        </select>
      </label>
      {message("farmId")}

      <label>
        Type
        <select name="type" defaultValue="pickup" style={input}>
          <option value="pickup">Pickup</option>
          <option value="delivery">Delivery</option>
        </select>
      </label>
      {message("type")}

      <label>
        Date
        <input name="slotDate" type="date" required style={input} />
      </label>
      {message("slotDate")}

      <label>
        Start
        <input name="startTime" type="time" required style={input} />
      </label>
      {message("startTime")}

      <label>
        End
        <input name="endTime" type="time" required style={input} />
      </label>
      {message("endTime")}

      <label>
        Capacity
        <input name="capacity" type="number" min={1} step={1} defaultValue={10} required style={input} />
      </label>
      {message("capacity")}

      <label>
        Fee (₱)
        <input name="fee" inputMode="decimal" defaultValue="0.00" required style={input} />
      </label>
      {message("fee")}

      {error && (
        <p role="alert" style={alert}>
          {error}
        </p>
      )}

      <button type="submit" disabled={busy}>
        {busy ? "Publishing…" : "Publish window"}
      </button>
    </form>
  );
}
