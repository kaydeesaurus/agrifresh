import bcrypt from "bcryptjs";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, isDuplicate, jsonBody, route } from "@/lib/http";

// A7. An admin edits another account's profile details and can reset its password (Lead order).
// Role and is_active stay outside the app's grants (Q41), so this route cannot promote or disable
// anyone.
export const PATCH = route(async (req, { params }) => {
  await requireRole("admin");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, "NOT_FOUND", "Account not found.");

  const body = await jsonBody(req);
  const fullName = String(body.fullName ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const newPassword = String(body.newPassword ?? "");

  const fields = {};
  if (!fullName || fullName.length > 120) fields.fullName = "Required, up to 120 characters.";
  if (!phone || phone.length > 20) fields.phone = "Required, up to 20 characters.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    fields.email = "Enter a valid email address.";
  }
  if (newPassword) {
    if (newPassword.length < 8) fields.newPassword = "At least 8 characters.";
    else if (bcrypt.truncates(newPassword)) fields.newPassword = "At most 72 characters.";
  }
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  const [exists] = await db.query("SELECT id FROM users WHERE id = ?", [id]);
  if (exists.length === 0) throw new ApiError(404, "NOT_FOUND", "Account not found.");

  const hash = newPassword ? await bcrypt.hash(newPassword, 10) : null;

  try {
    if (hash) {
      await db.query(
        "UPDATE users SET full_name = ?, phone = ?, email = ?, password_hash = ? WHERE id = ?",
        [fullName, phone, email, hash, id],
      );
    } else {
      await db.query("UPDATE users SET full_name = ?, phone = ?, email = ? WHERE id = ?", [
        fullName,
        phone,
        email,
        id,
      ]);
    }
  } catch (error) {
    if (isDuplicate(error)) {
      throw new ApiError(409, "EMAIL_TAKEN", "Another account uses this email.", {
        email: "Another account uses this email.",
      });
    }
    throw error;
  }

  return Response.json({ user: { id, fullName, phone, email } });
});
