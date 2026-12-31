import Link from "next/link";
import mongoose from "mongoose";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetCategory } from "@/models/AssetCategory";
import { Department } from "@/models/Department";
import { ToastFeedback } from "@/components/ToastFeedback";

export const instant = false;

export default async function AssetDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; category?: string; department?: string; location?: string; status?: string; condition?: string; sort?: string; page?: string; success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = 20;
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (params.search?.trim()) {
    const escapedSearch = params.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escapedSearch, $options: "i" } },
      { assetTag: { $regex: escapedSearch, $options: "i" } },
      { serialNumber: { $regex: escapedSearch, $options: "i" } },
    ];
  }
  if (params.category && mongoose.isValidObjectId(params.category)) filter.categoryId = new mongoose.Types.ObjectId(params.category);
  if (params.department && mongoose.isValidObjectId(params.department)) filter.departmentId = new mongoose.Types.ObjectId(params.department);
  if (params.location?.trim()) filter.location = { $regex: params.location.trim(), $options: "i" };
  if (params.status) filter.status = params.status;
  if (params.condition) filter.condition = params.condition;
  const sortMap: Record<string, Record<string, 1 | -1>> = {
    newest: { createdAt: -1 },
    name: { name: 1 },
    tag: { assetTag: 1 },
    status: { status: 1 },
  };
  const sort = sortMap[params.sort ?? "newest"] ?? sortMap.newest;
  const [assets, total, categories, departments] = await Promise.all([
    Asset.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Asset.countDocuments(filter),
    AssetCategory.find({ organizationId: organization._id }).sort({ name: 1 }).lean(),
    Department.find({ organizationId: organization._id }).sort({ name: 1 }).lean(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const categoryById = new Map(categories.map((category) => [category._id.toString(), category.name]));
  const departmentById = new Map(departments.map((department) => [department._id.toString(), department.name]));
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.category) query.set("category", params.category);
  if (params.department) query.set("department", params.department);
  if (params.location) query.set("location", params.location);
  if (params.status) query.set("status", params.status);
  if (params.condition) query.set("condition", params.condition);
  if (params.sort) query.set("sort", params.sort);
  return (
    <main className="workspace-page">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Asset Directory</h1><span>Search, filter and manage organization inventory.</span></header>
      <div className="mb-5 flex justify-end"><Link className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 py-2 font-semibold text-[var(--color-board-type)]" href="/asset-manager/assets/new">Register asset</Link></div>
      <form method="get" className="mb-6 grid gap-3 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-5 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-2 text-[13px]">Search<input className="h-10 rounded-[6px] border px-3" name="search" defaultValue={params.search ?? ""} placeholder="Name, tag or serial" /></label>
        <label className="grid gap-2 text-[13px]">Category<select className="h-10 rounded-[6px] border px-3" name="category" defaultValue={params.category ?? ""}><option value="">All</option>{categories.map((category) => <option key={category._id.toString()} value={category._id.toString()}>{category.name}</option>)}</select></label>
        <label className="grid gap-2 text-[13px]">Department<select className="h-10 rounded-[6px] border px-3" name="department" defaultValue={params.department ?? ""}><option value="">All</option>{departments.map((department) => <option key={department._id.toString()} value={department._id.toString()}>{department.name}</option>)}</select></label>
        <label className="grid gap-2 text-[13px]">Location<input className="h-10 rounded-[6px] border px-3" name="location" defaultValue={params.location ?? ""} /></label>
        <label className="grid gap-2 text-[13px]">Status<select className="h-10 rounded-[6px] border px-3" name="status" defaultValue={params.status ?? ""}><option value="">All</option>{["Available","Allocated","Reserved","Under Maintenance","Lost","Retired","Disposed"].map((status) => <option key={status}>{status}</option>)}</select></label>
        <label className="grid gap-2 text-[13px]">Condition<select className="h-10 rounded-[6px] border px-3" name="condition" defaultValue={params.condition ?? ""}><option value="">All</option>{["Excellent","Good","Fair","Poor","Damaged"].map((condition) => <option key={condition}>{condition}</option>)}</select></label>
        <label className="grid gap-2 text-[13px]">Sort<select className="h-10 rounded-[6px] border px-3" name="sort" defaultValue={params.sort ?? "newest"}><option value="newest">Newest</option><option value="name">Name</option><option value="tag">Asset tag</option><option value="status">Status</option></select></label>
        <div className="flex items-end gap-2"><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Apply</button><Link className="h-10 rounded-[8px] border px-4 py-2" href="/asset-manager/assets">Clear</Link></div>
      </form>
      <section className="overflow-x-auto rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] [box-shadow:var(--cast-stock)]">
        {assets.length === 0 ? <p className="p-8 text-center text-[var(--color-muted)]">No assets match these filters.</p> : (
          <table className="w-full border-collapse text-left text-[14px]"><thead><tr className="text-[var(--color-muted)]"><th className="border-b p-3">Tag</th><th className="border-b p-3">Name</th><th className="border-b p-3">Category</th><th className="border-b p-3">Department</th><th className="border-b p-3">Location</th><th className="border-b p-3">Condition</th><th className="border-b p-3">Status</th></tr></thead><tbody>{assets.map((asset) => (
            <tr key={asset._id.toString()} className="border-b"><td className="p-3"><Link className="font-semibold underline" href={`/asset-manager/assets/${asset._id}`}>{asset.assetTag}</Link></td><td className="p-3">{asset.name}</td><td className="p-3">{asset.categoryId ? categoryById.get(asset.categoryId.toString()) ?? "—" : "—"}</td><td className="p-3">{asset.departmentId ? departmentById.get(asset.departmentId.toString()) ?? "—" : "—"}</td><td className="p-3">{asset.location || "—"}</td><td className="p-3">{asset.condition}</td><td className="p-3">{asset.status}</td></tr>
          ))}</tbody></table>
        )}
      </section>
      <div className="mt-5 flex items-center justify-between text-[13px]"><span>{total} assets · page {page} of {totalPages}</span><div className="flex gap-2">{page > 1 && <Link className="rounded border px-3 py-2" href={`/asset-manager/assets?${new URLSearchParams({ ...Object.fromEntries(query), page: String(page - 1) })}`}>Previous</Link>}<Link className="rounded border px-3 py-2" href={`/asset-manager/assets?${new URLSearchParams({ ...Object.fromEntries(query), page: String(Math.min(totalPages, page + 1)) })}`}>Next</Link></div></div>
    </main>
  );
}
