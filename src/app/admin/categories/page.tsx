import { requireAdminOrganization } from "@/auth/permissions";
import { AssetCategory } from "@/models/AssetCategory";
import { createCategory, setCategoryStatus } from "./actions";
import { ToastFeedback } from "@/components/ToastFeedback";
import { CustomFieldsBuilder } from "@/components/admin/CustomFieldsBuilder";

export const instant = false;

export default async function AssetCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; success?: string; error?: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const params = await searchParams;
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (params.status === "ACTIVE") filter.isActive = true;
  if (params.status === "INACTIVE") filter.isActive = false;
  if (params.search?.trim()) filter.name = { $regex: params.search.trim(), $options: "i" };

  const categories = await AssetCategory.find(filter).sort({ name: 1 }).lean();

  return (
    <main className="workspace-page">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="workspace-heading">
        <p>{organization.name}</p>
        <h1>Asset Categories</h1>
        <span>Configure reusable asset metadata for future registration workflows.</span>
      </header>

      <section className="mb-6 rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Create category</h2>
        <form action={createCategory} className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-[13px] font-medium">Name<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="name" required /></label>
          <label className="grid gap-2 text-[13px] font-medium">Icon identifier<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="icon" placeholder="laptop" /></label>
          <label className="grid gap-2 text-[13px] font-medium md:col-span-2">Description<textarea className="min-h-20 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="description" /></label>
          <CustomFieldsBuilder />
          <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] md:col-span-2" type="submit">Create category</button>
        </form>
      </section>

      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <form className="mb-5 flex flex-wrap items-end gap-3" method="get">
          <label className="grid min-w-60 gap-2 text-[13px] font-medium">Search<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="search" defaultValue={params.search ?? ""} /></label>
          <label className="grid gap-2 text-[13px] font-medium">Status
            <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="status" defaultValue={params.status ?? ""}>
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
          <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Apply</button>
        </form>

        {categories.length === 0 ? (
          <p className="py-8 text-center text-[var(--color-muted)]">No asset categories match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[14px]">
              <thead><tr className="text-[var(--color-muted)]"><th className="border-b p-3">Category</th><th className="border-b p-3">Description</th><th className="border-b p-3">Custom fields</th><th className="border-b p-3">Status</th><th className="border-b p-3">Action</th></tr></thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category._id.toString()} className="border-b">
                    <td className="p-3 font-semibold">{category.name}</td>
                    <td className="max-w-sm p-3 text-[var(--color-muted)]">{category.description || "—"}</td>
                    <td className="p-3">{category.customFields.length}</td>
                    <td className="p-3">{category.isActive ? "Active" : "Inactive"}</td>
                    <td className="p-3">
                      <div className="grid gap-2">
                        <form action={setCategoryStatus}>
                          <input type="hidden" name="categoryId" value={category._id.toString()} />
                          <input type="hidden" name="isActive" value={category.isActive ? "false" : "true"} />
                          <button className="h-9 rounded-[8px] border border-[var(--color-rule)] px-3 text-[12px] font-semibold" type="submit">
                            {category.isActive ? "Deactivate" : "Activate"}
                          </button>
                        </form>
                        <details>
                          <summary className="cursor-pointer text-[12px] font-semibold">Edit</summary>
                          <a className="mt-2 inline-flex h-9 items-center rounded-[8px] border px-3 text-[12px] font-semibold" href={`/admin/categories/${category._id.toString()}/edit`}>Open edit page</a>
                        </details>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
