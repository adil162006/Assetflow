import { describe, expect, test } from "bun:test";
import { validateUploadFile } from "./file-validation";

function file(name: string, bytes: Uint8Array, type: string) {
  return new File([bytes.slice().buffer], name, { type });
}

describe("server file validation", () => {
  test("accepts JPEG content and rejects a spoofed JPEG extension", async () => {
    const jpeg = file(
      "asset.jpg",
      new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
      "text/plain"
    );
    await expect(validateUploadFile(jpeg, "images")).resolves.toMatchObject({
      format: "jpg",
      originalFilename: "asset.jpg",
    });
    const spoofed = file("asset.jpg", new Uint8Array([1, 2, 3, 4]), "image/jpeg");
    await expect(validateUploadFile(spoofed, "images")).rejects.toThrow(
      "Only JPEG, PNG and WebP"
    );
  });

  test("validates PDF signature and EOF", async () => {
    const pdf = file(
      "warranty.pdf",
      new Uint8Array(Buffer.from("%PDF-1.7\n...%%EOF")),
      "application/octet-stream"
    );
    await expect(validateUploadFile(pdf, "documents")).resolves.toMatchObject({
      format: "pdf",
      originalFilename: "warranty.pdf",
    });
    const badPdf = file(
      "warranty.pdf",
      new Uint8Array(Buffer.from("%PDF-1.7\nmissing eof")),
      "application/pdf"
    );
    await expect(validateUploadFile(badPdf, "documents")).rejects.toThrow(
      "Only PDF, DOC and DOCX"
    );
  });

  test("rejects unsafe filenames and oversized files", async () => {
    const unsafe = file(
      "../asset.png",
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      "image/png"
    );
    await expect(validateUploadFile(unsafe, "images")).rejects.toThrow(
      "Unsafe filename"
    );
    const oversized = file(
      "large.png",
      new Uint8Array(5 * 1024 * 1024 + 1),
      "image/png"
    );
    await expect(validateUploadFile(oversized, "images")).rejects.toThrow(
      "no larger than 5 MB"
    );
  });
});
