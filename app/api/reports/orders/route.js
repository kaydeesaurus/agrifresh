import { requireRole } from "@/lib/auth";
import { ApiError, route } from "@/lib/http";
import { ordersReport, parseRange } from "@/lib/reports";

// R2. One row per leg with its amount for the range (FR-64).
export const GET = route(async (req) => {
  const user = await requireRole("farmer", "admin");
  const range = parseRange(Object.fromEntries(new URL(req.url).searchParams));
  if (range.error) throw new ApiError(400, "VALIDATION_ERROR", range.error);
  return Response.json(await ordersReport(user, range));
});
