import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { signupSchema } from "@/auth/validation";

export { signupSchema };

export async function createCredentialsUser(input: z.infer<typeof signupSchema>) {
  await connectDB();
  const normalizedEmail = input.email.toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) return { ok: false as const, error: "An account with that email already exists" };

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await User.create({
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash,
  });
  return { ok: true as const, id: user._id.toString() };
}
