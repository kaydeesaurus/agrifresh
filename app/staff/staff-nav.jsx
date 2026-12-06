"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  ["/staff/legs", "Legs"],
  ["/staff/farms", "Farms"],
  ["/staff/products", "Products"],
  ["/staff/reports", "Reports"],
  ["/", "Catalog"],
];

// DESIGN.md §5: nav order mirrors the demo script, and the pending count on Legs is the only
// "notification". Client-side only to mark the current page (aria-current) and carry that count.
export default function StaffNav({ pending = 0, role }) {
  const path = usePathname();
  const current = (href) => (href === "/" ? path === "/" : path.startsWith(href));
  const items =
    role === "admin"
      ? [...ITEMS.slice(0, 4), ["/staff/users", "Accounts"], ["/", "Catalog"]]
      : ITEMS;

  return (
    <nav className="staff-nav" aria-label="Staff">
      {items.map(([href, label]) => (
        <Link
          key={href}
          className="nav-link"
          href={href}
          aria-current={current(href) ? "page" : undefined}
          aria-label={href === "/staff/legs" && pending > 0 ? `Legs, ${pending} pending` : undefined}
        >
          {label}
          {href === "/staff/legs" && pending > 0 && (
            <span className="nav-count" aria-hidden="true">
              {pending}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
