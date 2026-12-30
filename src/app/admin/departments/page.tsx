import { requireAdminOrganization } from "@/auth/permissions";
import { Department } from "@/models/Department";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { ToastFeedback } from "@/components/ToastFeedback";
import { assignDepartmentHead, createDepartment, setDepartmentStatus, updateDepartment } from "./actions";

export const instant = false;

export default async function DepartmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string; search?: string; status?: string; page?: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const params = await searchParams;
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (params.status === "ACTIVE" || params.status === "INACTIVE") filter.status = params.status;
  if (params.search?.trim()) filter.name = { $regex: params.search.trim(), $options: "i" };
  const pageSize = 20;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const [departments, total] = await Promise.all([
    Department.find(filter).sort({ name: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Department.countDocuments(filter),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const allDepartments = await Department.find({ organizationId: organization._id }).sort({ name: 1 }).lean();
  const heads = await Membership.find({
    organizationId: organization._id,
    role: "DEPARTMENT_HEAD",
    status: "ACTIVE",
  }).lean();
  const headUsers = await User.find({ _id: { $in: heads.map((head) => head.userId) } }).lean();
  const headUserById = new Map(headUsers.map((head) => [head._id.toString(), head]));
  const employeeCounts = await Promise.all(
    departments.map(async (department) => [
      department._id.toString(),
      await Membership.countDocuments({ organizationId: organization._id, departmentId: department._id, status: "ACTIVE" }),
    ])
  );
  const employeeCountByDepartment = new Map(employeeCounts as [string, number][]);
  const departmentById = new Map(allDepartments.map((department) => [department._id.toString(), department]));
  const depthByDepartment = new Map<string, number>();
  const getDepth = (department: (typeof allDepartments)[number], seen = new Set<string>()): number => {
    const id = department._id.toString();
    if (seen.has(id)) return 0;
    if (!department.parentDepartmentId) return 0;
    const parentId = department.parentDepartmentId.toString();
    const parent = departmentById.get(parentId);
    if (!parent) return 0;
    return 1 + getDepth(parent, new Set([...seen, id]));
  };
  allDepartments.forEach((department) => depthByDepartment.set(department._id.toString(), getDepth(department)));
  const hierarchyDepartments = [...allDepartments].sort((a, b) => {
    const depthDelta = (depthByDepartment.get(a._id.toString()) ?? 0) - (depthByDepartment.get(b._id.toString()) ?? 0);
    return depthDelta || a.name.localeCompare(b.name);
  });

  return (
    <main className="min-h-dvh bg-[var(--color-desk)] px-4 py-8 sm:px-12 sm:py-[72px]">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="mx-auto mb-8 flex w-full max-w-[1180px] items-end justify-between gap-6">
        <div>
          <p className="mb-2 text-[13px] font-semibold text-[var(--color-accent-2)]">{organization.name}</p>
          <h1 className="text-[40px] leading-none tracking-[-0.04em] sm:text-[48px]">Departments</h1>
          <p className="text-[var(--color-muted)]">Create and manage organization departments.</p>
        </div>
      </header>

      <section className="mx-auto mb-6 w-full max-w-[1180px] rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Add department</h2>
        <form action={createDepartment} className="grid max-w-[760px] gap-3 md:grid-cols-2">
          <label className="grid gap-2 text-[13px] text-[var(--color-ink-2)]">Department name
            <input className="h-11 w-full rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit]" name="name" required minLength={2} maxLength={80} />
          </label>
          <label className="grid gap-2 text-[13px] text-[var(--color-ink-2)]">Parent department
            <select className="h-11 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3" name="parentDepartmentId" defaultValue="">
              <option value="">No parent (root department)</option>
              {allDepartments.filter((department) => department.status === "ACTIVE").map((department) => <option key={department._id.toString()} value={department._id.toString()}>{department.name}</option>)}
            </select>
          </label>
          <label className="grid gap-2 text-[13px] text-[var(--color-ink-2)] md:col-span-2">Description
            <textarea className="min-h-20 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 py-2" name="description" maxLength={1000} />
          </label>
          <label className="grid gap-2 text-[13px] text-[var(--color-ink-2)]">Department Head
            <select className="h-11 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3" name="departmentHeadMembershipId" defaultValue="">
              <option value="">Unassigned</option>
              {heads.map((head) => <option key={head._id.toString()} value={head._id.toString()}>{headUserById.get(head.userId.toString())?.name ?? "Department Head"}</option>)}
            </select>
          </label>
          <button className="h-11 self-end rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Create department</button>
        </form>
      </section>

      <section className="mx-auto mb-6 w-full max-w-[1180px] rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Organization departments</h2>
        <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
          <label className="grid min-w-60 gap-2 text-[13px]">Search<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="search" defaultValue={params.search ?? ""} /></label>
          <label className="grid gap-2 text-[13px]">Status<select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="status" defaultValue={params.status ?? ""}><option value="">All</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
          <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Apply</button>
        </form>
        <details className="mb-5 rounded-[8px] border p-4">
          <summary className="cursor-pointer font-semibold">Department hierarchy</summary>
          <div className="mt-3 grid gap-1">
            {hierarchyDepartments.map((department) => (
              <div key={department._id.toString()} className="rounded-[6px] border px-3 py-2 text-[13px]" style={{ marginLeft: Math.min(depthByDepartment.get(department._id.toString()) ?? 0, 6) * 20 }}>
                <strong>{department.name}</strong>{department.status === "INACTIVE" ? " · Inactive" : ""}
              </div>
            ))}
          </div>
        </details>
        {departments.length === 0 ? (
          <div className="grid min-h-[190px] content-center justify-items-center px-3 pb-7 pt-6 text-center text-[var(--color-muted)]">
            <svg className="mb-3 h-[34px] w-[34px] fill-none stroke-[var(--color-muted)] stroke-[1.25]" aria-hidden="true" viewBox="0 0 24 24">
              <path d="M4 20V7l8-4 8 4v13M9 20v-6h6v6M3 20h18" />
            </svg>
            <strong className="text-[15px] text-[var(--color-ink-2)]">No departments yet</strong>
            <p className="mt-1 text-[13px]">Add your first department above to start organizing employees.</p>
          </div>
        ) : (
          <div className="grid">
            {departments.map((department) => (
              <article key={department._id.toString()} className="grid grid-cols-[minmax(240px,1fr)_auto_auto] items-start gap-4 border-t border-[var(--color-rule)] py-4 first:border-t-0 max-sm:grid-cols-1">
                <form action={updateDepartment} className="grid gap-2.5">
                  <input type="hidden" name="departmentId" value={department._id.toString()} />
                  <label className="grid gap-1 text-[12px] text-[var(--color-muted)]">Department name
                    <input className="h-10 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-2.5 font-[inherit]" name="name" defaultValue={department.name} required minLength={2} maxLength={80} />
                  </label>
                  <label className="grid gap-1 text-[12px] text-[var(--color-muted)]">Description<textarea className="min-h-16 rounded-[6px] border border-[var(--color-muted)] px-2.5 py-2" name="description" defaultValue={department.description ?? ""} /></label>
                  <label className="grid gap-1 text-[12px] text-[var(--color-muted)]">Parent department
                    <select className="h-10 rounded-[6px] border border-[var(--color-muted)] px-2.5" name="parentDepartmentId" defaultValue={department.parentDepartmentId?.toString() ?? ""}>
                      <option value="">No parent (root department)</option>
                      {allDepartments.filter((candidate) => candidate._id.toString() !== department._id.toString() && candidate.status === "ACTIVE").map((candidate) => <option key={candidate._id.toString()} value={candidate._id.toString()}>{candidate.name}</option>)}
                    </select>
                  </label>
                  <button className="h-10 justify-self-start rounded-[8px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] px-3 text-[var(--color-ink)]" type="submit">Save</button>
                </form>
                <div className="grid gap-2">
                  <span className="rounded-full border border-[var(--color-rule-2)] px-2 py-1 text-center text-[12px]">{department.status}</span>
                  <small className="text-[var(--color-muted)]">{employeeCountByDepartment.get(department._id.toString()) ?? 0} employees</small>
                  <small className="text-[var(--color-muted)]">Parent: {department.parentDepartmentId ? departmentById.get(department.parentDepartmentId.toString())?.name ?? "—" : "Root"}</small>
                  <form action={assignDepartmentHead} className="grid gap-2">
                    <input type="hidden" name="departmentId" value={department._id.toString()} />
                    <label className="grid gap-1 text-[12px] text-[var(--color-muted)]">Department Head
                      <select className="h-9 rounded-[6px] border px-2" name="departmentHeadMembershipId" defaultValue={department.departmentHeadMembershipId?.toString() ?? ""}>
                        <option value="">Unassigned</option>
                        {heads.map((head) => <option key={head._id.toString()} value={head._id.toString()}>{headUserById.get(head.userId.toString())?.name ?? "Department Head"}</option>)}
                      </select>
                    </label>
                    <button className="h-9 rounded-[8px] border px-3">Assign head</button>
                  </form>
                </div>
                <div className="grid gap-2">
                  <a className="h-10 rounded-[8px] border px-3 py-2 text-center" href={`/admin/departments/${department._id.toString()}`}>Details</a>
                  <form action={setDepartmentStatus}>
                  <input type="hidden" name="departmentId" value={department._id.toString()} />
                  <input type="hidden" name="status" value={department.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
                  <button className="h-10 rounded-[8px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] px-3 text-[var(--color-ink)]" type="submit">{department.status === "ACTIVE" ? "Deactivate" : "Activate"}</button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        )}
        <nav className="mt-5 flex items-center justify-between border-t pt-4">
          <small>{total} departments · page {page} of {totalPages}</small>
          <div className="flex gap-2">
            {page > 1 && <a className="h-9 rounded-[8px] border px-3 py-2" href={`?${new URLSearchParams({ ...params, page: String(page - 1) }).toString()}`}>Previous</a>}
            {page < totalPages && <a className="h-9 rounded-[8px] border px-3 py-2" href={`?${new URLSearchParams({ ...params, page: String(page + 1) }).toString()}`}>Next</a>}
          </div>
        </nav>
      </section>
    </main>
  );
}
