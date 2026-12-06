import Link from "next/link";
import { redirect } from "next/navigation";
import FarmForm from "../../../farm-form";
import { currentUser } from "@/lib/auth";

// S14. A farmer's new farm is theirs from the first insert; an admin adds a farm with no farmer.
export default async function NewFarmPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  return (
    <main>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/staff/farms">← Farms</Link>
      </nav>
      <div className="page-head">
        <h1>Add a farm</h1>
        <p className="page-lede">
          Customers who choose farm pickup see this address and phone at checkout.
        </p>
      </div>
      <FarmForm />
    </main>
  );
}
