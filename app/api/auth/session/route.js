import { publicUser, requireRole } from "@/lib/auth";
import { route } from "@/lib/http";

// A5. What the page shell needs: who is signed in, their role and (for a farmer) the farms
// they may act for.
export const GET = route(async () => {
  const user = await requireRole();
  return Response.json({ user: publicUser(user) });
});
