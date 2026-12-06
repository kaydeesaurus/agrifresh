import Link from "next/link";
import { redirect } from "next/navigation";
import Pager, { PAGE_SIZE } from "../pager";
import { currentUser } from "@/lib/auth";
import { countFarms, listFarms } from "@/lib/farms";

// S14. The caller's farms, with the address and phone a pickup customer is shown (Q41). A farmer
// can add another farm they belong to; an admin adds one with no farmer attached.
export default async function StaffFarmsPage({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");
  const params = await searchParams;
  const q = String(params.q ?? "").trim().slice(0, 100);
  const total = await countFarms(user, q);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number(params.page)) || 1), lastPage);
  const farms = await listFarms(user, { q, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });

  return (
    <main>
      <div className="page-head page-head-wide">
        <div className="spread">
          <div>
            <h1>Farms</h1>
            <p className="page-lede">
              These details are shown to customers who collect an order from the farm.
            </p>
          </div>
          <Link className="btn btn-primary" href="/staff/farms/new">
            Add a farm
          </Link>
        </div>
      </div>

      <form method="get" action="/staff/farms" className="filter-bar mb-16">
        <label className="field filter-field">
          <span className="field-label">Search</span>
          <input
            className="input"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Farm name"
          />
        </label>
        <button className="btn btn-secondary" type="submit">
          Search
        </button>
      </form>

      {farms.length === 0 ? (
        <div className="empty">
          <h2>No farms in this list</h2>
          <p>{q ? "Try another name." : "Add a farm to start selling from it."}</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Your farms">
            <thead>
              <tr>
                <th scope="col">Farm</th>
                <th scope="col">Pickup address</th>
                <th scope="col">Phone</th>
                <th scope="col">
                  <span className="sr-only">Edit</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {farms.map((farm) => (
                <tr key={farm.id}>
                  <td data-label="Farm">{farm.name}</td>
                  <td data-label="Pickup address">{farm.address}</td>
                  <td data-label="Phone">{farm.phone}</td>
                  <td>
                    <Link
                      className="btn btn-secondary"
                      href={`/staff/farms/${farm.id}`}
                      aria-label={`Edit ${farm.name}`}
                    >
                      Edit details
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager path="/staff/farms" params={params} page={page} total={total} />
    </main>
  );
}
