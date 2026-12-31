import { describe, expect, mock, test } from "bun:test";

let sessionUserId: string | undefined = "507f1f77bcf86cd799439011";
let membershipRole = "ASSET_MANAGER";

mock.module("@/auth/auth", () => ({
  auth: async () => sessionUserId ? { user: { id: sessionUserId } } : null,
}));
mock.module("@/lib/db", () => ({
  connectDB: async () => undefined,
}));
mock.module("next/headers", () => ({
  cookies: async () => ({
    get: () => ({ value: "507f191e810c19729de860ea" }),
  }),
}));
mock.module("@/models/Membership", () => ({
  Membership: {
    findOne: () => ({
      lean: async () => ({
        _id: { toString: () => "507f1f77bcf86cd799439012" },
        role: membershipRole,
        organizationId: { toString: () => "507f191e810c19729de860ea" },
      }),
    }),
  },
}));

const permissions = await import("./api-permissions");

describe("Cloudinary API authorization", () => {
  test("allows asset-manager asset uploads", async () => {
    membershipRole = "ASSET_MANAGER";
    await expect(
      permissions.requireApiUploadOrganization("asset")
    ).resolves.toMatchObject({ organizationId: "507f191e810c19729de860ea" });
  });

  test("allows employee maintenance uploads and rejects employee asset uploads", async () => {
    membershipRole = "EMPLOYEE";
    await expect(
      permissions.requireApiUploadOrganization("maintenance")
    ).resolves.toMatchObject({ organizationId: "507f191e810c19729de860ea" });
    await expect(
      permissions.requireApiUploadOrganization("asset")
    ).rejects.toThrow("Unauthorized");
  });

  test("rejects unauthenticated uploads", async () => {
    sessionUserId = undefined;
    await expect(
      permissions.requireApiUploadOrganization("audit")
    ).rejects.toThrow("Unauthorized");
  });
});
