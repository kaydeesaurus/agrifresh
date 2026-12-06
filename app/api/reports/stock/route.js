import { requireRole } from "@/lib/auth";
import { route } from "@/lib/http";
import { stockAlerts } from "@/lib/reports";

// R4. The low-stock panel on its own, so the admin screen can load it when it is shown (FR-67).
export const GET = route(async () => {
  const user = await requireRole("farmer", "admin");
  return Response.json(await stockAlerts(user));
});
