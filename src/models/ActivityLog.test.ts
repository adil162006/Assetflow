import { describe, expect, test } from "bun:test";
import { ActivityLog } from "./ActivityLog";

describe("activity log immutability", () => {
  test("rejects query updates", async () => {
    await expect(ActivityLog.updateOne({}, { $set: { description: "tampered" } }).exec()).rejects.toThrow("append-only");
    await expect(ActivityLog.findOneAndUpdate({}, { $set: { action: "tampered" } }).exec()).rejects.toThrow("append-only");
    await expect(ActivityLog.replaceOne({}, {}).exec()).rejects.toThrow("append-only");
  });

  test("rejects query deletes", async () => {
    await expect(ActivityLog.deleteOne({}).exec()).rejects.toThrow("append-only");
    await expect(ActivityLog.deleteMany({}).exec()).rejects.toThrow("append-only");
    await expect(ActivityLog.findOneAndDelete({}).exec()).rejects.toThrow("append-only");
  });
});
