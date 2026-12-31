"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  attachMaintenanceAttachments,
  createMaintenanceRequest,
} from "@/app/employee/actions";
import { AssetFileUpload } from "@/components/asset-manager/AssetFileUpload";

type Asset = { _id: string; assetTag: string; name: string };

function fileKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function MaintenanceRequestForm({ assets }: { assets: Asset[] }) {
  const [images, setImages] = useState<File[]>([]);
  const [documents, setDocuments] = useState<File[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const uploadFile = (file: File, assetId: string, kind: "images" | "documents") =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const data = new FormData();
      data.set("file", file);
      data.set("assetId", assetId);
      data.set("kind", kind);
      data.set("context", "maintenance");
      xhr.open("POST", "/api/cloudinary/upload");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          setProgress((current) => ({
            ...current,
            [fileKey(file)]: Math.round((event.loaded / event.total) * 100),
          }));
        }
      };
      xhr.onload = () => {
        try {
          const response = JSON.parse(xhr.responseText) as {
            metadata?: Record<string, unknown>;
            error?: string;
          };
          if (xhr.status >= 200 && xhr.status < 300 && response.metadata) {
            resolve(response.metadata);
          } else {
            reject(new Error(response.error ?? "Upload failed"));
          }
        } catch {
          reject(new Error("Upload failed"));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed"));
      xhr.send(data);
    });

  const cleanup = async (assetId: string, metadata: Array<Record<string, unknown>>) => {
    await Promise.all(metadata.map((item) =>
      fetch("/api/cloudinary/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: "maintenance",
          assetId,
          publicId: item.publicId,
          kind: item.kind,
          resourceType: item.resourceType,
          cleanupProof: item.cleanupProof,
        }),
      })
    ));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const assetId = String(formData.get("assetId") ?? "");
    let requestId = "";
    const uploaded: Array<Record<string, unknown>> = [];
    try {
      const created = await createMaintenanceRequest(formData);
      if (!created.ok) throw new Error(created.error);
      requestId = created.requestId;
      for (const [kind, files] of [["images", images], ["documents", documents]] as const) {
        for (const file of files) uploaded.push({ ...(await uploadFile(file, assetId, kind)), kind });
      }
      if (uploaded.length) {
        const attachData = new FormData();
        attachData.set("requestId", requestId);
        attachData.set("assetId", assetId);
        attachData.set("metadata", JSON.stringify(uploaded));
        const attached = await attachMaintenanceAttachments(attachData);
        if (!attached.ok) throw new Error(attached.error);
      }
      window.location.href = "/employee?success=Maintenance%20request%20submitted";
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Unable to submit request";
      if (requestId) {
        if (uploaded.length) await cleanup(assetId, uploaded);
        window.location.href = `/employee?error=${encodeURIComponent(message)}`;
        return;
      }
      setError(message);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="grid gap-1 text-[12px]">Asset<select className="h-10 rounded border px-2" name="assetId" required><option value="">Select asset</option>{assets.map((asset) => <option key={asset._id} value={asset._id}>{asset.assetTag} · {asset.name}</option>)}</select></label>
      <label className="grid gap-1 text-[12px]">Priority<select className="h-10 rounded border px-2" name="priority" defaultValue="Medium">{["Low","Medium","High","Critical"].map((priority) => <option key={priority}>{priority}</option>)}</select></label>
      <label className="grid gap-1 text-[12px]">Issue description<textarea className="min-h-20 rounded border px-2 py-1" name="issueDescription" required /></label>
      <div className="grid gap-1 text-[12px]">Supporting photos<AssetFileUpload kind="images" files={images} setFiles={setImages} existing={[]} onDeleteExisting={async () => undefined} progress={progress} maxFiles={10} /></div>
      <div className="grid gap-1 text-[12px]">Supporting documents<AssetFileUpload kind="documents" files={documents} setFiles={setDocuments} existing={[]} onDeleteExisting={async () => undefined} progress={progress} maxFiles={10} /></div>
      {error && <p className="text-[12px] text-red-700">{error}</p>}
      <button disabled={submitting} className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] disabled:opacity-60">Submit maintenance request</button>
    </form>
  );
}
