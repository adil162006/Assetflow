"use client";

import { Bar, BarChart, CartesianGrid, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { adminDashboardMockData } from "@/lib/mock-data/admin-dashboard.mock";

const colors = ["var(--color-board)", "var(--color-accent)", "oklch(68% 0.12 145)", "oklch(72% 0.11 80)", "oklch(62% 0.12 250)"];

function ChartTooltip() {
  return (
    <Tooltip
      contentStyle={{ background: "var(--color-cotton)", border: "1px solid var(--color-rule-2)", borderRadius: "8px", color: "var(--color-ink)" }}
    />
  );
}

export function AdminDashboardCharts() {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className="analytics-section mt-0">
        <div className="analytics-heading"><div><p>Sample data</p><h2>Employees by department</h2></div></div>
        {adminDashboardMockData.departmentDistribution.length ? (
          <div className="h-[300px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={adminDashboardMockData.departmentDistribution}><CartesianGrid stroke="var(--color-rule)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="department" tick={{ fill: "var(--color-muted)", fontSize: 12 }} /><YAxis allowDecimals={false} tick={{ fill: "var(--color-muted)", fontSize: 12 }} /><ChartTooltip /><Legend /><Bar dataKey="employees" name="Employees" fill="var(--color-board)" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div>
        ) : <p>No employee distribution data.</p>}
      </section>

      <section className="analytics-section mt-0">
        <div className="analytics-heading"><div><p>Sample data</p><h2>Asset categories</h2></div></div>
        {adminDashboardMockData.assetCategoryDistribution.length ? (
          <div className="h-[300px]"><ResponsiveContainer width="100%" height="100%"><PieChart><ChartTooltip /><Legend /><Pie data={adminDashboardMockData.assetCategoryDistribution} dataKey="assets" nameKey="category" innerRadius={55} outerRadius={95} paddingAngle={2}>{adminDashboardMockData.assetCategoryDistribution.map((entry, index) => <Cell key={entry.category} fill={colors[index % colors.length]} />)}</Pie></PieChart></ResponsiveContainer></div>
        ) : <p>No asset category data.</p>}
      </section>

      <section className="analytics-section mt-0">
        <div className="analytics-heading"><div><p>Sample data</p><h2>Audit overview</h2></div></div>
        {adminDashboardMockData.auditStatusDistribution.length ? (
          <div className="h-[300px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={adminDashboardMockData.auditStatusDistribution}><CartesianGrid stroke="var(--color-rule)" strokeDasharray="3 3" vertical={false} /><XAxis dataKey="status" tick={{ fill: "var(--color-muted)", fontSize: 12 }} /><YAxis allowDecimals={false} tick={{ fill: "var(--color-muted)", fontSize: 12 }} /><ChartTooltip /><Legend /><Bar dataKey="audits" name="Audits" fill="var(--color-accent)" radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div>
        ) : <p>No audit overview data.</p>}
      </section>

      <section className="analytics-section mt-0">
        <div className="analytics-heading"><div><p>Sample data</p><h2>Department allocation</h2></div></div>
        {adminDashboardMockData.departmentDistribution.length ? (
          <div className="h-[300px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={adminDashboardMockData.departmentDistribution} layout="vertical" margin={{ left: 28 }}><CartesianGrid stroke="var(--color-rule)" strokeDasharray="3 3" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fill: "var(--color-muted)", fontSize: 12 }} /><YAxis type="category" dataKey="department" tick={{ fill: "var(--color-muted)", fontSize: 12 }} /><ChartTooltip /><Legend /><Bar dataKey="allocated" name="Allocated assets" fill="oklch(68% 0.12 145)" radius={[0,4,4,0]} /></BarChart></ResponsiveContainer></div>
        ) : <p>No department allocation data.</p>}
      </section>
    </div>
  );
}
