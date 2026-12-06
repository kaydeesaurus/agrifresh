import { redirect } from "next/navigation";
import AccountForm from "../../account-form";
import { currentUser } from "@/lib/auth";

// S16. The signed-in user edits their own details (Q41). It sits in the public shell so the
// shared header and footer reach it like every other account screen.
export default async function AccountPage() {
  const user = await currentUser();
  if (!user) redirect("/login");

  return (
    <main id="main" className="wrap page-main">
      <div className="page-head">
        <h1>Your account</h1>
        <p className="page-lede">Update your details, or change your password.</p>
      </div>
      <AccountForm user={user} />
    </main>
  );
}
