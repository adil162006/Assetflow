"use client";

import { signIn } from "next-auth/react";
import { FormEvent, useMemo, useState } from "react";
import { useToasts } from "@/components/providers/ToastProvider";

export function SignupForm({ callbackUrl = "/start" }: { callbackUrl?: string }) {
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { addToast } = useToasts();

  const strength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }, [password]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    const form = new FormData(event.currentTarget);
    const payload = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      confirmPassword: String(form.get("confirmPassword") ?? ""),
    };
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: "Unable to create account" }));
      addToast(body.error ?? "Unable to create account", { appearance: "error" });
      setLoading(false);
      return;
    }
    addToast("Account created successfully.", { appearance: "success" });
    await signIn("credentials", { email: payload.email, password: payload.password, callbackUrl });
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <label>Full name<input name="name" autoComplete="name" minLength={2} required /></label>
      <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
      <label>Password
        <span className="password-field">
          <input name="password" type={visible ? "text" : "password"} autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required />
          <button type="button" onClick={() => setVisible((value) => !value)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? "Hide" : "Show"}</button>
        </span>
      </label>
      <div className="strength" aria-label={`Password strength ${strength} of 4`}>
        {[1,2,3,4].map((step) => <i key={step} className={strength >= step ? "active" : ""} />)}
        <span>{password ? ["Weak", "Fair", "Good", "Strong"][Math.max(0, strength - 1)] : "Use 8+ characters"}</span>
      </div>
      <label>Confirm password<input name="confirmPassword" type={visible ? "text" : "password"} autoComplete="new-password" minLength={8} required /></label>
      <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Creating account…" : "Create account"}</button>
    </form>
  );
}
