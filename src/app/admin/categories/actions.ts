"use server";

import mongoose from "mongoose";
import { redirect } from "next/navigation";
import { requireAdminOrganization } from "@/auth/permissions";
import { AssetCategory } from "@/models/AssetCategory";
import {
  assetCategoryInputSchema,
  createAssetCategory,
  normalizeSlug,
  validateCustomFields,
} from "@/services/asset-category.service";
import { createActivityLog } from "@/services/activity-log.service";

function feedback(params: Record<string, string>): never {
  redirect(`/admin/categories?${new URLSearchParams(params).toString()}`);
}

function isNextRedirect(error: unknown) {
  return typeof error === "object" && error !== null && "digest" in error &&
    String(error.digest).includes("NEXT_REDIRECT");
}

function customFieldsFromForm(formData: FormData) {
  const raw = String(formData.get("customFields") ?? "[]").trim();
  try {
    return JSON.parse(raw || "[]");
  } catch {
    throw new Error("Custom fields must be valid JSON");
  }
}

export async function createCategory(formData: FormData) {
  const { user, membership, organization } = await requireAdminOrganization();
  try {
    const category = await createAssetCategory({
      organizationId: organization._id.toString(),
      createdBy: user.id,
      input: {
        name: String(formData.get("name") ?? ""),
        slug: String(formData.get("slug") ?? "") || undefined,
        description: String(formData.get("description") ?? "") || undefined,
        icon: String(formData.get("icon") ?? "") || undefined,
        customFields: customFieldsFromForm(formData),
      },
    });
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_CATEGORY_CREATED",
      entityType: "AssetCategory",
      entityId: category._id,
      description: `Admin created the ${category.name} asset category.`,
    });
    feedback({ success: "Asset category created" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback({ error: error instanceof Error ? error.message : "Unable to create asset category" });
  }
}

export async function updateCategory(formData: FormData) {
  const { user, membership, organization } = await requireAdminOrganization();
  const categoryId = String(formData.get("categoryId") ?? "");
  if (!mongoose.isValidObjectId(categoryId)) feedback({ error: "Invalid category" });
  try {
    const parsed = assetCategoryInputSchema.parse({
      name: String(formData.get("name") ?? ""),
      slug: String(formData.get("slug") ?? "") || undefined,
      description: String(formData.get("description") ?? "") || undefined,
      icon: String(formData.get("icon") ?? "") || undefined,
      customFields: customFieldsFromForm(formData),
    });
    validateCustomFields(parsed.customFields);
    const category = await AssetCategory.findOne({
      _id: new mongoose.Types.ObjectId(categoryId),
      organizationId: organization._id,
    });
    if (!category) feedback({ error: "Category not found" });
    category.name = parsed.name;
    category.slug = normalizeSlug(parsed.slug || parsed.name);
    category.description = parsed.description ?? "";
    category.icon = parsed.icon ?? "";
    category.customFields = parsed.customFields as (typeof category.customFields);
    category.updatedBy = new mongoose.Types.ObjectId(user.id);
    await category.save();
    await createActivityLog({
      organizationId: organization._id,
      actorId: user.id,
      actorMembershipId: membership._id,
      action: "ASSET_CATEGORY_UPDATED",
      entityType: "AssetCategory",
      entityId: category._id,
      description: `Admin updated the ${category.name} asset category.`,
    });
    feedback({ success: "Asset category updated" });
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    feedback({ error: error instanceof Error ? error.message : "Unable to update asset category" });
  }
}

export async function setCategoryStatus(formData: FormData) {
  const { user, membership, organization } = await requireAdminOrganization();
  const categoryId = String(formData.get("categoryId") ?? "");
  const isActive = String(formData.get("isActive") ?? "") === "true";
  if (!mongoose.isValidObjectId(categoryId)) feedback({ error: "Invalid category" });
  const category = await AssetCategory.findOne({
    _id: new mongoose.Types.ObjectId(categoryId),
    organizationId: organization._id,
  });
  if (!category) feedback({ error: "Category not found" });
  category.isActive = isActive;
  category.updatedBy = new mongoose.Types.ObjectId(user.id);
  await category.save();
  await createActivityLog({
    organizationId: organization._id,
    actorId: user.id,
    actorMembershipId: membership._id,
    action: isActive ? "ASSET_CATEGORY_ACTIVATED" : "ASSET_CATEGORY_DEACTIVATED",
    entityType: "AssetCategory",
    entityId: category._id,
    description: `Admin ${isActive ? "activated" : "deactivated"} the ${category.name} asset category.`,
  });
  feedback({ success: isActive ? "Asset category activated" : "Asset category deactivated" });
}
