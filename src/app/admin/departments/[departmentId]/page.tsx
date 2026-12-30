import mongoose from "mongoose";
import { requireAdminOrganization } from "@/auth/permissions";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import Link from "next/link";

export const instant = false;

export default async function DepartmentDetailsPage({
  params,
}: {
  params: Promise<{ departmentId: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const { departmentId } = await params;
  if (!mongoose.isValidObjectId(departmentId)) return <main className="workspace-page">Department not found</main>;
  const department = await Department.findOne({
    _id: new mongoose.Types.ObjectId(departmentId),
    organizationId: organization._id,
  }).lean();
  if (!department) return <main className="workspace-page">Department not found</main>;

  const [parent, children, memberships, head] = await Promise.all([
    department.parentDepartmentId
      ? Department.findOne({ _id: department.parentDepartmentId, organizationId: organization._id }).lean()
      : null,
    Department.find({ organizationId: organization._id, parentDepartmentId: department._id }).sort({ name: 1 }).lean(),
    Membership.find({ organizationId: organization._id, departmentId: department._id }).lean(),
    department.departmentHeadMembershipId
      ? Membership.findOne({ _id: department.departmentHeadMembershipId, organizationId: organization._id }).lean()
      : null,
  ]);
  const users = await User.find({ _id: { $in: [...(memberships.map((membership) => membership.userId)), ...(head ? [head.userId] : [])] } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));

  return (
    <main className="workspace-page">
      <header className="workspace-heading">
        <p>{organization.name}</p>
        <h1>{department.name}</h1>
        <span>{department.status}</span>
      </header>
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-5 text-2xl">Department information</h2>
          <dl className="grid gap-4 text-[14px]">
            <div><dt className="text-[var(--color-muted)]">Description</dt><dd>{department.description || "No description"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Status</dt><dd>{department.status}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Parent</dt><dd>{parent?.name ?? "Root department"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Department Head</dt><dd>{head ? userById.get(head.userId.toString())?.name ?? "Unresolved member" : "Unassigned"}</dd></div>
            <div><dt className="text-[var(--color-muted)]">Employees</dt><dd>{memberships.filter((membership) => membership.status === "ACTIVE").length}</dd></div>
          </dl>
          <Link className="mt-5 inline-flex h-11 items-center rounded-[8px] border px-4 font-semibold" href="/admin/departments">Back to departments</Link>
        </div>
        <div className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
          <h2 className="mb-5 text-2xl">Child departments</h2>
          {children.length === 0 ? <p className="text-[13px] text-[var(--color-muted)]">No child departments.</p> : (
            <div className="grid gap-2">{children.map((child) => <Link key={child._id.toString()} className="rounded-[6px] border px-3 py-2" href={`/admin/departments/${child._id.toString()}`}>{child.name} · {child.status}</Link>)}</div>
          )}
        </div>
      </section>
    </main>
  );
}
