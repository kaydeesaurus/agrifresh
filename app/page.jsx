import { readdirSync } from "node:fs";
import path from "node:path";
import Link from "next/link";
import AddToCart from "./add-to-cart";
import { SiteFooter, SiteHeader } from "./site-chrome";
import { currentUser } from "@/lib/auth";
import { cartFor } from "@/lib/cart";
import { listCategories, listProducts } from "@/lib/catalog";
import { money, toCents } from "@/lib/money";

// S1. Server-rendered catalog: 24 per page, category chips are plain links, so the injection test
// and the page work without client JavaScript (D-7). No product detail page exists (Q30).
export default async function Home({ searchParams }) {
  const params = await searchParams;
  const categoryId = Number(params.categoryId) || undefined;
  const q = String(params.q ?? "").trim().slice(0, 100);
  const user = await currentUser();
  const [catalog, categories, cart] = await Promise.all([
    listProducts({ categoryId, q, page: Number(params.page) || 1 }),
    listCategories(),
    user?.role === "customer" ? cartFor(user.id) : null,
  ]);

  // Every control keeps the other filters and resets to page 1, so a search survives a chip
  // click and a category survives the next page.
  const link = ({ category = categoryId, search = q, page = 1 } = {}) => {
    const sp = new URLSearchParams();
    if (category) sp.set("categoryId", category);
    if (search) sp.set("q", search);
    if (page > 1) sp.set("page", page);
    const qs = sp.toString();
    return qs ? `/?${qs}` : "/";
  };

  const category = categories.find((c) => c.id === categoryId);
  const heading = q ? `Results for “${q}”` : category ? category.name : "All produce";
  const cartCount = cart?.items.length ?? 0;
  const images = imageFiles();

  return (
    <div className="app-page catalog-page">
      <SiteHeader user={user} cartCount={cartCount} current="catalog" />

      <main id="main">
        <section className="masthead wrap">
          <div className="masthead-copy">
            <p className="eyebrow">Leyte farms · cash on delivery</p>
            <h1>Fresh from the farm</h1>
            <p className="lede">
              Order vegetables, fruit and herbs directly from Leyte farms. Choose delivery to your
              door or pickup at the farm.
            </p>
            <ul className="facts">
              <li>Delivery or farm pickup</li>
              <li>Cash on delivery</li>
              <li>Grown in Leyte</li>
            </ul>
          </div>

          <div className="masthead-panel">
            <h2 className="panel-title">Find your produce</h2>
            <form className="search" method="get" action="/">
              {categoryId && <input type="hidden" name="categoryId" value={categoryId} />}
              <label className="search-field">
                <span className="field-label">Search produce or a farm</span>
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  maxLength={100}
                  placeholder="Pechay, lettuce, Abucay…"
                />
              </label>
              <button className="btn btn-primary" type="submit">
                Search
              </button>
            </form>
            <p className="panel-note">Search by vegetable, fruit or farm name.</p>
          </div>
        </section>

        <section className="catalog wrap" aria-labelledby="catalog-heading">
          <div className="catalog-bar">
            <div>
              <h2 id="catalog-heading">{heading}</h2>
              <p className="catalog-count">
                {catalog.items.length} of {catalog.total} products
              </p>
            </div>
            <nav className="chips" aria-label="Product categories">
              <Link
                className="chip"
                href={link({ category: "" })}
                aria-current={categoryId ? undefined : "page"}
              >
                All
              </Link>
              {categories.map((c) => (
                <Link
                  key={c.id}
                  className="chip"
                  href={link({ category: c.id })}
                  aria-current={categoryId === c.id ? "page" : undefined}
                >
                  {c.name}
                </Link>
              ))}
            </nav>
          </div>

          {catalog.items.length === 0 ? (
            <div className="empty">
              <h3>{q ? `Nothing matches “${q}”.` : "No products in this category yet."}</h3>
              <p>Try another search, or browse every category.</p>
              <Link className="btn btn-secondary" href={link({ category: "", search: "" })}>
                All categories
              </Link>
            </div>
          ) : (
            <ul className="grid">
              {catalog.items.map((p) => {
                const file = p.imageUrl ? p.imageUrl.split("/").pop() : null;
                const src = file && images.has(file) ? p.imageUrl : null;
                return (
                  <li key={p.id}>
                    <article className="card">
                      <div className="card-media">
                        {src ? (
                          // Drop real JPGs in public/images/products and the seed's image_url
                          // resolves here; until then the monogram is the deterministic placeholder.
                          <img
                            src={src}
                            alt={`${p.name} from ${p.farm.name}`}
                            width="400"
                            height="300"
                            loading="lazy"
                          />
                        ) : (
                          <span className="monogram" aria-hidden="true">
                            {initials(p.name)}
                          </span>
                        )}
                        <span className={p.available ? "stock" : "stock out"}>
                          {p.stockQty} in stock
                        </span>
                      </div>
                      <div className="card-body">
                        <p className="farm">{p.farm.name}</p>
                        <h3>{p.name}</h3>
                        <p className="price-row">
                          <span className="price">{money(toCents(p.price))}</span>
                          <span className="unit">/ {p.unit}</span>
                        </p>
                        {p.description && (
                          <details className="details">
                            <summary>Details</summary>
                            <p>{p.description}</p>
                          </details>
                        )}
                        <AddToCart
                          productId={p.id}
                          name={p.name}
                          max={p.stockQty}
                          available={p.available}
                          role={user?.role}
                        />
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}

          {catalog.totalPages > 1 && (
            <nav className="pagination" aria-label="Catalog pages">
              {catalog.page > 1 ? (
                <Link className="page-link" href={link({ page: catalog.page - 1 })} rel="prev">
                  Previous
                </Link>
              ) : (
                <span className="page-link disabled" aria-disabled="true">
                  Previous
                </span>
              )}
              {pageItems(catalog.page, catalog.totalPages).map((n, i) =>
                n === null ? (
                  <span key={`gap-${i}`} className="page-gap">
                    …
                  </span>
                ) : n === catalog.page ? (
                  <span key={n} className="page-link" aria-current="page">
                    {n}
                  </span>
                ) : (
                  <Link key={n} className="page-link" href={link({ page: n })}>
                    {n}
                  </Link>
                ),
              )}
              {catalog.page < catalog.totalPages ? (
                <Link className="page-link" href={link({ page: catalog.page + 1 })} rel="next">
                  Next
                </Link>
              ) : (
                <span className="page-link disabled" aria-disabled="true">
                  Next
                </span>
              )}
            </nav>
          )}
        </section>
      </main>

      <SiteFooter user={user} />
    </div>
  );
}

const initials = (name) => {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 ? words.slice(0, 2).map((word) => word[0]) : [name.slice(0, 2)])
    .join("")
    .toUpperCase();
};

// The seed points image_url at /images/products/<slug>.jpg. Files are optional in v1, so read
// the folder once and render a photo only when it exists — no 404s, no broken tiles.
function imageFiles() {
  try {
    return new Set(readdirSync(path.join(process.cwd(), "public", "images", "products")));
  } catch {
    return new Set();
  }
}

// 1 … current-1 current current+1 … last, with null marking an ellipsis.
function pageItems(current, total) {
  const keep = new Set(
    [1, total, current - 1, current, current + 1].filter((n) => n >= 1 && n <= total),
  );
  const numbers = [...keep].sort((a, b) => a - b);
  const items = [];
  numbers.forEach((n, i) => {
    if (i > 0 && n - numbers[i - 1] > 1) items.push(null);
    items.push(n);
  });
  return items;
}
