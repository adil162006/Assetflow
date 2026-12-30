import { describe, expect, test } from "bun:test";
import { normalizeSlug, validateCustomFields } from "./asset-category.service";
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
});

describe("audit lifecycle", () => {
  test("allows only configured transitions", () => {
    expect(canTransitionAudit("DRAFT", "SCHEDULED")).toBe(true);
    expect(canTransitionAudit("DRAFT", "IN_PROGRESS")).toBe(false);
    expect(canTransitionAudit("COMPLETED", "CLOSED")).toBe(true);
    expect(canTransitionAudit("CLOSED", "DRAFT")).toBe(false);
  });
});
