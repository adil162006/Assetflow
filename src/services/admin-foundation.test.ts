import { describe, expect, test } from "bun:test";
import { normalizeSlug, validateAssetCustomFieldValues, validateCustomFields } from "./asset-category.service";
import { canTransitionAudit } from "./audit.service";

describe("asset category validation", () => {
  test("normalizes slugs", () => {
    expect(normalizeSlug("  Electronics & Hardware  ")).toBe("electronics-hardware");
  });

  test("rejects duplicate custom field keys", () => {
    expect(() =>
      validateCustomFields([
        { key: "manufacturer", label: "Manufacturer", type: "TEXT", required: true },
        { key: "manufacturer", label: "Manufacturer 2", type: "TEXT", required: false },
      ])
    ).toThrow("Custom field keys must be unique");
  });

  test("requires at least two select options", () => {
    expect(() =>
      validateCustomFields([
        { key: "condition", label: "Condition", type: "SELECT", required: true, options: ["New"] },
      ])
    ).toThrow("requires at least two options");
  });

  test("rejects invalid keys and invalid numeric defaults", () => {
    expect(() =>
      validateCustomFields([
        { key: "Bad key!", label: "Bad", type: "TEXT", required: true },
      ])
    ).toThrow("reserved or invalid");
    expect(() =>
      validateCustomFields([
        { key: "warranty", label: "Warranty", type: "NUMBER", required: true, defaultValue: "many" },
      ])
    ).toThrow("invalid numeric default");
  });

  test("applies defaults and normalizes supported field values", () => {
    expect(validateAssetCustomFieldValues([
      { key: "manufacturer", label: "Manufacturer", type: "TEXT", required: true },
      { key: "warrantyMonths", label: "Warranty months", type: "NUMBER", defaultValue: 12 },
      { key: "active", label: "Active", type: "BOOLEAN", defaultValue: false },
      { key: "purchasedOn", label: "Purchased on", type: "DATE" },
      { key: "grade", label: "Grade", type: "SELECT", options: ["A", "B"] },
    ], { manufacturer: "  Acme  ", purchasedOn: "2026-12-30", grade: "A" })).toEqual({
      manufacturer: "Acme", warrantyMonths: 12, active: false, purchasedOn: "2026-12-30", grade: "A",
    });
  });

  test("rejects missing required, invalid typed, and unknown custom values", () => {
    const fields = [
      { key: "serial", label: "Serial", type: "TEXT" as const, required: true },
      { key: "cost", label: "Cost", type: "NUMBER" as const },
      { key: "kind", label: "Kind", type: "SELECT" as const, options: ["Laptop", "Monitor"] },
    ];
    expect(() => validateAssetCustomFieldValues(fields, {})).toThrow("Serial is required");
    expect(() => validateAssetCustomFieldValues(fields, { serial: "X", cost: "many" })).toThrow("Cost must be a valid number");
    expect(() => validateAssetCustomFieldValues(fields, { serial: "X", kind: "Phone" })).toThrow("must match an allowed option");
    expect(() => validateAssetCustomFieldValues(fields, { serial: "X", unexpected: "value" })).toThrow("Unknown custom field");
  });
});

describe("audit lifecycle", () => {
  test("allows only configured transitions", () => {
    expect(canTransitionAudit("DRAFT", "SCHEDULED")).toBe(true);
    expect(canTransitionAudit("DRAFT", "IN_PROGRESS")).toBe(false);
    expect(canTransitionAudit("COMPLETED", "CLOSED")).toBe(true);
    expect(canTransitionAudit("CLOSED", "DRAFT")).toBe(false);
  });
});
