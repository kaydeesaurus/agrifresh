import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, jsonBody, route } from "@/lib/http";
import { getLeg, isStatus } from "@/lib/legs";

// L3. The only status-change entry point. The graph, the farm scope and the stock/payment effects
// all live in sp_advance_leg (Q11, FR-36); this handler validates the body, maps the signals to the
// documented codes, and returns the leg as it now reads.
export const POST = route(async (req, { params }) => {
  const user = await requireRole();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(404, "NOT_FOUND", "Leg not found.");

  const { toStatus } = await jsonBody(req);
  if (!isStatus(toStatus)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Unknown status.", { toStatus: "One of the seven statuses." });
  }

  const conn = await db.getConnection();
  try {
    await conn.query("CALL sp_advance_leg(?, ?, ?, ?)", [id, toStatus, user.id, user.role]);
  } catch (err) {
    if (err?.sqlState === "45000" && err.sqlMessage === "NOT_FOUND") {
      throw new ApiError(404, "NOT_FOUND", "Leg not found.");
    }
    if (err?.sqlState === "45000" && err.sqlMessage === "ILLEGAL_TRANSITION") {
      throw new ApiError(409, "ILLEGAL_TRANSITION", "That status change is not allowed.");
    }
    throw err;
  } finally {
    conn.release();
  }

  return Response.json({ leg: await getLeg(id, user) });
});
