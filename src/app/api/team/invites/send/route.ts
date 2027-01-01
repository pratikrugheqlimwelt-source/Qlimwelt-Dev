import { NextResponse } from "next/server";
import { Resend } from "resend";
import { isIsolatedPreview } from "@/lib/preview-database";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const roles = new Set(["admin", "manager", "member", "viewer"]);
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
} as Record<string, string>)[character] ?? character);

export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const role = input.role === undefined ? "member" : typeof input.role === "string" ? input.role.trim() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Valid email is required." }, { status: 400 });
  }
  if (!roles.has(role)) {
    return NextResponse.json({ error: "Invalid invitation role." }, { status: 400 });
  }

  const { data: membership, error: memberError } = await supabase
    .from("company_members").select("company_id, role").eq("user_id", user.id).maybeSingle();
  if (memberError || !membership?.company_id) {
    return NextResponse.json({ error: "No company membership." }, { status: 403 });
  }
  if (membership.role !== "admin") {
    return NextResponse.json({ error: "Only admins can send invites." }, { status: 403 });
  }
  const companyId = membership.company_id as string;
  const { data: existing, error: lookupError } = await supabase
    .from("team_invites").select("id, role").eq("company_id", companyId)
    .eq("email", email).eq("status", "pending").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (lookupError) {
    return NextResponse.json({ error: "Could not check existing invitations. Please retry." }, { status: 503 });
  }
  if (existing && existing.role !== role) {
    return NextResponse.json({ error: "A pending invitation exists with a different role. Revoke it before changing the role." }, { status: 409 });
  }
  if (!existing) {
    const { error: insertError } = await supabase.from("team_invites").insert({
      company_id: companyId, email, role, invited_by: user.id, status: "pending",
    });
    if (insertError) {
      return NextResponse.json({ error: "Invitation could not be saved. Please retry." }, { status: 503 });
    }
    // A notification is helpful but is not part of the committed invitation.
    try {
      const { error: notificationError } = await supabase.from("notifications").insert({
        company_id: companyId, title: "Team invite recorded",
        message: `Invite recorded for ${email}. Share the app login link so they can join.`,
        href: "/dashboard/team", read: false,
      });
      if (notificationError) console.warn("Invitation notification was not recorded.");
    } catch {
      console.warn("Invitation notification was not recorded.");
    }
  }

  // Saving the invitation is the primary operation. Delivery is optional and accurately reported.
  if (isIsolatedPreview()) return NextResponse.json({ ok: true, emailed: false });
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return NextResponse.json({ ok: true, emailed: false });

  try {
    const { data: company, error: companyError } = await supabase
      .from("companies").select("name").eq("id", companyId).maybeSingle();
    if (companyError || !company?.name) return NextResponse.json({ ok: true, emailed: false });
    const companyName = String(company.name).replace(/[\r\n]+/g, " ").trim().slice(0, 160);
    // Preview links must never inherit a production URL from shared configuration.
    const requestOrigin = new URL(request.url).origin;
    const configuredUrl = process.env.VERCEL_ENV === "preview"
      ? requestOrigin
      : process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || requestOrigin;
    const login = new URL("/login", configuredUrl);
    if (login.protocol !== "https:" && !(login.protocol === "http:" && login.hostname === "localhost")) {
      return NextResponse.json({ ok: true, emailed: false });
    }
    const loginUrl = login.toString();
    const resend = new Resend(apiKey);
    const from = process.env.RESEND_FROM ?? "Qlimwelt <onboarding@resend.dev>";
    const { error: sendError } = await resend.emails.send({
      from, to: [email], subject: `You're invited to ${companyName} on Qlimwelt`,
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:560px">
          <h2 style="color:#1a2e0f;margin:0 0 16px">Join ${escapeHtml(companyName)} on Qlimwelt</h2>
          <p style="color:#111827;line-height:1.5">You've been invited as <strong>${escapeHtml(role)}</strong>. Sign in with this email to accept:</p>
          <p style="margin:24px 0"><a href="${escapeHtml(loginUrl)}" style="display:inline-block;background:#5cb832;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">Sign in to Qlimwelt</a></p>
          <p style="font-size:12px;color:#6b7280">${escapeHtml(loginUrl)}</p>
        </div>`,
      text: [`You've been invited to join ${companyName} on Qlimwelt as ${role}.`, "", `Sign in with this email: ${loginUrl}`].join("\n"),
    });
    if (sendError) return NextResponse.json({ ok: true, emailed: false });
    return NextResponse.json({ ok: true, emailed: true });
  } catch {
    // The row was saved; do not turn an email-provider outage into a database failure.
    return NextResponse.json({ ok: true, emailed: false });
  }
}
