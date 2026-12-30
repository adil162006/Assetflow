import { requireAdminOrganization } from "@/auth/permissions";
import { Membership } from "@/models/Membership";
import { User } from "@/models/User";
import { Department } from "@/models/Department";
import { Invitation } from "@/models/Invitation";
import {
  inviteEmployee,
  resendInvitation,
  revokeInvitation,
  updateMembershipDepartment,
  updateMembershipRole,
  setMembershipStatus,
} from "./actions";
import { ConfirmActionForm, RoleActionForm } from "@/components/admin/EmployeeActions";
import { ToastFeedback } from "@/components/ToastFeedback";
import mongoose from "mongoose";

export const instant = false;

export default async function EmployeeDirectoryPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; department?: string; role?: string; status?: string; page?: string; success?: string; error?: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const params = await searchParams;
  const validRoles = ["ADMIN", "ASSET_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE"] as const;
  const validStatuses = ["ACTIVE", "INACTIVE"] as const;
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (params.status && validStatuses.includes(params.status as (typeof validStatuses)[number])) {
    filter.status = params.status;
  }
  if (params.role && validRoles.includes(params.role as (typeof validRoles)[number])) {
    filter.role = params.role;
  }
  const departments = await Department.find({ organizationId: organization._id, status: "ACTIVE" }).sort({ name: 1 }).lean();
  const departmentsById = new Map(departments.map((department) => [department._id.toString(), department]));
  const invitations = await Invitation.find({ organizationId: organization._id }).sort({ createdAt: -1 }).lean();

  const search = (params.search ?? "").trim().toLowerCase();
  const departmentFilter = params.department ?? "";
  const pageSize = 20;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  if (departmentFilter && mongoose.isValidObjectId(departmentFilter)) {
    filter.departmentId = new mongoose.Types.ObjectId(departmentFilter);
  } else if (departmentFilter) {
    filter.departmentId = new mongoose.Types.ObjectId("000000000000000000000000");
  }
  if (search) {
    const searchUsers = await User.find({
      $or: [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ],
    }).select("_id").lean();
    filter.userId = { $in: searchUsers.map((user) => user._id) };
  }
  const [memberships, total] = await Promise.all([
    Membership.find(filter).sort({ joinedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Membership.countDocuments(filter),
  ]);
  const users = await User.find({ _id: { $in: memberships.map((membership) => membership.userId) } }).lean();
  const usersById = new Map(users.map((user) => [user._id.toString(), user]));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const rows = memberships;

  return (
    <main className="min-h-dvh w-full bg-[var(--color-desk)] px-4 py-8 sm:px-6 sm:py-[72px]">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="mb-8 flex w-full items-end justify-between gap-6 max-sm:flex-col max-sm:items-start">
        <div>
          <p className="mb-2 text-[13px] font-semibold text-[var(--color-accent-2)]">{organization.name}</p>
          <h1 className="text-[40px] leading-none tracking-[-0.04em] sm:text-[48px]">Employee Directory</h1>
          <p className="text-[var(--color-muted)]">Manage people, departments and organization roles.</p>
        </div>
        <a className="inline-flex h-11 items-center justify-center rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" href="#invite-employee">Invite employee</a>
      </header>

      <section id="invite-employee" className="mb-6 w-full rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Invite employee</h2>
        <form action={inviteEmployee} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(150px,1.1fr)_minmax(180px,1.35fr)_minmax(150px,1fr)_auto]">
          <label className="grid gap-[7px] text-[13px] font-medium text-[var(--color-ink-2)]">Full name
            <input className="h-11 w-full min-w-0 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit] text-[var(--color-ink)]" name="name" required minLength={2} maxLength={80} />
          </label>
          <label className="grid gap-[7px] text-[13px] font-medium text-[var(--color-ink-2)]">Email address
            <input className="h-11 w-full min-w-0 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit] text-[var(--color-ink)]" name="email" type="email" required />
          </label>
          <label className="grid gap-[7px] text-[13px] font-medium text-[var(--color-ink-2)]">Department (optional)
            <select className="h-11 w-full min-w-0 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit] text-[var(--color-ink)]" name="departmentId" defaultValue="">
              <option value="">No department</option>
              {departments.map((department) => <option key={department._id.toString()} value={department._id.toString()}>{department.name}</option>)}
            </select>
          </label>
          <button className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] max-sm:w-full" type="submit">Send invitation</button>
        </form>
      </section>

      <section className="mb-6 w-full rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <form className="mb-5 grid grid-cols-1 items-end gap-3 md:grid-cols-2 lg:grid-cols-[minmax(220px,2fr)_repeat(3,minmax(120px,1fr))_auto]" method="get">
          <label className="grid min-w-0 gap-[7px] text-[13px] font-medium text-[var(--color-ink-2)]">Search
            <input className="h-11 w-full min-w-0 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit] text-[var(--color-ink)]" name="search" defaultValue={params.search ?? ""} placeholder="Name or email" />
          </label>
          <label className="grid min-w-0 gap-[7px] text-[13px] font-medium text-[var(--color-ink-2)]">Department
            <select className="h-11 w-full min-w-0 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit] text-[var(--color-ink)]" name="department" defaultValue={departmentFilter}>
              <option value="">All departments</option>
              {departments.map((department) => <option key={department._id.toString()} value={department._id.toString()}>{department.name}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-[7px] text-[13px] font-medium text-[var(--color-ink-2)]">Role
            <select className="h-11 w-full min-w-0 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit] text-[var(--color-ink)]" name="role" defaultValue={params.role ?? ""}>
              <option value="">All roles</option>
              {["ADMIN", "ASSET_MANAGER", "DEPARTMENT_HEAD", "EMPLOYEE"].map((role) => <option key={role} value={role}>{role.replace("_", " ")}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-[7px] text-[13px] font-medium text-[var(--color-ink-2)]">Status
            <select className="h-11 w-full min-w-0 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-3 font-[inherit] text-[var(--color-ink)]" name="status" defaultValue={params.status ?? ""}>
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
          <button className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)] max-sm:w-full" type="submit">Apply</button>
        </form>

        <div className="w-full">
          <table className="w-full table-fixed border-collapse text-[14px] max-sm:block">
            <thead className="max-sm:hidden"><tr className="bg-[var(--color-paper-2)] text-left text-[var(--color-muted)]"><th className="w-[12%] border-b border-[var(--color-rule-2)] px-3.5 py-3 font-semibold">Name</th><th className="w-[14%] border-b border-[var(--color-rule-2)] px-3.5 py-3 font-semibold">Department</th><th className="w-[10%] border-b border-[var(--color-rule-2)] px-3.5 py-3 font-semibold">Role</th><th className="w-[6%] border-b border-[var(--color-rule-2)] px-3.5 py-3 font-semibold">Status</th><th className="w-[10%] border-b border-[var(--color-rule-2)] px-3.5 py-3 font-semibold">Membership</th><th className="w-[48%] border-b border-[var(--color-rule-2)] px-3.5 py-3 font-semibold">Actions</th></tr></thead>
            <tbody className="max-sm:block">
              {rows.map((membership) => {
                const user = usersById.get(membership.userId.toString())!;
                const department = membership.departmentId ? departmentsById.get(membership.departmentId.toString()) : null;
                return (
                  <tr key={membership._id.toString()} className="border-b border-[var(--color-rule)] max-sm:grid max-sm:grid-cols-1 max-sm:border max-sm:border-[var(--color-rule)] max-sm:p-3">
                    <td className="px-3.5 py-4 align-middle max-sm:block max-sm:w-full max-sm:px-0"><div className="grid"><strong>{user.name}</strong><span className="text-[12px] text-[var(--color-muted)]">{user.email}</span></div></td>
                    <td className="px-3.5 py-4 align-middle max-sm:block max-sm:w-full max-sm:px-0">{department?.name ?? "No department"}</td>
                    <td className="px-3.5 py-4 align-middle max-sm:block max-sm:w-full max-sm:px-0"><span className="inline-flex rounded-full border border-[var(--color-rule-2)] px-2 py-1 text-[12px]">{membership.role.replace("_", " ")}</span></td>
                    <td className="px-3.5 py-4 align-middle max-sm:block max-sm:w-full max-sm:px-0">{membership.status}</td>
                    <td className="px-3.5 py-4 align-middle max-sm:block max-sm:w-full max-sm:px-0">
                      <div className="grid gap-1">
                        <small>Joined {membership.joinedAt ? new Date(membership.joinedAt).toLocaleDateString() : "—"}</small>
                        <details>
                          <summary className="cursor-pointer font-semibold">Details</summary>
                          <div className="mt-2 grid min-w-52 gap-1 text-[12px]">
                            <span><strong>Email:</strong> {user.email}</span>
                            <span><strong>Role:</strong> {membership.role}</span>
                            <span><strong>Department:</strong> {department?.name ?? "No department"}</span>
                            <span><strong>Status:</strong> {membership.status}</span>
                            <span><strong>Joined:</strong> {membership.joinedAt ? new Date(membership.joinedAt).toLocaleDateString() : "—"}</span>
                          </div>
                        </details>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-4 align-middle max-sm:block max-sm:w-full max-sm:px-0">
                      <div className="grid grid-cols-1 items-center gap-2.5 xl:grid-cols-[300px_230px]">
                        <RoleActionForm
                          action={updateMembershipRole}
                          membershipId={membership._id.toString()}
                          currentRole={membership.role}
                          currentDepartmentId={membership.departmentId?.toString()}
                          departments={departments.map((department) => ({ id: department._id.toString(), name: department.name }))}
                        />
                        <form action={updateMembershipDepartment} className="flex min-w-0 items-center gap-1.5">
                          <input type="hidden" name="membershipId" value={membership._id.toString()} />
                          <select className="h-10 min-w-0 flex-1 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-2" name="departmentId" defaultValue={membership.departmentId?.toString() ?? ""}>
                            <option value="">No department</option>
                            {departments.map((department) => <option key={department._id.toString()} value={department._id.toString()}>{department.name}</option>)}
                          </select>
                          <button className="h-10 shrink-0 whitespace-nowrap rounded-[8px] bg-[var(--color-board)] px-2 text-[12px] font-semibold text-[var(--color-board-type)]" type="submit">Save department</button>
                        </form>
                        <form action={setMembershipStatus}>
                          <input type="hidden" name="membershipId" value={membership._id.toString()} />
                          <input type="hidden" name="status" value={membership.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
                          <button
                            className="h-10 rounded-[8px] border border-[var(--color-rule)] px-3 text-[12px] font-semibold"
                            type="submit"
                          >
                            {membership.status === "ACTIVE" ? "Deactivate" : "Activate"}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={6} className="px-3 py-7 text-center text-[var(--color-muted)]">No employees match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <nav className="mt-5 flex items-center justify-between border-t pt-4">
          <small>{total} employees · page {page} of {totalPages}</small>
          <div className="flex gap-2">
            {page > 1 && <a className="h-9 rounded-[8px] border px-3 py-2" href={`?${new URLSearchParams({ ...params, page: String(page - 1) }).toString()}`}>Previous</a>}
            {page < totalPages && <a className="h-9 rounded-[8px] border px-3 py-2" href={`?${new URLSearchParams({ ...params, page: String(page + 1) }).toString()}`}>Next</a>}
          </div>
        </nav>
      </section>

      <section className="mb-6 w-full rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <h2 className="mb-5 text-2xl">Pending invitations</h2>
        {invitations.filter((invitation) => invitation.status === "PENDING").length === 0 ? (
          <p className="px-3 py-7 text-center text-[var(--color-muted)]">No pending invitations.</p>
        ) : (
          <div className="grid">
            {invitations.filter((invitation) => invitation.status === "PENDING").map((invitation) => (
              <article key={invitation._id.toString()} className="grid grid-cols-[1fr_auto_auto] items-center gap-[18px] border-t border-[var(--color-rule)] py-4 first:border-t-0 max-sm:grid-cols-1">
                <div className="grid"><strong>{invitation.name}</strong><span className="text-[13px] text-[var(--color-muted)]">{invitation.email}</span></div>
                <small className="text-[var(--color-muted)]">Expires {invitation.expiresAt.toLocaleString()}</small>
                <div className="flex items-center gap-2">
                  <ConfirmActionForm action={resendInvitation} invitationId={invitation._id.toString()} label="Resend" confirmation="Resend this invitation?" />
                  <ConfirmActionForm action={revokeInvitation} invitationId={invitation._id.toString()} label="Revoke" confirmation="Revoke this invitation?" danger />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
