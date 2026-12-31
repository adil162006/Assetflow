import mongoose from "mongoose";
import { Notification } from "@/models/Notification";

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
