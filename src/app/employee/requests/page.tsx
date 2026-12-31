import mongoose from "mongoose";
import { requireOrganizationMembership } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetAllocationRequest } from "@/models/AssetAllocationRequest";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { AttachmentGallery } from "@/components/asset-manager/AttachmentGallery";

export default async function EmployeeRequestsPage() {
  const { membership, user } = await requireOrganizationMembership();
  const userId = new mongoose.Types.ObjectId(user.id);
  const [allocationRequests, transferRequests, maintenanceRequests, allocations] = await Promise.all([
    AssetAllocationRequest.find({ organizationId: membership.organizationId, requestedBy: membership._id }).sort({ createdAt: -1 }).lean(),
    AssetTransferRequest.find({ organizationId: membership.organizationId, requestedBy: userId }).sort({ createdAt: -1 }).lean(),
    MaintenanceRequest.find({ organizationId: membership.organizationId, requestedBy: userId }).sort({ createdAt: -1 }).lean(),
    AssetAllocation.find({ organizationId: membership.organizationId, employeeId: membership._id }).sort({ allocationDate: -1 }).lean(),
  ]);
  const assetIds = [...allocationRequests.map((request) => request.assetId), ...transferRequests.map((request) => request.assetId), ...maintenanceRequests.map((request) => request.assetId), ...allocations.map((allocation) => allocation.assetId)];
  const memberIds = [...transferRequests.flatMap((request) => [request.currentHolderId, request.requestedTo]), ...maintenanceRequests.map((request) => request.technicianId)].filter((id): id is mongoose.Types.ObjectId => Boolean(id));
  const [assets, members] = await Promise.all([
    Asset.find({ organizationId: membership.organizationId, _id: { $in: assetIds } }).lean(),
    Membership.find({ organizationId: membership.organizationId, _id: { $in: memberIds } }).lean(),
  ]);
  const users = await User.find({ _id: { $in: members.map((member) => member.userId) } }).lean();
  const assetById = new Map(assets.map((asset) => [asset._id.toString(), asset]));
  const assetName = (id: mongoose.Types.ObjectId) => {
    const asset = assetById.get(id.toString());
    return asset ? `${asset.assetTag} · ${asset.name}` : "Asset";
  };
  const memberName = (id: mongoose.Types.ObjectId | null | undefined) => {
    if (!id) return "Unassigned";
    const member = members.find((item) => item._id.toString() === id.toString());
    const person = member && users.find((item) => item._id.toString() === member.userId.toString());
    return person?.name ?? person?.email ?? "Member";
  };
  const returnRequests = allocations.filter((allocation) => allocation.returnRequestedAt || allocation.returnRequestedBy);
  return <main className="workspace-page">
    <header className="workspace-heading"><p>Employee self service</p><h1>My Requests</h1><span>Track allocation, maintenance, return, and transfer requests through each review stage.</span></header>
    <section className="mb-6 rounded border bg-[var(--color-cotton)] p-5">
      <h2 className="mb-3 text-xl">Allocation requests</h2>
      {allocationRequests.length === 0 ? <p className="text-sm">No allocation requests.</p> : allocationRequests.map((request) => {
        const allocation = allocations.find((item) => item.assetId.toString() === request.assetId.toString() && item.allocationDate >= request.createdAt && item.status !== "Cancelled");
        return <article key={request._id.toString()} className="border-t py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><strong>{assetName(request.assetId)}</strong><span>{request.status}</span></div>
          <p>Submitted {request.createdAt.toLocaleString()}{request.reason ? ` · ${request.reason}` : ""}</p>
          {request.reviewNotes && <p>Department Head remarks: {request.reviewNotes}</p>}
          {request.status === "Completed" && allocation && <p className="mt-1">Allocated {allocation.allocationDate.toLocaleDateString()} · Expected return {allocation.expectedReturnDate?.toLocaleDateString() ?? "Not set"} · <a className="underline" href={`/employee/assets/${request.assetId}`}>View asset and allocation history</a></p>}
          {request.status === "Completed" && !allocation && <p>Allocation was completed. The current allocation record is no longer active.</p>}
        </article>;
      })}
    </section>
    <section className="mb-6 rounded border bg-[var(--color-cotton)] p-5">
      <h2 className="mb-3 text-xl">Return requests</h2>
      {returnRequests.length === 0 ? <p className="text-sm">No return requests.</p> : returnRequests.map((allocation) => {
        const completed = allocation.status === "Returned" && allocation.returnRequestStatus === "Approved";
        const status = completed ? "Completed" : allocation.returnRequestStatus;
        return <article key={allocation._id.toString()} className="border-t py-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><strong>{assetName(allocation.assetId)}</strong><span>{status}</span></div>
          <p>Submitted {allocation.returnRequestedAt?.toLocaleString() ?? "—"} · {allocation.returnRequestReason || "No reason provided"}</p>
          {allocation.returnRequestRemarks && <p>Employee remarks: {allocation.returnRequestRemarks}</p>}
          {allocation.returnRequestStatus === "Rejected" && allocation.returnReviewNotes && <p>Asset Manager reason: {allocation.returnReviewNotes}</p>}
          {completed && <p>Checked in {allocation.actualReturnDate?.toLocaleDateString() ?? "—"} · Condition {allocation.returnCondition ?? "Not recorded"}{allocation.returnNotes ? ` · ${allocation.returnNotes}` : ""}</p>}
        </article>;
      })}
    </section>
    <section className="mb-6 rounded border bg-[var(--color-cotton)] p-5">
      <h2 className="mb-3 text-xl">Transfer requests</h2>
      {transferRequests.length === 0 ? <p className="text-sm">No transfer requests.</p> : transferRequests.map((request) => <article key={request._id.toString()} className="border-t py-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><strong>{assetName(request.assetId)}</strong><span>{request.status}</span></div>
        <p>Submitted {request.createdAt.toLocaleString()} · Current holder: {memberName(request.currentHolderId)} · Recipient: {memberName(request.requestedTo)}</p>
        <p>Reason: {request.reason}{request.requestRemarks ? ` · Remarks: ${request.requestRemarks}` : ""}</p>
        <div className="mt-2 grid gap-1 rounded bg-black/[0.03] p-3 sm:grid-cols-2">
          <p>Department Head: {request.departmentHeadDecision ?? (request.departmentHeadApprovedAt ? "Approved" : "Pending")}{request.departmentHeadApprovedAt ? ` · ${request.departmentHeadApprovedAt.toLocaleString()}` : ""}</p>
          <p>Asset Manager: {request.assetManagerDecision ?? (request.assetManagerApprovedAt ? "Approved" : "Pending")}{request.assetManagerApprovedAt ? ` · ${request.assetManagerApprovedAt.toLocaleString()}` : ""}</p>
        </div>
        {request.departmentHeadNotes && <p>Department Head remarks: {request.departmentHeadNotes}</p>}
        {request.assetManagerNotes && <p>Asset Manager remarks: {request.assetManagerNotes}</p>}
        {request.completedAt && <p>Transfer completed {request.completedAt.toLocaleString()}.</p>}
      </article>)}
    </section>
    <section className="rounded border bg-[var(--color-cotton)] p-5">
      <h2 className="mb-3 text-xl">Maintenance requests</h2>
      {maintenanceRequests.length === 0 ? <p className="text-sm">No maintenance requests.</p> : maintenanceRequests.map((request) => <article key={request._id.toString()} className="border-t py-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><strong>{assetName(request.assetId)}</strong><span>{request.status} · {request.priority}</span></div>
        <p>Submitted {request.createdAt.toLocaleString()} · {request.issueDescription}</p>
        {request.technicianId && <p>Assigned technician: {memberName(request.technicianId)}</p>}
        {request.rejectionReason && <p>Asset Manager reason: {request.rejectionReason}</p>}
        {request.technicianNotes && <p>Technician update: {request.technicianNotes}</p>}
        {request.resolutionDescription && <p>Resolution: {request.resolutionDescription}</p>}
        <AttachmentGallery attachments={request.attachments.map((item) => ({ secureUrl: item.secureUrl, originalFilename: item.originalFilename, fileName: item.fileName, format: item.format, bytes: item.bytes, resourceType: item.resourceType, uploadedAt: item.uploadedAt }))} />
      </article>)}
    </section>
  </main>;
}
