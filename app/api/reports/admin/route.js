import { requireRole } from "@/lib/auth";
import { route } from "@/lib/http";
import { adminPanels } from "@/lib/reports";

// R5. The three subquery panels (FR-71). Admin only, enforced here and not by hiding the UI.
export const GET = route(async () => {
  await requireRole("admin");
  return Response.json(await adminPanels());
});
