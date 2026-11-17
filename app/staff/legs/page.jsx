import Link from "next/link";
import { redirect } from "next/navigation";
import StatusChip from "../../status-chip";
import { currentUser } from "@/lib/auth";
import { LEG_STATUSES, listLegs } from "@/lib/legs";
import { money, toCents } from "@/lib/money";

// S8. The leg queue: oldest first, because the queue is worked from the front (FR-33). Farm column
// only for an admin, who sees every farm (FR-39); a farmer sees only their own farms.
export default async function StaffLegsPage({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  const params = await searchParams;
  const status = LEG_STATUSES.includes(params.status) ? params.status : undefined;
  // shortcut: the page shows the oldest 100 of a status; L1 has no paging, so the rest are reached
  // by narrowing with a status tab. Add offset paging to L1 when a longer queue must be browsed.
  const legs = await listLegs(user, { status, limit: 100 });

  return (
    <main>
      <h1>Legs</h1>

      <nav style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <Link href="/staff/legs" aria-current={status ? undefined : "page"}>
          All
        </Link>
        {LEG_STATUSES.map((value) => (
          <Link
            key={value}
            href={`/staff/legs?status=${value}`}
            aria-current={status === value ? "page" : undefined}
            style={{ textTransform: "capitalize" }}
          >
            {value}
          </Link>
        ))}
      </nav>

      {legs.length === 0 ? (
        <p>No legs in this queue.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.95em" }}>
          <thead>
            <tr>
              <th align="left">Leg</th>
              {user.role === "admin" && <th align="left">Farm</th>}
              <th align="left">Customer</th>
              <th align="right">Items</th>
              <th align="right">Total</th>
              <th align="left">Status</th>
              <th align="left">Placed</th>
            </tr>
          </thead>
          <tbody>
            {legs.map((leg) => (
              <tr key={leg.id} style={{ borderTop: "1px solid #e3e9e0" }}>
                <td>
                  <Link href={`/staff/legs/${leg.id}`}>#{leg.id}</Link>
                </td>
                {user.role === "admin" && <td>{leg.farm.name}</td>}
                <td>{leg.customer.name}</td>
                <td align="right">{leg.lineCount}</td>
                <td align="right">{money(toCents(leg.total))}</td>
                <td>
                  <StatusChip status={leg.status} />
                </td>
                <td>{String(leg.createdAt).slice(0, 16)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {legs.length === 100 && (
        <p style={{ fontSize: "0.9em", color: "#6b6b6b" }}>Showing the oldest 100. Narrow it with a status tab.</p>
      )}
    </main>
  );
}
