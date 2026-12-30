"use client";

import { logout } from "@/app/actions/auth";

export function LogoutButton() {
  return (
    <form action={logout} className="logout-form">
      <button type="submit">Log out</button>
    </form>
  );
}
