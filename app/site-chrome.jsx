import Link from "next/link";
import SignOut from "./sign-out";

// C1. One public header and footer for the catalog and the customer screens. Presentational: the
// page passes the session it already holds, so a client screen can use the same chrome.
export function SiteHeader({ user = null, signedIn = Boolean(user), cartCount = 0, current = "" }) {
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
            AgriFresh
          </Link>
          <nav className="site-nav" aria-label="Account">
            {signedIn && current !== "catalog" && (
              <Link className="nav-link" href="/">
                Catalog
              </Link>
            )}
            {customer && (
              <>
                <Link
                  className="nav-link"
                  href="/cart"
                  aria-current={current === "cart" ? "page" : undefined}
                >
                  Cart{cartCount ? ` (${cartCount})` : ""}
                </Link>
                <Link
                  className="nav-link"
                  href="/orders"
                  aria-current={current === "orders" ? "page" : undefined}
                >
                  Orders
                </Link>
              </>
            )}
            {staff && (
              <Link className="nav-link" href="/staff/legs">
                Legs
              </Link>
            )}
            {signedIn ? (
              <>
                {user?.full_name && <span className="user-name">{user.full_name}</span>}
                <span className="sign-out">
                  <SignOut />
                </span>
              </>
            ) : (
              <>
                <Link
                  className="nav-link"
                  href="/login"
                  aria-current={current === "login" ? "page" : undefined}
                >
                  Log in
                </Link>
                <Link
                  className="btn btn-primary nav-register"
                  href="/register"
                  aria-current={current === "register" ? "page" : undefined}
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
  const customer = user?.role === "customer" || (signedIn && !user);

  return (
    <footer className="site-foot">
      <div className="wrap foot-row">
        <div>
          <p className="foot-brand">AgriFresh</p>
          <p className="foot-note">
            Fresh produce from Leyte farms. Delivery or farm pickup, cash on delivery.
          </p>
        </div>
        <nav className="foot-links" aria-label="Footer">
          <Link href="/">Catalog</Link>
          {customer && <Link href="/cart">Cart</Link>}
          {customer && <Link href="/orders">Orders</Link>}
          {!signedIn && <Link href="/login">Log in</Link>}
          {!signedIn && <Link href="/register">Register</Link>}
        </nav>
      </div>
    </footer>
  );
}
