import crypto from "crypto";
import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Invitation } from "@/models/Invitation";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { sendInvitationEmail } from "./email.service";

export function hashInvitationToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createInvitationToken() {
  return crypto.randomBytes(32).toString("base64url");
}

export const inviteSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email().transform((email) => email.toLowerCase()),
  departmentId: z.string().optional().nullable(),
});

async function validateDepartment(departmentId: string | null | undefined, organizationId: string) {
  if (!departmentId) return null;
  if (!mongoose.isValidObjectId(departmentId)) throw new Error("Invalid department");
  const department = await Department.findOne({
    _id: new mongoose.Types.ObjectId(departmentId),
    organizationId: new mongoose.Types.ObjectId(organizationId),
    status: "ACTIVE",
  }).lean();
  if (!department) throw new Error("Department does not belong to this organization");
  return department._id;
}

async function inviteCore(input: {
  organizationId: string;
  organizationName: string;
  invitedBy: string;
  inviterName: string;
  name: string;
  email: string;
  departmentId?: string | null;
  existingInvitationId?: string;
}) {
  await connectDB();
  const departmentObjectId = await validateDepartment(input.departmentId, input.organizationId);
  const token = createInvitationToken();
  const tokenHash = hashInvitationToken(token);
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

  let invitation;
  if (input.existingInvitationId) {
    const previous = await Invitation.findOne({
      _id: new mongoose.Types.ObjectId(input.existingInvitationId),
      organizationId: new mongoose.Types.ObjectId(input.organizationId),
      status: "PENDING",
    });
    if (!previous) throw new Error("Pending invitation not found");
    const previousTokenHash = previous.tokenHash;
    const previousExpiresAt = previous.expiresAt;
    invitation = await Invitation.findByIdAndUpdate(previous._id, {
      $set: { name: input.name, email: input.email, departmentId: departmentObjectId, tokenHash, expiresAt },
    }, { new: true });
    try {
      await sendInvitationEmail({
        to: input.email,
        recipientName: input.name,
        organizationName: input.organizationName,
        inviterName: input.inviterName,
        token,
        expiresAt,
      });
    } catch (error) {
      await Invitation.updateOne({ _id: previous._id }, {
        $set: { tokenHash: previousTokenHash, expiresAt: previousExpiresAt },
      });
      throw error;
    }
  } else {
    const existing = await Invitation.findOne({
      organizationId: new mongoose.Types.ObjectId(input.organizationId),
      email: input.email,
      status: "PENDING",
    });
    if (existing) throw new Error("A pending invitation already exists for this email");

    try {
      [invitation] = await Invitation.create([{
        organizationId: new mongoose.Types.ObjectId(input.organizationId),
        email: input.email,
        name: input.name,
        departmentId: departmentObjectId,
        invitedBy: new mongoose.Types.ObjectId(input.invitedBy),
        role: "EMPLOYEE",
        tokenHash,
        status: "PENDING",
        expiresAt,
      }]);
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        throw new Error("A pending invitation already exists for this email");
      }
      throw error;
    }

    try {
      await sendInvitationEmail({
        to: input.email,
        recipientName: input.name,
        organizationName: input.organizationName,
        inviterName: input.inviterName,
        token,
        expiresAt,
      });
    } catch (error) {
      await Invitation.deleteOne({ _id: invitation._id }).catch(() => undefined);
      throw error;
    }
  }
  return invitation;
}

export function createEmployeeInvitation(input: Parameters<typeof inviteCore>[0]) {
  return inviteCore(input);
}

export function resendEmployeeInvitation(input: Parameters<typeof inviteCore>[0] & { existingInvitationId: string }) {
  return inviteCore(input);
}

export async function revokeEmployeeInvitation(organizationId: string, invitationId: string) {
  await connectDB();
  if (!mongoose.isValidObjectId(invitationId)) throw new Error("Invalid invitation");
  const result = await Invitation.updateOne({
    _id: new mongoose.Types.ObjectId(invitationId),
    organizationId: new mongoose.Types.ObjectId(organizationId),
    status: "PENDING",
  }, { $set: { status: "REVOKED" } });
  if (result.matchedCount !== 1) throw new Error("Pending invitation not found");
}

export async function getInvitationByToken(token: string) {
  await connectDB();
  const invitation = await Invitation.findOne({ tokenHash: hashInvitationToken(token) }).lean();
  if (!invitation) return null;
  if (invitation.status !== "PENDING") return invitation;
  if (invitation.expiresAt <= new Date()) {
    await Invitation.updateOne({ _id: invitation._id, status: "PENDING" }, { $set: { status: "EXPIRED" } });
    return { ...invitation, status: "EXPIRED" };
  }
  return invitation;
}

export async function acceptEmployeeInvitation(token: string, userId: string) {
  await connectDB();
  const invitation = await Invitation.findOne({ tokenHash: hashInvitationToken(token) }).lean();
  if (!invitation) throw new Error("Invitation not found");
  if (invitation.status !== "PENDING") throw new Error("Invitation is no longer pending");
  if (invitation.expiresAt <= new Date()) {
    await Invitation.updateOne({ _id: invitation._id }, { $set: { status: "EXPIRED" } });
    throw new Error("Invitation has expired");
  }

  const user = await User.findById(userId).lean();
  if (!user || user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new Error("Signed-in email does not match the invitation");
  }

  let departmentId = null;
  if (invitation.departmentId) {
    const department = await Department.findOne({
      _id: invitation.departmentId,
      organizationId: invitation.organizationId,
      status: "ACTIVE",
    }).lean();
    if (department) departmentId = department._id;
  }

  const existingMembership = await Membership.findOne({
    userId: new mongoose.Types.ObjectId(userId),
    organizationId: invitation.organizationId,
  }).lean();
  if (existingMembership) {
    if (existingMembership.status === "INACTIVE") throw new Error("Membership is inactive");
    await Invitation.updateOne({ _id: invitation._id, status: "PENDING" }, {
      $set: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    return invitation.organizationId.toString();
  }

  try {
    await Membership.create({
      userId: new mongoose.Types.ObjectId(userId),
      organizationId: invitation.organizationId,
      role: "EMPLOYEE",
      departmentId,
      status: "ACTIVE",
      joinedAt: new Date(),
    });
  } catch (error) {
    const duplicate =
      typeof error === "object" && error !== null && "code" in error && error.code === 11000;
    if (!duplicate) throw error;
  }

  const accepted = await Invitation.findOneAndUpdate(
    { _id: invitation._id, status: "PENDING" },
    { $set: { status: "ACCEPTED", acceptedAt: new Date() } },
    { new: true }
  );
  if (!accepted) throw new Error("Invitation was already accepted or revoked");
  return invitation.organizationId.toString();
}
