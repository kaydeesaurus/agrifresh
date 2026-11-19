import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, isDuplicate, jsonBody, route } from "@/lib/http";

// S1. The bookable windows of one farm: active and not yet started (FR-49, FR-51). Capacity is
// informational only and is never decremented (OI-5). Public, like the catalog.
export const GET = route(async (req) => {
  const params = new URL(req.url).searchParams;
  const farmId = Number(params.get("farmId"));
  const type = params.get("type");
  const date = params.get("date");

  if (!Number.isInteger(farmId) || farmId < 1) {
    throw new ApiError(400, "VALIDATION_ERROR", "farmId is required.", { farmId: "Required." });
  }
  if (type && !["delivery", "pickup"].includes(type)) {
    throw new ApiError(400, "VALIDATION_ERROR", "type is delivery or pickup.", { type: "delivery or pickup." });
  }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new ApiError(400, "VALIDATION_ERROR", "date must be YYYY-MM-DD.", { date: "YYYY-MM-DD." });
  }

  const [rows] = await db.query(
    `SELECT id, type, slot_date, start_time, end_time, fee, capacity
     FROM pickup_slots
     WHERE farm_id = ? AND is_active = 1 AND TIMESTAMP(slot_date, start_time) > NOW()
       ${type ? "AND type = ?" : ""}${date ? " AND slot_date = ?" : ""}
     ORDER BY slot_date, start_time, type`,
    [farmId, ...(type ? [type] : []), ...(date ? [date] : [])],
  );

  return Response.json(
    rows.map((r) => ({
      id: r.id,
      type: r.type,
      slotDate: r.slot_date,
      startTime: r.start_time,
      endTime: r.end_time,
      fee: r.fee,
      capacity: r.capacity,
    })),
  );
});

// F2. Farmer or admin only. A farmer may only add a window to a farm they belong to; another
// farm's id is 404, not 403, so the response never confirms the farm exists (FR-62). Pickup only:
// a delivery order books no window (Q39), so publishing one would create an unusable row.
export const POST = route(async (req) => {
  const user = await requireRole("farmer", "admin");
  const body = await jsonBody(req);

  const farmId = Number(body.farmId);
  const type = String(body.type ?? "");
  const slotDate = String(body.slotDate ?? "");
  const startTime = String(body.startTime ?? "");
  const endTime = String(body.endTime ?? "");
  const capacity = Number(body.capacity);
  const fee = Number(body.fee ?? 0);
  const at = (t) => (t.length === 5 ? `${t}:00` : t);

  const fields = {};
  if (!Number.isInteger(farmId) || farmId < 1) fields.farmId = "Required.";
  if (type !== "pickup") fields.type = "Pickup windows only; delivery goes to the address.";
  const day = new Date(`${slotDate}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== slotDate) {
    fields.slotDate = "A real date as YYYY-MM-DD.";
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(startTime)) fields.startTime = "HH:MM.";
  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(endTime)) fields.endTime = "HH:MM.";
  if (!fields.startTime && !fields.endTime && at(endTime) <= at(startTime)) {
    fields.endTime = "After the start time.";
  }
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 2147483647) fields.capacity = "A positive whole number.";
  if (!Number.isFinite(fee) || fee < 0 || fee > 99999999.99) fields.fee = "Zero or more.";
  if (Object.keys(fields).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
  }

  if (user.role === "farmer" && !user.farms?.some((f) => f.id === farmId)) {
    throw new ApiError(404, "NOT_FOUND", "Farm not found.");
  }
  const [farms] = await db.query("SELECT id FROM farms WHERE id = ?", [farmId]);
  if (farms.length === 0) throw new ApiError(404, "NOT_FOUND", "Farm not found.");

  try {
    const [result] = await db.query(
      `INSERT INTO pickup_slots (farm_id, type, slot_date, start_time, end_time, capacity, fee)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [farmId, type, slotDate, at(startTime), at(endTime), capacity, fee],
    );
    return Response.json(
      { id: result.insertId, farmId, type, slotDate, startTime: at(startTime), endTime: at(endTime), capacity, fee },
      { status: 201 },
    );
  } catch (err) {
    if (isDuplicate(err)) {
      throw new ApiError(409, "CONFLICT", "That window already exists for this farm.");
    }
    throw err;
  }
});
