import type { ReactNode } from "react";
import { AppSidebar, type SidebarLink } from "./AppSidebar";

export function AppShell({
  children,
  role,
  organizationName,
  userName,
  links,
}: {
  children: ReactNode;
  role: string;
  organizationName: string;
  userName: string;
  links: SidebarLink[];
}) {
  return (
    <div className="app-shell">
      <AppSidebar role={role} organizationName={organizationName} userName={userName} links={links} />
      <div className="app-main">{children}</div>
    </div>
  );
}
