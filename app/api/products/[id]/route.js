import { requireRole } from "@/lib/auth";
import { getProduct, productFields } from "@/lib/catalog";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";

// P2. Any subset of the editable fields. Scope and existence are one 404, so a farmer never learns
// that another farm's product exists (FR-46). Retiring is `isActive: false`: a product is never
// deleted, so there is no DELETE route (FR-45, Q10, BR-18).
export const PATCH = route(async (req, { params }) => {
  const user = await requireRole("farmer", "admin");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, "NOT_FOUND", "Product not found.");
  if (!(await getProduct(id, user))) throw new ApiError(404, "NOT_FOUND", "Product not found.");

  const body = await jsonBody(req);
  const { values, fields } = productFields(body, true);
  if (values.category_id != null) {
    const [categories] = await db.query("SELECT id FROM categories WHERE id = ?", [values.category_id]);
    if (categories.length === 0) fields.categoryId = "Unknown category.";
  }
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }
  const columns = Object.keys(values);
  if (columns.length === 0) throw new ApiError(400, "VALIDATION_ERROR", "Nothing to update.");

  await db.query(
    `UPDATE products SET ${columns.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`,
    [...columns.map((c) => values[c]), id],
  );
  return Response.json(await getProduct(id, user));
});
