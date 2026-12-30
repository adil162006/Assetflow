import nodemailer from "nodemailer";
import { ENV } from "@/lib/env";

export function requireSmtpConfig() {
  if (!ENV.SMTP_HOST || !ENV.SMTP_PORT || !ENV.SMTP_USER || !ENV.SMTP_PASSWORD || !ENV.SMTP_FROM) {
    throw new Error("SMTP configuration is incomplete");
  }
  if (!ENV.NEXT_PUBLIC_APP_URL) {
    throw new Error("NEXT_PUBLIC_APP_URL is required");
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function sendInvitationEmail(input: {
  to: string;
  recipientName: string;
  organizationName: string;
  inviterName: string;
  token: string;
  expiresAt: Date;
}) {
  requireSmtpConfig();
  const host = ENV.SMTP_HOST!;
  const port = ENV.SMTP_PORT!;
  const user = ENV.SMTP_USER!;
  const password = ENV.SMTP_PASSWORD!;
  const from = ENV.SMTP_FROM!;
  const appUrl = ENV.NEXT_PUBLIC_APP_URL!;
  const safeRecipientName = escapeHtml(input.recipientName);
  const safeOrganizationName = escapeHtml(input.organizationName);
  const safeInviterName = escapeHtml(input.inviterName);
  const safeRecipientEmail = escapeHtml(input.to);
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass: password },
  });
  const acceptanceUrl = `${appUrl.replace(/\/$/, "")}/invite/${encodeURIComponent(input.token)}`;
  const expires = input.expiresAt.toLocaleString();
  const text = [
    `Hello ${input.recipientName},`,
    "",
    `${input.inviterName} invited you to join ${input.organizationName} on AssetFlow.`,
    `Accept invitation: ${acceptanceUrl}`,
    `This invitation expires ${expires}.`,
    "If you did not expect this invitation, you can ignore this email.",
  ].join("\n");
  const html = `
    <div style="font-family:Arial,sans-serif;color:#2b211d;background:#f7f3ec;padding:32px">
      <div style="max-width:560px;margin:auto;background:#fffdf8;border:1px solid #ddd4c9;padding:32px">
        <div style="font-weight:700;font-size:20px">AssetFlow</div>
        <h1 style="font-size:28px;margin-top:32px">Join ${safeOrganizationName}</h1>
        <p>Hello ${safeRecipientName},</p>
        <p>${safeInviterName} invited you to join <strong>${safeOrganizationName}</strong> on AssetFlow.</p>
        <p><a href="${acceptanceUrl}" style="display:inline-block;background:#251e1a;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px">Accept invitation</a></p>
        <p style="color:#6f625b;font-size:13px">This invitation expires ${escapeHtml(expires)} and is intended for ${safeRecipientEmail}.</p>
      </div>
    </div>`;

  await transporter.sendMail({
    from,
    to: input.to,
    subject: `Invitation to join ${input.organizationName} on AssetFlow`,
    text,
    html,
  });
}
