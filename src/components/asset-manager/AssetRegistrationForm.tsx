"use client";

import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  attachAssetFiles,
  createAsset,
  deleteLegacyAssetAttachment,
  updateAsset,
} from "@/app/asset-manager/actions";
import {
  AssetFileUpload,
  type ExistingAttachment,
} from "@/components/asset-manager/AssetFileUpload";

type CustomField = {
  key: string;
  label: string;
  type: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "SELECT";
  required?: boolean;
  options?: string[];
  defaultValue?: unknown;
};

type Category = {
  _id: string;
  name: string;
  customFields: CustomField[];
};

type Department = { _id: string; name: string };

type InitialAsset = {
  _id: string;
  name: string;
  description?: string | null;
  categoryId: string;
  serialNumber?: string | null;
  acquisitionDate?: string | null;
  acquisitionCost?: number | null;
  condition: string;
  location?: string | null;
  departmentId?: string | null;
  isSharedBookable?: boolean;
  images?: ExistingAttachment[];
  documents?: ExistingAttachment[];
  customFields?: Record<string, unknown>;
};

export function AssetRegistrationForm({
  categories,
  departments,
  initialAsset,
  maxImages = 10,
  maxDocuments = 10,
}: {
  categories: Category[];
  departments: Department[];
  initialAsset?: InitialAsset;
  maxImages?: number;
  maxDocuments?: number;
}) {
  const [categoryId, setCategoryId] = useState(initialAsset?.categoryId ?? "");
  const [customValues, setCustomValues] = useState<Record<string, unknown>>(() => {
    const category = categories.find((item) => item._id === (initialAsset?.categoryId ?? categories[0]?._id));
    const defaults = Object.fromEntries((category?.customFields ?? []).filter((field) => field.defaultValue !== undefined).map((field) => [field.key, field.defaultValue]));
    return { ...defaults, ...(initialAsset?.customFields ?? {}) };
  });
  const [images, setImages] = useState<File[]>([]);
  const [documents, setDocuments] = useState<File[]>([]);
  const [existingImages, setExistingImages] = useState<ExistingAttachment[]>(initialAsset?.images ?? []);
  const [existingDocuments, setExistingDocuments] = useState<ExistingAttachment[]>(initialAsset?.documents ?? []);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const selectedCategory = useMemo(
    () => categories.find((category) => category._id === categoryId),
    [categories, categoryId]
  );
  const setCustomValue = (key: string, value: unknown) => {
    setCustomValues((current) => ({ ...current, [key]: value }));
  };
  const uploadFile = (file: File, assetId: string, kind: "images" | "documents") =>
    new Promise<{ metadata: Record<string, unknown> }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const data = new FormData();
      data.set("file", file);
      data.set("assetId", assetId);
      data.set("kind", kind);
      data.set(
        "selectedCount",
        String(kind === "images" ? images.length : documents.length)
      );
      xhr.open("POST", "/api/cloudinary/upload");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const key = `${file.name}:${file.size}:${file.lastModified}`;
          setProgress((current) => ({ ...current, [key]: Math.round((event.loaded / event.total) * 100) }));
        }
      };
      xhr.onload = () => {
        try {
          const response = JSON.parse(xhr.responseText) as { metadata?: Record<string, unknown>; error?: string };
          if (xhr.status >= 200 && xhr.status < 300 && response.metadata) resolve({ metadata: response.metadata });
          else reject(new Error(response.error ?? "Upload failed"));
        } catch {
          reject(new Error("Upload failed"));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed"));
      xhr.send(data);
    });

  const cleanupUploads = async (
    assetId: string,
    kind: "images" | "documents",
    metadata: Array<Record<string, unknown>>
  ) => {
    await Promise.all(metadata.map((item) =>
      fetch("/api/cloudinary/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId,
          publicId: item.publicId,
          kind,
          resourceType: item.resourceType,
          cleanupProof: item.cleanupProof,
        }),
      })
    ));
  };

  const uploadSelected = async (
    assetId: string,
    kind: "images" | "documents",
    files: File[]
  ) => {
    const uploaded = await Promise.all(files.map((file) => uploadFile(file, assetId, kind)));
    const metadata = uploaded.map((item) => item.metadata);
    const attachData = new FormData();
    attachData.set("assetId", assetId);
    attachData.set("kind", kind);
    attachData.set("metadata", JSON.stringify(metadata));
    const attached = await attachAssetFiles(attachData);
    if (!attached.ok) {
      await cleanupUploads(assetId, kind, metadata);
      throw new Error(attached.error);
    }
    return metadata;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    let assetId = initialAsset?._id ?? "";
    let uploadedImages: Array<Record<string, unknown>> = [];
    let uploadedDocuments: Array<Record<string, unknown>> = [];
    try {
      if (!initialAsset) {
        const created = await createAsset(formData);
        if (!created.ok) throw new Error(created.error);
        assetId = created.assetId;
      }
      if (images.length) {
        uploadedImages = await uploadSelected(assetId, "images", images);
      }
      if (documents.length) {
        uploadedDocuments = await uploadSelected(assetId, "documents", documents);
      }
      if (initialAsset) {
        const updated = await updateAsset(formData);
        if (!updated.ok) throw new Error(updated.error);
      }
      window.location.href = `/asset-manager/assets/${assetId}?success=${encodeURIComponent(initialAsset ? "Asset updated" : "Asset registered")}`;
    } catch (caught) {
      if (assetId && uploadedImages.length) await cleanupUploads(assetId, "images", uploadedImages);
      if (assetId && uploadedDocuments.length) await cleanupUploads(assetId, "documents", uploadedDocuments);
      const message = caught instanceof Error ? caught.message : "Unable to save asset";
      if (!initialAsset && assetId) {
        window.location.href = `/asset-manager/assets/${assetId}?error=${encodeURIComponent(message)}`;
        return;
      }
      setError(message);
      setSubmitting(false);
    }
  };

  const deleteExisting = async (kind: "images" | "documents", attachment: ExistingAttachment) => {
    if (!initialAsset) return;
    if (attachment.publicId) {
      const response = await fetch("/api/cloudinary/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetId: initialAsset._id,
          publicId: attachment.publicId,
          kind,
          resourceType: attachment.resourceType ?? "image",
        }),
      });
      if (!response.ok) throw new Error("Unable to delete existing file");
    } else if (attachment.url) {
      const data = new FormData();
      data.set("assetId", initialAsset._id);
      data.set("kind", kind);
      data.set("url", attachment.url);
      const removed = await deleteLegacyAssetAttachment(data);
      if (!removed.ok) throw new Error(removed.error);
    }
    if (kind === "images") setExistingImages((current) => current.filter((item) => item !== attachment));
    else setExistingDocuments((current) => current.filter((item) => item !== attachment));
  };
  return (
    <form onSubmit={submit} className="grid gap-5 md:grid-cols-2">
      {initialAsset && <input type="hidden" name="assetId" value={initialAsset._id} />}
      <input type="hidden" name="customFields" value={JSON.stringify(customValues)} />
      <label className="grid gap-2 text-[13px] font-medium">
        Asset name
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="name" required defaultValue={initialAsset?.name ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Category
        <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="categoryId" required value={categoryId} onChange={(event) => {
          const nextCategoryId = event.target.value;
          setCategoryId(nextCategoryId);
          const nextFields = categories.find((category) => category._id === nextCategoryId)?.customFields ?? [];
          setCustomValues((current) => ({
            ...Object.fromEntries(nextFields.filter((field) => field.defaultValue !== undefined).map((field) => [field.key, field.defaultValue])),
            ...Object.fromEntries(nextFields.filter((field) => Object.hasOwn(current, field.key)).map((field) => [field.key, current[field.key]])),
          }));
        }}>
          <option value="">Select category</option>
          {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-[13px] font-medium md:col-span-2">
        Description
        <textarea className="min-h-24 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="description" defaultValue={initialAsset?.description ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Serial number
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="serialNumber" defaultValue={initialAsset?.serialNumber ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Acquisition date
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="acquisitionDate" type="date" defaultValue={initialAsset?.acquisitionDate ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Acquisition cost
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="acquisitionCost" type="number" min="0" step="0.01" defaultValue={initialAsset?.acquisitionCost ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Condition
        <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="condition" defaultValue={initialAsset?.condition ?? "Good"}>
          {["Excellent", "Good", "Fair", "Poor", "Damaged"].map((condition) => <option key={condition}>{condition}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Location
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="location" defaultValue={initialAsset?.location ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Department
        <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="departmentId" defaultValue={initialAsset?.departmentId ?? ""}>
          <option value="">No department</option>
          {departments.map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-3 text-[13px] font-medium md:col-span-2">
        <input type="checkbox" name="isSharedBookable" defaultChecked={initialAsset?.isSharedBookable ?? false} />
        Shared / bookable resource
      </label>
      <div className="grid gap-2 text-[13px] font-medium">
        Asset images
        <AssetFileUpload kind="images" files={images} setFiles={setImages} existing={existingImages} onDeleteExisting={(attachment) => deleteExisting("images", attachment)} progress={progress} maxFiles={maxImages} />
      </div>
      <div className="grid gap-2 text-[13px] font-medium">
        Asset documents
        <AssetFileUpload kind="documents" files={documents} setFiles={setDocuments} existing={existingDocuments} onDeleteExisting={(attachment) => deleteExisting("documents", attachment)} progress={progress} maxFiles={maxDocuments} />
      </div>
      {selectedCategory?.customFields.map((field) => (
        <label key={field.key} className="grid gap-2 text-[13px] font-medium">
          {field.label}{field.required ? " *" : ""}
          {field.type === "SELECT" ? (
            <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" required={field.required} value={String(customValues[field.key] ?? "")} onChange={(event) => setCustomValue(field.key, event.target.value)}>
              <option value="">Select</option>
              {(field.options ?? []).map((option) => <option key={option}>{option}</option>)}
            </select>
          ) : field.type === "BOOLEAN" ? (
            <input type="checkbox" checked={Boolean(customValues[field.key])} onChange={(event) => setCustomValue(field.key, event.target.checked)} />
          ) : (
            <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" type={field.type === "NUMBER" ? "number" : field.type === "DATE" ? "date" : "text"} required={field.required} value={String(customValues[field.key] ?? "")} onChange={(event) => setCustomValue(field.key, event.target.value)} />
          )}
        </label>
      ))}
      {error && <p className="text-[13px] text-red-700 md:col-span-2">{error}</p>}
      <button disabled={submitting} className="h-11 rounded-[8px] bg-[var(--color-board)] px-5 font-semibold text-[var(--color-board-type)] disabled:opacity-60 md:col-span-2" type="submit">
        {initialAsset ? "Save asset" : "Register asset"}
      </button>
    </form>
  );
}
