"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

// S17's edit form. Role and status are shown but not editable: the app's grants exclude those
// columns (Q41). A blank password keeps the account's current one. The rules live in the A7 route.
export default function UserForm({ user }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    const body = Object.fromEntries(new FormData(event.currentTarget));
    const res = await fetch(`/api/users/${user.id}`, {
      method: "PATCH",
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
      setError(payload?.error?.message ?? "Could not save this account.");
      setFields(payload?.error?.fields ?? {});
      return;
    }
    router.push("/staff/users");
    router.refresh();
  }

  const describedBy = (key) => (fields[key] ? `uf-${key}-error` : undefined);
  const message = (key) =>
    fields[key] && (
      <span className="field-error" id={`uf-${key}-error`}>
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
        {message("email")}
      </label>

      <label className="field">
        <span className="field-label">Phone *</span>
        <input
          className="input"
          name="phone"
          type="tel"
          defaultValue={user.phone}
          maxLength={20}
          required
          aria-required="true"
          aria-describedby={describedBy("phone")}
        />
        {message("phone")}
      </label>

      <p className="muted small">
        Role: <strong>{user.role}</strong> · {user.is_active ? "Active" : "Inactive"}. These are
        fixed in the database, not on this screen.
      </p>

      <label className="field">
        <span className="field-label">New password</span>
        <input
          className="input"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          aria-describedby={describedBy("newPassword")}
        />
        <span className="field-hint">Leave blank to keep their current password.</span>
        {message("newPassword")}
      </label>

      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save account"}
        </button>
        <Link className="btn btn-secondary" href="/staff/users">
          Cancel
        </Link>
      </div>
    </form>
  );
}
