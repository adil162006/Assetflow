import mongoose from "mongoose";
import { ResourceBooking } from "@/models/ResourceBooking";
import { Asset } from "@/models/Asset";

export async function syncResourceBookingStatuses(organizationId: mongoose.Types.ObjectId | string, departmentId?: mongoose.Types.ObjectId | string) {
  const orgId = new mongoose.Types.ObjectId(organizationId.toString());
  const deptId = departmentId ? new mongoose.Types.ObjectId(departmentId.toString()) : undefined;
  const now = new Date();
  const scope = { organizationId: orgId, ...(deptId ? { departmentId: deptId } : {}) };
  await ResourceBooking.updateMany({ ...scope, status: "Upcoming", startAt: { $lte: now }, endAt: { $gt: now } }, { $set: { status: "Ongoing" } });
  await ResourceBooking.updateMany({ ...scope, status: { $in: ["Upcoming", "Ongoing"] }, endAt: { $lte: now } }, { $set: { status: "Completed" } });
  await Asset.updateMany({ organizationId: orgId, "bookingWindows.status": "Active" }, { $set: { "bookingWindows.$[slot].status": "Completed" } }, { arrayFilters: [{ "slot.status": "Active", "slot.endAt": { $lte: now } }] });
}
