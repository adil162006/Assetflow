import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { SignupForm } from "@/components/auth/SignupForm";

export const instant = false;

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const params = await searchParams;
  const callbackUrl = params.callbackUrl?.startsWith("/") ? params.callbackUrl : "/start";
  return (
    <AuthShell eyebrow="Start with clarity" title="Put every resource in view." description="Create your global AssetFlow account. Organization setup comes after sign-in.">
      <div className="auth-content auth-content-wide">
        <p className="auth-mobile-brand"><span>AssetFlow</span></p>
        <h2>Create your account</h2>
        <GoogleSignInButton label="Sign up with Google" callbackUrl={callbackUrl} />
        <div className="auth-divider"><span>or use email</span></div>
        <SignupForm callbackUrl={callbackUrl} />
        <p className="auth-switch">Already have an account? <Link href="/login">Sign in</Link></p>
      </div>
    </AuthShell>
  );
}
