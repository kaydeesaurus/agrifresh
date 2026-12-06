"use client";

import { useEffect, useRef, useState } from "react";
import PanelBody from "./panels";

const PANELS = [
  ["sales", "Sales"],
  ["days", "Sales by day"],
  ["popular", "Popular products"],
  ["orders", "Orders"],
  ["stock", "Low stock"],
  ["inactive", "Customers with no order in 30 days"],
  ["neverOrdered", "Products never ordered"],
  ["bestSellers", "Best seller per farm"],
];
// Three admin panels share one request; the two sales panels share another.
const ENDPOINT = {
  sales: "sales",
  days: "sales",
  popular: "popular",
  orders: "orders",
  stock: "stock",
  inactive: "admin",
  neverOrdered: "admin",
  bestSellers: "admin",
};
// S13 for an admin: every panel starts hidden, and a panel that is shown is the one that asks the
// database for its rows. `started` keeps one request per endpoint, because two panels can share
// one. A range change is a page load, so nothing here has to refresh on a date change.
export default function AdminReports({ from, to }) {
  const [shown, setShown] = useState([]);
  const [cache, setCache] = useState({});
  const started = useRef(new Set());

  useEffect(() => {
    const targets = [...new Set(shown.map((key) => ENDPOINT[key]))].filter(
      (endpoint) => !started.current.has(endpoint),
    );

    async function load(endpoint) {
      try {
        const res = await fetch(`/api/reports/${endpoint}?from=${from}&to=${to}`);
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error?.message ?? "Could not load this panel.");
        setCache((c) => ({ ...c, [endpoint]: { value: body } }));
      } catch (error) {
        setCache((c) => ({ ...c, [endpoint]: { error: error.message } }));
      }
    }

    for (const endpoint of targets) {
      started.current.add(endpoint);
      setCache((c) => ({ ...c, [endpoint]: { loading: true } }));
      load(endpoint);
    }
  }, [shown, from, to]);

  const toggle = (key) =>
    setShown((current) =>
      current.includes(key) ? current.filter((k) => k !== key) : [...current, key],
    );

  return (
    <div className="stack">
      <p className="muted small">
        Tick Show on a panel to load it. Only panels you show ask the database.
      </p>
      {PANELS.map(([key, label]) => {
        const entry = cache[ENDPOINT[key]];
        const on = shown.includes(key);
        return (
          <section className="panel" key={key}>
            <div className="panel-head">
              <h2 className="panel-title">{label}</h2>
              <label className="toggle">
                <input type="checkbox" checked={on} onChange={() => toggle(key)} />
                Show
              </label>
            </div>
            {on && !entry && <p className="muted">Waiting for the range.</p>}
            {on && entry?.loading && (
              <p className="muted" role="status">
                Loading…
              </p>
            )}
            {on && entry?.error && (
              <p className="alert" role="alert">
                {entry.error}
              </p>
            )}
            {on && entry?.value && <PanelBody name={key} data={entry.value} />}
          </section>
        );
      })}
    </div>
  );
}
