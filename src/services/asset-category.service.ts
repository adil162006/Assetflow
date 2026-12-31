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
    if (["TEXT", "DATE", "SELECT"].includes(field.type) && field.defaultValue !== undefined && typeof field.defaultValue !== "string") {
      throw new Error(`Field "${field.label}" has an invalid text default`);
    }
    if (field.type === "TEXT" && typeof field.defaultValue === "string" && field.defaultValue.length > 1000) {
      throw new Error(`Field "${field.label}" default is too long`);
    }
    if (field.type === "NUMBER" && field.defaultValue !== undefined && !Number.isFinite(Number(field.defaultValue))) {
      throw new Error(`Field "${field.label}" has an invalid numeric default`);
    }
    if (field.type === "DATE" && typeof field.defaultValue === "string" && !isDateOnly(field.defaultValue)) {
      throw new Error(`Field "${field.label}" has an invalid date default`);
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

function isDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day;
}

type AssetCustomFieldDefinition = {
  key: string;
  label: string;
  type: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "SELECT";
  required?: boolean;
  options?: string[];
  defaultValue?: unknown;
};

export function validateAssetCustomFieldValues(
  definitions: AssetCustomFieldDefinition[],
  input: unknown
): Record<string, string | number | boolean> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Custom field values must be an object");
  }
  const supplied = input as Record<string, unknown>;
  const allowedKeys = new Set(definitions.map((definition) => definition.key));
  const unknownKey = Object.keys(supplied).find((key) => !allowedKeys.has(key));
  if (unknownKey) throw new Error(`Unknown custom field: ${unknownKey}`);

  const values: Record<string, string | number | boolean> = {};
  for (const definition of definitions) {
    if (!definition.key || !definition.label || !["TEXT", "NUMBER", "DATE", "BOOLEAN", "SELECT"].includes(definition.type)) {
      throw new Error("Asset category contains an invalid custom field definition");
    }
    if (definition.type === "SELECT" && (!Array.isArray(definition.options) || definition.options.length < 2 || definition.options.some((option) => typeof option !== "string" || !option.trim()))) {
      throw new Error(`Select field "${definition.label}" has invalid options`);
    }
    let value = Object.hasOwn(supplied, definition.key) ? supplied[definition.key] : definition.defaultValue;
    const empty = value === undefined || value === null || (typeof value === "string" && value.trim() === "");
    if (empty) {
      if (definition.required) throw new Error(`${definition.label} is required`);
      continue;
    }
    switch (definition.type) {
      case "TEXT":
        if (typeof value !== "string" || value.length > 1000) throw new Error(`${definition.label} must be text (up to 1000 characters)`);
        value = value.trim();
        break;
      case "NUMBER":
        if ((typeof value !== "number" && typeof value !== "string") || String(value).trim() === "" || !Number.isFinite(Number(value))) {
          throw new Error(`${definition.label} must be a valid number`);
        }
        value = Number(value);
        break;
      case "BOOLEAN":
        if (typeof value !== "boolean") throw new Error(`${definition.label} must be true or false`);
        if (definition.required && value !== true) throw new Error(`${definition.label} must be enabled`);
        break;
      case "DATE":
        if (typeof value !== "string" || !isDateOnly(value)) throw new Error(`${definition.label} must be a valid date`);
        break;
      case "SELECT":
        if (typeof value !== "string" || !definition.options?.includes(value)) throw new Error(`${definition.label} must match an allowed option`);
        break;
    }
    values[definition.key] = value as string | number | boolean;
  }
  return values;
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

