import { describe, expect, test } from "bun:test";
import { signupSchema } from "./validation";

describe("signupSchema", () => {
  test("accepts valid registration data", () => {
    const result = signupSchema.safeParse({
      name: "Asset User",
      email: "User@Example.com",
      password: "StrongPass1",
      confirmPassword: "StrongPass1",
    });
    expect(result.success).toBe(true);
  });

  test("rejects invalid email", () => {
    expect(signupSchema.safeParse({
      name: "Asset User",
      email: "not-an-email",
      password: "StrongPass1",
      confirmPassword: "StrongPass1",
    }).success).toBe(false);
  });

  test("rejects weak passwords", () => {
    expect(signupSchema.safeParse({
      name: "Asset User",
      email: "user@example.com",
      password: "password",
      confirmPassword: "password",
    }).success).toBe(false);
  });

  test("rejects mismatched confirmation", () => {
    expect(signupSchema.safeParse({
      name: "Asset User",
      email: "user@example.com",
      password: "StrongPass1",
      confirmPassword: "StrongPass2",
    }).success).toBe(false);
  });
});
