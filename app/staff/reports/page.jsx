import { redirect } from "next/navigation";
import { Children, cloneElement, isValidElement } from "react";
import StatusChip from "../../status-chip";
import { currentUser } from "@/lib/auth";
import { when } from "@/lib/datetime";
import { money, toCents } from "@/lib/money";
import {
  adminPanels,
  ordersReport,
  parseRange,
  popularReport,
  salesReport,
  stockAlerts,
} from "@/lib/reports";

// S13. The reports screen: one date range feeds every panel, and each panel names the advanced-SQL
// artifact it reads (FR-71). A farmer sees their farms; the three subquery panels are admin-only,
// because "customers who stopped ordering" is not a farm's business.

function RangeForm({ from, to, error }) {
  return (
    <>
      <form method="get" action="/staff/reports" className="row mb-16">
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

// One table for every report panel. `label` names the table for assistive tech, and each cell
// gets its column heading as data-label so the stacked layout keeps the label/value pair (§12).
function Table({ label, head, children }) {
  return (
    <div className="table-wrap">
      <table className="table" aria-label={label}>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Children.map(children, (row) =>
            isValidElement(row)
              ? cloneElement(
                  row,
                  {},
                  Children.map(row.props.children, (cell, i) =>
                    isValidElement(cell) ? cloneElement(cell, { "data-label": head[i] }) : cell,
                  ),
                )
              : row,
          )}
        </tbody>
      </table>
    </div>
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

  const [sales, orders, popular, alerts, panels] = await Promise.all([
    salesReport(user, range),
    ordersReport(user, range),
    popularReport(user, range),
    stockAlerts(user),
    user.role === "admin" ? adminPanels() : Promise.resolve(null),
  ]);

  return (
    <main>
      <div className="page-head">
        <h1>Reports</h1>
        <p className="page-lede">One date range feeds every panel.</p>
      </div>
      <RangeForm from={range.from} to={range.to} />
      <p className="muted small">
        {when(sales.from, { dateOnly: true })} to {when(sales.to, { dateOnly: true })} · {sales.basis}
      </p>

      <div className="stack">
        <section className="panel">
          <h2 className="panel-title">Sales</h2>
          <p>
            <strong>{money(toCents(sales.revenue))}</strong> over {sales.legs} legs
            {sales.orders && <> · {sales.orders.count} orders</>}
          </p>

          {sales.byFarm.length === 0 ? (
            <p className="muted">No sales in this range.</p>
          ) : (
            <Table label="Sales by farm" head={["Farm", "Legs", "Items", "Fees", "Revenue"]}>
              {sales.byFarm.map((row) => (
                <tr key={row.farmId}>
                  <td>{row.farm}</td>
                  <td>{row.legs}</td>
                  <td className="num">{money(toCents(row.items))}</td>
                  <td className="num">{money(toCents(row.fees))}</td>
                  <td className="num">{money(toCents(row.revenue))}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>

        <section className="panel">
          <h2 className="panel-title">Sales by day</h2>
          <p className="muted small">The latest 30 days with activity in the range (view `v_sales_by_day`).</p>
          {sales.days.length === 0 ? (
            <p className="muted">No sales days in this range.</p>
          ) : (
            <Table label="Sales by day" head={["Day", "Legs", "Revenue"]}>
              {sales.days.map((row) => (
                <tr key={row.date}>
                  <td>{when(row.date, { dateOnly: true })}</td>
                  <td>{row.legs}</td>
                  <td className="num">{money(toCents(row.revenue))}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>

        <section className="panel">
          <h2 className="panel-title">Popular products</h2>
          <p className="muted small">Ranked by quantity sold, not by fee revenue (FR-66, BR-26).</p>
          {popular.products.length === 0 ? (
            <p className="muted">No products sold in this range.</p>
          ) : (
            <Table label="Popular products" head={["#", "Product", "Farm", "Qty", "Revenue"]}>
              {popular.products.map((row, i) => (
                <tr key={row.productId}>
                  <td>{i + 1}</td>
                  <td>{row.product}</td>
                  <td>{row.farm}</td>
                  <td>{row.qtySold}</td>
                  <td className="num">{money(toCents(row.revenue))}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>

        <section className="panel">
          <h2 className="panel-title">Orders</h2>
          <p className="muted small">
            One row per leg, with that leg&apos;s amount (FR-64, FR-68).
            {orders.rows.length === orders.limit &&
              ` Showing the newest ${orders.limit}; narrow the range to see older legs.`}
          </p>
          {orders.rows.length === 0 ? (
            <p className="muted">No orders in this range.</p>
          ) : (
            <Table label="Orders" head={["Leg", "Order", "Customer", "Farm", "Status", "Amount", "Placed"]}>
              {orders.rows.map((row) => (
                <tr key={row.legId}>
                  <td>#{row.legId}</td>
                  <td>#{row.orderId}</td>
                  <td>{row.customer}</td>
                  <td>{row.farm}</td>
                  <td>
                    <StatusChip status={row.status} />
                  </td>
                  <td className="num">{money(toCents(row.total))}</td>
                  <td>{when(row.createdAt)}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>

        <section className="panel">
          <h2 className="panel-title">Low stock</h2>
          <p className="muted small">Active products under 10 units (view `v_product_stock_alert`).</p>
          {alerts.length === 0 ? (
            <p className="muted">No product is low on stock.</p>
          ) : (
            <Table label="Low stock" head={["Farm", "Product", "Unit", "Left"]}>
              {alerts.map((row) => (
                <tr key={row.productId}>
                  <td>{row.farm}</td>
                  <td>{row.product}</td>
                  <td>{row.unit}</td>
                  <td>{row.stock}</td>
                </tr>
              ))}
            </Table>
          )}
        </section>

        {panels && (
          <>
            <h2>Advanced SQL</h2>

            <section className="panel">
              <h3 className="panel-title">Customers with no order in 30 days</h3>
              <p className="muted small">`NOT EXISTS` on `orders`, plus a scalar subquery for the last order date.</p>
              {panels.inactiveCustomers.length === 0 ? (
                <p className="muted">Every customer ordered in the last 30 days.</p>
              ) : (
                <Table label="Customers with no order in 30 days" head={["Customer", "Email", "Last order"]}>
                  {panels.inactiveCustomers.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td>{row.email}</td>
                      <td>{row.lastOrder ? when(row.lastOrder, { dateOnly: true }) : "never"}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>

            <section className="panel">
              <h3 className="panel-title">Products never ordered</h3>
              <p className="muted small">`NOT EXISTS` on `order_items`.</p>
              {panels.neverOrdered.length === 0 ? (
                <p className="muted">Every product has been ordered at least once.</p>
              ) : (
                <Table label="Products never ordered" head={["Product", "Farm", "Price", "Stock"]}>
                  {panels.neverOrdered.map((row) => (
                    <tr key={row.id}>
                      <td>{row.product}</td>
                      <td>{row.farm}</td>
                      <td className="num">{money(toCents(row.price))}</td>
                      <td>{row.stock}</td>
                    </tr>
                  ))}
                </Table>
              )}
            </section>

            <section className="panel">
              <h3 className="panel-title">Best seller per farm</h3>
              <p className="muted small">
                Correlated subquery: no product on the farm sold a greater quantity.
              </p>
              <Table label="Best seller per farm" head={["Farm", "Product", "Qty sold"]}>
                {panels.bestSellers.map((row) => (
                  <tr key={row.farm}>
                    <td>{row.farm}</td>
                    <td>{row.product}</td>
                    <td>{row.qtySold}</td>
                  </tr>
                ))}
              </Table>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
