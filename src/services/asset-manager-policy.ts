export type MaintenanceStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Technician Assigned"
  | "In Progress"
  | "Resolved";

export type TransferStatus =
  | "Pending"
  | "Department Head Approved"
  | "Asset Manager Approved"
  | "Approved"
  | "Rejected"
  | "Cancelled"
  | "Completed";
export type AuditStatus = "Draft" | "Scheduled" | "In Progress" | "Completed" | "Closed" | "Cancelled";

const maintenanceTransitions: Record<MaintenanceStatus, MaintenanceStatus[]> = {
  Pending: ["Approved", "Rejected"],
  Approved: ["Technician Assigned", "Rejected"],
  Rejected: [],
  "Technician Assigned": ["In Progress"],
  "In Progress": ["Resolved"],
  Resolved: [],
};

const transferTransitions: Record<TransferStatus, TransferStatus[]> = {
  Pending: ["Department Head Approved", "Asset Manager Approved", "Approved", "Rejected", "Cancelled"],
  "Department Head Approved": ["Asset Manager Approved", "Rejected", "Cancelled"],
  "Asset Manager Approved": ["Completed", "Cancelled"],
  Approved: ["Completed", "Cancelled"],
  Rejected: [],
  Cancelled: [],
  Completed: [],
};

const auditTransitions: Record<AuditStatus, AuditStatus[]> = {
  Draft: ["Scheduled", "Cancelled"],
  Scheduled: ["In Progress", "Cancelled"],
  "In Progress": ["Completed", "Cancelled"],
  Completed: ["Closed"],
  Closed: [],
  Cancelled: [],
};

export function canTransitionMaintenance(from: MaintenanceStatus, to: MaintenanceStatus) {
  return maintenanceTransitions[from]?.includes(to) ?? false;
}

export function canTransitionTransfer(from: TransferStatus, to: TransferStatus) {
  return transferTransitions[from]?.includes(to) ?? false;
}

export function canTransitionAudit(from: AuditStatus, to: AuditStatus) {
  return auditTransitions[from]?.includes(to) ?? false;
}

export function buildAssetTag(currentValue: number) {
  return `AF-${String(currentValue).padStart(4, "0")}`;
}

export function isAssetEligibleForAllocation(status: string) {
  return status === "Available";
}

export function canRequestAssetTransfer(input: {
  role: string;
  requesterMembershipId: string;
  requesterDepartmentId: string | null;
  currentHolderId: string | null;
  assetDepartmentId: string | null;
}) {
  if (input.currentHolderId === input.requesterMembershipId) return true;
  return input.role === "DEPARTMENT_HEAD" &&
    input.requesterDepartmentId !== null &&
    input.requesterDepartmentId === input.assetDepartmentId;
}

export const maintenanceApprovalAssetStatuses = ["Available", "Allocated", "Reserved"] as const;

export function canApproveMaintenanceForAsset(status: string) {
  return (maintenanceApprovalAssetStatuses as readonly string[]).includes(status);
}

const assetLifecycleTransitions: Record<string, string[]> = {
  Available: ["Lost", "Retired", "Disposed"],
  Allocated: ["Lost"],
  Reserved: ["Lost", "Retired", "Disposed"],
  "Under Maintenance": [],
  Lost: ["Retired", "Disposed"],
  Retired: ["Disposed"],
  Disposed: [],
};

export function canTransitionAssetLifecycle(from: string, to: string) {
  return assetLifecycleTransitions[from]?.includes(to) ?? false;
}
