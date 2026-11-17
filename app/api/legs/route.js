import { requireRole } from "@/lib/auth";
import { isStatus, listLegs } from "@/lib/legs";
import { ApiError, route } from "@/lib/http";

// L1. The farmer queue (admin sees every farm). Filters are the status and one permitted farm;
// a farm outside the caller's scope is a 404, never an empty list that hints it exists.
export const GET = route(async (req) => {
  const user = await requireRole("farmer", "admin");
  const params = new URL(req.url).searchParams;

  const status = params.get("status") || undefined;
  if (status && !isStatus(status)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Unknown status.", { status: "One of the seven statuses." });
  }

  const rawFarm = params.get("farmId");
  let farmId;
  if (rawFarm !== null && rawFarm !== "") {
    farmId = Number(rawFarm);
    if (!Number.isInteger(farmId) || farmId < 1) {
      throw new ApiError(400, "VALIDATION_ERROR", "farmId must be a farm id.", { farmId: "A farm id." });
    }
  }

  const legs = await listLegs(user, { status, farmId });
  if (legs === null) throw new ApiError(404, "NOT_FOUND", "Farm not found.");
  return Response.json({ legs });
});
