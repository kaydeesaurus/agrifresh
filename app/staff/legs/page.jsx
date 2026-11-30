import Link from "next/link";
import { redirect } from "next/navigation";
import StatusChip from "../../status-chip";
import { currentUser } from "@/lib/auth";
import { LEG_STATUSES, listLegs } from "@/lib/legs";
import { when } from "@/lib/datetime";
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
      <div className="page-head">
        <h1>Legs</h1>
        <p className="page-lede">Oldest first. Work the queue from the front.</p>
      </div>

      <nav className="chips mb-16" aria-label="Leg status">
        <Link className="chip" href="/staff/legs" aria-current={status ? undefined : "page"}>
          All
        </Link>
        {LEG_STATUSES.map((value) => (
          <Link
            key={value}
            className="chip"
            href={`/staff/legs?status=${value}`}
            aria-current={status === value ? "page" : undefined}
          >
            {value}
          </Link>
        ))}
      </nav>

      {legs.length === 0 ? (
        <div className="empty">
          <h2>No legs in this queue</h2>
          <p>Another status tab may have work waiting.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Leg queue">
            <thead>
              <tr>
                <th scope="col">Leg</th>
                {user.role === "admin" && <th scope="col">Farm</th>}
                <th scope="col">Customer</th>
                <th scope="col" className="num">
                  Items
                </th>
                <th scope="col" className="num">
                  Total
                </th>
                <th scope="col">Status</th>
                <th scope="col">Placed</th>
              </tr>
            </thead>
            <tbody>
              {legs.map((leg) => (
                <tr key={leg.id}>
                  <td data-label="Leg">
                    <Link href={`/staff/legs/${leg.id}`}>#{leg.id}</Link>
                  </td>
                  {user.role === "admin" && <td data-label="Farm">{leg.farm.name}</td>}
                  <td data-label="Customer">{leg.customer.name}</td>
                  <td className="num" data-label="Items">
                    {leg.lineCount}
                  </td>
                  <td className="num" data-label="Total">
                    {money(toCents(leg.total))}
                  </td>
                  <td data-label="Status">
                    <StatusChip status={leg.status} />
                  </td>
                  <td data-label="Placed">{when(leg.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {legs.length === 100 && (
        <p className="muted small mt-12">
          Showing the oldest 100. Narrow it with a status tab.
        </p>
      )}
    </main>
  );
}
