import { NextResponse } from "next/server";
import { requireCompanyAuth } from "@/lib/export/auth";
import { loadComplianceWorkspace } from "@/lib/compliance/workspace";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;
  try {
    const locale = new URL(request.url).searchParams.get("locale") === "de" ? "de" : "en";
    const { dashboard } = await loadComplianceWorkspace(auth.ctx, locale);
    return NextResponse.json(dashboard, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Workspace compliance data could not be read." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
