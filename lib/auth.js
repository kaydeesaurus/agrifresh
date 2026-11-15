import { db } from "./db";
import { ApiError } from "./http";
import { readSession } from "./session";

// The token says who signed in; the row says whether they still may. Every request re-reads
// the user so a deactivated account loses access without waiting for the cookie to expire.
export async function currentUser() {
  const session = await readSession();
  if (!session) return null;
  const [rows] = await db.query(
    "SELECT id, email, full_name, role, is_active FROM users WHERE id = ?",
    [session.id],
  );
  const user = rows[0];
  if (!user || !user.is_active) return null;
  if (user.role === "farmer") {
    const [farms] = await db.query(
      "SELECT farm_id FROM farm_members WHERE user_id = ? ORDER BY farm_id",
      [user.id],
    );
    user.farms = farms.map((r) => r.farm_id);
  }
  return user;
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
  ...(u.farms && { farms: u.farms }),
});
