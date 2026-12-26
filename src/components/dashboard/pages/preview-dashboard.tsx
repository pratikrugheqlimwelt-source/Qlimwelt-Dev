"use client";

import Link from "next/link";
import { ArrowRight, Factory, Gauge, Layers2, Settings2, ShieldAlert, TrendingDown, UsersRound } from "lucide-react";
import { BusinessOverviewContent } from "@/components/dashboard/pages/business-overview-page";
import { Logo } from "@/components/marketing/logo";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { useLocale } from "@/components/i18n/locale-provider";
import { DEFAULT_FILTERS } from "@/types/carbon";
import type { EmissionActivity, ReductionInitiative, Supplier } from "@/types/carbon";
import { sumEmissionsTCO2e } from "@/lib/calculations/engine";

// Synthetic fixtures only. This public, read-only route never reads company data or writes to Supabase.
const monthlyTco2e = [120, 117, 121, 110, 112, 104, 101, 99, 97, 102, 98, 103];
const activities: EmissionActivity[] = monthlyTco2e.map((value, index): EmissionActivity => ({
  id: "preview-activity-" + index,
  period: "2026-" + String(index + 1).padStart(2, "0"),
  facilityId: "preview-facility", country: "Germany", businessUnitId: "preview-unit",
  scope: "scope2", category: "Purchased electricity", subcategory: "Electricity",
  source: "Illustrative energy data", activityValue: value * 1000 / 0.2, activityUnit: "kWh",
  emissionFactorId: "illustrative", emissionFactorValue: 0.2, emissionFactorUnit: "kgCO₂e/kWh",
  emissionFactorSource: "Illustrative assumption", emissionFactorYear: 2026, conversionFactor: 1,
  ghg: "CO2", gwp: 1, method: "location_based", dataQualityScore: index < 2 ? 50 : 85,
  uncertaintyPct: 10, evidenceStatus: index < 4 ? "pending" : "verified", isEstimated: index < 2,
}));
const suppliers: Supplier[] = Array.from({ length: 12 }, (_, index): Supplier => ({
  id: "preview-supplier-" + index, name: "Sample supplier " + (index + 1), country: "Germany",
  category: "Materials", scope3TCO2e: 0, dataQualityScore: index < 8 ? 45 + index : 80,
  influenceScore: 0, reductionOpportunity: 0,
}));
const opportunities: ReductionInitiative[] = [
  ["Compare aluminium suppliers", "Procurement", 35000],
  ["Review material purchasing", "Procurement", 57000],
  ["Review peak energy usage", "Energy", 28000],
  ["Optimize equipment scheduling", "Energy", 33500],
  ["Consolidate regional shipments", "Logistics", 16500],
  ["Review transport contracts", "Logistics", 14500],
].map(([name, category, savings], index): ReductionInitiative => ({
  id: "preview-initiative-" + index, name: String(name), category: String(category),
  source: "Illustrative sample", annualFinancialSaving: Number(savings) + 1000,
  annualOperatingCost: 1000, implementationCost: 5000, annualEmissionReductionTCO2e: 10,
  status: index % 2 ? "in_progress" : "planned", implementationDate: "2026-12-26",
  confidence: 0, expectedLifetimeYears: 1, difficulty: "medium",
}));

export function PreviewDashboard() {
  const { locale, t } = useLocale();
  const nav = [
    ["/preview-dashboard", t("dashNav.overview"), Gauge],
    ["/dashboard/reduction-planner", t("decision.opportunitiesNav"), TrendingDown],
    ["/dashboard/suppliers", t("resourcesPage.suppliers"), UsersRound],
    ["/dashboard/resources", t("decision.resourcesNav"), Layers2],
    ["/dashboard/risk-monitor", t("decision.riskMonitor"), ShieldAlert],
    ["/dashboard/carbon-reporting", t("decision.carbonNav"), Factory],
    ["/dashboard/settings", t("dashNav.settings"), Settings2],
  ] as const;

  return <div className="min-h-screen bg-[#f7f9f7] text-slate-900 lg:grid lg:grid-cols-[240px_1fr]">
    <aside className="border-b border-[#dfe5e0] bg-white p-4 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
      <Logo size="sm" />
      <nav aria-label={t("decision.workspace")} className="mt-6 grid grid-cols-2 gap-1 lg:grid-cols-1">
        {nav.map(([href, label, Icon]) => <Link key={href} href={href}
          aria-current={href === "/preview-dashboard" ? "page" : undefined}
          className={"flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium " + (href === "/preview-dashboard" ? "bg-[#11502a] text-white" : "text-slate-700 hover:bg-[#ecf4ec]")}>
          <Icon className="h-4 w-4 shrink-0" aria-hidden />{label}
        </Link>)}
      </nav>
    </aside>
    <div className="min-w-0">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dfe5e0] bg-white px-4 py-4 md:px-6">
        <p className="text-sm font-medium">{locale === "de" ? "Vorschau / Geschäftsübersicht" : "Preview / Business overview"}</p>
        <div className="flex items-center gap-3"><span className="rounded-lg border border-[#dfe5e0] px-3 py-1.5 text-xs">Nordwerk (demo) · FY 2026</span><LanguageToggle /></div>
      </header>
      <main className="mx-auto max-w-[1600px] space-y-4 p-4 md:p-6">
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p>{locale === "de" ? "Schreibgeschützte Vorschau · ausschließlich Beispieldaten. Weitere Seiten benötigen eine Anmeldung." : "Read-only preview · illustrative data only. Other pages require sign-in."}</p>
          <Link href="/dashboard/overview" className="inline-flex items-center gap-1 font-semibold text-[#14562f] hover:underline">{locale === "de" ? "Zum echten Arbeitsbereich" : "Open authenticated workspace"}<ArrowRight className="h-4 w-4" /></Link>
        </div>
        <BusinessOverviewContent
          filteredActivities={activities}
          suppliers={suppliers}
          reductionInitiatives={opportunities}
          totalTCO2e={sumEmissionsTCO2e(activities)}
          filters={DEFAULT_FILTERS}
        />
      </main>
    </div>
  </div>;
}
