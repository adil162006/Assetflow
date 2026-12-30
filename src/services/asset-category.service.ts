import mongoose from "mongoose";
import { z } from "zod";
import { AssetCategory } from "@/models/AssetCategory";

const reservedKeys = new Set(["_id", "organizationId", "createdAt", "updatedAt"]);

const customFieldSchema = z.object({
  key: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(80),
  type: z.enum(["TEXT", "NUMBER", "DATE", "BOOLEAN", "SELECT"]),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1)).optional(),
  defaultValue: z.unknown().optional(),
});

export const assetCategoryInputSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().max(100).optional(),
  description: z.string().trim().max(1000).optional(),
  icon: z.string().trim().max(80).optional(),
  customFields: z.array(customFieldSchema).max(50).default([]),
});

export function normalizeSlug(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function validateCustomFields(fields: z.infer<typeof customFieldSchema>[]) {
  const keys = new Set<string>();
  for (const field of fields) {
    const normalizedKey = normalizeSlug(field.key);
    if (!normalizedKey || !/^[a-z][a-z0-9_-]*$/.test(field.key) || reservedKeys.has(normalizedKey)) {
      throw new Error(`Custom field key "${field.key}" is reserved or invalid`);
    }
    if (keys.has(normalizedKey)) throw new Error("Custom field keys must be unique");
    keys.add(normalizedKey);

    if (field.type === "SELECT") {
      const options = (field.options ?? []).map((option) => option.trim());
      if (options.length < 2) throw new Error(`Select field "${field.label}" requires at least two options`);
      if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) {
        throw new Error(`Select field "${field.label}" has duplicate options`);
      }
    }
    if (field.defaultValue !== undefined) {
      if (field.type === "NUMBER" && (typeof field.defaultValue !== "number" && !/^-?\d+(.\d+)?$/.test(String(field.defaultValue)))) {
        throw new Error(`Field "${field.label}" has an invalid numeric default`);
      }
      if (field.type === "BOOLEAN" && typeof field.defaultValue !== "boolean") {
        throw new Error(`Field "${field.label}" has an invalid boolean default`);
      }
      if (field.type === "DATE" && (typeof field.defaultValue !== "string" || Number.isNaN(Date.parse(field.defaultValue)))) {
        throw new Error(`Field "${field.label}" has an invalid date default`);
      }
      if (field.type === "SELECT" && !(field.options ?? []).some((option) => option === String(field.defaultValue))) {
        throw new Error(`Field "${field.label}" default must be one of its options`);
      }
    }
  }
}

export async function createAssetCategory({
  organizationId,
  createdBy,
  input,
}: {
  organizationId: string;
  createdBy: string;
  input: z.input<typeof assetCategoryInputSchema>;
}) {
  const parsed = assetCategoryInputSchema.parse(input);
  validateCustomFields(parsed.customFields);
  const slug = normalizeSlug(parsed.slug || parsed.name);
  if (!slug) throw new Error("A valid category slug could not be generated");

  return AssetCategory.create({
    organizationId: new mongoose.Types.ObjectId(organizationId),
    createdBy: new mongoose.Types.ObjectId(createdBy),
    ...parsed,
    slug,
  });
}

