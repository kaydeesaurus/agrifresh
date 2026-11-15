// One error envelope for every route (API-SPEC §3). A thrown ApiError becomes its documented
// status and code; anything else becomes a generic 500 with the detail left in the server log.
export class ApiError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function route(handler) {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = { code: err.code, message: err.message };
        if (err.fields) body.fields = err.fields;
        return Response.json({ error: body }, { status: err.status });
      }
      console.error(err);
      return Response.json(
        { error: { code: "INTERNAL", message: "Something went wrong." } },
        { status: 500 },
      );
    }
  };
}

export async function jsonBody(req) {
  return (await req.json().catch(() => null)) ?? {};
}

export const isDuplicate = (err) => err?.code === "ER_DUP_ENTRY";
