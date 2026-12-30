"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions/auth";

export type SidebarLink = { label: string; href: string };

export function AppSidebar({
  role,
  organizationName,
  userName,
  links,
}: {
  role: string;
  organizationName: string;
  userName: string;
  links: SidebarLink[];
}) {
  const pathname = usePathname();
  const initial = userName.trim().charAt(0).toUpperCase() || "U";
  return (
    <aside className="app-sidebar">
      <Link className="app-sidebar-brand" href={links[0]?.href ?? "/"}>
        <span>AF</span>
        <strong>AssetFlow</strong>
      </Link>
      <div className="app-sidebar-org">
        <small>Organization</small>
        <strong>{organizationName}</strong>
      </div>
      <nav aria-label={`${role} navigation`}>
        {links.map((link) => {
          const active = pathname === link.href || (link.href !== "/admin" && link.href !== "/" && pathname.startsWith(`${link.href}/`));
          return (
            <Link className={active ? "active" : ""} href={link.href} key={link.href}>
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="app-sidebar-user">
        <span className="app-sidebar-avatar" aria-hidden="true">{initial}</span>
        <div>
          <strong>{userName}</strong>
          <small>{role}</small>
        </div>
      </div>
      <form action={logout} className="app-sidebar-logout">
        <button type="submit">Log out</button>
      </form>
    </aside>
  );
}
