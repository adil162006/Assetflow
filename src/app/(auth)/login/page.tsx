import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { LoginForm } from "@/components/auth/LoginForm";

export const instant = false;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const params = await searchParams;
  const callbackUrl = params.callbackUrl?.startsWith("/") ? params.callbackUrl : "/start";
  return (
    <AuthShell eyebrow="Welcome back" title="Your assets are waiting." description="Sign in to manage ownership, allocation, maintenance and shared resources.">
      <div className="auth-content">
        <p className="auth-mobile-brand"><span>AssetFlow</span></p>
        <h2>Sign in to AssetFlow</h2>
        <GoogleSignInButton callbackUrl={callbackUrl} />
        <div className="auth-divider"><span>or continue with email</span></div>
        <LoginForm callbackUrl={callbackUrl} />
        <p className="auth-switch">New to AssetFlow? <Link href="/signup">Create an account</Link></p>
      </div>
    </AuthShell>
  );
}
