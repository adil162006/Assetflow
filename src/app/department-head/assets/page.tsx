import Link from "next/link";
import { requireRole } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetCategory } from "@/models/AssetCategory";
import { AssetAllocation } from "@/models/AssetAllocation";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";

export default async function DepartmentAssets({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; status?: string; location?: string; employee?: string; sort?: string; page?: string }> }) {
  const { membership } = await requireRole("DEPARTMENT_HEAD");
  if (!membership.departmentId) return <main className="workspace-page">Department assignment required.</main>;
  const p = await searchParams;
  const page = Math.max(1, Number.parseInt(p.page ?? "1", 10) || 1); const pageSize = 25;
  const filter: Record<string, unknown> = { organizationId: membership.organizationId, departmentId: membership.departmentId };
  if (p.category) filter.categoryId = p.category;
  if (p.status) filter.status = p.status;
  if (p.location) filter.location = { $regex: p.location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (p.employee) filter.assignedTo = p.employee;
  if (p.q) filter.$or = [{ name: { $regex: p.q, $options: "i" } }, { assetTag: { $regex: p.q, $options: "i" } }, { serialNumber: { $regex: p.q, $options: "i" } }];
  const sort: Record<string, 1 | -1> = p.sort === "name" ? { name: 1 } : p.sort === "status" ? { status: 1, assetTag: 1 } : { assetTag: 1 };
  const [assets, total, categories, allocations, members] = await Promise.all([
    Asset.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize).lean(), Asset.countDocuments(filter), AssetCategory.find({ organizationId: membership.organizationId }).sort({ name: 1 }).lean(),
    AssetAllocation.find({ organizationId: membership.organizationId, departmentId: membership.departmentId, status: { $in: ["Active", "Overdue"] } }).lean(),
    Membership.find({ organizationId: membership.organizationId, departmentId: membership.departmentId, status: "ACTIVE" }).lean(),
  ]);
  const users = await User.find({ _id: { $in: members.map((m) => m.userId) } }).lean();
  const userMap = new Map(users.map((u) => [u._id.toString(), u.name ?? u.email ?? "Member"]));
  const memberMap = new Map(members.map((m) => [m._id.toString(), userMap.get(m.userId.toString()) ?? "Member"]));
  const allocMap = new Map(allocations.map((a) => [a.assetId.toString(), a]));
  const categoryMap = new Map(categories.map((c) => [c._id.toString(), c.name]));
  const query = new URLSearchParams(Object.entries(p).filter(([key, value]) => key !== "page" && Boolean(value)) as [string, string][]).toString();
  return <main className="workspace-page"><header className="workspace-heading"><p>Department operations</p><h1>Department Assets</h1><span>Read only asset directory for your assigned department.</span></header>
    <form className="mb-5 grid gap-2 rounded border p-4 sm:grid-cols-3 lg:grid-cols-6"><input className="rounded border px-3 py-2" name="q" placeholder="Search asset" defaultValue={p.q} /><select className="rounded border px-3 py-2" name="category" defaultValue={p.category}><option value="">All categories</option>{categories.map((c) => <option key={c._id.toString()} value={c._id.toString()}>{c.name}</option>)}</select><select className="rounded border px-3 py-2" name="status" defaultValue={p.status}><option value="">All statuses</option>{["Available", "Allocated", "Reserved", "Under Maintenance", "Lost", "Retired", "Disposed"].map((s) => <option key={s}>{s}</option>)}</select><input className="rounded border px-3 py-2" name="location" placeholder="Location" defaultValue={p.location} /><select className="rounded border px-3 py-2" name="employee" defaultValue={p.employee}><option value="">All employees</option>{members.map((m) => <option key={m._id.toString()} value={m._id.toString()}>{memberMap.get(m._id.toString())}</option>)}</select><select className="rounded border px-3 py-2" name="sort" defaultValue={p.sort}><option value="tag">Asset tag</option><option value="name">Name</option><option value="status">Status</option></select><button className="rounded bg-[var(--color-board)] px-3 py-2 text-[var(--color-board-type)] sm:col-span-3 lg:col-span-6">Apply filters</button></form>
    <section className="overflow-x-auto rounded border bg-[var(--color-cotton)]"><table className="w-full text-left text-sm"><thead><tr>{["Asset", "Serial", "Category", "Status", "Holder", "Location", "Condition", "Expected return"].map((x) => <th className="border-b p-3" key={x}>{x}</th>)}</tr></thead><tbody>{assets.map((a) => { const allocation = allocMap.get(a._id.toString()); return <tr className="border-b" key={a._id.toString()}><td className="p-3"><Link className="underline" href={`/department-head/assets/${a._id}`}>{a.assetTag} · {a.name}</Link></td><td className="p-3">{a.serialNumber ?? "—"}</td><td className="p-3">{categoryMap.get(a.categoryId.toString()) ?? "—"}</td><td className="p-3">{a.status}</td><td className="p-3">{a.assignedTo ? memberMap.get(a.assignedTo.toString()) ?? "—" : "—"}</td><td className="p-3">{a.location || "—"}</td><td className="p-3">{a.condition}</td><td className="p-3">{allocation?.expectedReturnDate?.toLocaleDateString() ?? "—"}</td></tr>; })}</tbody></table>{assets.length === 0 && <p className="p-8 text-center">No matching department assets.</p>}<nav className="flex justify-between border-t p-3 text-sm"><span>{total} assets · page {page} of {Math.max(1, Math.ceil(total / pageSize))}</span><div className="flex gap-3">{page > 1 && <Link className="underline" href={`/department-head/assets?${query}${query ? "&" : ""}page=${page - 1}`}>Previous</Link>}{page * pageSize < total && <Link className="underline" href={`/department-head/assets?${query}${query ? "&" : ""}page=${page + 1}`}>Next</Link>}</div></nav></section>
  </main>;
}
