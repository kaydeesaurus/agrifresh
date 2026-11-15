"use client";

import { useState } from "react";

const input = { display: "block", width: "100%", marginBottom: "0.75rem" };

export default function Register() {
  const [role, setRole] = useState("customer");
  const [error, setError] = useState("");
  const [fields, setFields] = useState({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);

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
      setCreated(true);
      return;
    }
    const body = await res.json().catch(() => null);
    setError(body?.error?.message ?? "Could not create the account.");
    setFields(body?.error?.fields ?? {});
  }

  if (created) {
    return (
      <main>
        <h1>Account created</h1>
        <p>
          <a href="/login">Sign in</a> to continue.
        </p>
      </main>
    );
  }

  return (
    <main>
      <h1>Create an account</h1>
      <form onSubmit={submit}>
        <p>
          <label>
            <input
              type="radio"
              name="kind"
              value="customer"
              checked={role === "customer"}
              onChange={() => setRole("customer")}
            />{" "}
            I am buying produce
          </label>
          <br />
          <label>
            <input
              type="radio"
              name="kind"
              value="farmer"
              checked={role === "farmer"}
              onChange={() => setRole("farmer")}
            />{" "}
            I am selling produce
          </label>
        </p>

        <label>
          Full name
          <input name="fullName" required style={input} />
        </label>
        {fields.fullName && <p role="alert">{fields.fullName}</p>}

        <label>
          Email
          <input name="email" type="email" autoComplete="email" required style={input} />
        </label>
        {fields.email && <p role="alert">{fields.email}</p>}

        <label>
          Password (8+ characters)
          <input name="password" type="password" autoComplete="new-password" minLength={8} required style={input} />
        </label>
        {fields.password && <p role="alert">{fields.password}</p>}

        <label>
          Mobile number
          <input name="phone" required style={input} />
        </label>
        {fields.phone && <p role="alert">{fields.phone}</p>}

        {role === "farmer" && (
          <>
            <label>
              Farm name
              <input name="farmName" required style={input} />
            </label>
            {fields.farmName && <p role="alert">{fields.farmName}</p>}

            <label>
              Farm address
              <input name="farmAddress" required style={input} />
            </label>
            {fields.farmAddress && <p role="alert">{fields.farmAddress}</p>}

            <label>
              Farm phone
              <input name="farmPhone" required style={input} />
            </label>
            {fields.farmPhone && <p role="alert">{fields.farmPhone}</p>}
          </>
        )}

        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </button>
      </form>
    </main>
  );
}
