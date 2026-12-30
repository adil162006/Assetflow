"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const departmentData = [
  { department: "Operations", employees: 24, assets: 38, allocated: 31 },
  { department: "Engineering", employees: 18, assets: 52, allocated: 47 },
  { department: "Finance", employees: 12, assets: 19, allocated: 15 },
  { department: "People", employees: 9, assets: 14, allocated: 11 },
  { department: "Sales", employees: 21, assets: 27, allocated: 22 },
];

export function DepartmentAnalytics() {
  return (
    <section className="analytics-section">
      <div className="analytics-heading">
        <div>
          <p>Sample data</p>
          <h2>Department overview</h2>
        </div>
        <span>Employees and assets by department</span>
      </div>
      <div className="analytics-chart" aria-label="Department-wise employee and asset analytics">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={departmentData} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-rule)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="department" tick={{ fill: "var(--color-muted)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--color-rule)" }} />
            <YAxis tick={{ fill: "var(--color-muted)", fontSize: 12 }} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: "var(--color-paper-2)" }}
              contentStyle={{
                background: "var(--color-cotton)",
                border: "1px solid var(--color-rule-2)",
                borderRadius: "8px",
                color: "var(--color-ink)",
              }}
            />
            <Legend wrapperStyle={{ color: "var(--color-muted)", fontSize: "13px" }} />
            <Bar dataKey="employees" name="Employees" fill="var(--color-board)" radius={[4, 4, 0, 0]} maxBarSize={42} />
            <Bar dataKey="assets" name="Assets" fill="var(--color-accent)" radius={[4, 4, 0, 0]} maxBarSize={42} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="analytics-table">
        <div className="analytics-table-head">
          <span>Department</span>
          <span>Employees</span>
          <span>Assets</span>
          <span>Allocated</span>
        </div>
        {departmentData.map((row) => (
          <div key={row.department}>
            <strong>{row.department}</strong>
            <span>{row.employees}</span>
            <span>{row.assets}</span>
            <span>{row.allocated}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
