import type { ReactNode } from "react";
import Link from "next/link";

export function AssetMark() {
  return <span className="auth-mark" aria-hidden="true">AF</span>;
}

export function AuthShell({ children, eyebrow, title, description }: {
  children: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <main className="auth-page">
      <section className="auth-story" aria-label="AssetFlow">
        <Link className="auth-brand" href="/"><AssetMark /><span>AssetFlow</span></Link>
        <div className="auth-story-copy">
          <p className="auth-kicker">{eyebrow}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="auth-proof">
          <span>One source of truth</span>
          <strong>Assets · people · places</strong>
        </div>
      </section>
      <section className="auth-panel">
        {children}
      </section>
    </main>
  );
}
