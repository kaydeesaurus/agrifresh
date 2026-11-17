import { requireRole } from "@/lib/auth";
import { ApiError, route } from "@/lib/http";
import { parseRange, popularReport } from "@/lib/reports";

// R3. Products ranked by quantity, read from the view (FR-66, BR-26).
export const GET = route(async (req) => {
  const user = await requireRole("farmer", "admin");
  const range = parseRange(Object.fromEntries(new URL(req.url).searchParams));
  if (range.error) throw new ApiError(400, "VALIDATION_ERROR", range.error);
  return Response.json(await popularReport(user, range));
});
