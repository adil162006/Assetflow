"use client";

import { useState } from "react";

type Action = (formData: FormData) => void | Promise<void>;

export function ConfirmActionForm({
  action,
  invitationId,
  label,
  confirmation,
  danger = false,
}: {
  action: Action;
  invitationId: string;
  label: string;
  confirmation: string;
  danger?: boolean;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="invitationId" value={invitationId} />
      <button
        className={danger
          ? "inline-flex h-11 items-center justify-center rounded-[8px] border border-[oklch(58%_0.18_25)] bg-transparent px-4 font-semibold text-[oklch(38%_0.13_25)]"
          : "inline-flex h-11 items-center justify-center rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]"}
        type="submit"
        onClick={(event) => {
          if (!window.confirm(confirmation)) event.preventDefault();
        }}
      >
        {label}
      </button>
    </form>
  );
}

export function RoleActionForm({
  action,
  membershipId,
  currentRole,
  currentDepartmentId,
  departments,
}: {
  action: Action;
  membershipId: string;
  currentRole: string;
  currentDepartmentId?: string;
  departments: Array<{ id: string; name: string }>;
}) {
  const [role, setRole] = useState(currentRole);
  return (
    <form action={action} className="flex min-w-0 items-center gap-1.5">
      <input type="hidden" name="membershipId" value={membershipId} />
      <select className="h-10 min-w-0 flex-1 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-2" name="role" value={role} onChange={(event) => setRole(event.target.value)} aria-label="Employee role">
        {["EMPLOYEE", "DEPARTMENT_HEAD", "ASSET_MANAGER"].map((option) => (
          <option key={option} value={option}>{option.replace("_", " ")}</option>
        ))}
      </select>
      {role === "DEPARTMENT_HEAD" && (
        <select className="h-10 min-w-0 flex-1 rounded-[6px] border border-[var(--color-muted)] bg-[var(--color-cotton)] px-2" name="departmentId" defaultValue={currentDepartmentId ?? ""}>
          <option value="">Select department</option>
          {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
        </select>
      )}
      <button
        className="h-10 shrink-0 whitespace-nowrap rounded-[8px] bg-[var(--color-board)] px-2 text-[12px] font-semibold text-[var(--color-board-type)]"
        type="submit"
        onClick={(event) => {
          if (!window.confirm(`Change this employee's role to ${role.replace("_", " ")}?`)) event.preventDefault();
        }}
      >
        Save role
      </button>
    </form>
  );
}
