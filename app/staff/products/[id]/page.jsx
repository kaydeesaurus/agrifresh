import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import ProductForm from "../../../product-form";
import { currentUser } from "@/lib/auth";
import { getProduct, listCategories, listFarmChoices } from "@/lib/catalog";

// S11. `new` creates, an id edits. A product outside the caller's farms is 404, not 403 (FR-46).
export default async function StaffProductPage({ params }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  const raw = (await params).id;
  const id = Number(raw);
  const editing = raw !== "new";
  const product = editing && Number.isInteger(id) && id > 0 ? await getProduct(id, user) : null;
  if (editing && !product) notFound();

  return (
    <main>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/staff/products">← Products</Link>
      </nav>
      <div className="page-head">
        <h1>{editing ? product.name : "New product"}</h1>
      </div>
      <ProductForm
        product={product}
        farms={await listFarmChoices(user)}
        categories={await listCategories()}
      />
    </main>
  );
}
