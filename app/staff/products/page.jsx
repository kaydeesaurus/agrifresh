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
      <div className="page-head page-head-wide">
        <div className="spread">
          <div>
            <h1>Products</h1>
            <p className="page-lede">Active products appear in the catalog.</p>
          </div>
          <Link className="btn btn-primary" href="/staff/products/new">
            Add a product
          </Link>
        </div>
      </div>

      <nav className="chips mb-16" aria-label="Product status">
        {SHOWS.map(([value, label]) => (
          <Link
            key={value}
            className="chip"
            href={`/staff/products?show=${value}`}
            aria-current={show === value ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>

      {products.length === 0 ? (
        <div className="empty">
          <h2>No products in this list</h2>
          <p>Add a product, or switch to another status filter.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Products">
            <thead>
              <tr>
                <th scope="col">Product</th>
                {user.role === "admin" && <th scope="col">Farm</th>}
                <th scope="col">Category</th>
                <th scope="col">Unit</th>
                <th scope="col" className="num">
                  Price
                </th>
                <th scope="col" className="num">
                  Stock
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td data-label="Product">
                    <Link href={`/staff/products/${product.id}`}>{product.name}</Link>
                  </td>
                  {user.role === "admin" && <td data-label="Farm">{product.farm.name}</td>}
                  <td data-label="Category">{product.category?.name ?? "—"}</td>
                  <td data-label="Unit">{product.unit}</td>
                  <td className="num" data-label="Price">
                    {money(toCents(product.price))}
                  </td>
                  <td className="num" data-label="Stock">
                    {product.stockQty}
                  </td>
                  <td data-label="Status">{product.isActive ? "Active" : "Retired"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
