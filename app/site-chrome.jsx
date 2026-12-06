"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Brand from "./brand";
import SignOut from "./sign-out";

// C1. One public header and footer for the catalog and the customer screens, rendered once by the
// (site) layout. Presentational: the layout passes the session it already holds.
export function SiteHeader({ user = null, signedIn = Boolean(user), cartCount = 0, current }) {
  const path = usePathname();
  const page =
    current ??
    (path === "/"
      ? "catalog"
      : path.startsWith("/cart")
        ? "cart"
        : path.startsWith("/orders")
          ? "orders"
          : path.startsWith("/login")
            ? "login"
            : path.startsWith("/register")
              ? "register"
              : path.startsWith("/account")
                ? "account"
                : "");
  const customer = user?.role === "customer" || (signedIn && !user);
  const staff = user?.role === "farmer" || user?.role === "admin";

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-head">
        <div className="wrap head-row">
          <Link href="/" className="brand">
            <Brand />
          </Link>
          <nav className="site-nav" aria-label="Main">
            {signedIn && page !== "catalog" && (
              <Link className="nav-link" href="/">
                Catalog
              </Link>
            )}
            {customer && (
              <>
                <Link
                  className="nav-link"
                  href="/cart"
                  aria-current={page === "cart" ? "page" : undefined}
                >
                  Cart{cartCount ? ` (${cartCount})` : ""}
                </Link>
                <Link
                  className="nav-link"
                  href="/orders"
                  aria-current={page === "orders" ? "page" : undefined}
                >
                  Orders
                </Link>
              </>
            )}
            {staff && (
              <Link className="nav-link" href="/staff/legs">
                Staff Workspace
              </Link>
            )}
            {signedIn ? (
              <>
                {user?.full_name && (
                  <Link
                    className="nav-link user-name"
                    href="/account"
                    aria-current={page === "account" ? "page" : undefined}
                  >
                    {user.full_name}
                  </Link>
                )}
                <span className="sign-out">
                  <SignOut />
                </span>
              </>
            ) : (
              <>
                <Link
                  className="nav-link"
                  href="/login"
                  aria-current={page === "login" ? "page" : undefined}
                >
                  Log in
                </Link>
                <Link
                  className="btn btn-primary nav-register"
                  href="/register"
                  aria-current={page === "register" ? "page" : undefined}
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
    </>
  );
}

export function SiteFooter({ user = null, signedIn = Boolean(user) }) {
  return (
    <footer className="site-foot">
      <div className="wrap foot-row">
        <div>
          <p className="foot-brand">
            <Brand />
          </p>
          <p className="foot-note">
            Fresh produce from Leyte farms. Delivery or farm pickup, cash on delivery.
          </p>
        </div>
        <nav className="foot-links" aria-label="Footer">
          {!signedIn && <Link href="/login">Log in</Link>}
          {!signedIn && <Link href="/register">Register</Link>}
        </nav>
      </div>
    </footer>
  );
}
