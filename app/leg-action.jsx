"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// POSTs one transition (L3) and re-renders the server page. The graph and the role are decided by
// sp_advance_leg; this button only offers what the page already knows is legal.
export default function LegAction({ legId, to, label, danger = false }) {
  const router = useRouter();
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");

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
    // DESIGN.md §12: the change is announced, not only shown ("Leg status updated to Confirmed").
    setAnnouncement(`Leg status updated to ${to}.`);
    router.refresh();
  }

  return (
    <span className="row">
      <button
        type="button"
        onClick={send}
        disabled={state !== "idle"}
        className={`btn ${danger ? "btn-danger" : "btn-secondary"}`}
      >
        {state === "busy" ? "Working…" : state === "done" ? "Updated" : label}
      </button>
      {error && (
        <span role="alert" className="field-error">
          {error}
        </span>
      )}
      <span className="sr-only" role="status">
        {announcement}
      </span>
    </span>
  );
}
