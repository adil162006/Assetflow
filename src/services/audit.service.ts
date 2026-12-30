import mongoose from "mongoose";
import { AuditCycle } from "@/models/AuditCycle";
import { AuditRecord } from "@/models/AuditRecord";

export type AuditStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CLOSED"
  | "CANCELLED";

const allowedTransitions: Record<AuditStatus, AuditStatus[]> = {
  DRAFT: ["SCHEDULED", "CANCELLED"],
  SCHEDULED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: ["CLOSED"],
  CLOSED: [],
  CANCELLED: [],
};

export function canTransitionAudit(from: AuditStatus, to: AuditStatus) {
  return allowedTransitions[from]?.includes(to) ?? false;
}

export async function transitionAudit({
  auditId,
  organizationId,
  to,
  reason,
}: {
  auditId: string;
  organizationId: string;
  to: AuditStatus;
  reason?: string;
}) {
  const audit = await AuditCycle.findOne({
    _id: new mongoose.Types.ObjectId(auditId),
    organizationId: new mongoose.Types.ObjectId(organizationId),
  });
  if (!audit) throw new Error("Audit not found");

  const from = audit.status as AuditStatus;
  if (!canTransitionAudit(from, to)) {
    throw new Error(`Cannot transition audit from ${from} to ${to}`);
  }

  if (to === "SCHEDULED" && audit.assignedAuditors.length === 0) {
    throw new Error("At least one auditor must be assigned before scheduling");
  }

  if (to === "COMPLETED") {
    const [recordCount, pendingCount] = await Promise.all([
      AuditRecord.countDocuments({
        organizationId: audit.organizationId,
        auditCycleId: audit._id,
      }),
      AuditRecord.countDocuments({
        organizationId: audit.organizationId,
        auditCycleId: audit._id,
        verificationStatus: "PENDING",
      }),
    ]);
    if (recordCount === 0) {
      throw new Error("Audit completion requires asset verification records");
    }
    if (pendingCount > 0) {
      throw new Error("Audit completion requires all asset verification records to be resolved");
    }
  }

  audit.status = to;
  if (to === "IN_PROGRESS") audit.startedAt = new Date();
  if (to === "COMPLETED") audit.completedAt = new Date();
  if (to === "CLOSED") audit.closedAt = new Date();
  if (to === "CANCELLED" && reason) audit.cancellationReason = reason;
  await audit.save();
  return audit;
}

