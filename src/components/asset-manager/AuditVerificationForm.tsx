"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { verifyAuditItem } from "@/app/asset-manager/actions";
import { AssetFileUpload } from "@/components/asset-manager/AssetFileUpload";

function fileKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export function AuditVerificationForm({
  itemId,
  assetId,
  initialLocation,
  successPath,
}: {
  itemId: string;
  assetId: string;
  initialLocation: string;
  successPath: string;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const uploadFile = (file: File) =>
    new Promise<Record<string, unknown>>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const data = new FormData();
      data.set("file", file);
      data.set("assetId", assetId);
      data.set("itemId", itemId);
      data.set("kind", "documents");
      data.set("context", "audit");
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

  const cleanup = async (metadata: Array<Record<string, unknown>>) => {
    await Promise.all(metadata.map((item) =>
      fetch("/api/cloudinary/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: "audit",
          itemId,
          assetId,
          publicId: item.publicId,
          kind: "documents",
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
    let uploaded: Array<Record<string, unknown>> = [];
    try {
      uploaded = await Promise.all(files.map((file) => uploadFile(file)));
      formData.set("attachments", JSON.stringify(uploaded));
      const verified = await verifyAuditItem(formData);
      if (!verified.ok) throw new Error(verified.error);
      window.location.href = `${successPath}${successPath.includes("?") ? "&" : "?"}success=Audit%20item%20verified`;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Unable to verify audit item";
      if (uploaded.length) await cleanup(uploaded);
      setError(message);
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="itemId" value={itemId} />
      <label className="grid gap-1 text-[12px]">Verification<select className="h-10 rounded border px-2" name="verificationStatus" defaultValue="Verified"><option>Verified</option><option>Missing</option><option>Damaged</option></select></label>
      <label className="grid gap-1 text-[12px]">Observed condition<select className="h-10 rounded border px-2" name="observedCondition" defaultValue=""><option value="">Not observed</option>{["Excellent","Good","Fair","Poor","Damaged"].map((condition) => <option key={condition}>{condition}</option>)}</select></label>
      <label className="grid gap-1 text-[12px]">Observed location<input className="h-10 rounded border px-2" name="observedLocation" defaultValue={initialLocation} /></label>
      <div className="grid gap-1 text-[12px]">Evidence documents<AssetFileUpload kind="documents" files={files} setFiles={setFiles} existing={[]} onDeleteExisting={async () => undefined} progress={progress} maxFiles={10} /></div>
      <label className="grid gap-1 text-[12px] md:col-span-2">Notes<textarea className="min-h-16 rounded border px-2 py-1" name="notes" /></label>
      {error && <p className="text-[12px] text-red-700 md:col-span-2">{error}</p>}
      <button disabled={submitting} className="h-10 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] disabled:opacity-60 md:col-span-2">Verify item</button>
    </form>
  );
}
