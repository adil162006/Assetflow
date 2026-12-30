import mongoose from "mongoose";
import { Asset } from "@/models/Asset";
import { AssetAllocation } from "@/models/AssetAllocation";
import { AssetTransferRequest } from "@/models/AssetTransferRequest";
import { MaintenanceRequest } from "@/models/MaintenanceRequest";
import { AssetAuditCycle } from "@/models/AssetAuditCycle";
import { AssetAuditItem } from "@/models/AssetAuditItem";
import { ActivityLog } from "@/models/ActivityLog";

export async function flagOverdueAllocations(organizationId: string) {
  const now = new Date();
  await AssetAllocation.updateMany(
    {
      organizationId: new mongoose.Types.ObjectId(organizationId),
      status: "Active",
      expectedReturnDate: { $lt: now },
    },
    { $set: { status: "Overdue", updatedAt: now } }
  );
}

export async function getAssetManagerDashboard(organizationId: string) {
  const orgId = new mongoose.Types.ObjectId(organizationId);
  const now = new Date();
  const inThirtyDays = new Date(now.getTime() + 30 * 86400000);
  await flagOverdueAllocations(organizationId);
  const [
    totalAssets,
    availableAssets,
    allocatedAssets,
    underMaintenance,
    pendingTransfers,
    pendingMaintenance,
    pendingReturns,
    overdueReturns,
    pendingTransferItems,
    pendingMaintenanceItems,
    pendingReturnItems,
    overdueReturnItems,
    upcomingReturnItems,
    recentAssets,
    recentActivity,
    statusDistribution,
  ] = await Promise.all([
    Asset.countDocuments({ organizationId: orgId }),
    Asset.countDocuments({ organizationId: orgId, status: "Available" }),
    Asset.countDocuments({ organizationId: orgId, status: "Allocated" }),
    Asset.countDocuments({ organizationId: orgId, status: "Under Maintenance" }),
    AssetTransferRequest.countDocuments({ organizationId: orgId, status: "Pending" }),
    MaintenanceRequest.countDocuments({ organizationId: orgId, status: "Pending" }),
    AssetAllocation.countDocuments({ organizationId: orgId, returnRequestStatus: "Pending" }),
    AssetAllocation.countDocuments({ organizationId: orgId, status: "Overdue" }),
    AssetTransferRequest.find({ organizationId: orgId, status: "Pending" }).sort({ createdAt: -1 }).limit(5).lean(),
    MaintenanceRequest.find({ organizationId: orgId, status: "Pending" }).sort({ createdAt: -1 }).limit(5).lean(),
    AssetAllocation.find({ organizationId: orgId, returnRequestStatus: "Pending" }).sort({ returnRequestedAt: -1 }).limit(5).lean(),
    AssetAllocation.find({ organizationId: orgId, status: "Overdue" }).sort({ expectedReturnDate: 1 }).limit(5).lean(),
    AssetAllocation.find({
      organizationId: orgId,
      status: "Active",
      expectedReturnDate: { $gte: now, $lte: inThirtyDays },
    }).sort({ expectedReturnDate: 1 }).limit(5).lean(),
    Asset.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(5).lean(),
    ActivityLog.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(8).lean(),
    Asset.aggregate([
      { $match: { organizationId: orgId } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  return {
    kpis: {
      totalAssets,
      availableAssets,
      allocatedAssets,
      underMaintenance,
      pendingTransfers,
      pendingMaintenance,
      pendingReturns,
      overdueReturns,
    },
    pendingTransferItems,
    pendingMaintenanceItems,
    pendingReturnItems,
    overdueReturnItems,
    upcomingReturnItems,
    recentAssets,
    recentActivity,
    statusDistribution,
  };
}

export async function getAssetAuditDashboard(organizationId: string) {
  const orgId = new mongoose.Types.ObjectId(organizationId);
  const [total, scheduled, active, completed, pendingDiscrepancies] = await Promise.all([
    AssetAuditCycle.countDocuments({ organizationId: orgId }),
    AssetAuditCycle.countDocuments({ organizationId: orgId, status: "Scheduled" }),
    AssetAuditCycle.countDocuments({ organizationId: orgId, status: "In Progress" }),
    AssetAuditCycle.countDocuments({ organizationId: orgId, status: { $in: ["Completed", "Closed"] } }),
    AssetAuditItem.countDocuments({
      organizationId: orgId,
      verificationStatus: { $in: ["Missing", "Damaged"] },
      reviewStatus: "Pending",
    }),
  ]);
  return { total, scheduled, active, completed, pendingDiscrepancies };
}
