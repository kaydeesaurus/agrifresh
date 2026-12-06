"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { money, toCents } from "@/lib/money";

// The chart restates the table under it, so it stays out of the accessibility tree and the exact
// figures stay in the table (§12). Bars only: one series, no legend, no colour meaning.
const axis = { fontSize: 12, fill: "var(--ink-muted)" };
const short = (value) => (value.length > 18 ? `${value.slice(0, 17)}…` : value);
const peso = (value) => money(toCents(value));
// The exact figure is in the table; the axis only needs the magnitude.
const compact = (value) => (value >= 1000 ? `${Math.round(value / 1000)}k` : value);

function Chart({ children, height = 220 }) {
  return (
    <div className="chart" aria-hidden="true">
      <ResponsiveContainer width="100%" height={height}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

// Days, money per bar.
export function DayChart({ rows }) {
  const data = rows.map((row) => ({ label: row.date.slice(5), value: Number(row.revenue) }));
  return (
    <Chart>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis tick={axis} tickLine={false} axisLine={false} width={64} tickFormatter={compact} />
        <Tooltip formatter={peso} cursor={{ fill: "var(--brand-50)" }} />
        <Bar dataKey="value" name="Revenue" fill="var(--brand-700)" radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </Chart>
  );
}

// Farms, money per bar. Horizontal, like the product charts: farm names are long and a rotated
// axis at 390 reads worse than a label column.
export function FarmChart({ rows }) {
  const data = rows.map((row) => ({ label: row.farm, value: Number(row.revenue) }));
  return (
    <Chart height={Math.max(160, data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 20, bottom: 4, left: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis type="number" tick={axis} tickLine={false} axisLine={false} tickFormatter={compact} />
        <YAxis
          type="category"
          dataKey="label"
          tick={axis}
          tickLine={false}
          axisLine={false}
          width={150}
          tickFormatter={short}
        />
        <Tooltip formatter={peso} cursor={{ fill: "var(--brand-50)" }} />
        <Bar dataKey="value" name="Revenue" fill="var(--brand-700)" radius={[0, 4, 4, 0]} maxBarSize={20} />
      </BarChart>
    </Chart>
  );
}

// Products, quantity per bar.
export function PopularChart({ rows }) {
  const data = rows.map((row) => ({ label: row.product, value: row.qtySold }));
  return (
    <Chart height={Math.max(160, data.length * 28)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          tick={axis}
          tickLine={false}
          axisLine={false}
          width={140}
          tickFormatter={short}
        />
        <Tooltip cursor={{ fill: "var(--brand-50)" }} />
        <Bar dataKey="value" name="Qty sold" fill="var(--brand-700)" radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </Chart>
  );
}

// Low stock, units left per bar.
export function StockChart({ rows }) {
  const data = rows.map((row) => ({ label: row.product, value: row.stock }));
  return (
    <Chart height={Math.max(160, data.length * 28)}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          tick={axis}
          tickLine={false}
          axisLine={false}
          width={140}
          tickFormatter={short}
        />
        <Tooltip cursor={{ fill: "var(--brand-50)" }} />
        <Bar dataKey="value" name="Units left" fill="var(--pending-ink)" radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </Chart>
  );
}
