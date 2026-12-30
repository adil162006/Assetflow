import mongoose from "mongoose";
import { ActivityLog } from "@/models/ActivityLog";

type CreateActivityLogInput = {
  organizationId: mongoose.Types.ObjectId | string;
  assetId?: mongoose.Types.ObjectId | string | null;
  actorId: mongoose.Types.ObjectId | string;
  actorMembershipId?: mongoose.Types.ObjectId | string | null;
  action: string;
  entityType: string;
  entityId?: mongoose.Types.ObjectId | string | null;
  description: string;
  previousState?: unknown;
  newState?: unknown;
  metadata?: Record<string, unknown>;
};

export async function createActivityLog(input: CreateActivityLogInput) {
  return ActivityLog.create({
    ...input,
    organizationId: new mongoose.Types.ObjectId(input.organizationId.toString()),
    assetId: input.assetId ? new mongoose.Types.ObjectId(input.assetId.toString()) : undefined,
    actorId: new mongoose.Types.ObjectId(input.actorId.toString()),
    actorMembershipId: input.actorMembershipId
      ? new mongoose.Types.ObjectId(input.actorMembershipId.toString())
      : undefined,
    entityId: input.entityId ? new mongoose.Types.ObjectId(input.entityId.toString()) : undefined,
    previousState: input.previousState,
    newState: input.newState,
  });
}

export async function getActivityLogs({
  organizationId,
  page = 1,
  pageSize = 20,
  search,
  actorId,
  action,
  entityType,
  from,
  to,
}: {
  organizationId: string;
  page?: number;
  pageSize?: number;
  search?: string;
  actorId?: string;
  action?: string;
  entityType?: string;
  from?: Date;
  to?: Date;
}) {
  const filter: Record<string, unknown> = {
    organizationId: new mongoose.Types.ObjectId(organizationId),
  };
  if (search) {
    filter.description = { $regex: search, $options: "i" };
  }
  if (actorId && mongoose.isValidObjectId(actorId)) {
    filter.actorId = new mongoose.Types.ObjectId(actorId);
  }
  if (action) filter.action = action;
  if (entityType) filter.entityType = entityType;
  if (from || to) {
    filter.createdAt = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: to } : {}),
    };
  }

  const safePage = Math.max(1, page);
  const safePageSize = Math.min(100, Math.max(1, pageSize));
  const [items, total] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safePageSize)
      .limit(safePageSize)
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  return {
    items,
    page: safePage,
    pageSize: safePageSize,
    total,
    totalPages: Math.ceil(total / safePageSize),
  };
}
