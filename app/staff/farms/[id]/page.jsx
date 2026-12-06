import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import FarmForm from "../../../farm-form";
import { currentUser } from "@/lib/auth";
import { getFarm } from "@/lib/farms";

// S14. A farm outside the caller's membership is 404, not 403 (FR-04).
export default async function StaffFarmPage({ params }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  const id = Number((await params).id);
  const farm = Number.isInteger(id) && id > 0 ? await getFarm(id, user) : null;
  if (!farm) notFound();

  return (
    <main>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/staff/farms">← Farms</Link>
      </nav>
      <div className="page-head">
        <h1>{farm.name}</h1>
        <p className="page-lede">
          Customers who choose farm pickup see this address and phone at checkout.
        </p>
      </div>
      <FarmForm farm={farm} />
    </main>
  );
}
