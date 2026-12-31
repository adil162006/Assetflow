import { NextResponse } from "next/server";
import {
  requireApiUploadOrganization,
  type ApiUploadContext,
} from "@/auth/api-permissions";
import { Asset } from "@/models/Asset";
import mongoose from "mongoose";
import {
  deleteCloudinaryResource,
  isPublicIdInAssetFolder,
  verifyUploadCleanupProof,
  type CloudinaryResourceType,
} from "@/services/cloudinary.service";
import { AssetAuditItem } from "@/models/AssetAuditItem";

export async function DELETE(request: Request) {
  try {
    const body = await request.json() as {
      context?: ApiUploadContext;
      itemId?: string;
      assetId?: string;
      publicId?: string;
      kind?: "images" | "documents";
      resourceType?: CloudinaryResourceType;
      cleanupProof?: string;
    };
    const context = body.context ?? "asset";
    if (!["asset", "maintenance", "audit"].includes(context)) {
      return NextResponse.json({ error: "Invalid delete context" }, { status: 400 });
    }
    const { organizationId, membership } = await requireApiUploadOrganization(context);
    const assetId = body.assetId ?? "";
    if (
      !mongoose.isValidObjectId(assetId) ||
      !body.publicId ||
      !["images", "documents"].includes(body.kind ?? "") ||
      !["image", "raw"].includes(body.resourceType ?? "")
    ) {
      return NextResponse.json({ error: "Invalid delete request" }, { status: 400 });
    }
    const kind = body.kind as "images" | "documents";
    const resourceType = body.resourceType as CloudinaryResourceType;
    const asset = await Asset.findOne({
      _id: new mongoose.Types.ObjectId(assetId),
      organizationId: new mongoose.Types.ObjectId(organizationId),
    }).lean();
    if (!asset) {
      return NextResponse.json({ error: "Asset not found" }, { status: 404 });
    }
    if (context === "audit") {
      const itemId = body.itemId ?? "";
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
    if (
      !isPublicIdInAssetFolder(
        body.publicId,
        organizationId,
        assetId,
        kind
      )
    ) {
      return NextResponse.json({ error: "Public ID is outside the asset folder" }, { status: 403 });
    }
    // The folder prefix alone is not proof that a public ID is one of this
    // asset's files. Require a persisted reference before invoking destroy.
    // This blocks callers from using the endpoint as a general Cloudinary
    // deletion proxy for guessed IDs in the same tenant folder.
    const referencedFile = asset[kind].find(
      (attachment) =>
        attachment.publicId === body.publicId &&
        (attachment.resourceType ?? (kind === "images" ? "image" : undefined)) === resourceType
    );
    const hasValidUploadProof = Boolean(
      body.cleanupProof &&
        verifyUploadCleanupProof({
          proof: body.cleanupProof,
          organizationId,
          assetId,
          publicId: body.publicId,
          kind,
          resourceType,
          userId: membership.userId.toString(),
        })
    );
    if (!referencedFile && !hasValidUploadProof) {
      return NextResponse.json({ error: "File is not attached to this asset" }, { status: 404 });
    }
    await deleteCloudinaryResource(body.publicId, resourceType);
    await Asset.updateOne(
      {
        _id: asset._id,
        organizationId: new mongoose.Types.ObjectId(organizationId),
      },
      { $pull: { [kind]: { publicId: body.publicId } } }
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Delete failed";
    const status = message === "Unauthorized" ? 401 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
