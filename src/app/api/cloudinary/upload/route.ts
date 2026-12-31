import { NextResponse } from "next/server";
import {
  requireApiUploadOrganization,
  type ApiUploadContext,
} from "@/auth/api-permissions";
import { Asset } from "@/models/Asset";
import mongoose from "mongoose";
import { validateUploadFile, type UploadKind } from "@/lib/file-validation";
import {
  createUploadCleanupProof,
  uploadAssetDocument,
  uploadAssetImage,
} from "@/services/cloudinary.service";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { getAssetUploadLimits } from "@/lib/env";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const context = (String(formData.get("context") ?? "asset")) as ApiUploadContext;
    if (!["asset", "maintenance", "audit"].includes(context)) {
      return NextResponse.json({ error: "Invalid upload context" }, { status: 400 });
    }
    const { organizationId, membership } = await requireApiUploadOrganization(context);
    const file = formData.get("file");
    const assetId = String(formData.get("assetId") ?? "");
    const kind = String(formData.get("kind") ?? "") as UploadKind;
    const selectedCount = Math.max(
      1,
      Number(formData.get("selectedCount") ?? 1) || 1
    );
    if (!(file instanceof File) || !mongoose.isValidObjectId(assetId)) {
      return NextResponse.json({ error: "Invalid upload" }, { status: 400 });
    }
    if (!["images", "documents"].includes(kind)) {
      return NextResponse.json({ error: "Invalid upload kind" }, { status: 400 });
    }
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: new mongoose.Types.ObjectId(organizationId),
    }).lean();
    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }
    if (context === "asset") {
      const limits = getAssetUploadLimits();
      const existingCount =
        kind === "images" ? asset.images.length : asset.documents.length;
      const limit = kind === "images" ? limits.images : limits.documents;
      if (existingCount + selectedCount > limit) {
        return NextResponse.json(
          { error: `A maximum of ${limit} ${kind} is allowed` },
          { status: 400 }
        );
      }
    }
    if (context === "audit") {
      const itemId = String(formData.get("itemId") ?? "");
      if (!mongoose.isValidObjectId(itemId)) {
        return NextResponse.json({ error: "Invalid audit item" }, { status: 400 });
      }
      const item = await AssetAuditItem.findOne({
        _id: new mongoose.Types.ObjectId(itemId),
        organizationId: new mongoose.Types.ObjectId(organizationId),
        assetId: asset._id,
      }).lean();
      if (
        !item ||
        (membership.role !== "ASSET_MANAGER" &&
          item.auditorId?.toString() !== membership._id.toString())
      ) {
        return NextResponse.json({ error: "Audit item not authorized" }, { status: 403 });
      }
    }
    const validated = await validateUploadFile(file, kind);
    const metadata =
      kind === "images"
        ? await uploadAssetImage(
            organizationId,
            assetId,
            validated.buffer,
            validated.format
          )
        : await uploadAssetDocument(
            organizationId,
            assetId,
            validated.buffer,
            validated.format as "pdf" | "doc" | "docx"
          );
    return NextResponse.json({
      metadata: {
        ...metadata,
        originalFilename: validated.originalFilename,
        cleanupProof: createUploadCleanupProof({
          organizationId,
          assetId,
          publicId: metadata.publicId,
          kind,
          resourceType: metadata.resourceType,
          userId: membership.userId.toString(),
        }),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    const status = message === "Unauthorized" ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
