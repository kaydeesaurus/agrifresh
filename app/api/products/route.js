import { listProducts } from "@/lib/catalog";
import { route } from "@/lib/http";

// C1. Public: browsing needs no session (FR-22). Unknown or hostile filter values are not
// numbers, so they are ignored rather than reaching SQL -- the query itself is parameterised.
export const GET = route(async (req) => {
  const params = new URL(req.url).searchParams;
  return Response.json(
    await listProducts({
      categoryId: Number(params.get("categoryId")) || undefined,
      farmId: Number(params.get("farmId")) || undefined,
      page: Number(params.get("page")) || 1,
    }),
  );
});
