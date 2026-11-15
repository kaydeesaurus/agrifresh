import bcrypt from "bcryptjs";
import { accountFields } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, isDuplicate, jsonBody, route } from "@/lib/http";
import { createSession } from "@/lib/session";

// A2. User, farm and membership are one transaction: a half-registered farmer must be
// impossible, not merely unlikely (FR-09).
export const POST = route(async (req) => {
  const body = await jsonBody(req);
  const { email, password, fullName, phone, fields } = accountFields(body);
  const farmName = String(body.farmName ?? "").trim();
  const farmAddress = String(body.farmAddress ?? "").trim();
  const farmPhone = String(body.farmPhone ?? "").trim();

  if (!farmName || farmName.length > 120) fields.farmName = "Required, up to 120 characters.";
  if (!farmAddress || farmAddress.length > 255) fields.farmAddress = "Required, up to 255 characters.";
  if (!farmPhone || farmPhone.length > 20) fields.farmPhone = "Required, up to 20 characters.";
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  const hash = await bcrypt.hash(password, 10);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [user] = await conn.query(
      "INSERT INTO users (email, password_hash, full_name, phone, role) VALUES (?, ?, ?, ?, 'farmer')",
      [email, hash, fullName, phone],
    );
    const [farm] = await conn.query(
      "INSERT INTO farms (name, address, phone) VALUES (?, ?, ?)",
      [farmName, farmAddress, farmPhone],
    );
    await conn.query("INSERT INTO farm_members (farm_id, user_id) VALUES (?, ?)", [
      farm.insertId,
      user.insertId,
    ]);
    await conn.commit();
    await createSession({ id: user.insertId, role: "farmer" });
    return Response.json(
      {
        user: { id: user.insertId, email, fullName, role: "farmer" },
        farm: { id: farm.insertId, name: farmName },
      },
      { status: 201 },
    );
  } catch (err) {
    await conn.rollback();
    if (isDuplicate(err)) {
      throw new ApiError(409, "CONFLICT", "That email is already registered.", {
        email: "Already registered.",
      });
    }
    throw err;
  } finally {
    conn.release();
  }
});
