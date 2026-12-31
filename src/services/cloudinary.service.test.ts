import { describe, expect, mock, test } from "bun:test";

process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
process.env.CLOUDINARY_API_KEY = "test-key";
process.env.CLOUDINARY_API_SECRET = "test-secret";

const uploadOptions: Array<Record<string, unknown>> = [];
const destroyCalls: Array<{ publicId: string; options: Record<string, unknown> }> = [];

mock.module("cloudinary", () => ({
  v2: {
    config: () => undefined,
    uploader: {
      upload_stream: (
        options: Record<string, unknown>,
        callback: (error: Error | null, result?: Record<string, unknown>) => void
      ) => {
        uploadOptions.push(options);
        return {
          end: () =>
            callback(null, {
              public_id: options.public_id,
              secure_url: "https://res.cloudinary.test/upload/file",
              format: options.resource_type === "image" ? "jpg" : "docx",
              bytes: 123,
              width: 640,
              height: 480,
            }),
        };
      },
      destroy: async (
        publicId: string,
        options: Record<string, unknown>
      ) => {
        destroyCalls.push({ publicId, options });
        return { result: "ok" };
      },
    },
    api: {
      resource: async () => ({
        public_id: "assetflow/org/assets/asset/images/id",
        secure_url: "https://res.cloudinary.test/upload/file",
        format: "jpg",
        bytes: 123,
        width: 640,
        height: 480,
      }),
    },
  },
}));

const service = await import("./cloudinary.service");

describe("Cloudinary service", () => {
  test("uploads images into the organization/asset image folder", async () => {
    const result = await service.uploadAssetImage(
      "org",
      "asset",
      Buffer.from("image"),
      "jpg"
    );
    expect(result.resourceType).toBe("image");
    expect(uploadOptions.at(-1)?.folder).toBe(
      "assetflow/org/assets/asset/images"
    );
    expect(uploadOptions.at(-1)?.resource_type).toBe("image");
    expect(result.publicId).toBe(String(uploadOptions.at(-1)?.public_id));
  });

  test("uses raw resource type for DOC/DOCX and image resource type for PDF", async () => {
    await service.uploadAssetDocument(
      "org",
      "asset",
      Buffer.from("docx"),
      "docx"
    );
    expect(uploadOptions.at(-1)?.resource_type).toBe("raw");
    await service.uploadAssetDocument(
      "org",
      "asset",
      Buffer.from("pdf"),
      "pdf"
    );
    expect(uploadOptions.at(-1)?.resource_type).toBe("image");
  });

  test("deletes only via authenticated SDK and validates asset folder public IDs", async () => {
    await service.deleteCloudinaryResource(
      "assetflow/org/assets/asset/documents/id",
      "raw"
    );
    expect(destroyCalls.at(-1)?.publicId).toBe(
      "assetflow/org/assets/asset/documents/id"
    );
    expect(
      service.isPublicIdInAssetFolder(
        "assetflow/org/assets/asset/images/id",
        "org",
        "asset",
        "images"
      )
    ).toBe(true);
    expect(
      service.isPublicIdInAssetFolder(
        "assetflow/other/assets/asset/images/id",
        "org",
        "asset",
        "images"
      )
    ).toBe(false);
  });
});
