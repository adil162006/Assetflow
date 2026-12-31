import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { getCloudinaryConfig } from "@/lib/env";

export type CloudinaryResourceType = "image" | "raw";

export type CloudinaryUploadMetadata = {
  publicId: string;
  secureUrl: string;
  format: string;
  bytes: number;
  width?: number;
  height?: number;
  resourceType: CloudinaryResourceType;
};

function cleanupProofPayload(input: {
  organizationId: string;
  assetId: string;
  publicId: string;
  kind: "images" | "documents";
  resourceType: CloudinaryResourceType;
  userId: string;
  expiresAt: number;
}) {
  return [input.organizationId, input.assetId, input.publicId, input.kind,
    input.resourceType, input.userId, input.expiresAt].join("|");
}

export function createUploadCleanupProof(input: {
  organizationId: string;
  assetId: string;
  publicId: string;
  kind: "images" | "documents";
  resourceType: CloudinaryResourceType;
  userId: string;
}) {
  const expiresAt = Date.now() + 15 * 60 * 1000;
  const payload = cleanupProofPayload({ ...input, expiresAt });
  const signature = crypto.createHmac("sha256", getCloudinaryConfig().apiSecret)
    .update(payload).digest("hex");
  return `${expiresAt}.${signature}`;
}

export function verifyUploadCleanupProof(input: {
  proof: string;
  organizationId: string;
  assetId: string;
  publicId: string;
  kind: "images" | "documents";
  resourceType: CloudinaryResourceType;
  userId: string;
}) {
  const [expiresRaw, signature, extra] = input.proof.split(".");
  const expiresAt = Number(expiresRaw);
  if (!expiresRaw || !signature || extra || !Number.isSafeInteger(expiresAt) || expiresAt < Date.now()) return false;
  const expected = crypto.createHmac("sha256", getCloudinaryConfig().apiSecret)
    .update(cleanupProofPayload({ ...input, expiresAt })).digest("hex");
  const suppliedBytes = Buffer.from(signature, "hex");
  const expectedBytes = Buffer.from(expected, "hex");
  return suppliedBytes.length === expectedBytes.length && crypto.timingSafeEqual(suppliedBytes, expectedBytes);
}

function configure() {
  const config = getCloudinaryConfig();
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });
  return cloudinary;
}

function folderFor(
  organizationId: string,
  assetId: string,
  kind: "images" | "documents"
) {
  return `assetflow/${organizationId}/assets/${assetId}/${kind}`;
}

function uploadStream(
  buffer: Buffer,
  options: {
    folder: string;
    publicId: string;
    resourceType: CloudinaryResourceType;
  }
) {
  const client = configure();
  return new Promise<CloudinaryUploadMetadata>((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: options.publicId,
        resource_type: options.resourceType,
        type: "upload",
        overwrite: false,
        invalidate: true,
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("Cloudinary upload failed"));
          return;
        }
        resolve({
          publicId: result.public_id,
          secureUrl: result.secure_url,
          format: result.format ?? "",
          bytes: result.bytes ?? buffer.length,
          width: result.width,
          height: result.height,
          resourceType: options.resourceType,
        });
      }
    );
    stream.end(buffer);
  });
}

export async function uploadAssetImage(
  organizationId: string,
  assetId: string,
  buffer: Buffer,
  format: string
) {
  const publicId = crypto.randomUUID();
  const result = await uploadStream(buffer, {
    folder: folderFor(organizationId, assetId, "images"),
    publicId,
    resourceType: "image",
  });
  return { ...result, format: format || result.format };
}

export async function uploadAssetDocument(
  organizationId: string,
  assetId: string,
  buffer: Buffer,
  format: "pdf" | "doc" | "docx"
) {
  const publicId = crypto.randomUUID();
  const resourceType: CloudinaryResourceType =
    format === "pdf" ? "image" : "raw";
  const result = await uploadStream(buffer, {
    folder: folderFor(organizationId, assetId, "documents"),
    publicId,
    resourceType,
  });
  return { ...result, format };
}

export async function deleteCloudinaryResource(
  publicId: string,
  resourceType: CloudinaryResourceType
) {
  const client = configure();
  const result = await client.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: "upload",
    invalidate: true,
  });
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary deletion failed: ${result.result ?? "unknown"}`);
  }
  return result;
}

export async function getCloudinaryResourceMetadata(
  publicId: string,
  resourceType: CloudinaryResourceType
) {
  const client = configure();
  const result = await client.api.resource(publicId, {
    resource_type: resourceType,
    type: "upload",
  });
  if (result.resource_type && result.resource_type !== resourceType) {
    throw new Error("Cloudinary resource type does not match the requested file type");
  }
  return {
    publicId: result.public_id,
    secureUrl: result.secure_url,
    format: result.format ?? "",
    bytes: result.bytes ?? 0,
    width: result.width,
    height: result.height,
    resourceType: (result.resource_type ?? resourceType) as CloudinaryResourceType,
  };
}

export function isPublicIdInAssetFolder(
  publicId: string,
  organizationId: string,
  assetId: string,
  kind: "images" | "documents"
) {
  const prefix = `assetflow/${organizationId}/assets/${assetId}/${kind}/`;
  return publicId.startsWith(prefix) && !publicId.includes("..");
}
