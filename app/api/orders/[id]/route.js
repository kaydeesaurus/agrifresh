import { requireRole } from "@/lib/auth";
import { getOrder } from "@/lib/legs";
import { ApiError, route } from "@/lib/http";

// O3. The order with its legs, as-ordered prices, fee, payment and history; a leg also carries its
// pickup window, which is null for delivery (Q39). Another customer's id is 404, not 403 (FR-62).
export const GET = route(async (req, { params }) => {
  const user = await requireRole();
  const id = Number((await params).id);
  const order = Number.isInteger(id) && id > 0 ? await getOrder(id, user) : null;
  if (!order) throw new ApiError(404, "NOT_FOUND", "Order not found.");
  return Response.json({ order });
});
