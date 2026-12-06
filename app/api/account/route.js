import bcrypt from "bcryptjs";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, isDuplicate, jsonBody, route } from "@/lib/http";

// A6. A signed-in user edits their own profile (Q41). A password change needs the current
// password, so a stolen session cannot lock the owner out.
export const PATCH = route(async (req) => {
  const user = await requireRole();
  const body = await jsonBody(req);

  const fullName = String(body.fullName ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const currentPassword = String(body.currentPassword ?? "");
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
    if (!currentPassword) fields.currentPassword = "Enter your current password.";
  }
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  let hash = null;
  if (newPassword) {
    const [[row]] = await db.query("SELECT password_hash FROM users WHERE id = ?", [user.id]);
    if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
      throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", {
        currentPassword: "That password is not correct.",
      });
    }
    hash = await bcrypt.hash(newPassword, 10);
  }

  try {
    if (hash) {
      await db.query(
        "UPDATE users SET full_name = ?, phone = ?, email = ?, password_hash = ? WHERE id = ?",
        [fullName, phone, email, hash, user.id],
      );
    } else {
      await db.query("UPDATE users SET full_name = ?, phone = ?, email = ? WHERE id = ?", [
        fullName,
        phone,
        email,
        user.id,
      ]);
    }
  } catch (err) {
    if (isDuplicate(err)) {
      throw new ApiError(409, "CONFLICT", "That email is already registered.", {
        email: "Already registered.",
      });
    }
    throw err;
  }

  return Response.json({ user: { id: user.id, email, fullName, phone, role: user.role } });
});
