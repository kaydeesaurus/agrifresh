import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { ApiError, isDuplicate, jsonBody, route } from "@/lib/http";

// A1. Self-service accounts are always customers; a farmer self-registers through A2 and an
// admin is seed-only (FR-01, FR-09).
export const POST = route(async (req) => {
  const body = await jsonBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const fullName = String(body.fullName ?? "").trim();
  const phone = String(body.phone ?? "").trim();

  const fields = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) fields.email = "Enter a valid email address.";
  if (password.length < 8) fields.password = "At least 8 characters.";
  if (!fullName || fullName.length > 120) fields.fullName = "Required, up to 120 characters.";
  if (!phone || phone.length > 20) fields.phone = "Required, up to 20 characters.";
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  const hash = await bcrypt.hash(password, 10);
  try {
    const [result] = await db.query(
      "INSERT INTO users (email, password_hash, full_name, phone, role) VALUES (?, ?, ?, ?, 'customer')",
      [email, hash, fullName, phone],
    );
    return Response.json(
      { user: { id: result.insertId, email, fullName, role: "customer" } },
      { status: 201 },
    );
  } catch (err) {
    if (isDuplicate(err)) {
      throw new ApiError(409, "CONFLICT", "That email is already registered.", {
        email: "Already registered.",
      });
    }
    throw err;
  }
});
