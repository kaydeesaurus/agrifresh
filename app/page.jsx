import Link from "next/link";
import AddToCart from "./add-to-cart";
import SignOut from "./sign-out";
import { currentUser } from "@/lib/auth";
import { listCategories, listProducts } from "@/lib/catalog";

// S1. Server-rendered catalog: 24 per page, category chips are plain links, so the injection test
// and the page work without client JavaScript (D-7). No product detail page exists (Q30).
export default async function Home({ searchParams }) {
  const params = await searchParams;
  const categoryId = Number(params.categoryId) || undefined;
  const [catalog, categories, user] = await Promise.all([
    listProducts({ categoryId, page: Number(params.page) || 1 }),
    listCategories(),
    currentUser(),
  ]);

  const query = (page) =>
    `/?${categoryId ? `categoryId=${categoryId}&` : ""}page=${page}`;

  return (
    <main>
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 12,
          borderBottom: "1px solid #d8e0d5",
          paddingBottom: 8,
        }}
      >
        <strong>AgriFresh ▸ Catalog</strong>
        <nav style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
          {user?.role === "customer" && <Link href="/cart">Cart</Link>}
          {user?.role === "customer" && <Link href="/orders">Orders</Link>}
          {(user?.role === "farmer" || user?.role === "admin") && <Link href="/staff/legs">Legs</Link>}
          {user ? (
            <>
              <span>
                {user.full_name} ({user.role})
              </span>
              <SignOut />
            </>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link href="/register">Register</Link>
            </>
          )}
        </nav>
      </header>

      <h1>Fresh from the farm</h1>
      <p>
        {catalog.items.length} of {catalog.total} products
      </p>

      <nav style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <Link href="/" aria-current={categoryId ? undefined : "page"}>
          All
        </Link>
        {categories.map((c) => (
          <Link key={c.id} href={`/?categoryId=${c.id}`} aria-current={categoryId === c.id ? "page" : undefined}>
            {c.name}
          </Link>
        ))}
      </nav>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(15rem, 1fr))", gap: 16 }}>
        {catalog.items.map((p) => (
          <article
            key={p.id}
            style={{ border: "1px solid #d8e0d5", borderRadius: 8, padding: 12, display: "grid", gap: 6, alignContent: "start" }}
          >
            {/* Seed image paths have no files behind them in v1 (no public/), so this is the
                deterministic placeholder DESIGN asks for. Adding /public/images/products/*.jpg
                is what turns p.imageUrl back into a real <img>. */}
            <div
              aria-hidden="true"
              style={{
                height: 110,
                borderRadius: 6,
                background: "#e7eee4",
                display: "grid",
                placeItems: "center",
                fontSize: "1.5rem",
                color: "#5a7055",
                letterSpacing: 1,
              }}
            >
              {p.name.slice(0, 2).toUpperCase()}
            </div>
            <strong>{p.name}</strong>
            <span>{p.farm.name}</span>
            <span>
              ₱{p.price}/{p.unit}
            </span>
            <span>{p.stockQty} in stock</span>
            {p.description && (
              <details>
                <summary>Details</summary>
                <p>{p.description}</p>
              </details>
            )}
            <AddToCart productId={p.id} max={p.stockQty} available={p.available} role={user?.role} />
          </article>
        ))}
      </div>

      {catalog.totalPages > 1 && (
        <nav style={{ display: "flex", gap: 12, marginTop: 20, alignItems: "center" }}>
          {catalog.page > 1 && <Link href={query(catalog.page - 1)}>◀ Previous</Link>}
          <span>
            Page {catalog.page} of {catalog.totalPages}
          </span>
          {catalog.page < catalog.totalPages && <Link href={query(catalog.page + 1)}>Next ▶</Link>}
        </nav>
      )}
    </main>
  );
}
