"use client";

import { useMemo, useState } from "react";
import { createAsset, updateAsset } from "@/app/asset-manager/actions";

type CustomField = {
  key: string;
  label: string;
  type: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "SELECT";
  required?: boolean;
  options?: string[];
};

type Category = {
  _id: string;
  name: string;
  customFields: CustomField[];
};

type Department = { _id: string; name: string };

type InitialAsset = {
  _id: string;
  name: string;
  description?: string | null;
  categoryId: string;
  serialNumber?: string | null;
  acquisitionDate?: string | null;
  acquisitionCost?: number | null;
  condition: string;
  location?: string | null;
  departmentId?: string | null;
  isSharedBookable?: boolean;
  images?: { url: string }[];
  documents?: { url: string }[];
  customFields?: Record<string, unknown>;
};

export function AssetRegistrationForm({
  categories,
  departments,
  initialAsset,
}: {
  categories: Category[];
  departments: Department[];
  initialAsset?: InitialAsset;
}) {
  const [categoryId, setCategoryId] = useState(initialAsset?.categoryId ?? "");
  const [customValues, setCustomValues] = useState<Record<string, unknown>>(initialAsset?.customFields ?? {});
  const selectedCategory = useMemo(
    () => categories.find((category) => category._id === categoryId),
    [categories, categoryId]
  );
  const setCustomValue = (key: string, value: unknown) => {
    setCustomValues((current) => ({ ...current, [key]: value }));
  };
  const action = initialAsset ? updateAsset : createAsset;
  return (
    <form action={action} className="grid gap-5 md:grid-cols-2">
      {initialAsset && <input type="hidden" name="assetId" value={initialAsset._id} />}
      <input type="hidden" name="customFields" value={JSON.stringify(customValues)} />
      <label className="grid gap-2 text-[13px] font-medium">
        Asset name
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="name" required defaultValue={initialAsset?.name ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Category
        <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="categoryId" required value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
          <option value="">Select category</option>
          {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-[13px] font-medium md:col-span-2">
        Description
        <textarea className="min-h-24 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="description" defaultValue={initialAsset?.description ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Serial number
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="serialNumber" defaultValue={initialAsset?.serialNumber ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Acquisition date
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="acquisitionDate" type="date" defaultValue={initialAsset?.acquisitionDate ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Acquisition cost
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="acquisitionCost" type="number" min="0" step="0.01" defaultValue={initialAsset?.acquisitionCost ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Condition
        <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="condition" defaultValue={initialAsset?.condition ?? "Good"}>
          {["Excellent", "Good", "Fair", "Poor", "Damaged"].map((condition) => <option key={condition}>{condition}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Location
        <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="location" defaultValue={initialAsset?.location ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Department
        <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="departmentId" defaultValue={initialAsset?.departmentId ?? ""}>
          <option value="">No department</option>
          {departments.map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-3 text-[13px] font-medium md:col-span-2">
        <input type="checkbox" name="isSharedBookable" defaultChecked={initialAsset?.isSharedBookable ?? false} />
        Shared / bookable resource
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Image URLs
        <textarea className="min-h-20 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="images" placeholder="https://... one per line" defaultValue={initialAsset?.images?.map((image) => image.url).join("\n") ?? ""} />
      </label>
      <label className="grid gap-2 text-[13px] font-medium">
        Document URLs
        <textarea className="min-h-20 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="documents" placeholder="https://... one per line" defaultValue={initialAsset?.documents?.map((document) => document.url).join("\n") ?? ""} />
      </label>
      {selectedCategory?.customFields.map((field) => (
        <label key={field.key} className="grid gap-2 text-[13px] font-medium">
          {field.label}{field.required ? " *" : ""}
          {field.type === "SELECT" ? (
            <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" required={field.required} value={String(customValues[field.key] ?? "")} onChange={(event) => setCustomValue(field.key, event.target.value)}>
              <option value="">Select</option>
              {(field.options ?? []).map((option) => <option key={option}>{option}</option>)}
            </select>
          ) : field.type === "BOOLEAN" ? (
            <input type="checkbox" checked={Boolean(customValues[field.key])} onChange={(event) => setCustomValue(field.key, event.target.checked)} />
          ) : (
            <input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" type={field.type === "NUMBER" ? "number" : field.type === "DATE" ? "date" : "text"} required={field.required} value={String(customValues[field.key] ?? "")} onChange={(event) => setCustomValue(field.key, event.target.value)} />
          )}
        </label>
      ))}
      <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-5 font-semibold text-[var(--color-board-type)] md:col-span-2" type="submit">
        {initialAsset ? "Save asset" : "Register asset"}
      </button>
    </form>
  );
}
