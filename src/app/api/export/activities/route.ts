import { NextRequest, NextResponse } from "next/server";
import {
  attachmentResponse,
  requireCompanyAuth,
  toCsv,
} from "@/lib/export/auth";
import { readExportRows } from "@/lib/export/rows";
import { brandedCsvPreamble } from "@/lib/reports/branded-pdf";
import { activityToCalculation } from "@/lib/calculations/engine";
import { mapActivity } from "@/services/carbon/mappers";
import type { EmissionActivity } from "@/types/carbon";

export async function GET(request: NextRequest) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;

  const { supabase, companyId } = auth.ctx;
  const format = request.nextUrl.searchParams.get("format") === "json" ? "json" : "csv";
  const period = request.nextUrl.searchParams.get("period");

  try {
  const [data, companyResult] = await Promise.all([
    readExportRows(auth.ctx, "emission_activities", period),
    supabase.from("companies").select("name, industry").eq("id", companyId).single(),
  ]);
  if (companyResult.error || !companyResult.data) throw new Error("Workspace unavailable.");
  const company = companyResult.data;

  const activities = (data ?? []).map((row) => mapActivity(row as Record<string, unknown>)) as EmissionActivity[];
  if (activities.some(a => !["scope1","scope2","scope3"].includes(a.scope) || !Number.isFinite(activityToCalculation(a).emissionsTCO2e))) throw new Error("Invalid inventory records.");
  const generatedAt = new Date().toISOString();
  const periodLabel = period ?? "all";

  if (format === "json") {
    const payload = {
      meta: {
        platform: "Qlimwelt Climate Intelligence",
        company: company?.name ?? "",
        industry: company?.industry ?? "",
        period: periodLabel,
        generatedAt,
      },
      activities: activities.map((a) => ({
        ...a,
        tCO2e: activityToCalculation(a).emissionsTCO2e,
      })),
    };
    return attachmentResponse(JSON.stringify(payload, null, 2), "activities.json", "json");
  }

  const rows: (string | number)[][] = [
    ...brandedCsvPreamble({
      reportTitle: "Activity Emissions Ledger",
      companyName: company?.name ?? "",
      industry: company?.industry ?? "",
      periodLabel,
      generatedAt,
    }),
    ["id", "period", "scope", "category", "source", "activity_value", "unit", "factor", "tco2e", "facility_id"],
    ...activities.map((a) => {
      const t = activityToCalculation(a).emissionsTCO2e;
      return [
        a.id,
        a.period,
        a.scope,
        a.category,
        a.source,
        a.activityValue,
        a.activityUnit,
        a.emissionFactorValue,
        Number(t.toFixed(6)),
        a.facilityId,
      ];
    }),
  ];

  return attachmentResponse(toCsv(rows), "activities.csv", "csv");
  } catch {
    return NextResponse.json({ error: "Export not generated. Workspace data is unavailable or exceeds the 5,000-row limit." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
