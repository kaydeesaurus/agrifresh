import { route } from "@/lib/http";
import { clearSession } from "@/lib/session";

// A4. The token is stateless, so signing out is deleting the cookie.
export const POST = route(async () => {
  await clearSession();
  return new Response(null, { status: 204 });
});
