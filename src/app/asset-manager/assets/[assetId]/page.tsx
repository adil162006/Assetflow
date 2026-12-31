import Link from "next/link";
import mongoose from "mongoose";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { AssetAuditCycle } from "@/models/AssetAuditCycle";
import { ActivityLog } from "@/models/ActivityLog";
import { AssetCategory } from "@/models/AssetCategory";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { AssetRegistrationForm } from "@/components/asset-manager/AssetRegistrationForm";
import { ToastFeedback } from "@/components/ToastFeedback";
import { transitionAssetLifecycle } from "../../actions";
import { getAssetUploadLimits } from "@/lib/env";

export const instant = false;

export default async function AssetDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ assetId: string }>;
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const route = await params;
  const feedback = await searchParams;
  const limits = getAssetUploadLimits();
  if (!mongoose.isValidObjectId(route.assetId)) return <main className="workspace-page">Asset not found.</main>;
  const asset = await Asset.findOne({
    _id: new mongoose.Types.ObjectId(route.assetId),
    organizationId: organization._id,
  }).lean();
  if (!asset) return <main className="workspace-page">Asset not found.</main>;
  const [
    allocations,
    transfers,
    maintenance,
    auditItems,
    activity,
    categories,
    departments,
    currentMembership,
    department,
  ] = await Promise.all([
    AssetAllocation.find({ organizationId: organization._id, assetId: asset._id }).sort({ allocationDate: -1 }).lean(),
    AssetTransferRequest.find({ organizationId: organization._id, assetId: asset._id }).sort({ createdAt: -1 }).lean(),
    MaintenanceRequest.find({ organizationId: organization._id, assetId: asset._id }).sort({ createdAt: -1 }).lean(),
    AssetAuditItem.find({ organizationId: organization._id, assetId: asset._id }).sort({ createdAt: -1 }).lean(),
    ActivityLog.find({ organizationId: organization._id, assetId: asset._id }).sort({ createdAt: -1 }).lean(),
    AssetCategory.find({ organizationId: organization._id }).sort({ name: 1 }).lean(),
    Department.find({ organizationId: organization._id }).sort({ name: 1 }).lean(),
    asset.assignedTo ? Membership.findById(asset.assignedTo).lean() : null,
    asset.departmentId ? Department.findById(asset.departmentId).lean() : null,
  ]);
  const currentUser = currentMembership ? await User.findById(currentMembership.userId).lean() : null;
  const auditCycles = await AssetAuditCycle.find({
    organizationId: organization._id,
    _id: { $in: auditItems.map((item) => item.auditCycleId) },
  }).lean();
  const cycleById = new Map(auditCycles.map((cycle) => [cycle._id.toString(), cycle]));
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>{asset.assetTag} · {asset.name}</h1><span>{asset.status} · {asset.condition} · {asset.location || "No location"}</span></header>
      <div className="mb-6 flex flex-wrap gap-3">
        {asset.status === "Available" && <Link className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 py-2 font-semibold text-[var(--color-board-type)]" href="/asset-manager/allocations">Allocate asset</Link>}
        {asset.status === "Allocated" && <Link className="h-10 rounded-[8px] border px-4 py-2 font-semibold" href="/asset-manager/transfers">View transfers</Link>}
        <Link className="h-10 rounded-[8px] border px-4 py-2 font-semibold" href="/asset-manager/maintenance">Maintenance</Link>
        {asset.status === "Available" && (
          <>
            <form action={transitionAssetLifecycle}><input type="hidden" name="assetId" value={asset._id.toString()} /><input type="hidden" name="status" value="Lost" /><button className="h-10 rounded-[8px] border px-4 font-semibold">Mark lost</button></form>
            <form action={transitionAssetLifecycle}><input type="hidden" name="assetId" value={asset._id.toString()} /><input type="hidden" name="status" value="Retired" /><button className="h-10 rounded-[8px] border px-4 font-semibold">Retire</button></form>
            <form action={transitionAssetLifecycle}><input type="hidden" name="assetId" value={asset._id.toString()} /><input type="hidden" name="status" value="Disposed" /><button className="h-10 rounded-[8px] border px-4 font-semibold">Dispose</button></form>
          </>
        )}
        {asset.status === "Allocated" && <form action={transitionAssetLifecycle}><input type="hidden" name="assetId" value={asset._id.toString()} /><input type="hidden" name="status" value="Lost" /><button className="h-10 rounded-[8px] border px-4 font-semibold">Mark lost</button></form>}
        {asset.status === "Lost" && (
          <>
            <form action={transitionAssetLifecycle}><input type="hidden" name="assetId" value={asset._id.toString()} /><input type="hidden" name="status" value="Retired" /><button className="h-10 rounded-[8px] border px-4 font-semibold">Retire</button></form>
            <form action={transitionAssetLifecycle}><input type="hidden" name="assetId" value={asset._id.toString()} /><input type="hidden" name="status" value="Disposed" /><button className="h-10 rounded-[8px] border px-4 font-semibold">Dispose</button></form>
          </>
        )}
        {asset.status === "Retired" && <form action={transitionAssetLifecycle}><input type="hidden" name="assetId" value={asset._id.toString()} /><input type="hidden" name="status" value="Disposed" /><button className="h-10 rounded-[8px] border px-4 font-semibold">Dispose</button></form>}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-5 text-2xl">Asset information</h2>
          <dl className="grid gap-4 text-[14px] sm:grid-cols-2">
            <div><dt className="text-[var(--color-muted)]">Asset tag</dt><dd className="font-semibold">{asset.assetTag}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Serial number</dt><dd>{asset.serialNumber || "—"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Status</dt><dd>{asset.status}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Condition</dt><dd>{asset.condition}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Location</dt><dd>{asset.location || "—"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Department</dt><dd>{department?.name ?? "—"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Current holder</dt><dd>{currentUser?.name ?? currentUser?.email ?? "—"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Acquisition date</dt><dd>{asset.acquisitionDate?.toLocaleDateString() ?? "—"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Acquisition cost</dt><dd>{asset.acquisitionCost == null ? "—" : asset.acquisitionCost.toLocaleString()}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Shared / bookable</dt><dd>{asset.isSharedBookable ? "Yes" : "No"}</dd></div>
          </dl>
          <p className="mt-5 text-[14px]">{asset.description || "No description."}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div><h3 className="mb-2 font-semibold">Images</h3>{asset.images.length ? <div className="grid gap-3 sm:grid-cols-2">{asset.images.map((image) => {
              const url = image.secureUrl ?? image.url;
              return url ? <a key={image.publicId ?? url} href={url} target="_blank" rel="noreferrer"><img loading="lazy" src={url} alt={image.originalFilename ?? image.fileName ?? "Asset"} className="h-40 w-full rounded object-cover" /></a> : null;
            })}</div> : <p className="text-[13px] text-[var(--color-muted)]">No images.</p>}</div>
            <div><h3 className="mb-2 font-semibold">Documents</h3>{asset.documents.length ? asset.documents.map((document) => {
              const url = document.secureUrl ?? document.url;
              return url ? <a key={document.publicId ?? url} className="block break-all text-[13px] underline" href={url} target="_blank" rel="noreferrer">{document.originalFilename ?? document.fileName ?? url}</a> : null;
            }) : <p className="text-[13px] text-[var(--color-muted)]">No documents.</p>}</div>
          </div>
        </section>
        <aside className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-5 text-xl">Edit asset</h2>
          <AssetRegistrationForm
            initialAsset={{
              _id: asset._id.toString(),
              name: asset.name,
              description: asset.description,
              categoryId: asset.categoryId.toString(),
              serialNumber: asset.serialNumber,
              acquisitionDate: asset.acquisitionDate?.toISOString().slice(0, 10),
              acquisitionCost: asset.acquisitionCost,
              condition: asset.condition,
              location: asset.location,
              departmentId: asset.departmentId?.toString() ?? null,
              isSharedBookable: asset.isSharedBookable,
              images: asset.images.map((image) => ({
                publicId: image.publicId ?? undefined,
                secureUrl: image.secureUrl ?? undefined,
                url: image.url ?? undefined,
                fileName: image.fileName ?? undefined,
                originalFilename: image.originalFilename ?? undefined,
                format: image.format ?? undefined,
                bytes: image.bytes ?? undefined,
                resourceType: image.resourceType ?? undefined,
              })),
              documents: asset.documents.map((document) => ({
                publicId: document.publicId ?? undefined,
                secureUrl: document.secureUrl ?? undefined,
                url: document.url ?? undefined,
                fileName: document.fileName ?? undefined,
                originalFilename: document.originalFilename ?? undefined,
                format: document.format ?? undefined,
                bytes: document.bytes ?? undefined,
                resourceType: document.resourceType ?? undefined,
              })),
              customFields: asset.customFields as Record<string, unknown>,
            }}
            categories={categories.map((category) => ({ _id: category._id.toString(), name: category.name, customFields: category.customFields.map((field) => ({ key: field.key, label: field.label, type: field.type, required: field.required, options: field.options, defaultValue: field.defaultValue })) }))}
            departments={departments.map((department) => ({ _id: department._id.toString(), name: department.name }))}
            maxImages={limits.images}
            maxDocuments={limits.documents}
          />
        </aside>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Allocation history</h2>{allocations.length ? allocations.map((item) => <div key={item._id.toString()} className="border-t py-3 text-[13px]"><strong>{item.status}</strong><span className="block text-[var(--color-muted)]">{item.allocationDate.toLocaleDateString()} · expected {item.expectedReturnDate?.toLocaleDateString() ?? "—"}</span></div>) : <p className="text-[13px] text-[var(--color-muted)]">No allocation history.</p>}</section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Transfer history</h2>{transfers.length ? transfers.map((item) => <div key={item._id.toString()} className="border-t py-3 text-[13px]"><strong>{item.status}</strong><span className="block text-[var(--color-muted)]">{item.reason}</span></div>) : <p className="text-[13px] text-[var(--color-muted)]">No transfer history.</p>}</section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Maintenance history</h2>{maintenance.length ? maintenance.map((item) => <div key={item._id.toString()} className="border-t py-3 text-[13px]"><strong>{item.status}</strong><span className="block text-[var(--color-muted)]">{item.issueDescription}</span></div>) : <p className="text-[13px] text-[var(--color-muted)]">No maintenance history.</p>}</section>
        <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Audit history</h2>{auditItems.length ? auditItems.map((item) => <div key={item._id.toString()} className="border-t py-3 text-[13px]"><strong>{item.verificationStatus}</strong><span className="block text-[var(--color-muted)]">{cycleById.get(item.auditCycleId.toString())?.name ?? "Audit"} · {item.reviewStatus}</span></div>) : <p className="text-[13px] text-[var(--color-muted)]">No audit history.</p>}</section>
      </div>
      <section className="mt-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]"><h2 className="mb-4 text-xl">Complete activity timeline</h2>{activity.length ? activity.map((event) => <div key={event._id.toString()} className="border-t py-3 text-[13px]"><time className="text-[var(--color-muted)]">{event.createdAt.toLocaleString()}</time><strong className="block">{event.action}</strong><span>{event.description}</span></div>) : <p className="text-[13px] text-[var(--color-muted)]">No activity yet.</p>}</section>
    </main>
  );
}
