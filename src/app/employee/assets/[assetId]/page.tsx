import mongoose from "mongoose";
import { notFound } from "next/navigation";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetCategory } from "@/models/AssetCategory";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { AttachmentGallery } from "@/components/asset-manager/AttachmentGallery";

export default async function EmployeeAssetDetail({ params }: { params: Promise<{ assetId: string }> }) {
  const { membership } = await requireOrganizationMembership();
  const { assetId } = await params;
  if (!mongoose.isValidObjectId(assetId)) notFound();
  const allocations = await AssetAllocation.find({ organizationId: membership.organizationId, employeeId: membership._id, assetId: new mongoose.Types.ObjectId(assetId) }).sort({ allocationDate: -1 }).lean();
  if (!allocations.length) notFound();
  const asset = await Asset.findOne({ _id: assetId, organizationId: membership.organizationId }).lean();
  if (!asset) notFound();
  const [category, maintenance] = await Promise.all([
    AssetCategory.findOne({ _id: asset.categoryId, organizationId: membership.organizationId }).lean(),
    MaintenanceRequest.find({ organizationId: membership.organizationId, assetId: asset._id }).sort({ createdAt: -1 }).lean(),
  ]);
  return <main className="workspace-page"><header className="workspace-heading"><p>My Assets</p><h1>{asset.name}</h1><span>{asset.assetTag} · {asset.status}</span></header>
    <section className="grid gap-6 lg:grid-cols-2"><article className="rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-4 text-xl">Asset information</h2><dl className="grid grid-cols-[150px_1fr] gap-3 text-sm">{[["Asset tag",asset.assetTag],["Serial number",asset.serialNumber || "—"],["Category",category?.name ?? "—"],["Status",asset.status],["Condition",asset.condition],["Location",asset.location || "—"],["Description",asset.description || "—"]].map(([label,value])=><div key={label} className="contents"><dt className="text-[var(--color-muted)]">{label}</dt><dd>{value}</dd></div>)}</dl><h3 className="mb-2 mt-5 font-semibold">Images</h3><AttachmentGallery attachments={asset.images.map((item)=>({secureUrl:item.secureUrl,originalFilename:item.originalFilename,fileName:item.fileName,format:item.format,bytes:item.bytes,resourceType:item.resourceType,uploadedAt:item.uploadedAt}))} /><h3 className="mb-2 mt-5 font-semibold">Documents</h3><AttachmentGallery attachments={asset.documents.map((item)=>({secureUrl:item.secureUrl,originalFilename:item.originalFilename,fileName:item.fileName,format:item.format,bytes:item.bytes,resourceType:item.resourceType,uploadedAt:item.uploadedAt}))} /></article>
    <article className="rounded border bg-[var(--color-cotton)] p-5"><h2 className="mb-3 text-xl">Your allocation history</h2>{allocations.map((allocation)=><div key={allocation._id.toString()} className="border-t py-3 text-sm"><p><strong>{allocation.status}</strong> · allocated {allocation.allocationDate.toLocaleDateString()}</p><p>Expected return {allocation.expectedReturnDate?.toLocaleDateString() ?? "—"} · actual return {allocation.actualReturnDate?.toLocaleDateString() ?? "—"}</p>{allocation.returnCondition&&<p>Check-in condition: {allocation.returnCondition}</p>}{allocation.returnNotes&&<p>Check-in notes: {allocation.returnNotes}</p>}{allocation.returnRequestReason&&<p>Return reason: {allocation.returnRequestReason}</p>}</div>)}<h2 className="mb-3 mt-5 text-xl">Your maintenance history</h2>{maintenance.length===0?<p className="text-sm">No maintenance requests.</p>:maintenance.map((request)=><div key={request._id.toString()} className="border-t py-3 text-sm"><strong>{request.status}</strong> · {request.priority}<p>{request.issueDescription}</p>{request.rejectionReason&&<p>Review note: {request.rejectionReason}</p>}{request.resolutionDescription&&<p>Resolution: {request.resolutionDescription}</p>}</div>)}</article></section>
  </main>;
}
