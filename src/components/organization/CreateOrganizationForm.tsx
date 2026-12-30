"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useToasts } from "@/components/providers/ToastProvider";

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

export function CreateOrganizationForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [loading, setLoading] = useState(false);
  const { addToast } = useToasts();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    const response = await fetch("/api/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, slug }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ error: "Unable to create organization" }));
      addToast(body.error ?? "Unable to create organization", { appearance: "error" });
      setLoading(false);
      return;
    }
    addToast("Organization created successfully.", { appearance: "success" });
    router.push("/admin");
  }

  return (
    <form className="auth-form organization-form" onSubmit={submit}>
      <label>Organization name
        <input value={name} onChange={(event) => {
          setName(event.target.value);
          if (!slugEdited) setSlug(slugify(event.target.value));
        }} minLength={2} maxLength={100} required />
      </label>
      <label>Organization slug
        <div className="slug-field"><span>assetflow.app/</span><input value={slug} onChange={(event) => { setSlug(event.target.value.toLowerCase()); setSlugEdited(true); }} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required /></div>
      </label>
      <p className="form-help">You’ll be assigned <strong>Admin</strong>. Your organization data will remain isolated from every other tenant.</p>
      <button className="auth-submit" type="submit" disabled={loading}>{loading ? "Creating organization…" : "Create organization"}</button>
    </form>
  );
}
