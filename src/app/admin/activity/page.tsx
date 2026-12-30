import { requireAdminOrganization } from "@/auth/permissions";
import { ActivityLog } from "@/models/ActivityLog";
import { User } from "@/models/User";
import { Membership } from "@/models/Membership";
import mongoose from "mongoose";

export const instant = false;

export default async function ActivityLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; action?: string; entityType?: string; actorId?: string; from?: string; to?: string; page?: string; pageSize?: string }>;
}) {
  const { organization } = await requireAdminOrganization();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize ?? 20) || 20));
  const filter: Record<string, unknown> = { organizationId: organization._id };
  if (params.search?.trim()) filter.description = { $regex: params.search.trim(), $options: "i" };
  if (params.action) filter.action = params.action;
  if (params.entityType) filter.entityType = params.entityType;
  if (params.actorId && mongoose.isValidObjectId(params.actorId)) {
    filter.actorId = new mongoose.Types.ObjectId(params.actorId);
  }
  if (params.from || params.to) {
    const from = params.from ? new Date(`${params.from}T00:00:00`) : null;
    const to = params.to ? new Date(`${params.to}T23:59:59`) : null;
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime())) || (from && to && from > to)) {
      filter.createdAt = { $lt: new Date(0) };
    } else {
      filter.createdAt = {
        ...(from ? { $gte: from } : {}),
        ...(to ? { $lte: to } : {}),
      };
    }
  }
  const [logs, total, actions, entityTypes] = await Promise.all([
    ActivityLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    ActivityLog.countDocuments(filter),
    ActivityLog.distinct("action", { organizationId: organization._id }),
    ActivityLog.distinct("entityType", { organizationId: organization._id }),
  ]);
  const memberships = await Membership.find({ organizationId: organization._id }).lean();
  const users = await User.find({ _id: { $in: [...new Set([...(logs.map((log) => log.actorId)), ...memberships.map((membership) => membership.userId)])] } }).lean();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  const membershipByUserId = new Map(memberships.map((membership) => [membership.userId.toString(), membership]));

  return (
    <main className="workspace-page">
      <header className="workspace-heading"><p>{organization.name}</p><h1>Activity Logs</h1><span>Immutable organization activity recorded by successful Admin operations.</span></header>
      <section className="rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] p-6 [box-shadow:var(--cast-stock)]">
        <form method="get" className="mb-5 flex flex-wrap items-end gap-3">
          <label className="grid min-w-52 gap-2 text-[13px]">Search<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="search" defaultValue={params.search ?? ""} /></label>
          <label className="grid gap-2 text-[13px]">Action<select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="action" defaultValue={params.action ?? ""}><option value="">All actions</option>{actions.map((action) => <option key={String(action)} value={String(action)}>{String(action)}</option>)}</select></label>
          <label className="grid gap-2 text-[13px]">Entity<select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="entityType" defaultValue={params.entityType ?? ""}><option value="">All entities</option>{entityTypes.map((entityType) => <option key={String(entityType)} value={String(entityType)}>{String(entityType)}</option>)}</select></label>
          <label className="grid min-w-52 gap-2 text-[13px]">Actor
            <select className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" name="actorId" defaultValue={params.actorId ?? ""}>
              <option value="">All actors</option>
              {memberships.map((membership) => {
                const actor = userById.get(membership.userId.toString());
                return actor ? <option key={membership.userId.toString()} value={actor._id.toString()}>{actor.name} · {actor.email}</option> : null;
              })}
            </select>
          </label>
          <label className="grid gap-2 text-[13px]">From<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" type="date" name="from" defaultValue={params.from ?? ""} /></label>
          <label className="grid gap-2 text-[13px]">To<input className="h-11 rounded-[6px] border border-[var(--color-muted)] px-3" type="date" name="to" defaultValue={params.to ?? ""} /></label>
          <button className="h-11 rounded-[8px] bg-[var(--color-board)] px-4 font-semibold text-[var(--color-board-type)]" type="submit">Apply</button>
          <a className="h-11 rounded-[8px] border px-4 py-3 text-center font-semibold" href="/admin/activity">Reset</a>
        </form>
        {logs.length === 0 ? <p className="py-8 text-center text-[var(--color-muted)]">No activity records match these filters.</p> : (
          <div className="grid">
            {logs.map((log) => (
              <article key={log._id.toString()} className="grid grid-cols-[160px_1fr] gap-4 border-t py-4 first:border-t-0 max-sm:grid-cols-1">
                <time className="text-[12px] text-[var(--color-muted)]" dateTime={log.createdAt.toISOString()}>{log.createdAt.toLocaleString()}</time>
                <div>
                  <strong className="block">{log.action}</strong>
                  <p>{log.description}</p>
                  <small className="text-[var(--color-muted)]">
                    {userById.get(log.actorId.toString())?.name ?? "Removed or unavailable member"}
                    {userById.get(log.actorId.toString())?.email ? ` · ${userById.get(log.actorId.toString())?.email}` : ""}
                    {membershipByUserId.get(log.actorId.toString()) ? ` · ${membershipByUserId.get(log.actorId.toString())?.role}` : ""} · {log.entityType}
                  </small>
                </div>
              </article>
            ))}
          </div>
        )}
        <nav className="mt-5 flex items-center justify-between border-t pt-4">
          <small>{total} records · page {page} of {totalPages}</small>
          <div className="flex gap-2">
            {page > 1 && <a className="h-9 rounded-[8px] border px-3 py-2" href={`?${new URLSearchParams({...params, page: String(page - 1)}).toString()}`}>Previous</a>}
            {page < totalPages && <a className="h-9 rounded-[8px] border px-3 py-2" href={`?${new URLSearchParams({...params, page: String(page + 1)}).toString()}`}>Next</a>}
          </div>
        </nav>
      </section>
    </main>
  );
}
