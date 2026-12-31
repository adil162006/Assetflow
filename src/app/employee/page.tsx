import { requireOrganizationMembership } from "@/auth/permissions";
import { Organization } from "@/models/Organization";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { AssetAuditCycle } from "@/models/AssetAuditCycle";
import { ToastFeedback } from "@/components/ToastFeedback";
import { AttachmentGallery } from "@/components/asset-manager/AttachmentGallery";
import { createTransferRequest, requestAssetReturn, requestDepartmentAssetAllocation } from "./actions";
import { MaintenanceRequestForm } from "@/components/asset-manager/MaintenanceRequestForm";
import { AuditVerificationForm } from "@/components/asset-manager/AuditVerificationForm";

export const instant = false;

export default async function EmployeePage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { membership } = await requireOrganizationMembership();
  if (!["EMPLOYEE", "DEPARTMENT_HEAD"].includes(membership.role)) {
    return <main className="workspace-page">Employee access required.</main>;
  }
  const feedback = await searchParams;
  const organization = await Organization.findById(membership.organizationId).lean();
  const allocationFilter: Record<string, unknown> = {
    organizationId: membership.organizationId,
    status: { $in: ["Active", "Overdue"] },
    $or: [{ employeeId: membership._id }],
  };
  if (membership.departmentId) allocationFilter.$or = [
    { employeeId: membership._id },
    { departmentId: membership.departmentId },
  ];
  const [allocations, memberships, assets, auditItems] = await Promise.all([
    AssetAllocation.find(allocationFilter).sort({ allocationDate: -1 }).lean(),
    Membership.find({ organizationId: membership.organizationId, status: "ACTIVE" }).lean(),
    Asset.find({ organizationId: membership.organizationId }).sort({ assetTag: 1 }).lean(),
    AssetAuditItem.find({
      organizationId: membership.organizationId,
      auditorId: membership._id,
      verificationStatus: "Pending",
    }).lean(),
  ]);
  const auditCycles = await AssetAuditCycle.find({
    organizationId: membership.organizationId,
    _id: { $in: auditItems.map((item) => item.auditCycleId) },
    status: "In Progress",
  }).lean();
  const auditItemsInProgress = auditItems.filter((item) =>
    auditCycles.some((cycle) => cycle._id.toString() === item.auditCycleId.toString())
  );
  const auditAssets = await Asset.find({
    organizationId: membership.organizationId,
    _id: { $in: auditItemsInProgress.map((item) => item.assetId) },
  }).lean();
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } }).lean();
  const userById = new Map(users.map((item) => [item._id.toString(), item]));
  const allocatedAssetIds = allocations.map((allocation) => allocation.assetId);
  const allocatedAssets = assets.filter((asset) => allocatedAssetIds.some((id) => id.toString() === asset._id.toString()));
  const requestableAssets = assets.filter((asset) => asset.departmentId?.toString() === membership.departmentId?.toString() && asset.status === "Available" && !asset.isSharedBookable);
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>{organization?.name ?? "Organization"}</p><h1>My Assets & Requests</h1><span>Request returns, transfers and maintenance from your allocated assets.</span></header>
      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-2xl">My allocated assets</h2>{allocations.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No active allocations.</p> : <div className="grid gap-3">{allocations.map((allocation) => {
        const asset = allocatedAssets.find((item) => item._id.toString() === allocation.assetId.toString());
        return <article key={allocation._id.toString()} className="grid gap-3 border-t py-4 md:grid-cols-[1fr_auto]"><div><strong>{asset?.assetTag ?? "Asset"} · {asset?.name ?? "Unknown"}</strong><span className="block text-[13px] text-[var(--color-muted)]">{allocation.status} · expected {allocation.expectedReturnDate?.toLocaleDateString() ?? "—"} · return request {allocation.returnRequestStatus}</span></div>{allocation.returnRequestStatus === "None" && <form action={requestAssetReturn}><input type="hidden" name="allocationId" value={allocation._id.toString()} /><button className="h-9 rounded-[8px] border px-3">Request return</button></form>}</article>;
      })}</div>}</section>
      <div className="grid gap-6 xl:grid-cols-2">
        {membership.departmentId && <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-xl">Request a department asset</h2>{requestableAssets.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No available department assets to request.</p> : <form action={requestDepartmentAssetAllocation} className="grid gap-3"><label className="grid gap-1 text-[12px]">Available asset<select className="h-10 rounded border px-2" name="assetId" required>{requestableAssets.map((asset) => <option key={asset._id.toString()} value={asset._id.toString()}>{asset.assetTag} · {asset.name}</option>)}</select></label><label className="grid gap-1 text-[12px]">Expected return date<input className="h-10 rounded border px-2" type="date" name="expectedReturnDate" /></label><label className="grid gap-1 text-[12px]">Reason<textarea className="min-h-16 rounded border p-2" name="reason" /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Send to Department Head</button></form>}</section>}
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-xl">Request asset transfer</h2><form action={createTransferRequest} className="grid gap-3"><label className="grid gap-1 text-[12px]">Allocated asset<select className="h-10 rounded border px-2" name="assetId" required><option value="">Select asset</option>{allocatedAssets.map((asset) => <option key={asset._id.toString()} value={asset._id.toString()}>{asset.assetTag} · {asset.name}</option>)}</select></label><label className="grid gap-1 text-[12px]">Requested recipient<select className="h-10 rounded border px-2" name="requestedToId" required><option value="">Select recipient</option>{memberships.filter((recipient) => recipient._id.toString() !== membership._id.toString()).map((recipient) => <option key={recipient._id.toString()} value={recipient._id.toString()}>{userById.get(recipient.userId.toString())?.name ?? "Member"} · {recipient.role}</option>)}</select></label><label className="grid gap-1 text-[12px]">Reason<textarea className="min-h-20 rounded border px-2 py-1" name="reason" required /></label><button className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]">Submit transfer request</button></form></section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-5 text-xl">Raise maintenance request</h2><MaintenanceRequestForm assets={assets.map((asset) => ({ _id: asset._id.toString(), assetTag: asset.assetTag, name: asset.name }))} /></section>
      </div>
      <section className="mt-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Assigned audit verification</h2>
        {auditItemsInProgress.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No active audit items assigned to you.</p> : auditItemsInProgress.map((item) => {
          const asset = auditAssets.find((entry) => entry._id.toString() === item.assetId.toString());
          const cycle = auditCycles.find((entry) => entry._id.toString() === item.auditCycleId.toString());
          return <article key={item._id.toString()} className="border-t py-5"><h3 className="text-lg">{asset?.assetTag ?? "Asset"} · {asset?.name ?? "Unknown"}</h3><p className="mb-3 text-[13px] text-[var(--color-muted)]">{cycle?.name ?? "Audit"}</p>{item.notes && <p className="text-[13px]">{item.notes}</p>}<AttachmentGallery attachments={item.attachments.map((attachment) => ({ secureUrl: attachment.secureUrl, originalFilename: attachment.originalFilename, fileName: attachment.fileName, format: attachment.format, bytes: attachment.bytes, resourceType: attachment.resourceType, uploadedAt: attachment.uploadedAt }))} />{item.verificationStatus === "Pending" && <AuditVerificationForm itemId={item._id.toString()} assetId={item.assetId.toString()} initialLocation={asset?.location ?? ""} successPath="/employee" />}</article>;
        })}
      </section>
    </main>
  );
}
