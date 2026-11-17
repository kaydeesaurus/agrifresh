import { requireRole } from "@/lib/auth";
import { getLeg } from "@/lib/legs";
import { ApiError, route } from "@/lib/http";

// L2. A member farmer, an admin, or the owning customer. Everyone else gets 404 (API-SPEC L2).
export const GET = route(async (req, { params }) => {
  const user = await requireRole();
  const id = Number((await params).id);
  const leg = Number.isInteger(id) && id > 0 ? await getLeg(id, user) : null;
  if (!leg) throw new ApiError(404, "NOT_FOUND", "Leg not found.");
  return Response.json({ leg });
});
