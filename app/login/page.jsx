"use client";

import { useState } from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "../site-chrome";

// S2. One generic failure message for both an unknown email and a wrong password (FR-02).
export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form)),
    });
    setBusy(false);
    if (res.ok) {
      window.location.href = "/";
      return;
    }
    const body = await res.json().catch(() => null);
    setError(body?.error?.message ?? "Could not sign in.");
  }

  return (
    <div className="app-page">
      <SiteHeader current="login" />
      <main id="main" className="wrap page-main auth-layout">
        <div className="panel auth-card">
          <h1>Sign in</h1>
          <p className="muted small">Order produce from Leyte farms, or manage your farm.</p>
          <form className="form" onSubmit={submit}>
            <label className="field">
              <span className="field-label">Email</span>
              <input className="input" name="email" type="email" autoComplete="email" required />
            </label>
            <label className="field">
              <span className="field-label">Password</span>
              <input
                className="input"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <p className="auth-foot">
            New here? <Link href="/register">Create an account</Link>.
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
