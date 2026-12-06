import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import UserForm from "../../../user-form";
import { currentUser } from "@/lib/auth";
import { getUserById } from "@/lib/users";

// S17. Admin only. A missing id is 404, the same answer as everywhere else.
export default async function StaffUserPage({ params }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/staff/legs");

  const id = Number((await params).id);
  const account = Number.isInteger(id) && id > 0 ? await getUserById(id) : null;
  if (!account) notFound();

  return (
    <main>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/staff/users">← Accounts</Link>
      </nav>
      <div className="page-head">
        <h1>{account.full_name}</h1>
        <p className="page-lede">Edit the name, email and phone this account signs in with, or set a new password.</p>
      </div>
      <UserForm user={account} />
    </main>
  );
}
