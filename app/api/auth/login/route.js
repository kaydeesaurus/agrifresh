import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";
import { createSession } from "@/lib/session";

// A3. Unknown email and wrong password return the same body (FR-02), and the compare runs
// even when the user does not exist so the two paths take the same time.
const DUMMY_HASH = "$2a$10$7vTQayABj9JatV7yEyso6ebxLDnTSYOJoDpJ4qaMX.4uoMKzFSNUi";

export const POST = route(async (req) => {
  const body = await jsonBody(req);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  const fields = {};
  if (!email) fields.email = "Required.";
  if (!password) fields.password = "Required.";
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  const [rows] = await db.query(
    "SELECT id, email, full_name, role, is_active, password_hash FROM users WHERE email = ?",
    [email],
  );
  const user = rows[0];
  const matches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !matches || !user.is_active) {
    throw new ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }

  await createSession(user);
  return Response.json({
    user: { id: user.id, email: user.email, fullName: user.full_name, role: user.role },
  });
});
