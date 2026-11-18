import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { listManagedProducts } from "@/lib/catalog";
import { money, toCents } from "@/lib/money";

const SHOWS = [
  ["active", "Active"],
  ["retired", "Retired"],
  ["all", "All"],
];

// S10. The product list: active by default, because that is what the catalog shows. Farm column
// only for an admin, who sees every farm (FR-39); a farmer sees only their own (FR-46).
export default async function StaffProductsPage({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  const params = await searchParams;
  const show = SHOWS.some(([value]) => value === params.show) ? params.show : "active";
  const products = await listManagedProducts(user, show);

  return (
    <main>
      <h1>Products</h1>
      <p>
        <Link href="/staff/products/new">Add a product</Link>
      </p>

      <nav style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        {SHOWS.map(([value, label]) => (
          <Link
            key={value}
            href={`/staff/products?show=${value}`}
            aria-current={show === value ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>

      {products.length === 0 ? (
        <p>No products in this list.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.95em" }}>
          <thead>
            <tr>
              <th align="left">Product</th>
              {user.role === "admin" && <th align="left">Farm</th>}
              <th align="left">Category</th>
              <th align="left">Unit</th>
              <th align="right">Price</th>
              <th align="right">Stock</th>
              <th align="left">Status</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id} style={{ borderTop: "1px solid #e3e9e0" }}>
                <td>
                  <Link href={`/staff/products/${product.id}`}>{product.name}</Link>
                </td>
                {user.role === "admin" && <td>{product.farm.name}</td>}
                <td>{product.category?.name ?? "—"}</td>
                <td>{product.unit}</td>
                <td align="right">{money(toCents(product.price))}</td>
                <td align="right">{product.stockQty}</td>
                <td>{product.isActive ? "Active" : "Retired"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
