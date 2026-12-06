import Link from "next/link";
import { redirect } from "next/navigation";
import Pager, { PAGE_SIZE } from "../pager";
import { currentUser } from "@/lib/auth";
import { when } from "@/lib/datetime";
import { countUsers, searchUsers } from "@/lib/users";

// S17. Admin only: every account, searched by name, email or phone. Role and status are shown
// here; the edit form can change the profile details only (Q41).
export default async function StaffUsersPage({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/staff/legs");

  const params = await searchParams;
  const q = String(params.q ?? "").trim().slice(0, 100);
  const total = await countUsers(q);
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.floor(Number(params.page)) || 1), lastPage);
  const users = await searchUsers(q, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });

  return (
    <main>
      <div className="page-head">
        <h1>Accounts</h1>
        <p className="page-lede">Every customer, farmer and admin in one list.</p>
      </div>

      <form method="get" action="/staff/users" className="filter-bar mb-16">
        <label className="field filter-field">
          <span className="field-label">Search</span>
          <input
            className="input"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder="Name, email or phone"
          />
        </label>
        <button className="btn btn-secondary" type="submit">
          Search
        </button>
      </form>

      {users.length === 0 ? (
        <div className="empty">
          <h2>No accounts match</h2>
          <p>Try another name, email or phone.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Accounts">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Phone</th>
                <th scope="col">Role</th>
                <th scope="col">Status</th>
                <th scope="col">Joined</th>
                <th scope="col">
                  <span className="sr-only">Edit</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((row) => (
                <tr key={row.id}>
                  <td data-label="Name">{row.full_name}</td>
                  <td data-label="Email">{row.email}</td>
                  <td data-label="Phone">{row.phone}</td>
                  <td data-label="Role">{row.role}</td>
                  <td data-label="Status">{row.is_active ? "Active" : "Inactive"}</td>
                  <td data-label="Joined">{when(row.created_at, { dateOnly: true })}</td>
                  <td>
                    <Link
                      className="btn btn-secondary"
                      href={`/staff/users/${row.id}`}
                      aria-label={`Edit ${row.full_name}`}
                    >
                      Edit
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager path="/staff/users" params={params} page={page} total={total} />
    </main>
  );
}
