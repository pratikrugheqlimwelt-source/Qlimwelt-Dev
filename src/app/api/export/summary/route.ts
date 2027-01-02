import { NextRequest, NextResponse } from "next/server";
import {
  attachmentResponse,
  requireCompanyAuth,
  toCsv,
} from "@/lib/export/auth";
import { readExportRows } from "@/lib/export/rows";
import { brandedCsvPreamble } from "@/lib/reports/branded-pdf";
import { activityToCalculation, sumByScope, sumEmissionsTCO2e, parseReportScope2Basis, selectReportScope2Basis } from "@/lib/calculations/engine";
import { mapActivity, mapTarget } from "@/services/carbon/mappers";
import type { EmissionActivity } from "@/types/carbon";

export async function GET(request: NextRequest) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;

  const { supabase, companyId } = auth.ctx;
  const format = request.nextUrl.searchParams.get("format") === "json" ? "json" : "csv";
  const period = request.nextUrl.searchParams.get("period");
  const scope2Basis = parseReportScope2Basis(request.nextUrl.searchParams.get("scope2Basis"));
  if (!scope2Basis) return NextResponse.json({ error: "Unsupported Scope 2 reporting basis." }, { status: 400 });

  try {
  const [actData, companyResult, targetResult] = await Promise.all([
    readExportRows(auth.ctx, "emission_activities", period),
    supabase.from("companies").select("name, industry").eq("id", companyId).single(),
    supabase.from("climate_targets").select("*").eq("company_id", companyId).limit(1).maybeSingle(),
  ]);
  if (companyResult.error || !companyResult.data || targetResult.error) throw new Error("Workspace unavailable.");
  const company = companyResult.data, targetRow = targetResult.data;

  const activities = (actData ?? []).map((row) => mapActivity(row as Record<string, unknown>)) as EmissionActivity[];
  if (activities.some(a => !["scope1","scope2","scope3"].includes(a.scope) || !Number.isFinite(activityToCalculation(a).emissionsTCO2e))) throw new Error("Invalid inventory records.");
  const { selected, excludedScope2ActivityCount } = selectReportScope2Basis(activities, scope2Basis);
  const total = sumEmissionsTCO2e(selected);
  const scopes = sumByScope(selected);
  const target = targetRow ? mapTarget(targetRow as Record<string, unknown>) : null;

  const summary = {
    companyId,
    companyName: company?.name ?? "",
    industry: company?.industry ?? "",
    period: period ?? "all",
    generatedAt: new Date().toISOString(),
    scope2Basis,
    sourceActivityCount: activities.length,
    excludedScope2ActivityCount,
    activityCount: selected.length,
    totalTCO2e: total,
    scope1: scopes.scope1,
    scope2: scopes.scope2,
    scope3: scopes.scope3,
    target: target
      ? {
          name: target.name,
          baselineYear: target.baselineYear,
          targetYear: target.targetYear,
          baselineEmissionsTCO2e: target.baselineEmissionsTCO2e,
          targetReductionPct: target.targetReductionPct,
        }
      : null,
  };

  if (format === "json") {
    return attachmentResponse(JSON.stringify(summary, null, 2), "ghg-summary.json", "json");
  }

  const rows = [
    ...brandedCsvPreamble({
      reportTitle: "Corporate GHG Inventory Summary",
      companyName: summary.companyName,
      industry: summary.industry,
      periodLabel: summary.period,
      generatedAt: summary.generatedAt,
    }),
    ["metric", "value"],
    ["company", summary.companyName],
    ["industry", summary.industry],
    ["period", summary.period],
    ["generated_at", summary.generatedAt],
    ["scope2_basis", scope2Basis],
    ["source_activity_count", summary.sourceActivityCount],
    ["excluded_scope2_activity_count", excludedScope2ActivityCount],
    ["activity_count", summary.activityCount],
    ["total_tco2e", Number(total.toFixed(6))],
    ["scope1_tco2e", Number(scopes.scope1.toFixed(6))],
    ["scope2_tco2e", Number(scopes.scope2.toFixed(6))],
    ["scope3_tco2e", Number(scopes.scope3.toFixed(6))],
    ["target_name", target?.name ?? ""],
    ["target_reduction_pct", target?.targetReductionPct ?? ""],
  ];

  return attachmentResponse(toCsv(rows), "ghg-summary.csv", "csv");
  } catch {
    return NextResponse.json({ error: "Export not generated. Workspace data is unavailable or exceeds the 5,000-row limit." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
