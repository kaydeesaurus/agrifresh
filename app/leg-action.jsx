"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// POSTs one transition (L3) and re-renders the server page. The graph and the role are decided by
// sp_advance_leg; this button only offers what the page already knows is legal.
export default function LegAction({ legId, to, label, danger = false }) {
  const router = useRouter();
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  async function send() {
    setState("busy");
    setError("");
    const res = await fetch(`/api/legs/${legId}/transitions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ toStatus: to }),
    }).catch(() => null);
    if (!res) {
      setState("idle");
      setError("Could not reach the server. Try again.");
      return;
    }
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      setState("idle");
      setError(body?.error?.message ?? "Could not update this leg.");
      return;
    }
    setState("done");
    router.refresh();
  }

  return (
    <span style={{ display: "inline-grid", gap: 4 }}>
      <button
        type="button"
        onClick={send}
        disabled={state !== "idle"}
        style={danger ? { borderColor: "#a3271f", color: "#a3271f" } : undefined}
      >
        {state === "busy" ? "Working…" : state === "done" ? "Updated" : label}
      </button>
      {error && (
        <span role="alert" style={{ color: "#a3271f", fontSize: "0.85em" }}>
          {error}
        </span>
      )}
    </span>
  );
}
