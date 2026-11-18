import { requireRole } from "@/lib/auth";
import { getProduct, listProducts, productFields } from "@/lib/catalog";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";

// C1. Public: browsing needs no session (FR-22). Unknown or hostile filter values are not
// numbers, so they are ignored rather than reaching SQL -- the query itself is parameterised.
export const GET = route(async (req) => {
  const params = new URL(req.url).searchParams;
  return Response.json(
    await listProducts({
      categoryId: Number(params.get("categoryId")) || undefined,
      farmId: Number(params.get("farmId")) || undefined,
      page: Number(params.get("page")) || 1,
      q: params.get("q"),
    }),
  );
});

// P1. Farmer or admin only. A farmer may only add a product to a farm they belong to; another
// farm's id is 404, not 403, so the response never confirms the farm exists (FR-46).
export const POST = route(async (req) => {
  const user = await requireRole("farmer", "admin");
  const body = await jsonBody(req);
  const { values, fields } = productFields(body);

  const farmId = Number(body.farmId);
  if (!Number.isInteger(farmId) || farmId < 1) fields.farmId = "Required.";
  if (values.category_id != null) {
    const [categories] = await db.query("SELECT id FROM categories WHERE id = ?", [values.category_id]);
    if (categories.length === 0) fields.categoryId = "Unknown category.";
  }
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  if (user.role === "farmer" && !(user.farms ?? []).some((f) => Number(f.id) === farmId)) {
    throw new ApiError(404, "NOT_FOUND", "Farm not found.");
  }
  const [farms] = await db.query("SELECT id FROM farms WHERE id = ?", [farmId]);
  if (farms.length === 0) throw new ApiError(404, "NOT_FOUND", "Farm not found.");

  const columns = Object.keys(values);
  const [result] = await db.query(
    `INSERT INTO products (farm_id${columns.map((c) => `, ${c}`).join("")})
     VALUES (?${columns.map(() => ", ?").join("")})`,
    [farmId, ...columns.map((c) => values[c])],
  );
  return Response.json(await getProduct(result.insertId, user), { status: 201 });
});
