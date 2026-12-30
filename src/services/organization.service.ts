import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Organization } from "@/models/Organization";
import { Membership } from "@/models/Membership";
import { isValidOrganizationSlug } from "./organization-policy";
export { slugifyOrganizationName } from "./organization-policy";

export async function createOrganizationForAdmin(input: { name: string; slug: string; userId: string }) {
  await connectDB();
  const name = input.name.trim();
  const slug = input.slug.trim().toLowerCase();
  if (!name || !slug) throw new Error("Organization name and slug are required");
  if (!isValidOrganizationSlug(slug)) {
    throw new Error("Slug may contain lowercase letters, numbers and hyphens");
  }

  const existing = await Organization.findOne({ slug }).lean();
  if (existing) throw new Error("Organization slug is already taken");

  let organization;
  try {
    organization = await Organization.create({
      name,
      slug,
      createdBy: new mongoose.Types.ObjectId(input.userId),
      status: "ACTIVE",
    });

    await Membership.create({
      userId: new mongoose.Types.ObjectId(input.userId),
      organizationId: organization._id,
      role: "ADMIN",
      departmentId: null,
      status: "ACTIVE",
      joinedAt: new Date(),
    });

    return organization._id.toString();
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      if (organization?._id) {
        const membership = await Membership.exists({
          userId: new mongoose.Types.ObjectId(input.userId),
          organizationId: organization._id,
          status: "ACTIVE",
        });
        if (membership) return organization._id.toString();
      }
      throw new Error("Organization slug is already taken");
    }

    if (organization?._id) {
      try {
        await Organization.deleteOne({ _id: organization._id });
      } catch {
        await Organization.updateOne(
          { _id: organization._id },
          { $set: { status: "INACTIVE" } }
        ).catch(() => undefined);
        throw new Error("Organization setup failed and rollback could not be completed");
      }
    }
    throw error;
  }
}
