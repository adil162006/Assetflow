"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { useToasts } from "@/components/providers/ToastProvider";

export function GoogleSignInButton({ label = "Continue with Google", callbackUrl = "/start" }: { label?: string; callbackUrl?: string }) {
  const [loading, setLoading] = useState(false);
  const { addToast } = useToasts();
  return (
    <button
      className="auth-google"
      type="button"
      disabled={loading}
      onClick={async () => {
        setLoading(true);
        try {
          await signIn("google", { callbackUrl });
        } catch {
          setLoading(false);
          addToast("Google sign-in could not be started.", { appearance: "error" });
        }
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.35 12.18c0-.74-.07-1.46-.19-2.15H12v4.07h5.25a4.49 4.49 0 0 1-1.95 2.95v2.49h3.16c1.85-1.7 2.89-4.21 2.89-7.36Z"/><path fill="#34A853" d="M12 21.75c2.64 0 4.85-.87 6.46-2.36l-3.16-2.45c-.88.59-2.01.94-3.3.94-2.54 0-4.69-1.72-5.46-4.02H3.28v2.53A9.75 9.75 0 0 0 12 21.75Z"/><path fill="#FBBC05" d="M6.54 13.86A5.87 5.87 0 0 1 6.23 12c0-.65.11-1.28.31-1.86V7.61H3.28A9.74 9.74 0 0 0 2.25 12c0 1.57.38 3.06 1.03 4.39l3.26-2.53Z"/><path fill="#EA4335" d="M12 6.12c1.44 0 2.73.49 3.74 1.46l2.81-2.81A9.38 9.38 0 0 0 12 2.25a9.75 9.75 0 0 0-8.72 5.36l3.26 2.53A5.77 5.77 0 0 1 12 6.12Z"/></svg>
      {loading ? "Connecting…" : label}
    </button>
  );
}
