import * as CFB from "cfb";
import { fileTypeFromBuffer } from "file-type";
import { unzipSync } from "fflate";

export type UploadKind = "images" | "documents";

const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

function safeOriginalFilename(filename: string) {
  const normalized = filename.replace(/\\/g, "/");
  if (normalized.split("/").includes("..")) {
    throw new Error("Unsafe filename");
  }
  const base = normalized.split("/").pop() ?? "";
  if (!base || base === "." || base === ".." || /[\u0000-\u001f\u007f]/.test(base)) {
    throw new Error("Unsafe filename");
  }
  return base.slice(0, 180);
}

function hasPdfSignature(buffer: Buffer) {
  const head = buffer.subarray(0, 5).toString("ascii");
  const tail = buffer.subarray(Math.max(0, buffer.length - 1024)).toString("ascii");
  return head === "%PDF-" && tail.includes("%%EOF");
}

async function hasDocxStructure(buffer: Buffer) {
  const archive = unzipSync(buffer);
  return Object.keys(archive).some(
    (path) => path.replace(/\\/g, "/") === "word/document.xml"
  );
}

function hasDocStructure(buffer: Buffer) {
  try {
    const compound = CFB.read(buffer, { type: "buffer" });
    return Boolean(CFB.find(compound, "/WordDocument"));
  } catch {
    return false;
  }
}

export async function validateUploadFile(
  file: File,
  kind: UploadKind
) {
  const maxBytes = kind === "images" ? IMAGE_MAX_BYTES : DOCUMENT_MAX_BYTES;
  if (!file.size || file.size > maxBytes) {
    throw new Error(
      kind === "images"
        ? "Image size must be greater than 0 and no larger than 5 MB"
        : "Document size must be greater than 0 and no larger than 10 MB"
    );
  }
  const originalFilename = safeOriginalFilename(file.name || "upload");
  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(buffer);

  if (kind === "images") {
    if (!detected || !["jpg", "png", "webp"].includes(detected.ext)) {
      throw new Error("Only JPEG, PNG and WebP image content is allowed");
    }
    return {
      originalFilename,
      format: detected.ext === "jpg" ? "jpg" : detected.ext,
      buffer,
    };
  }

  if (detected?.ext === "pdf" && hasPdfSignature(buffer)) {
    return { originalFilename, format: "pdf", buffer };
  }
  if (detected?.ext === "zip" && await hasDocxStructure(buffer)) {
    return { originalFilename, format: "docx", buffer };
  }
  if (detected?.ext === "cfb" && hasDocStructure(buffer)) {
    return { originalFilename, format: "doc", buffer };
  }
  throw new Error("Only PDF, DOC and DOCX document content is allowed");
}
