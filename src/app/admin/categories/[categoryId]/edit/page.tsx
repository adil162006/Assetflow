import mongoose from "mongoose";
import { requireAdminOrganization } from "@/auth/permissions";
import { AssetCategory } from "@/models/AssetCategory";
import { CustomFieldsBuilder } from "@/components/admin/CustomFieldsBuilder";
import { updateCategory } from "../../actions";

export const instant = false;

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ categoryId: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const { categoryId } = await params;
  if (!mongoose.isValidObjectId(categoryId)) return <main className="workspace-page">Category not found</main>;
  const category = await AssetCategory.findOne({
    _id: new mongoose.Types.ObjectId(categoryId),
    organizationId: organization._id,
  }).lean();
  if (!category) return <main className="workspace-page">Category not found</main>;

  const fields = category.customFields.map((field) => ({
    key: field.key,
    label: field.label,
    type: field.type,
    required: field.required,
    options: field.options ? [...field.options] : undefined,
    defaultValue: field.defaultValue,
  }));

  return (
    <main className="workspace-page">
      <header className="workspace-heading">
        <p>{organization.name}</p>
        <h1>Edit {category.name}</h1>
        <span>Changes to custom fields may affect future asset records that use this category.</span>
      </header>
      <section className="max-w-5xl rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <form action={updateCategory} className="grid gap-4 md:grid-cols-2">
          <input type="hidden" name="categoryId" value={category._id.toString()} />
          <label className="grid gap-2 text-[13px] font-medium">Name<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="name" defaultValue={category.name} required /></label>
          <label className="grid gap-2 text-[13px] font-medium">Icon<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="icon" defaultValue={category.icon ?? ""} /></label>
          <label className="grid gap-2 text-[13px] font-medium md:col-span-2">Description<textarea className="min-h-20 rounded-[6px] border border-[var(--color-muted)] px-3 py-2" name="description" defaultValue={category.description ?? ""} /></label>
          <CustomFieldsBuilder initial={fields} />
          <div className="flex flex-wrap gap-3 md:col-span-2">
            <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Save changes</button>
            <a className="h-11 rounded-[8px] border px-4 py-3 font-semibold" href="/admin/categories">Cancel</a>
          </div>
        </form>
      </section>
    </main>
  );
}
