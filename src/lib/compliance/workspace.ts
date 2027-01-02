import type { ExportAuthContext } from "@/lib/export/auth";
import { getComplianceDashboardSeed } from "@/data/compliance-data";
import { mergeComplianceWithLive } from "@/lib/compliance/live-readiness";
import { listReviewEvents, enrichEvidence } from "@/lib/compliance/evidence-reviews";
import { listComplianceEvidence } from "@/lib/compliance/evidence-upload";
import { mapActivity } from "@/services/carbon/mappers";
import { activityToCalculation } from "@/lib/calculations/engine";
import en from "@/lib/i18n/dictionaries/en";
import de from "@/lib/i18n/dictionaries/de";
import { getByPath, interpolate, type Locale } from "@/lib/i18n/types";

export async function loadComplianceWorkspace(ctx: ExportAuthContext, locale: Locale = "en") {
  const { supabase, companyId } = ctx;
  const [company, settings, rawEvidence, reviews] = await Promise.all([
    supabase.from("companies").select("name").eq("id", companyId).single(),
    supabase.from("company_settings").select("seeded_at").eq("company_id", companyId).maybeSingle(),
    listComplianceEvidence(ctx),
    listReviewEvents(ctx),
  ]);
  if (company.error || !company.data || settings.error) throw new Error("Workspace metadata unavailable.");
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; offset <= 5000; offset += 500) {
    const { data, error } = await supabase.from("emission_activities").select("*")
      .eq("company_id", companyId).order("id").range(offset, offset + 499);
    if (error || !data) throw new Error("Inventory unavailable.");
    rows.push(...data as Record<string, unknown>[]);
    if (rows.length > 5000) throw new Error("Inventory exceeds the 5,000-record report limit.");
    if (data.length < 500) break;
  }
  const activities = rows.map(mapActivity);
  if (activities.some(a => !["scope1", "scope2", "scope3"].includes(a.scope) || !Number.isFinite(activityToCalculation(a).emissionsTCO2e))) {
    throw new Error("Inventory contains invalid calculation records.");
  }
  const dict = locale === "de" ? de : en;
  const t = (key: string, vars?: Record<string, string | number>) => interpolate(getByPath(dict, key) ?? key, vars);
  const dashboard = mergeComplianceWithLive(getComplianceDashboardSeed(locale), activities, t);
  dashboard.workspace = { companyId, activityCount: activities.length, containsSampleData: Boolean(settings.data?.seeded_at), evidenceReviewAvailable: reviews.available };
  const evidence = enrichEvidence(rawEvidence, reviews);
  dashboard.evidence = evidence;
  dashboard.auditLog = [...reviews.events.slice(0,20).map(r=>({id:r.id,action:t("compliancePage.reviewAction", { decision: t("compliancePage."+r.decision), document: r.documentName }), user:r.reviewer,timestamp:r.createdAt,relativeLabel:r.createdAt.slice(0,10)})), ...evidence.slice(0, 20).map(r => ({
    id: r.id, action: t("compliancePage.workspaceUploaded") + " " + r.name,
    user: r.uploadedBy, timestamp: r.uploadDate, relativeLabel: r.uploadDate,
  }))].sort((a,b)=>b.timestamp.localeCompare(a.timestamp)).slice(0,20);
  return { dashboard, activities, companyName: String(company.data.name) };
}
