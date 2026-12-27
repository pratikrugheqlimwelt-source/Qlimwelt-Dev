import { NextResponse } from "next/server";
import { requireCompanyAuth } from "@/lib/export/auth";
import { previewDatabaseLocked } from "@/lib/preview-database";
export const dynamic = "force-dynamic";
function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Authenticated, tenant-scoped, read-only schema/permission probes. No row data returned. */
export async function GET() {
  if (previewDatabaseLocked()) return reply({ ready: false, error: "Preview database is locked." }, 503);
  try {
    const auth = await requireCompanyAuth();
    if (!auth.ok) return auth.response;
    const { supabase, companyId, role } = auth.ctx;
    const requirements = [
      ["company_settings", "company_id,gwp_values"],
      ["facilities", "id,company_id"],
      ["vehicles", "id,company_id"],
      ["suppliers", "id,company_id"],
      ["emission_activities", "id,company_id,assessment_id,metadata"],
      ["reduction_initiatives", "id,company_id"],
      ["climate_targets", "id,company_id"],
      ["notifications", "id,company_id"],
      ["assessments", "id,company_id"],
      ["decision_actions", "company_id,initiative_id,revision,outcome_reviewed"],
    ] as const;
    const checks = await Promise.all(requirements.map(async ([table, columns]) => {
      try {
        const { error } = await supabase.from(table).select(columns).eq("company_id", companyId).limit(1);
        return { table, available: !error };
      } catch { return { table, available: false }; }
    }));
    const ready = checks.every(check => check.available);
    return reply({ ready, role, checks, access: "authenticated read only" }, ready ? 200 : 503);
  } catch { return reply({ ready: false, error: "Could not verify workspace database." }, 503); }
}
