import Link from "next/link";
import { redirect } from "next/navigation";
import FilterSelect from "../filter-select";
import Pager, { PAGE_SIZE } from "../pager";
import StatusChip from "../../status-chip";
import { currentUser } from "@/lib/auth";
import { LEG_STATUSES, countLegs, listLegs } from "@/lib/legs";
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
  const total = await countLegs(user, { status });
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number(params.page)) || 1), lastPage);
  const legs = await listLegs(user, { status, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });

  return (
    <main>
      <div className="page-head">
        <h1>Legs</h1>
        <p className="page-lede">Oldest first. Work the queue from the front.</p>
      </div>

      <form method="get" action="/staff/legs" className="filter-bar mb-16">
        <FilterSelect
          name="status"
          label="Status"
          value={status ?? ""}
          options={[["", "All"], ...LEG_STATUSES.map((s) => [s, s[0].toUpperCase() + s.slice(1)])]}
        />
        <noscript>
          <button className="btn btn-secondary" type="submit">
            Filter
          </button>
        </noscript>
      </form>

      {legs.length === 0 ? (
        <div className="empty">
          <h2>No legs in this queue</h2>
          <p>Another status may have work waiting.</p>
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

      <Pager path="/staff/legs" params={params} page={page} total={total} />
    </main>
  );
}
