import bcrypt from "bcryptjs";
import { db } from "./db";
import { ApiError } from "./http";
import { readSession } from "./session";

// The token says who signed in; the row says whether they still may. Every request re-reads
// the user so a deactivated account loses access without waiting for the cookie to expire.
export async function currentUser() {
  const session = await readSession();
  if (!session) return null;
  const [rows] = await db.query(
    "SELECT id, email, full_name, phone, role, is_active FROM users WHERE id = ?",
    [session.id],
  );
  const user = rows[0];
  if (!user || !user.is_active) return null;
  if (user.role === "farmer") {
    const [farms] = await db.query(
      `SELECT f.id, f.name FROM farm_members m JOIN farms f ON f.id = m.farm_id
       WHERE m.user_id = ? ORDER BY f.id`,
      [user.id],
    );
    user.farms = farms;
  }
  return user;
}

// A1 and A2 share these four fields; the farmer's farm fields are checked by its own route.
export function accountFields(body) {
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const fullName = String(body.fullName ?? "").trim();
  const phone = String(body.phone ?? "").trim();

  const fields = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) fields.email = "Enter a valid email address.";
  if (password.length < 8) fields.password = "At least 8 characters.";
  else if (bcrypt.truncates(password)) fields.password = "At most 72 characters.";
  if (!fullName || fullName.length > 120) fields.fullName = "Required, up to 120 characters.";
  if (!phone || phone.length > 20) fields.phone = "Required, up to 20 characters.";
  return { email, password, fullName, phone, fields };
}

// Call at the top of every protected handler. No roles means "any signed-in user".
export async function requireRole(...roles) {
  const user = await currentUser();
  if (!user) throw new ApiError(401, "AUTH_REQUIRED", "Sign in to continue.");
  if (roles.length > 0 && !roles.includes(user.role)) {
    throw new ApiError(403, "FORBIDDEN", "Your role cannot use this endpoint.");
  }
  return user;
}

export const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  fullName: u.full_name,
  role: u.role,
});
