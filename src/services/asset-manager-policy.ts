export type MaintenanceStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Technician Assigned"
  | "In Progress"
  | "Resolved";

export type TransferStatus = "Pending" | "Approved" | "Rejected" | "Cancelled" | "Completed";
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
  Pending: ["Approved", "Rejected", "Cancelled"],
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
