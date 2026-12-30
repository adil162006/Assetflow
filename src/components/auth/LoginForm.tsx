"use client";

import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useToasts } from "@/components/providers/ToastProvider";

export function LoginForm({ callbackUrl = "/start" }: { callbackUrl?: string }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const { addToast } = useToasts();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const result = await signIn("credentials", {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      redirect: false,
    });
    setLoading(false);
    if (result?.error) {
      const message = "Email or password is incorrect.";
      addToast(message, { appearance: "error" });
    } else {
      addToast("Signed in successfully.", { appearance: "success" });
      router.push(callbackUrl);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password
        <span className="password-field">
          <input name="password" type={visible ? "text" : "password"} autoComplete="current-password" required />
          <button type="button" onClick={() => setVisible((value) => !value)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? "Hide" : "Show"}</button>
        </span>
      </label>
      <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
