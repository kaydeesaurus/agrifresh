import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";

// F2. A farmer's new farm is theirs from the first insert, so adding one never leaves a farm they
// cannot see; an admin adds a farm with no farmer attached yet (Q41).
export const POST = route(async (req) => {
  const user = await requireRole("farmer", "admin");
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

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [inserted] = await conn.query(
      "INSERT INTO farms (name, address, phone) VALUES (?, ?, ?)",
      [name, address, phone],
    );
    if (user.role === "farmer") {
      await conn.query("INSERT INTO farm_members (farm_id, user_id) VALUES (?, ?)", [
        inserted.insertId,
        user.id,
      ]);
    }
    await conn.commit();
    return Response.json(
      { farm: { id: inserted.insertId, name, address, phone } },
      { status: 201 },
    );
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
});
