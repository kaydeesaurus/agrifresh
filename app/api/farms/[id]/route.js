import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";

// F4. Farm details the customer sees at pickup (Q41). A farmer may edit only a farm they belong
// to; another farm's id is 404, not 403, so the response never confirms it exists (FR-04).
export const PATCH = route(async (req, { params }) => {
  const user = await requireRole("farmer", "admin");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, "NOT_FOUND", "Farm not found.");

  const [visible] = await db.query(
    user.role === "admin"
      ? "SELECT id FROM farms WHERE id = ?"
      : `SELECT f.id FROM farms f
         JOIN farm_members m ON m.farm_id = f.id AND m.user_id = ?
         WHERE f.id = ?`,
    user.role === "admin" ? [id] : [user.id, id],
  );
  if (visible.length === 0) throw new ApiError(404, "NOT_FOUND", "Farm not found.");

  const body = await jsonBody(req);
  const name = String(body.name ?? "").trim();
  const address = String(body.address ?? "").trim();
  const phone = String(body.phone ?? "").trim();

  const fields = {};
  if (!name || name.length > 120) fields.name = "Required, up to 120 characters.";
  if (!address || address.length > 255) fields.address = "Required, up to 255 characters.";
  if (!phone || phone.length > 20) fields.phone = "Required, up to 20 characters.";
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  await db.query("UPDATE farms SET name = ?, address = ?, phone = ? WHERE id = ?", [
    name,
    address,
    phone,
    id,
  ]);
  return Response.json({ farm: { id, name, address, phone } });
});
