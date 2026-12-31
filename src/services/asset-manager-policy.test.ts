import { describe, expect, test } from "bun:test";
import {
  buildAssetTag,
  canApproveMaintenanceForAsset,
  canRequestAssetTransfer,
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

  test("restricts transfer requests to the holder or the asset's department head", () => {
    const base = {
      role: "EMPLOYEE",
      requesterMembershipId: "employee-a",
      requesterDepartmentId: "dept-a",
      currentHolderId: "employee-b",
      assetDepartmentId: "dept-a",
    };
    expect(canRequestAssetTransfer(base)).toBe(false);
    expect(canRequestAssetTransfer({ ...base, role: "DEPARTMENT_HEAD" })).toBe(true);
    expect(canRequestAssetTransfer({ ...base, role: "DEPARTMENT_HEAD", requesterDepartmentId: "dept-b" })).toBe(false);
    expect(canRequestAssetTransfer({ ...base, currentHolderId: "employee-a" })).toBe(true);
  });

  test("prevents approving a second unresolved maintenance request for an asset already under maintenance", () => {
    expect(canApproveMaintenanceForAsset("Available")).toBe(true);
    expect(canApproveMaintenanceForAsset("Allocated")).toBe(true);
    expect(canApproveMaintenanceForAsset("Under Maintenance")).toBe(false);
    expect(canApproveMaintenanceForAsset("Retired")).toBe(false);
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
