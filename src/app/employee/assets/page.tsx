import Link from "next/link";
import { requireOrganizationMembership } from "@/auth/permissions";
import { AssetAllocation } from "@/models/AssetAllocation";
import { Asset } from "@/models/Asset";
import { AssetCategory } from "@/models/AssetCategory";

export default async function MyAssetsPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; status?: string; sort?: string; page?: string }> }) {
  const { membership } = await requireOrganizationMembership();
  const params = await searchParams;
  const allocations = await AssetAllocation.find({ organizationId: membership.organizationId, employeeId: membership._id }).sort({ allocationDate: -1 }).lean();
  const ids = allocations.map((allocation) => allocation.assetId);
  const query: Record<string, unknown> = { organizationId: membership.organizationId, _id: { $in: ids } };
  if (params.q?.trim()) query.$or = [{ name: { $regex: params.q.trim().slice(0, 80), $options: "i" } }, { assetTag: { $regex: params.q.trim().slice(0, 80), $options: "i" } }];
  if (params.category) query.categoryId = params.category;
  if (params.status) query.status = params.status;
  const sortField = params.sort === "name" ? "name" : params.sort === "oldest" ? "createdAt" : "assetTag";
  const [assets, categories] = await Promise.all([Asset.find(query).sort({ [sortField]: params.sort === "oldest" ? 1 : 1 }).lean(), AssetCategory.find({ organizationId: membership.organizationId }).sort({ name: 1 }).lean()]);
  const pageSize = 20;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const pageAssets = assets.slice((page - 1) * pageSize, page * pageSize);
  const allocationByAsset = new Map<string, (typeof allocations)[number]>();
  for (const allocation of allocations) if (!allocationByAsset.has(allocation.assetId.toString())) allocationByAsset.set(allocation.assetId.toString(), allocation);
  const categoryById = new Map(categories.map((category) => [category._id.toString(), category.name]));
  const totalPages = Math.max(1, Math.ceil(assets.length / pageSize));
  return <main className="workspace-page"><header className="workspace-heading"><p>Personal directory</p><h1>My Assets</h1><span>Assets allocated to you, including prior allocation history.</span></header>
    <form className="mb-4 grid gap-2 rounded border bg-[var(--color-cotton)] p-4 sm:grid-cols-2 lg:grid-cols-5"><input className="rounded border p-2" name="q" placeholder="Search name or tag" defaultValue={params.q} /><select className="rounded border p-2" name="category" defaultValue={params.category}><option value="">All categories</option>{categories.map((category) => <option key={category._id.toString()} value={category._id.toString()}>{category.name}</option>)}</select><select className="rounded border p-2" name="status" defaultValue={params.status}><option value="">All statuses</option>{["Available","Allocated","Reserved","Under Maintenance","Lost","Retired","Disposed"].map((status) => <option key={status}>{status}</option>)}</select><select className="rounded border p-2" name="sort" defaultValue={params.sort}><option value="tag">Sort by tag</option><option value="name">Sort by name</option><option value="oldest">Oldest first</option></select><button className="rounded border px-4 py-2">Apply filters</button></form>
    {pageAssets.length === 0 ? <section className="rounded border bg-[var(--color-cotton)] p-6 text-sm">No matching allocated assets.</section> : <section className="overflow-x-auto rounded border bg-[var(--color-cotton)]"><table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-b text-[var(--color-muted)]">{["Asset","Tag / Serial","Category","Status / Condition","Location","Allocated","Expected return"].map((label) => <th className="p-3" key={label}>{label}</th>)}</tr></thead><tbody>{pageAssets.map((asset) => { const allocation = allocationByAsset.get(asset._id.toString()); return <tr key={asset._id.toString()} className="border-b"><td className="p-3"><Link className="font-semibold underline" href={`/employee/assets/${asset._id}`}>{asset.name}</Link></td><td className="p-3">{asset.assetTag}<br />{asset.serialNumber || "—"}</td><td className="p-3">{categoryById.get(asset.categoryId.toString()) ?? "—"}</td><td className="p-3">{asset.status}<br />{asset.condition}</td><td className="p-3">{asset.location || "—"}</td><td className="p-3">{allocation?.allocationDate?.toLocaleDateString() ?? "—"}</td><td className="p-3">{allocation?.expectedReturnDate?.toLocaleDateString() ?? "—"}</td></tr>; })}</tbody></table></section>}
    <div className="mt-4 flex items-center justify-between text-sm"><span>Page {page} of {totalPages} · {assets.length} assets</span><div className="flex gap-2">{page > 1 && <Link className="rounded border px-3 py-2" href={`/employee/assets?${new URLSearchParams({ ...params, page: String(page - 1) })}`}>Previous</Link>}{page < totalPages && <Link className="rounded border px-3 py-2" href={`/employee/assets?${new URLSearchParams({ ...params, page: String(page + 1) })}`}>Next</Link>}</div></div>
  </main>;
}
