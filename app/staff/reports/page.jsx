import { redirect } from "next/navigation";
import AdminReports from "./admin-reports";
import PanelBody from "./panels";
import { currentUser } from "@/lib/auth";
import { when } from "@/lib/datetime";
import { BASIS, ordersReport, parseRange, popularReport, salesReport, stockAlerts } from "@/lib/reports";

// S13. One date range feeds every panel. A farmer sees their farms; an admin can hide panels and
// each shown panel loads its own rows, including the three subquery panels that are admin-only
// because "customers who stopped ordering" is not a farm's business.

function RangeForm({ from, to, error }) {
  return (
    <>
      <form method="get" action="/staff/reports" className="row row-end mb-16">
        <label className="field">
          <span className="field-label">From</span>
          <input className="input" type="date" name="from" defaultValue={from ?? ""} />
        </label>
        <label className="field">
          <span className="field-label">To</span>
          <input className="input" type="date" name="to" defaultValue={to ?? ""} />
        </label>
        <button className="btn btn-secondary" type="submit">
          Show
        </button>
      </form>
      {error && (
        <p className="alert mb-16" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export default async function StaffReportsPage({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role === "customer") redirect("/orders");

  const range = parseRange(await searchParams);
  if (range.error) {
    return (
      <main>
        <div className="page-head">
          <h1>Reports</h1>
        </div>
        <RangeForm from={range.from} to={range.to} error={range.error} />
      </main>
    );
  }

  const shell = (body) => (
    <main>
      <div className="page-head">
        <h1>Reports</h1>
        <p className="page-lede">One date range feeds every panel.</p>
      </div>
      <RangeForm from={range.from} to={range.to} />
      <p className="muted small">
        {when(range.from, { dateOnly: true })} to {when(range.to, { dateOnly: true })}
      </p>
      {body}
    </main>
  );

  if (user.role === "admin") return shell(<AdminReports from={range.from} to={range.to} />);

  const [sales, orders, popular, alerts] = await Promise.all([
    salesReport(user, range),
    ordersReport(user, range),
    popularReport(user, range),
    stockAlerts(user),
  ]);

  return shell(
    <div className="stack">
      <section className="panel">
        <h2 className="panel-title">Sales</h2>
        <PanelBody name="sales" data={sales} />
      </section>
      <section className="panel">
        <h2 className="panel-title">Sales by day</h2>
        <PanelBody name="days" data={sales} />
      </section>
      <section className="panel">
        <h2 className="panel-title">Popular products</h2>
        <PanelBody name="popular" data={popular} />
      </section>
      <section className="panel">
        <h2 className="panel-title">Orders</h2>
        <PanelBody name="orders" data={orders} />
      </section>
      <section className="panel">
        <h2 className="panel-title">Low stock</h2>
        <PanelBody name="stock" data={alerts} />
      </section>
    </div>,
  );
}
