"use client";

import { Children, cloneElement, isValidElement, useState } from "react";
import StatusChip from "../../status-chip";
import { when } from "@/lib/datetime";
import { money, toCents } from "@/lib/money";
import { PAGE_SIZE } from "../pager";
import { DayChart, FarmChart, PopularChart, StockChart } from "./charts";

// One renderer for every report panel, used by the server page (farmer) and the admin screen that
// loads each panel on demand, so a panel's markup exists once (S13). Every report table shows the
// first 10 rows and pages in place, because the rows are already in the response.
function Table({ label, head, children }) {
  const [page, setPage] = useState(1);
  const rows = Children.toArray(children).filter(isValidElement);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PAGE_SIZE;
  const shown = rows.slice(start, start + PAGE_SIZE);

  return (
    <>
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
            {shown.map((row) =>
              cloneElement(
                row,
                {},
                Children.map(row.props.children, (cell, i) =>
                  isValidElement(cell) ? cloneElement(cell, { "data-label": head[i] }) : cell,
                ),
              ),
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="pager" aria-label={`${label} pages`}>
          <p className="muted small">
            Showing {start + 1}–{Math.min(start + PAGE_SIZE, rows.length)} of {rows.length}
          </p>
          <div className="row">
            {current > 1 && (
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => setPage(current - 1)}
              >
                Previous
              </button>
            )}
            {current < pages && (
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => setPage(current + 1)}
              >
                Next
              </button>
            )}
          </div>
        </nav>
      )}
    </>
  );
}

export default function PanelBody({ name, data }) {
  if (name === "sales") {
    return (
      <>
        <p>
          <strong>{money(toCents(data.revenue))}</strong> over {data.legs} legs
          {data.orders && <> · {data.orders.count} orders</>}
        </p>
        {data.byFarm.length === 0 ? (
          <p className="muted">No sales in this range.</p>
        ) : (
          <>
            <FarmChart rows={data.byFarm} />
            <Table label="Sales by farm" head={["Farm", "Legs", "Items", "Revenue"]}>
              {data.byFarm.map((row) => (
                <tr key={row.farmId}>
                  <td>{row.farm}</td>
                  <td>{row.legs}</td>
                  <td>{money(toCents(row.items))}</td>
                  <td>{money(toCents(row.revenue))}</td>
                </tr>
              ))}
            </Table>
          </>
        )}
      </>
    );
  }

  if (name === "days") {
    return data.days.length === 0 ? (
      <p className="muted">No sales days in this range.</p>
    ) : (
      <>
        <DayChart rows={data.days} />
        <Table label="Sales by day" head={["Day", "Legs", "Revenue"]}>
          {data.days.map((row) => (
            <tr key={row.date}>
              <td>{when(row.date, { dateOnly: true })}</td>
              <td>{row.legs}</td>
              <td>{money(toCents(row.revenue))}</td>
            </tr>
          ))}
        </Table>
      </>
    );
  }

  if (name === "popular") {
    return data.products.length === 0 ? (
      <p className="muted">No products sold in this range.</p>
    ) : (
      <>
        <PopularChart rows={data.products} />
        <Table label="Popular products" head={["#", "Product", "Farm", "Qty", "Revenue"]}>
          {data.products.map((row, i) => (
            <tr key={row.productId}>
              <td>{i + 1}</td>
              <td>{row.product}</td>
              <td>{row.farm}</td>
              <td>{row.qtySold}</td>
              <td>{money(toCents(row.revenue))}</td>
            </tr>
          ))}
        </Table>
      </>
    );
  }

  if (name === "orders") {
    return (
      <>
        {data.rows.length === data.limit && (
          <p className="muted small">
            Showing the newest {data.limit}; narrow the range to see older legs.
          </p>
        )}
        {data.rows.length === 0 ? (
          <p className="muted">No orders in this range.</p>
        ) : (
          <Table
            label="Orders"
            head={["Leg", "Order", "Customer", "Farm", "Status", "Amount", "Placed"]}
          >
            {data.rows.map((row) => (
              <tr key={row.legId}>
                <td>#{row.legId}</td>
                <td>#{row.orderId}</td>
                <td>{row.customer}</td>
                <td>{row.farm}</td>
                <td>
                  <StatusChip status={row.status} />
                </td>
                <td>{money(toCents(row.total))}</td>
                <td>{when(row.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </>
    );
  }

  if (name === "stock") {
    return (
      <>
        <p className="muted small">Active products under 10 units.</p>
        {data.length === 0 ? (
          <p className="muted">No product is low on stock.</p>
        ) : (
          <>
            <StockChart rows={data} />
            <Table label="Low stock" head={["Farm", "Product", "Unit", "Left"]}>
              {data.map((row) => (
                <tr key={row.productId}>
                  <td>{row.farm}</td>
                  <td>{row.product}</td>
                  <td>{row.unit}</td>
                  <td>{row.stock}</td>
                </tr>
              ))}
            </Table>
          </>
        )}
      </>
    );
  }

  if (name === "inactive") {
    return data.inactiveCustomers.length === 0 ? (
      <p className="muted">Every customer ordered in the last 30 days.</p>
    ) : (
      <Table label="Customers with no order in 30 days" head={["Customer", "Email", "Last order"]}>
        {data.inactiveCustomers.map((row) => (
          <tr key={row.id}>
            <td>{row.name}</td>
            <td>{row.email}</td>
            <td>{row.lastOrder ? when(row.lastOrder, { dateOnly: true }) : "never"}</td>
          </tr>
        ))}
      </Table>
    );
  }

  if (name === "neverOrdered") {
    return data.neverOrdered.length === 0 ? (
      <p className="muted">Every product has been ordered at least once.</p>
    ) : (
      <Table label="Products never ordered" head={["Product", "Farm", "Price", "Stock"]}>
        {data.neverOrdered.map((row) => (
          <tr key={row.id}>
            <td>{row.product}</td>
            <td>{row.farm}</td>
            <td>{money(toCents(row.price))}</td>
            <td>{row.stock}</td>
          </tr>
        ))}
      </Table>
    );
  }

  return data.bestSellers.length === 0 ? (
    <p className="muted">No farm has sold a product yet.</p>
  ) : (
    <Table label="Best seller per farm" head={["Farm", "Product", "Qty sold"]}>
      {data.bestSellers.map((row) => (
        <tr key={row.farm}>
          <td>{row.farm}</td>
          <td>{row.product}</td>
          <td>{row.qtySold}</td>
        </tr>
      ))}
    </Table>
  );
}
