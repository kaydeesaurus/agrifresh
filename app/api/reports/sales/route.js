import { requireRole } from "@/lib/auth";
import { ApiError, route } from "@/lib/http";
import { parseRange, salesReport } from "@/lib/reports";

// R1. Sales totals for a range; a farmer sees their farms, an admin every farm (FR-65, FR-68).
export const GET = route(async (req) => {
  const user = await requireRole("farmer", "admin");
  const range = parseRange(Object.fromEntries(new URL(req.url).searchParams));
  if (range.error) throw new ApiError(400, "VALIDATION_ERROR", range.error);
  return Response.json(await salesReport(user, range));
});
