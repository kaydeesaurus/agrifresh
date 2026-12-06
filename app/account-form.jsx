"use client";

import { useState } from "react";

// S16's form. The current password is only sent with a new one, and the route verifies it.
export default function AccountForm({ user }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fields, setFields] = useState({});

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setFields({});
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(values),
    }).catch(() => null);
    setBusy(false);
    if (!res) {
      setError("Could not reach the server. Try again.");
      return;
    }
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      setError(payload?.error?.message ?? "Could not save your account.");
      setFields(payload?.error?.fields ?? {});
      return;
    }
    form.elements.currentPassword.value = "";
    form.elements.newPassword.value = "";
    setNotice("Saved.");
  }

  const describedBy = (key) => (fields[key] ? `af-${key}-error` : undefined);
  const message = (key) =>
    fields[key] && (
      <span className="field-error" id={`af-${key}-error`}>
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
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      <fieldset className="fieldset">
        <legend>Your details</legend>
        <label className="field">
          <span className="field-label">Full name *</span>
          <input
            className="input"
            name="fullName"
            defaultValue={user.full_name}
            maxLength={120}
            required
            aria-required="true"
            aria-describedby={describedBy("fullName")}
          />
          {message("fullName")}
        </label>

        <label className="field">
          <span className="field-label">Phone *</span>
          <input
            className="input"
            name="phone"
            type="tel"
            defaultValue={user.phone ?? ""}
            maxLength={20}
            required
            aria-required="true"
            aria-describedby={describedBy("phone")}
          />
          {message("phone")}
        </label>

        <label className="field">
          <span className="field-label">Email *</span>
          <input
            className="input"
            name="email"
            type="email"
            defaultValue={user.email}
            maxLength={255}
            required
            aria-required="true"
            aria-describedby={describedBy("email")}
          />
          <span className="field-hint">You sign in with this address.</span>
          {message("email")}
        </label>
      </fieldset>

      <fieldset className="fieldset">
        <legend>Change password</legend>
        <label className="field">
          <span className="field-label">Current password</span>
          <input
            className="input"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            aria-describedby={describedBy("currentPassword")}
          />
          {message("currentPassword")}
        </label>
        <label className="field">
          <span className="field-label">New password</span>
          <input
            className="input"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            aria-describedby={describedBy("newPassword")}
          />
          {message("newPassword")}
        </label>
        <p className="field-hint">Leave both blank to keep your current password.</p>
      </fieldset>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save account"}
        </button>
      </div>
    </form>
  );
}
