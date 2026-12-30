"use client";

import { useMemo, useState } from "react";
import { adminReportsMockData } from "@/lib/mock-data/admin-reports.mock";

const reportOptions = [
  ["employeeByDepartment", "Employees by department"],
  ["employeeRoles", "Employee role distribution"],
  ["membershipStatus", "Membership status"],
  ["assetCategories", "Asset category distribution"],
  ["assetLifecycle", "Asset lifecycle distribution"],
  ["auditOverview", "Audit completion overview"],
  ["resourceBookings", "Resource booking utilization"],
  ["departmentAllocation", "Department-wise allocation summary"],
  ["assetUtilization", "Asset utilization report"],
  ["maintenanceFrequency", "Maintenance frequency report"],
  ["upcomingMaintenanceAndRetirement", "Upcoming maintenance and retirement"],
] as const;

type ReportKey = (typeof reportOptions)[number][0];

export function ReportsClient() {
  const [reportKey, setReportKey] = useState<ReportKey>("employeeByDepartment");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [category, setCategory] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rows = useMemo(() => {
    const source = adminReportsMockData[reportKey] as Record<string, string | number>[];
    return source.filter((row) => {
      const haystack = Object.values(row).join(" ").toLowerCase();
      if (query && !haystack.includes(query.toLowerCase())) return false;
      if (department) {
        const departmentValue = String(row.department ?? row.resource ?? "").toLowerCase();
        if (!departmentValue.includes(department.toLowerCase())) return false;
      }
      if (category) {
        const categoryValue = String(row.category ?? row.assetClass ?? row.category ?? "").toLowerCase();
        if (!categoryValue.includes(category.toLowerCase())) return false;
      }
      if ((from || to) && row.dueDate) {
        const dueDate = String(row.dueDate);
        if (from && dueDate < from) return false;
        if (to && dueDate > to) return false;
      }
      return true;
    });
  }, [category, department, from, query, reportKey, to]);
  const title = reportOptions.find(([key]) => key === reportKey)?.[1] ?? "Report";

  function exportCsv() {
    if (rows.length === 0) return;
    const headers = Object.keys(rows[0]);
    const escape = (value: string | number) => `"${String(value).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
    const csv = [headers.map(escape).join(","), ...rows.map((row) => headers.map((header) => escape(row[header] ?? "")).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${reportKey}-sample.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    const escapePdf = (value: string) => value.replace(/[^\x20-\x7E]/g, "-").replace(/([\\(])/g, "\\$1").replace(/\)/g, "\\)");
    const lines = [
      title,
      `Generated: ${new Date().toLocaleString()}`,
      `Active filters: ${[query ? `Search=${query}` : "", department ? `Department=${department}` : "", category ? `Category=${category}` : "", from ? `From=${from}` : "", to ? `To=${to}` : ""].filter(Boolean).join("; ") || "None"}`,
      "",
      rows.length ? Object.keys(rows[0]).join(" | ") : "No matching rows",
      ...rows.flatMap((row) => [Object.keys(rows[0]).map((key) => String(row[key] ?? "")).join(" | ")]),
    ];
    const pageLines: string[][] = [];
    for (let i = 0; i < lines.length; i += 48) pageLines.push(lines.slice(i, i + 48));
    const objects: string[] = [];
    objects[0] = "<< /Type /Catalog /Pages 2 0 R >>";
    const pageIds = pageLines.map((_, index) => 4 + index * 2);
    objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
    objects[2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
    pageLines.forEach((page, index) => {
      const pageId = 4 + index * 2;
      const contentId = pageId + 1;
      objects[pageId - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
      const stream = [
        "BT",
        "/F1 11 Tf",
        "50 750 Td",
        "14 TL",
        page.map((line, lineIndex) => `${lineIndex === 0 ? "" : "T* "}(${escapePdf(line.slice(0, 95))}) Tj`).join("\n"),
        "ET",
      ].join("\n");
      objects[contentId - 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    });
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) {
      if (!objects[i]) continue;
      offsets[i + 1] = pdf.length;
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }
    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) pdf += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    const url = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${reportKey}-sample.pdf`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="grid gap-6">
      <p className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] px-4 py-3 text-[13px] text-[var(--color-muted)]">Sample data — exports are not based on live organization records.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-2 text-[13px] font-medium">Report<select className="h-11 min-w-72 rounded-[6px] border border-[var(--color-muted)] px-3" value={reportKey} onChange={(event) => setReportKey(event.target.value as ReportKey)}>{reportOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="grid gap-2 text-[13px] font-medium">Filter rows<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="grid gap-2 text-[13px] font-medium">Department<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" value={department} onChange={(event) => setDepartment(event.target.value)} placeholder="Operations" /></label>
        <label className="grid gap-2 text-[13px] font-medium">Category<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Electronics" /></label>
        <label className="grid gap-2 text-[13px] font-medium">From<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label className="grid gap-2 text-[13px] font-medium">To<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        <button type="button" className="h-11 rounded-[8px] border px-4 font-semibold" onClick={() => { setQuery(""); setDepartment(""); setCategory(""); setFrom(""); setTo(""); }}>Reset filters</button>
        <button className="h-11 rounded-[8px] border border-[var(--color-rule)] px-4 font-semibold" onClick={exportCsv}>Export CSV</button>
        <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" onClick={exportPdf}>Export PDF</button>
      </div>

      <section id="print-report" className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-1 text-2xl">{title}</h2>
        <p className="mb-5 text-[13px] text-[var(--color-muted)]">Sample data · {new Date().toISOString().slice(0, 10)} · Filters: {[query ? `Search: ${query}` : "", department ? `Department: ${department}` : "", category ? `Category: ${category}` : "", from ? `From: ${from}` : "", to ? `To: ${to}` : ""].filter(Boolean).join("; ") || "None"}</p>
        {rows.length === 0 ? <p className="py-8 text-center text-[var(--color-muted)]">No sample rows match this filter.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[14px]">
              <thead><tr>{Object.keys(rows[0]).map((header) => <th key={header} className="border-b p-3 capitalize">{header}</th>)}</tr></thead>
              <tbody>{rows.map((row, index) => <tr key={index} className="border-b">{Object.keys(rows[0]).map((header) => <td key={header} className="p-3">{row[header]}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
