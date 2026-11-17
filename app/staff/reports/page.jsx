import { redirect } from "next/navigation";
import StatusChip from "../../status-chip";
import { currentUser } from "@/lib/auth";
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
const cell = { borderTop: "1px solid #e3e9e0" };
const amount = { textAlign: "right", whiteSpace: "nowrap" };
const caption = { fontSize: "0.85em", color: "#6b6b6b", margin: "0 0 12px" };

function RangeForm({ from, to, error }) {
  return (
    <>
      <form method="get" action="/staff/reports" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "end", marginBottom: 12 }}>
        <label style={{ display: "grid", gap: 4 }}>
          From
          <input type="date" name="from" defaultValue={from ?? ""} />
        </label>
        <label style={{ display: "grid", gap: 4 }}>
          To
          <input type="date" name="to" defaultValue={to ?? ""} />
        </label>
        <button type="submit">Show</button>
      </form>
      {error && (
        <p role="alert" style={{ color: "#8a1c1c" }}>
          {error}
        </p>
      )}
    </>
  );
}

function Table({ head, children }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.95em", marginBottom: 24 }}>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} align="left">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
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
        <h1>Reports</h1>
        <RangeForm error={range.error} />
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
      <h1>Reports</h1>
      <RangeForm from={range.from} to={range.to} />
      <p style={caption}>
        {sales.from} to {sales.to} · {sales.basis}
      </p>

      <h2>Sales</h2>
      <p style={{ margin: "0 0 12px" }}>
        <strong>{money(toCents(sales.revenue))}</strong> over {sales.legs} legs
        {sales.orders && (
          <>
            {" "}
            · {sales.orders.count} orders, average {money(toCents(sales.orders.avgOrder ?? 0))}
          </>
        )}
      </p>

      {sales.byFarm.length === 0 ? (
        <p>No sales in this range.</p>
      ) : (
        <Table head={["Farm", "Legs", "Items", "Fees", "Revenue"]}>
          {sales.byFarm.map((row) => (
            <tr key={row.farmId} style={cell}>
              <td>{row.farm}</td>
              <td>{row.legs}</td>
              <td style={amount}>{money(toCents(row.items))}</td>
              <td style={amount}>{money(toCents(row.fees))}</td>
              <td style={amount}>{money(toCents(row.revenue))}</td>
            </tr>
          ))}
        </Table>
      )}

      <h3>Sales by day</h3>
      <p style={caption}>The latest 30 days with activity in the range (view `v_sales_by_day`).</p>
      {sales.days.length === 0 ? (
        <p>No sales days in this range.</p>
      ) : (
        <Table head={["Day", "Legs", "Revenue"]}>
          {sales.days.map((row) => (
            <tr key={row.date} style={cell}>
              <td>{row.date}</td>
              <td>{row.legs}</td>
              <td style={amount}>{money(toCents(row.revenue))}</td>
            </tr>
          ))}
        </Table>
      )}

      <h2>Popular products</h2>
      <p style={caption}>Ranked by quantity sold, not by fee revenue (FR-66, BR-26).</p>
      {popular.products.length === 0 ? (
        <p>No products sold in this range.</p>
      ) : (
        <Table head={["#", "Product", "Farm", "Qty", "Revenue"]}>
          {popular.products.map((row, i) => (
            <tr key={row.productId} style={cell}>
              <td>{i + 1}</td>
              <td>{row.product}</td>
              <td>{row.farm}</td>
              <td>{row.qtySold}</td>
              <td style={amount}>{money(toCents(row.revenue))}</td>
            </tr>
          ))}
        </Table>
      )}

      <h2>Orders</h2>
      <p style={caption}>
        One row per leg, with that leg's amount (FR-64, FR-68).
        {orders.rows.length === orders.limit && ` Showing the newest ${orders.limit}; narrow the range to see older legs.`}
      </p>
      {orders.rows.length === 0 ? (
        <p>No orders in this range.</p>
      ) : (
        <Table head={["Leg", "Order", "Customer", "Farm", "Status", "Amount", "Placed"]}>
          {orders.rows.map((row) => (
            <tr key={row.legId} style={cell}>
              <td>#{row.legId}</td>
              <td>#{row.orderId}</td>
              <td>{row.customer}</td>
              <td>{row.farm}</td>
              <td>
                <StatusChip status={row.status} />
              </td>
              <td style={amount}>{money(toCents(row.total))}</td>
              <td>{String(row.createdAt).slice(0, 16)}</td>
            </tr>
          ))}
        </Table>
      )}

      <h2>Low stock</h2>
      <p style={caption}>Active products under 10 units (view `v_product_stock_alert`).</p>
      {alerts.length === 0 ? (
        <p>No product is low on stock.</p>
      ) : (
        <Table head={["Farm", "Product", "Unit", "Left"]}>
          {alerts.map((row) => (
            <tr key={row.productId} style={cell}>
              <td>{row.farm}</td>
              <td>{row.product}</td>
              <td>{row.unit}</td>
              <td>{row.stock}</td>
            </tr>
          ))}
        </Table>
      )}

      {panels && (
        <>
          <h2>Advanced SQL</h2>

          <h3>Customers with no order in 30 days</h3>
          <p style={caption}>`NOT EXISTS` on `orders`, plus a scalar subquery for the last order date.</p>
          {panels.inactiveCustomers.length === 0 ? (
            <p>Every customer ordered in the last 30 days.</p>
          ) : (
            <Table head={["Customer", "Email", "Last order"]}>
              {panels.inactiveCustomers.map((row) => (
                <tr key={row.id} style={cell}>
                  <td>{row.name}</td>
                  <td>{row.email}</td>
                  <td>{row.lastOrder ? String(row.lastOrder).slice(0, 10) : "never"}</td>
                </tr>
              ))}
            </Table>
          )}

          <h3>Products never ordered</h3>
          <p style={caption}>`NOT EXISTS` on `order_items`.</p>
          {panels.neverOrdered.length === 0 ? (
            <p>Every product has been ordered at least once.</p>
          ) : (
            <Table head={["Product", "Farm", "Price", "Stock"]}>
              {panels.neverOrdered.map((row) => (
                <tr key={row.id} style={cell}>
                  <td>{row.product}</td>
                  <td>{row.farm}</td>
                  <td style={amount}>{money(toCents(row.price))}</td>
                  <td>{row.stock}</td>
                </tr>
              ))}
            </Table>
          )}

          <h3>Best seller per farm</h3>
          <p style={caption}>Correlated subquery: no product on the farm sold a greater quantity.</p>
          <Table head={["Farm", "Product", "Qty sold"]}>
            {panels.bestSellers.map((row) => (
              <tr key={row.farm} style={cell}>
                <td>{row.farm}</td>
                <td>{row.product}</td>
                <td>{row.qtySold}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </main>
  );
}
