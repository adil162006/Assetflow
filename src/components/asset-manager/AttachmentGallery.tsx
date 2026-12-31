"use client";

import { useState } from "react";

export type DisplayAttachment = {
  secureUrl?: string | null;
  originalFilename?: string;
  fileName?: string;
  format?: string;
  bytes?: number;
  resourceType?: "image" | "raw" | null;
  uploadedAt?: Date | string | null;
};

function safeCloudinaryUrl(value?: string | null) {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function AttachmentCard({ attachment, index }: { attachment: DisplayAttachment; index: number }) {
  const [imageState, setImageState] = useState<"loading" | "loaded" | "error">("loading");
  const url = safeCloudinaryUrl(attachment.secureUrl);
  const filename = attachment.originalFilename || attachment.fileName || `Attachment ${index + 1}`;
  const isPreviewImage = attachment.resourceType === "image" && ["jpg", "jpeg", "png", "webp"].includes((attachment.format ?? "").toLowerCase());
  return (
    <article className="overflow-hidden rounded-[8px] border border-[var(--color-rule)] bg-white p-3">
      {isPreviewImage && url && <div className="relative mb-3 grid min-h-28 place-items-center overflow-hidden rounded bg-[var(--color-cotton)]">
        {imageState === "loading" && <span className="text-[12px] text-[var(--color-muted)]">Loading image…</span>}
        {imageState === "error" && <span className="text-[12px] text-red-700">Image preview unavailable</span>}
        <img src={url} alt={filename} loading="lazy" onLoad={() => setImageState("loaded")} onError={() => setImageState("error")} className={`${imageState === "loaded" ? "block" : "hidden"} max-h-56 w-full object-contain`} />
      </div>}
      <p className="break-all text-[13px] font-semibold">{filename}</p>
      <p className="mt-1 text-[11px] text-[var(--color-muted)]">{(attachment.format || "file").toUpperCase()}{attachment.bytes ? ` · ${(attachment.bytes / 1024).toFixed(0)} KB` : ""}</p>
      {attachment.uploadedAt && <time className="mt-1 block text-[11px] text-[var(--color-muted)]">Uploaded {new Date(attachment.uploadedAt).toLocaleString()}</time>}
      {url ? <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[12px] font-semibold underline">{isPreviewImage ? "Open original" : "Open / download"}</a> : <p className="mt-2 text-[12px] text-red-700">Secure file URL unavailable</p>}
    </article>
  );
}

export function AttachmentGallery({ attachments }: { attachments: DisplayAttachment[] }) {
  if (!attachments.length) return <p className="mt-3 text-[12px] text-[var(--color-muted)]">No attachments.</p>;
  return <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{attachments.map((attachment, index) => <AttachmentCard key={`${attachment.secureUrl ?? "file"}-${index}`} attachment={attachment} index={index} />)}</div>;
}
