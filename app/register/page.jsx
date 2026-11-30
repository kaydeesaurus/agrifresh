"use client";

import { useState } from "react";
import { SiteFooter, SiteHeader } from "../site-chrome";

// S3. Customer or farmer registration; the farm fields appear only on the farmer branch (FR-01).
export default function Register() {
  const [role, setRole] = useState("customer");
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const res = await fetch(`/api/auth/register/${role}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    setBusy(false);
    if (res.ok) {
      window.location.href = "/";
      return;
    }
    const body = await res.json().catch(() => null);
    setError(body?.error?.message ?? "Could not create the account.");
    setFields(body?.error?.fields ?? {});
  }

  const LABELS = {
    fullName: "Full name",
    email: "Email",
    password: "Password",
    phone: "Mobile number",
    farmName: "Farm name",
    farmAddress: "Farm address",
    farmPhone: "Farm phone",
  };
  const bad = Object.keys(LABELS).filter((key) => fields[key]);

  const message = (key) =>
    fields[key] && (
      <span className="field-error" id={`reg-${key}-error`}>
        {fields[key]}
      </span>
    );

  return (
    <div className="app-page">
      <SiteHeader current="register" />
      <main id="main" className="wrap page-main auth-layout">
        <div className="panel auth-card auth-wide">
          <h1>Create an account</h1>
          <p className="muted small">Buy produce, or sell what your farm grows.</p>

          {bad.length > 0 ? (
            <div className="alert" role="alert">
              <p>{error || "Check the highlighted fields."}</p>
              <ul>
                {bad.map((key) => (
                  <li key={key}>
                    <a href={`#reg-${key}`}>{LABELS[key]}</a>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )
          )}

          <form className="form" onSubmit={submit}>
            <fieldset className="fieldset">
              <legend>I am here to</legend>
              <div className="radio-cards">
                <label className="radio-card">
                  <input
                    type="radio"
                    name="kind"
                    value="customer"
                    checked={role === "customer"}
                    onChange={() => setRole("customer")}
                  />
                  <span>
                    <strong>Buy produce</strong>
                    <span className="radio-hint">Order from Leyte farms.</span>
                  </span>
                </label>
                <label className="radio-card">
                  <input
                    type="radio"
                    name="kind"
                    value="farmer"
                    checked={role === "farmer"}
                    onChange={() => setRole("farmer")}
                  />
                  <span>
                    <strong>Sell produce</strong>
                    <span className="radio-hint">List products and manage legs.</span>
                  </span>
                </label>
              </div>
            </fieldset>

            <label className="field">
              <span className="field-label">Full name *</span>
              <input
                className="input"
                id="reg-fullName"
                name="fullName"
                required
                aria-required="true"
                aria-describedby={fields.fullName ? "reg-fullName-error" : undefined}
                autoComplete="name"
              />
              {message("fullName")}
            </label>

            <label className="field">
              <span className="field-label">Email *</span>
              <input
                className="input"
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                aria-required="true"
                aria-describedby={fields.email ? "reg-email-error" : undefined}
              />
              {message("email")}
            </label>

            <label className="field">
              <span className="field-label">Password (8+ characters) *</span>
              <input
                className="input"
                id="reg-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                aria-required="true"
                aria-describedby={fields.password ? "reg-password-error" : undefined}
              />
              {message("password")}
            </label>

            <label className="field">
              <span className="field-label">Mobile number *</span>
              <input
                className="input"
                id="reg-phone"
                name="phone"
                autoComplete="tel"
                required
                aria-required="true"
                aria-describedby={fields.phone ? "reg-phone-error" : undefined}
              />
              {message("phone")}
            </label>

            {role === "farmer" && (
              <>
                <label className="field">
                  <span className="field-label">Farm name *</span>
                  <input
                    className="input"
                    id="reg-farmName"
                    name="farmName"
                    required
                    aria-required="true"
                    aria-describedby={fields.farmName ? "reg-farmName-error" : undefined}
                  />
                  {message("farmName")}
                </label>

                <label className="field">
                  <span className="field-label">Farm address *</span>
                  <input
                    className="input"
                    id="reg-farmAddress"
                    name="farmAddress"
                    required
                    aria-required="true"
                    aria-describedby={fields.farmAddress ? "reg-farmAddress-error" : undefined}
                  />
                  {message("farmAddress")}
                </label>

                <label className="field">
                  <span className="field-label">Farm phone *</span>
                  <input
                    className="input"
                    id="reg-farmPhone"
                    name="farmPhone"
                    autoComplete="tel"
                    required
                    aria-required="true"
                    aria-describedby={fields.farmPhone ? "reg-farmPhone-error" : undefined}
                  />
                  {message("farmPhone")}
                </label>
              </>
            )}

            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create account"}
            </button>
          </form>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
