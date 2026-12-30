import { requireAssetManagerOrganization } from "@/auth/permissions";
import { ToastFeedback } from "@/components/ToastFeedback";
import { getNotifications } from "@/services/notification.service";
import { markNotificationRead } from "../actions";

export const instant = false;

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; error?: string }>;
}) {
  const { user, organization } = await requireAssetManagerOrganization();
  const feedback = await searchParams;
  const notifications = await getNotifications({
    organizationId: organization._id.toString(),
    recipientId: user.id,
  });
  return (
    <main className="workspace-page">
      <ToastFeedback success={feedback.success} error={feedback.error} />
      <header className="workspace-heading"><p>{organization.name}</p><h1>Notifications</h1><span>Operational events for allocations, transfers, returns, maintenance and audits.</span></header>
      <section className="grid gap-3">{notifications.length === 0 ? <p className="rounded border p-8 text-center text-[var(--color-muted)]">No notifications.</p> : notifications.map((notification) => <article key={notification._id.toString()} className={`rounded-[8px] border p-5 ${notification.isRead ? "bg-[var(--color-cotton)]" : "border-[var(--color-coral)] bg-[var(--color-cotton)]"}`}><div className="flex items-start justify-between gap-4"><div><h2 className="text-lg">{notification.title}</h2><p className="mt-2 text-[13px]">{notification.message}</p><time className="mt-2 block text-[12px] text-[var(--color-muted)]">{notification.createdAt.toLocaleString()}</time></div>{!notification.isRead && <form action={markNotificationRead}><input type="hidden" name="notificationId" value={notification._id.toString()} /><button className="h-9 rounded border px-3 text-[12px]">Mark read</button></form>}</div></article>)}</section>
    </main>
  );
}
