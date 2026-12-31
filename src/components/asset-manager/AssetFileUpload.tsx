"use client";

import { useEffect, useState } from "react";

export type ExistingAttachment = {
  publicId?: string;
  secureUrl?: string;
  url?: string;
  fileName?: string;
  originalFilename?: string;
  format?: string;
  bytes?: number;
  resourceType?: "image" | "raw";
};

type Props = {
  kind: "images" | "documents";
  files: File[];
  setFiles: (files: File[]) => void;
  existing: ExistingAttachment[];
  onDeleteExisting: (attachment: ExistingAttachment) => Promise<void>;
  progress: Record<string, number>;
  maxFiles: number;
};

function fileKey(file: File) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function ImagePreview({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setUrl(next));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(next);
    };
  }, [file]);
  return url ? <img src={url} alt={file.name} className="h-24 w-full rounded object-cover" /> : null;
}

export function AssetFileUpload({
  kind,
  files,
  setFiles,
  existing,
  onDeleteExisting,
  progress,
  maxFiles,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState("");
  const isImage = kind === "images";
  const accept = isImage ? ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" : ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  const addFiles = (incoming: File[]) => {
    setError("");
    const remaining = Math.max(0, maxFiles - files.length);
    if (incoming.length > remaining) {
      setError(`A maximum of ${maxFiles} ${kind} is allowed`);
    }
    setFiles([...files, ...incoming.slice(0, remaining)]);
  };

  const removeFile = (file: File) => {
    setFiles(files.filter((item) => fileKey(item) !== fileKey(file)));
  };

  const deleteExisting = async (attachment: ExistingAttachment) => {
    const key = attachment.publicId ?? attachment.url ?? attachment.fileName ?? "";
    setDeleting(key);
    try {
      await onDeleteExisting(attachment);
    } finally {
      setDeleting("");
    }
  };

  return (
    <section className="grid gap-3">
      <div
        onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(Array.from(event.dataTransfer.files));
        }}
        className={`rounded-[8px] border border-dashed p-4 text-center ${dragging ? "border-[var(--color-coral)] bg-[var(--color-cotton)]" : "border-[var(--color-rule)]"}`}
      >
        <p className="text-[13px]">{isImage ? "Drop JPEG, PNG or WebP images here" : "Drop PDF, DOC or DOCX documents here"}</p>
        <label className="mt-2 inline-block cursor-pointer rounded border px-3 py-2 text-[12px] font-semibold">
          Choose files
          <input
            className="sr-only"
            type="file"
            accept={accept}
            multiple
            onChange={(event) => addFiles(Array.from(event.currentTarget.files ?? []))}
          />
        </label>
        <span className="ml-2 text-[12px] text-[var(--color-muted)]">
          {isImage ? "5 MB each" : "10 MB each"} · max {maxFiles}
        </span>
      </div>
      {error && <p className="text-[12px] text-red-700">{error}</p>}
      {existing.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {existing.map((attachment) => {
            const url = attachment.secureUrl ?? attachment.url ?? "";
            const name = attachment.originalFilename ?? attachment.fileName ?? "Existing file";
            return (
              <article key={attachment.publicId ?? url} className="rounded border border-[var(--color-rule)] p-3">
                {isImage && url ? <img src={url} alt={name} className="h-28 w-full rounded object-cover" /> : null}
                <p className="mt-2 break-all text-[12px] font-semibold">{name}</p>
                {attachment.bytes ? <p className="text-[11px] text-[var(--color-muted)]">{Math.ceil(attachment.bytes / 1024)} KB · {attachment.format ?? ""}</p> : null}
                {url && <a href={url} target="_blank" rel="noreferrer" className="mt-2 block text-[12px] underline">Preview / download</a>}
                <button
                  type="button"
                  onClick={() => void deleteExisting(attachment)}
                  disabled={deleting === (attachment.publicId ?? url)}
                  className="mt-2 h-8 rounded border px-3 text-[12px]"
                >
                  Delete existing
                </button>
              </article>
            );
          })}
        </div>
      )}
      {files.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {files.map((file) => {
            const key = fileKey(file);
            return (
              <article key={key} className="rounded border border-[var(--color-rule)] p-3">
                {isImage ? <ImagePreview file={file} /> : null}
                <p className="mt-2 break-all text-[12px] font-semibold">{file.name}</p>
                <p className="text-[11px] text-[var(--color-muted)]">{Math.ceil(file.size / 1024)} KB</p>
                {progress[key] !== undefined && (
                  <div className="mt-2 h-2 rounded bg-[var(--color-rule)]">
                    <div className="h-2 rounded bg-[var(--color-coral)]" style={{ width: `${progress[key]}%` }} />
                  </div>
                )}
                <button type="button" onClick={() => removeFile(file)} className="mt-2 h-8 rounded border px-3 text-[12px]">Remove</button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
