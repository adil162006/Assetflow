import { describe, expect, test } from "bun:test";
import {
  buildAssetTag,
  canTransitionAudit,
  canTransitionAssetLifecycle,
  canTransitionMaintenance,
  canTransitionTransfer,
  isAssetEligibleForAllocation,
} from "./asset-manager-policy";

describe("asset manager policy", () => {
  test("generates zero-padded organization asset tags", () => {
    expect(buildAssetTag(1)).toBe("AF-0001");
    expect(buildAssetTag(12345)).toBe("AF-12345");
  });

  test("allows only valid maintenance transitions", () => {
    expect(canTransitionMaintenance("Pending", "Approved")).toBe(true);
    expect(canTransitionMaintenance("Pending", "Resolved")).toBe(false);
    expect(canTransitionMaintenance("In Progress", "Resolved")).toBe(true);
  });

  test("allows only valid transfer transitions", () => {
    expect(canTransitionTransfer("Pending", "Approved")).toBe(true);
    expect(canTransitionTransfer("Approved", "Completed")).toBe(true);
    expect(canTransitionTransfer("Completed", "Approved")).toBe(false);
  });

  test("allows only valid audit transitions", () => {
    expect(canTransitionAudit("Draft", "Scheduled")).toBe(true);
    expect(canTransitionAudit("Completed", "Closed")).toBe(true);
    expect(canTransitionAudit("Closed", "In Progress")).toBe(false);
  });

  test("allocates only available assets", () => {
    expect(isAssetEligibleForAllocation("Available")).toBe(true);
    expect(isAssetEligibleForAllocation("Allocated")).toBe(false);
    expect(isAssetEligibleForAllocation("Under Maintenance")).toBe(false);
  });

  test("allows only valid asset lifecycle transitions", () => {
    expect(canTransitionAssetLifecycle("Available", "Retired")).toBe(true);
    expect(canTransitionAssetLifecycle("Allocated", "Retired")).toBe(false);
    expect(canTransitionAssetLifecycle("Lost", "Disposed")).toBe(true);
    expect(canTransitionAssetLifecycle("Disposed", "Available")).toBe(false);
  });
});
