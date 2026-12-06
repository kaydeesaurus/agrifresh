import { SiteFooter, SiteHeader } from "../site-chrome";
import { currentUser } from "@/lib/auth";
import { cartFor } from "@/lib/cart";

// One header and footer for every public page (Q41). The staff shell keeps its own rail.
export default async function SiteLayout({ children }) {
  const user = await currentUser();
  const cart = user?.role === "customer" ? await cartFor(user.id) : null;

  return (
    <div className="app-page">
      <SiteHeader user={user} cartCount={cart?.items.length ?? 0} />
      {children}
      <SiteFooter user={user} />
    </div>
  );
}
