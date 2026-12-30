"use client";

import { useState } from "react";

type Field = {
  key: string;
  label: string;
  type: "TEXT" | "NUMBER" | "DATE" | "BOOLEAN" | "SELECT";
  required: boolean;
  options?: string[];
  defaultValue?: unknown;
};

export function CustomFieldsBuilder({ initial = [] }: { initial?: Field[] }) {
  const [fields, setFields] = useState<Field[]>(initial);
  const [initialFields] = useState(initial);
  const update = (index: number, patch: Partial<Field>) => setFields((current) => current.map((field, i) => i === index ? { ...field, ...patch } : field));
  const move = (index: number, direction: -1 | 1) => setFields((current) => {
    const target = index + direction;
    if (target < 0 || target >= current.length) return current;
    const next = [...current];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });

  return (
    <div className="grid gap-3 md:col-span-2">
      <input type="hidden" name="customFields" value={JSON.stringify(fields)} />
      <div className="flex items-center justify-between gap-3"><strong>Custom fields</strong><button type="button" className="h-9 rounded-[8px] border px-3" onClick={() => setFields((current) => [...current, { key: "", label: "", type: "TEXT", required: false }])}>Add field</button></div>
      {fields.length === 0 && <p className="rounded-[8px] border border-dashed p-4 text-[13px] text-[var(--color-muted)]">No custom fields configured.</p>}
      {fields.map((field, index) => (
        <fieldset key={index} className="grid gap-3 rounded-[8px] border p-4 md:grid-cols-[1fr_1fr_160px_120px]">
          <legend className="px-2 text-[12px] font-semibold">Field {index + 1}</legend>
          <label className="grid gap-1 text-[12px]">Display label<input className="h-10 rounded-[6px] border px-2" value={field.label} onChange={(event) => update(index, { label: event.target.value })} /></label>
          <label className="grid gap-1 text-[12px]">Field key<input className="h-10 rounded-[6px] border px-2" value={field.key} onChange={(event) => update(index, { key: event.target.value })} /></label>
          <label className="grid gap-1 text-[12px]">Type
            <select
              className="h-10 rounded-[6px] border px-2"
              value={field.type}
              onChange={(event) => {
                const nextType = event.target.value as Field["type"];
                const original = initialFields[index];
                if (original && original.key === field.key && original.type !== nextType) {
                  if (!window.confirm("Changing this field's type may affect future asset records that use this category. Continue?")) return;
                }
                update(index, { type: nextType });
              }}
            >{["TEXT","NUMBER","DATE","BOOLEAN","SELECT"].map((type) => <option key={type} value={type}>{type}</option>)}</select>
          </label>
          <label className="flex h-10 items-end gap-2 text-[12px]"><input type="checkbox" checked={field.required} onChange={(event) => update(index, { required: event.target.checked })} />Required</label>
          {field.type === "SELECT" && <label className="grid gap-1 text-[12px] md:col-span-2">Options (comma-separated)<input className="h-10 rounded-[6px] border px-2" value={field.options?.join(", ") ?? ""} onChange={(event) => update(index, { options: event.target.value.split(",").map((option) => option.trim()).filter(Boolean) })} /></label>}
          {field.type !== "BOOLEAN" && <label className="grid gap-1 text-[12px] md:col-span-2">Default value<input className="h-10 rounded-[6px] border px-2" value={typeof field.defaultValue === "string" || typeof field.defaultValue === "number" ? String(field.defaultValue) : ""} onChange={(event) => update(index, { defaultValue: event.target.value || undefined })} /></label>}
          <div className="flex gap-2 md:col-span-4">
            <button type="button" className="h-9 rounded-[8px] border px-3" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button type="button" className="h-9 rounded-[8px] border px-3" disabled={index === fields.length - 1} onClick={() => move(index, 1)}>Move down</button>
            <button
              type="button"
              className="h-9 rounded-[8px] border px-3"
              onClick={() => {
                if (initialFields.some((original) => original.key === field.key)) {
                  if (!window.confirm("Removing this existing field may affect future asset records that use this category. Continue?")) return;
                }
                setFields((current) => current.filter((_, i) => i !== index));
              }}
            >Remove</button>
          </div>
        </fieldset>
      ))}
    </div>
  );
}
