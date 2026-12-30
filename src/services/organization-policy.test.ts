import { describe, expect, test } from "bun:test";
import { isValidOrganizationSlug, slugifyOrganizationName } from "./organization-policy";

describe("organization slug policy", () => {
  test("generates a safe lowercase slug", () => {
    expect(slugifyOrganizationName("  North & Central Office  ")).toBe("north-central-office");
  });

  test("accepts valid slugs", () => {
    expect(isValidOrganizationSlug("north-office-2")).toBe(true);
  });

  test("rejects invalid slugs", () => {
    expect(isValidOrganizationSlug("North Office")).toBe(false);
    expect(isValidOrganizationSlug("-north")).toBe(false);
  });
});
