import bcrypt from "bcryptjs";
import { accountFields } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, isDuplicate, jsonBody, route } from "@/lib/http";
import { createSession } from "@/lib/session";

// A1. Self-service accounts are always customers; a farmer self-registers through A2 and an
// admin is seed-only (FR-01, FR-09). A 201 signs the new account in.
export const POST = route(async (req) => {
  const body = await jsonBody(req);
  const { email, password, fullName, phone, fields } = accountFields(body);
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  const hash = await bcrypt.hash(password, 10);
  try {
    const [result] = await db.query(
      "INSERT INTO users (email, password_hash, full_name, phone, role) VALUES (?, ?, ?, ?, 'customer')",
      [email, hash, fullName, phone],
    );
    await createSession({ id: result.insertId, role: "customer" });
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
