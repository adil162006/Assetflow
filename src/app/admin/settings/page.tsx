import { requireAdminOrganization } from "@/auth/permissions";
import { ToastFeedback } from "@/components/ToastFeedback";
import { updateOrganizationSettings } from "./actions";

export const instant = false;

export default async function OrganizationSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const params = await searchParams;
  return (
    <main className="workspace-page">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="workspace-heading"><p>Organization</p><h1>Settings</h1><span>Update the organization identity shown throughout AssetFlow.</span></header>
      <section className="max-w-3xl rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <form action={updateOrganizationSettings} className="grid gap-4">
          <label className="grid gap-2 text-[13px] font-medium">Organization name<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="name" defaultValue={organization.name} required minLength={2} maxLength={120} /></label>
          <label className="grid gap-2 text-[13px] font-medium">Organization slug<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="slug" defaultValue={organization.slug} required maxLength={120} /><small className="font-normal text-[var(--color-muted)]">Lowercase letters, numbers and hyphens are recommended.</small></label>
          <button className="h-11 justify-self-start rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Save settings</button>
        </form>
      </section>
    </main>
  );
}
