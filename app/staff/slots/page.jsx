import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { listFarmChoices } from "@/lib/catalog";
import { listUpcomingSlots } from "@/lib/slots";
import { money, toCents } from "@/lib/money";
import SlotForm from "@/app/slot-form";

// S12 (Q38). Create-only: publish a window, then read the upcoming ones. Editing, deactivating or
// deleting a window is not built — Q35 dropped F3 and nothing has reopened it.
export default async function StaffSlotsPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  const [farms, slots] = await Promise.all([listFarmChoices(user), listUpcomingSlots(user)]);

  return (
    <main>
      <h1>Pickup and delivery windows</h1>

      {farms.length === 0 ? (
        <p>No farm is linked to your account yet.</p>
      ) : (
        <SlotForm farms={farms} />
      )}

      <h2>Upcoming</h2>
      {slots.length === 0 ? (
        <p>No window is published yet.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.95em" }}>
          <thead>
            <tr>
              <th align="left">Farm</th>
              <th align="left">Type</th>
              <th align="left">Date</th>
              <th align="left">Start</th>
              <th align="left">End</th>
              <th align="right">Capacity</th>
              <th align="right">Fee</th>
            </tr>
          </thead>
          <tbody>
            {slots.map((slot) => (
              <tr key={slot.id} style={{ borderTop: "1px solid #e3e9e0" }}>
                <td>{slot.farm}</td>
                <td>{slot.type === "delivery" ? "Delivery" : "Pickup"}</td>
                <td>{slot.slot_date}</td>
                <td>{slot.start_time.slice(0, 5)}</td>
                <td>{slot.end_time.slice(0, 5)}</td>
                <td align="right">{slot.capacity}</td>
                <td align="right">{money(toCents(slot.fee))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
