import { db } from "@/lib/db";

// S12 (Q38). The pickup windows a staff user may publish: a farmer's own farms, every farm for an
// admin, upcoming and active only because a past window cannot be booked (FR-49, FR-51). Delivery
// books no window (Q39), so the seeded delivery rows are history and stay out of this list.
export async function listUpcomingSlots(user) {
  const [rows] = await db.query(
    `SELECT s.id, f.name AS farm, s.slot_date, s.start_time, s.end_time, s.capacity, s.fee
     FROM pickup_slots s
     JOIN farms f ON f.id = s.farm_id
     WHERE s.is_active = 1 AND s.type = 'pickup' AND TIMESTAMP(s.slot_date, s.start_time) > NOW()
       ${user.role === "farmer" ? "AND s.farm_id IN (SELECT farm_id FROM farm_members WHERE user_id = ?)" : ""}
     ORDER BY s.slot_date, s.start_time, f.name`,
    user.role === "farmer" ? [user.id] : [],
  );
  return rows;
}
