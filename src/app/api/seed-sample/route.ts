import { NextResponse } from "next/server";
import { requireCompanyAuth } from "@/lib/export/auth";
import { hasServiceRole } from "@/lib/supabase/admin";
import { seedCompanyDemoAdmin } from "@/services/carbon/seed-admin";

/** Administrative sample operation. Never accept caller-supplied tenant or unauthenticated email. */
export async function POST(request: Request) {
  try {
    const auth = await requireCompanyAuth();
    if (!auth.ok) return auth.response;
    const { role, companyId, email } = auth.ctx;
    if (role !== "admin") return NextResponse.json({ error: "Only workspace admins may seed inventory." }, { status: 403 });
    let body: {email?: unknown} = {};
    try { body = (await request.json()) as typeof body; } catch { /* no body */ }
    if (body?.email !== undefined && (typeof body.email !== "string" || body.email.toLowerCase().trim() !== email.toLowerCase())) {
      return NextResponse.json({error:"Sample data can only be loaded for your own workspace."},{status:403});
    }
    if (!hasServiceRole()) return NextResponse.json({ error: "Administrative sample seeding is not configured. Use the explicit in-app sample workflow if appropriate." }, {status:503});
    const result = await seedCompanyDemoAdmin(companyId);
    return NextResponse.json({ ok:true, ...result, message:"Sample inventory loaded" });
  } catch {
    return NextResponse.json({error:"Could not confirm sample inventory write. Check workspace records before retrying."},{status:503});
  }
}
