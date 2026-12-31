import { notFound } from "next/navigation";
import { requireRole } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetCategory } from "@/models/AssetCategory";
import { AssetAllocation } from "@/models/AssetAllocation";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { AssetAuditCycle } from "@/models/AssetAuditCycle";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { AttachmentGallery } from "@/components/asset-manager/AttachmentGallery";

export default async function DepartmentAssetDetail({ params }: { params: Promise<{ assetId: string }> }) {
  const { membership } = await requireRole("DEPARTMENT_HEAD"); const { assetId } = await params;
  if (!membership.departmentId) notFound();
  const asset = await Asset.findOne({ _id: assetId, organizationId: membership.organizationId, departmentId: membership.departmentId }).lean();
  if (!asset) notFound();
  const [category, allocations, maintenance, auditItems, members] = await Promise.all([
    AssetCategory.findOne({ _id: asset.categoryId, organizationId: membership.organizationId }).lean(),
    AssetAllocation.find({ organizationId: membership.organizationId, assetId: asset._id }).sort({ allocationDate: -1 }).lean(),
    MaintenanceRequest.find({ organizationId: membership.organizationId, assetId: asset._id }).sort({ createdAt: -1 }).lean(),
    AssetAuditItem.find({ organizationId: membership.organizationId, assetId: asset._id }).sort({ createdAt: -1 }).limit(30).lean(),
    Membership.find({ organizationId: membership.organizationId }).lean(),
  ]);
  const users = await User.find({ _id: { $in: members.map((m) => m.userId) } }).lean(); const userById = new Map(users.map((u) => [u._id.toString(), u.name ?? u.email ?? "Member"])); const memberById = new Map(members.map((m) => [m._id.toString(), userById.get(m.userId.toString()) ?? "Member"]));
  const cycles = await AssetAuditCycle.find({ organizationId: membership.organizationId, _id: { $in: auditItems.map((i) => i.auditCycleId) } }).lean(); const cycleById = new Map(cycles.map((c) => [c._id.toString(), c.name]));
  return <main className="workspace-page"><header className="workspace-heading"><p>Department asset record</p><h1>{asset.assetTag} · {asset.name}</h1><span>Read only asset information and lifecycle history.</span></header><section className="grid gap-5 lg:grid-cols-2"><article className="rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Asset information</h2><dl className="grid gap-3 text-sm sm:grid-cols-2">{[["Category", category?.name ?? "—"], ["Serial number", asset.serialNumber ?? "—"], ["Status", asset.status], ["Condition", asset.condition], ["Location", asset.location || "—"], ["Current holder", asset.assignedTo ? memberById.get(asset.assignedTo.toString()) ?? "Member" : "—"], ["Shared bookable", asset.isSharedBookable ? "Yes" : "No"], ["Description", asset.description || "—"]].map(([k, v]) => <div key={k}><dt className="text-[var(--color-muted)]">{k}</dt><dd>{v}</dd></div>)}</dl></article><article className="rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Images</h2><AttachmentGallery attachments={asset.images.map((a) => ({ secureUrl: a.secureUrl, originalFilename: a.originalFilename, fileName: a.fileName, format: a.format, bytes: a.bytes, resourceType: a.resourceType, uploadedAt: a.uploadedAt }))} /><h2 className="mb-3 mt-5 text-xl">Documents</h2><AttachmentGallery attachments={asset.documents.map((a) => ({ secureUrl: a.secureUrl, originalFilename: a.originalFilename, fileName: a.fileName, format: a.format, bytes: a.bytes, resourceType: a.resourceType, uploadedAt: a.uploadedAt }))} /></article></section><section className="mt-5 rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Allocation history</h2>{allocations.length === 0 ? <p>No allocation history.</p> : allocations.map((a) => <p className="border-t py-2 text-sm" key={a._id.toString()}>{memberById.get(a.employeeId?.toString() ?? "") ?? "Department allocation"} · {a.status} · {a.allocationDate.toLocaleDateString()} · return by {a.expectedReturnDate?.toLocaleDateString() ?? "—"}</p>)}</section><section className="mt-5 rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Maintenance history</h2>{maintenance.length === 0 ? <p>No maintenance history.</p> : maintenance.map((m) => <article className="border-t py-2 text-sm" key={m._id.toString()}><strong>{m.status} · {m.priority}</strong><p>{m.issueDescription}</p><AttachmentGallery attachments={m.attachments.map((a) => ({ secureUrl: a.secureUrl, originalFilename: a.originalFilename, fileName: a.fileName, format: a.format, bytes: a.bytes, resourceType: a.resourceType, uploadedAt: a.uploadedAt }))} /></article>)}</section><section className="mt-5 rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Audit history</h2>{auditItems.length === 0 ? <p>No audit records.</p> : auditItems.map((i) => <p className="border-t py-2 text-sm" key={i._id.toString()}>{cycleById.get(i.auditCycleId.toString()) ?? "Audit"} · {i.verificationStatus} · {i.observedCondition ?? "Condition not recorded"} · {i.notes || "—"}</p>)}</section></main>;
}
