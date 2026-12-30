"use server";

import { cookies } from "next/headers";
import { signOut } from "@/auth/auth";

export async function logout() {
  (await cookies()).delete("assetflow_active_org");
  await signOut({ redirectTo: "/login" });
}
