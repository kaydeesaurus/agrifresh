import Link from "next/link";
import Brand from "../brand";
import SignOut from "../sign-out";
import StaffNav from "./staff-nav";
import { currentUser } from "@/lib/auth";
import { pendingLegCount } from "@/lib/legs";

// C2. The staff shell: a left rail at desktop, top tabs below 1024. Each page does its own sign-in
// redirect; the rail only names whoever the session already holds.
export default async function StaffLayout({ children }) {
  const user = await currentUser();
  const pending = user && user.role !== "customer" ? await pendingLegCount(user) : 0;

  return (
    <div className="app-page">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <div className="staff-shell">
        <aside className="staff-rail">
          <Link href="/" className="brand">
            <Brand />
          </Link>
          <StaffNav pending={pending} role={user?.role} />
          <p className="staff-note">Staff workspace</p>
          {user && (
            <div className="staff-user">
              <span className="staff-avatar" aria-hidden="true">
                {user.full_name?.[0]?.toUpperCase() ?? "?"}
              </span>
              <span className="staff-id">
                <Link href="/account">{user.full_name}</Link>
                <span className="role-badge">{user.role}</span>
              </span>
              <span className="sign-out">
                <SignOut />
              </span>
            </div>
          )}
        </aside>
        <div className="staff-main" id="main">
          {children}
        </div>
      </div>
    </div>
  );
}
