import Link from "next/link";
import { requireAssetManagerOrganization } from "@/auth/permissions";
import { User } from "@/models/User";
import { getActivityLogs } from "@/services/activity-log.service";
import { ToastFeedback } from "@/components/ToastFeedback";

export const instant = false;

export default async function AssetActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; success?: string; error?: string }>;
}) {
  const { organization } = await requireAssetManagerOrganization();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const result = await getActivityLogs({ organizationId: organization._id.toString(), page, pageSize: 50 });
  const users = await User.find({ _id: { $in: result.items.map((item) => item.actorId) } }).lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));
  return (
    <main className="workspace-page">
      <ToastFeedback success={params.success} error={params.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Asset Activity Log</h1><span>Immutable operational history for asset lifecycle workflows.</span></header>
      <section className="overflow-x-auto rounded-[8px] border border-[var(--color-rule)] bg-[var(--color-cotton)] [box-shadow:var(--cast-stock)]">{result.items.length === 0 ? <p className="p-8 text-center text-[var(--color-muted)]">No activity yet.</p> : <table className="w-full text-left text-[14px]"><thead><tr className="text-[var(--color-muted)]"><th className="border-b p-3">Time</th><th className="border-b p-3">Actor</th><th className="border-b p-3">Action</th><th className="border-b p-3">Description</th></tr></thead><tbody>{result.items.map((event) => <tr key={event._id.toString()} className="border-b"><td className="p-3">{event.createdAt.toLocaleString()}</td><td className="p-3">{userById.get(event.actorId.toString())?.name ?? "User"}</td><td className="p-3 font-semibold">{event.action}</td><td className="p-3">{event.description}</td></tr>)}</tbody></table>}</section>
      <div className="mt-5 flex justify-between text-[13px]"><span>Page {result.page} of {result.totalPages}</span><div className="flex gap-2">{page > 1 && <Link className="rounded border px-3 py-2" href={`/asset-manager/activity?page=${page - 1}`}>Previous</Link>}{page < result.totalPages && <Link className="rounded border px-3 py-2" href={`/asset-manager/activity?page=${page + 1}`}>Next</Link>}</div></div>
    </main>
  );
}
