import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { existsSync } from "node:fs";
import path from "node:path";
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

  // The seed points image_url at a local file that may not be there; only preview one that is.
  const photo = Boolean(
    product?.imageUrl?.startsWith("/images/products/") &&
      existsSync(path.join(process.cwd(), "public", product.imageUrl)),
  );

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
        photo={photo}
        farms={await listFarmChoices(user)}
        categories={await listCategories()}
      />
    </main>
  );
}
