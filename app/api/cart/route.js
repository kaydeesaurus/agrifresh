import { requireRole } from "@/lib/auth";
import { cartFor } from "@/lib/cart";
import { route } from "@/lib/http";

// K1. The cart is persisted in the database, so it survives navigation and re-login (FR-20).
export const GET = route(async () => {
  const user = await requireRole("customer");
  return Response.json(await cartFor(user.id));
});
