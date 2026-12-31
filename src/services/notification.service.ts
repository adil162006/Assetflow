import mongoose from "mongoose";
import { Notification } from "@/models/Notification";
import { Membership } from "@/models/Membership";

export type NotificationInput = {
  organizationId: mongoose.Types.ObjectId | string;
  recipientId: mongoose.Types.ObjectId | string;
  type: string;
  title: string;
  message: string;
  entityType?: string;
  entityId?: mongoose.Types.ObjectId | string | null;
  dedupeKey?: string;
};

export async function createNotification(input: NotificationInput) {
  const organizationId = new mongoose.Types.ObjectId(input.organizationId.toString());
  const recipientId = new mongoose.Types.ObjectId(input.recipientId.toString());
  const member = await Membership.exists({ organizationId, userId: recipientId, status: "ACTIVE" });
  if (!member) throw new Error("Notification recipient is not an active member of this organization");
  const entityId = input.entityId
    ? new mongoose.Types.ObjectId(input.entityId.toString())
    : null;
  const dedupeKey =
    input.dedupeKey ??
    `${input.type}:${input.entityType ?? ""}:${entityId?.toString() ?? ""}`;
  return Notification.findOneAndUpdate(
    { organizationId, recipientId, dedupeKey },
    {
      $setOnInsert: {
        ...input,
        organizationId,
        recipientId,
        entityId,
        dedupeKey,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

export async function createNotifications(inputs: NotificationInput[]) {
  if (inputs.length === 0) return [];
  const recipientIds = [...new Set(inputs.map((input) => input.recipientId.toString()))]
    .map((id) => new mongoose.Types.ObjectId(id));
  const organizationIds = [...new Set(inputs.map((input) => input.organizationId.toString()))]
    .map((id) => new mongoose.Types.ObjectId(id));
  const memberships = await Membership.find({
    organizationId: { $in: organizationIds },
    userId: { $in: recipientIds },
    status: "ACTIVE",
  }).select({ organizationId: 1, userId: 1 }).lean();
  const validRecipients = new Set(memberships.map((membership) => `${membership.organizationId}:${membership.userId}`));
  if (inputs.some((input) => !validRecipients.has(`${input.organizationId}:${input.recipientId}`))) {
    throw new Error("One or more notification recipients are not active members of the organization");
  }
  const unique = new Map<string, NotificationInput>();
  for (const input of inputs) {
    const dedupeKey =
      input.dedupeKey ??
      `${input.type}:${input.entityType ?? ""}:${input.entityId?.toString() ?? ""}`;
    const key = `${input.organizationId.toString()}:${input.recipientId.toString()}:${dedupeKey}`;
    unique.set(key, input);
  }
  const operations = [...unique.values()].map((input) => {
    const organizationId = new mongoose.Types.ObjectId(input.organizationId.toString());
    const recipientId = new mongoose.Types.ObjectId(input.recipientId.toString());
    const entityId = input.entityId
      ? new mongoose.Types.ObjectId(input.entityId.toString())
      : null;
    const dedupeKey =
      input.dedupeKey ??
      `${input.type}:${input.entityType ?? ""}:${entityId?.toString() ?? ""}`;
    return {
      updateOne: {
        filter: { organizationId, recipientId, dedupeKey },
        update: {
          $setOnInsert: {
            ...input,
            organizationId,
            recipientId,
            entityId,
            dedupeKey,
          },
        },
        upsert: true,
      },
    };
  });
  return Notification.bulkWrite(operations);
}

export async function getNotifications({
  organizationId,
  recipientId,
  unreadOnly = false,
}: {
  organizationId: string;
  recipientId: string;
  unreadOnly?: boolean;
}) {
  const filter: Record<string, unknown> = {
    organizationId: new mongoose.Types.ObjectId(organizationId),
    recipientId: new mongoose.Types.ObjectId(recipientId),
  };
  if (unreadOnly) filter.isRead = false;
  return Notification.find(filter).sort({ createdAt: -1 }).limit(100).lean();
}
