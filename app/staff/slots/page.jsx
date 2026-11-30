import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { listFarmChoices } from "@/lib/catalog";
import { listUpcomingSlots } from "@/lib/slots";
import { when } from "@/lib/datetime";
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
      <div className="page-head">
        <h1>Pickup windows</h1>
        <p className="page-lede">Delivery orders need no window; pickup orders choose one per farm.</p>
      </div>

      {farms.length === 0 ? (
        <p className="alert alert-info">No farm is linked to your account yet.</p>
      ) : (
        <section className="panel panel-narrow mb-16" aria-labelledby="publish-window">
          <h2 className="panel-title" id="publish-window">
            Publish a window
          </h2>
          <SlotForm farms={farms} />
        </section>
      )}

      <h2 className="mb-16">Upcoming</h2>
      {slots.length === 0 ? (
        <div className="empty">
          <h2>No window is published yet</h2>
          <p>The form above publishes the first one.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table" aria-label="Upcoming pickup windows">
            <thead>
              <tr>
                <th scope="col">Farm</th>
                <th scope="col">Date</th>
                <th scope="col">Start</th>
                <th scope="col">End</th>
                <th scope="col" className="num">
                  Capacity
                </th>
                <th scope="col" className="num">
                  Fee
                </th>
              </tr>
            </thead>
            <tbody>
              {slots.map((slot) => (
                <tr key={slot.id}>
                  <td data-label="Farm">{slot.farm}</td>
                  <td data-label="Date">{when(slot.slot_date, { dateOnly: true })}</td>
                  <td data-label="Start">{slot.start_time.slice(0, 5)}</td>
                  <td data-label="End">{slot.end_time.slice(0, 5)}</td>
                  <td className="num" data-label="Capacity">
                    {slot.capacity}
                  </td>
                  <td className="num" data-label="Fee">
                    {money(toCents(slot.fee))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
