import { NextResponse } from "next/server";
import { auth } from "@/auth/auth";
import { createOrganizationForAdmin } from "@/services/organization.service";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
    if (name.length < 2 || name.length > 100) {
      return NextResponse.json({ error: "Organization name must be between 2 and 100 characters" }, { status: 400 });
    }
    const organizationId = await createOrganizationForAdmin({ name, slug, userId: session.user.id });
    return NextResponse.json({ ok: true, organizationId }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to create organization";
    const status = /already|taken|exists/i.test(message) ? 409 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
