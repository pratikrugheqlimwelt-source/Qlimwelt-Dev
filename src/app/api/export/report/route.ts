import { NextRequest, NextResponse } from "next/server";
import {
  attachmentResponse,
  requireCompanyAuth,
  toCsv,
} from "@/lib/export/auth";
import { readExportRows } from "@/lib/export/rows";
import { brandedCsvPreamble } from "@/lib/reports/branded-pdf";
import { activityToCalculation, sumByScope, sumEmissionsTCO2e, parseReportScope2Basis, selectReportScope2Basis } from "@/lib/calculations/engine";
import { mapActivity, mapFacility, mapInitiative, mapTarget, mapVehicle } from "@/services/carbon/mappers";
import type { EmissionActivity } from "@/types/carbon";

const REPORT_TYPES = [
  "ghg",
  "scope",
  "facility",
  "fleet",
  "target",
  "reduction",
] as const;

type ReportType = (typeof REPORT_TYPES)[number];

export async function GET(request: NextRequest) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;

  const { supabase, companyId } = auth.ctx;
  const format = request.nextUrl.searchParams.get("format") === "json" ? "json" : "csv";
  const typeParam = (request.nextUrl.searchParams.get("type") ?? "ghg") as ReportType;
  const type: ReportType = REPORT_TYPES.includes(typeParam) ? typeParam : "ghg";
  const period = request.nextUrl.searchParams.get("period");
  const scope2Basis = parseReportScope2Basis(request.nextUrl.searchParams.get("scope2Basis"));
  if (!scope2Basis) return NextResponse.json({ error: "Unsupported Scope 2 reporting basis." }, { status: 400 });

  try {
  const [actData, facData, vehData, initData, targetResult, companyResult] = await Promise.all([
    readExportRows(auth.ctx, "emission_activities", period),
    readExportRows(auth.ctx, "facilities"),
    readExportRows(auth.ctx, "vehicles"),
    readExportRows(auth.ctx, "reduction_initiatives"),
    supabase.from("climate_targets").select("*").eq("company_id", companyId).limit(1).maybeSingle(),
    supabase.from("companies").select("name, industry").eq("id", companyId).single(),
  ]);
  if (companyResult.error || !companyResult.data || targetResult.error) throw new Error("Workspace unavailable.");
  const company = companyResult.data, targetRow = targetResult.data;

  const allActivities = (actData ?? []).map((r) => mapActivity(r as Record<string, unknown>)) as EmissionActivity[];
  const facilities = (facData ?? []).map((r) => mapFacility(r as Record<string, unknown>));
  const vehicles = (vehData ?? []).map((r) => mapVehicle(r as Record<string, unknown>));
  const initiatives = (initData ?? []).map((r) => mapInitiative(r as Record<string, unknown>));
  const target = targetRow ? mapTarget(targetRow as Record<string, unknown>) : null;
  const { selected: activities, excludedScope2ActivityCount } = selectReportScope2Basis(allActivities, scope2Basis);
  const total = sumEmissionsTCO2e(activities);
  const scopes = sumByScope(activities);
  const companyName = company?.name ?? "";
  const industry = (company as { industry?: string } | null)?.industry ?? "";
  if (allActivities.some(a => !["scope1","scope2","scope3"].includes(a.scope) || !Number.isFinite(activityToCalculation(a).emissionsTCO2e))) throw new Error("Invalid inventory records.");
  const generatedAt = new Date().toISOString();
  const periodLabel = period ?? "all";

  const cover = brandedCsvPreamble({
    reportTitle: `Corporate report — ${type}`,
    companyName,
    industry,
    periodLabel,
    generatedAt,
  });

  cover.push(["Scope 2 basis", scope2Basis], ["Excluded alternative Scope 2 records", excludedScope2ActivityCount]);
  let rows: (string | number)[][] = [];
  let jsonPayload: unknown = {};

  switch (type) {
    case "scope":
      rows = [
        ...cover,
        ["scope", "tco2e"],
        ["scope1", Number(scopes.scope1.toFixed(6))],
        ["scope2", Number(scopes.scope2.toFixed(6))],
        ["scope3", Number(scopes.scope3.toFixed(6))],
        ["total", Number(total.toFixed(6))],
      ];
      jsonPayload = { company: companyName, industry, period: periodLabel, generatedAt, scopes, total };
      break;
    case "facility":
      rows = [
        ...cover,
        ["facility_id", "name", "country", "type", "floor_area_m2", "activity_tco2e"],
        ...facilities.map((f) => {
          const t = activities
            .filter((a) => a.facilityId === f.id)
            .reduce((s, a) => s + activityToCalculation(a).emissionsTCO2e, 0);
          return [f.id, f.name, f.country, f.type, f.floorAreaM2, Number(t.toFixed(6))];
        }),
      ];
      jsonPayload = { company: companyName, industry, period: periodLabel, generatedAt, facilities, activitiesByFacility: rows.slice(cover.length + 1) };
      break;
    case "fleet":
      rows = [
        ...cover,
        ["id", "name", "registration", "fuel_type", "distance_km", "fuel_litres", "electricity_kwh", "emission_factor"],
        ...vehicles.map((v) => [
          v.id,
          v.name,
          v.registration,
          v.fuelType,
          v.distanceKm,
          v.fuelLitres,
          v.electricityKwh,
          v.emissionFactor,
        ]),
      ];
      jsonPayload = { company: companyName, industry, period: periodLabel, generatedAt, vehicles };
      break;
    case "target":
      rows = [
        ...cover,
        ["field", "value"],
        ["company", companyName],
        ["name", target?.name ?? ""],
        ["baseline_year", target?.baselineYear ?? ""],
        ["target_year", target?.targetYear ?? ""],
        ["baseline_tco2e", target?.baselineEmissionsTCO2e ?? ""],
        ["reduction_pct", target?.targetReductionPct ?? ""],
        ["type", target?.type ?? ""],
        ["current_filtered_tco2e", Number(total.toFixed(6))],
      ];
      jsonPayload = { company: companyName, industry, period: periodLabel, generatedAt, target, currentTCO2e: total };
      break;
    case "reduction":
      rows = [
        ...cover,
        ["id", "name", "status", "category", "annual_reduction_tco2e", "implementation_cost", "difficulty"],
        ...initiatives.map((i) => [
          i.id,
          i.name,
          i.status,
          i.category,
          i.annualEmissionReductionTCO2e,
          i.implementationCost,
          i.difficulty,
        ]),
      ];
      jsonPayload = { company: companyName, industry, period: periodLabel, generatedAt, initiatives };
      break;
    case "ghg":
    default:
      rows = [
        ...cover,
        ["metric", "value"],
        ["company", companyName],
        ["industry", industry],
        ["report", "Corporate GHG Inventory"],
        ["period", periodLabel],
        ["generated_at", generatedAt],
        ["total_tco2e", Number(total.toFixed(6))],
        ["scope1", Number(scopes.scope1.toFixed(6))],
        ["scope2", Number(scopes.scope2.toFixed(6))],
        ["scope3", Number(scopes.scope3.toFixed(6))],
        ["activities", activities.length],
        ["facilities", facilities.length],
        ["vehicles", vehicles.length],
      ];
      jsonPayload = {
        company: companyName,
        industry,
        period: periodLabel,
        generatedAt,
        total,
        scopes,
        counts: {
          activities: activities.length,
          facilities: facilities.length,
          vehicles: vehicles.length,
        },
      };
      break;
  }

  if (format === "json") {
    return attachmentResponse(
      JSON.stringify({ ...(jsonPayload as Record<string, unknown>), scope2Basis, excludedScope2ActivityCount }, null, 2),
      `report-${type}.json`,
      "json"
    );
  }

  return attachmentResponse(toCsv(rows), `report-${type}.csv`, "csv");
  } catch {
    return NextResponse.json({ error: "Export not generated. Workspace data is unavailable or exceeds the 5,000-row limit." }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
