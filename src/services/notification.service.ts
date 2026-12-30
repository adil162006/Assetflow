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
};

export async function createNotification(input: NotificationInput) {
  return Notification.create({
    ...input,
    organizationId: new mongoose.Types.ObjectId(input.organizationId.toString()),
    recipientId: new mongoose.Types.ObjectId(input.recipientId.toString()),
    entityId: input.entityId ? new mongoose.Types.ObjectId(input.entityId.toString()) : null,
  });
}

export async function createNotifications(inputs: NotificationInput[]) {
  if (inputs.length === 0) return [];
  const unique = new Map<string, NotificationInput>();
  for (const input of inputs) {
    const key = `${input.organizationId.toString()}:${input.recipientId.toString()}:${input.type}:${input.entityId?.toString() ?? ""}`;
    unique.set(key, input);
  }
  return Notification.insertMany([...unique.values()].map((input) => ({
    ...input,
    organizationId: new mongoose.Types.ObjectId(input.organizationId.toString()),
    recipientId: new mongoose.Types.ObjectId(input.recipientId.toString()),
    entityId: input.entityId ? new mongoose.Types.ObjectId(input.entityId.toString()) : null,
  })));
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
