import { requireAssetManagerOrganization } from "@/auth/permissions";
import { AssetCategory } from "@/models/AssetCategory";
import { Department } from "@/models/Department";
import { AssetRegistrationForm } from "@/components/asset-manager/AssetRegistrationForm";
import { ToastFeedback } from "@/components/ToastFeedback";
import { getAssetUploadLimits } from "@/lib/env";

export const instant = false;

export default async function NewAssetPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const feedback = await searchParams;
  const limits = getAssetUploadLimits();
  const [categories, departments] = await Promise.all([
    AssetCategory.find({ organizationId: organization._id, isActive: true }).sort({ name: 1 }).lean(),
    Department.find({ organizationId: organization._id, status: "ACTIVE" }).sort({ name: 1 }).lean(),
  ]);
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Register asset</h1><span>Generate a unique organization asset tag and preserve lifecycle history.</span></header>
      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        {categories.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No active asset categories are available. An Admin must create one.</p> : (
          <AssetRegistrationForm
            categories={categories.map((category) => ({ _id: category._id.toString(), name: category.name, customFields: category.customFields.map((field) => ({ key: field.key, label: field.label, type: field.type, required: field.required, options: field.options, defaultValue: field.defaultValue })) }))}
            departments={departments.map((department) => ({ _id: department._id.toString(), name: department.name }))}
            maxImages={limits.images}
            maxDocuments={limits.documents}
          />
        )}
      </section>
    </main>
  );
}
