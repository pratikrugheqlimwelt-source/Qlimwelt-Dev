"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, DatabaseZap, Factory, Gauge, Layers2, Settings2, ShieldAlert, TrendingDown, UsersRound } from "lucide-react";
import { SuppliersContent } from "@/components/dashboard/pages/suppliers-page";
import { OpportunitiesContent } from "@/components/dashboard/pages/opportunities-page";
import { BusinessOverviewContent } from "@/components/dashboard/pages/business-overview-page";
import { DashboardBrand } from "@/components/dashboard/shell/dashboard-brand";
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
const suppliers: Supplier[] = [
  ["Sample steel supplier", "Germany", "Materials", 312, 48],
  ["Sample aluminium supplier", "Austria", "Materials", 235, 52],
  ["Sample plastic supplier", "Poland", "Materials", 146, 42],
  ["Sample parts supplier", "Czechia", "Components", 124, 55],
  ["Sample electronics supplier", "Germany", "Components", 96, 50],
  ["Sample packaging supplier", "Netherlands", "Packaging", 78, 46],
  ["Sample transport provider", "Germany", "Logistics", 66, 54],
  ["Sample freight provider", "France", "Logistics", 52, 58],
  ["Sample assembly supplier", "Germany", "Components", 92, 87],
  ["Sample paper supplier", "Sweden", "Packaging", 47, 81],
  ["Sample bearings supplier", "Austria", "Components", 39, 92],
  ["Sample pallet supplier", "Poland", "Packaging", 26, 76],
].map(([name,country,category,emissions,quality], index): Supplier => ({
  id: "preview-supplier-" + index, name: String(name), country: String(country), category: String(category),
  scope3TCO2e: Number(emissions), dataQualityScore: Number(quality), influenceScore: 0, reductionOpportunity: 0,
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
  annualOperatingCost: 1000, implementationCost: [18000, 12000, 22000, 48000, 8500, 3500][index], annualEmissionReductionTCO2e: [24, 16, 44, 52, 21, 8][index],
  status: index % 2 ? "in_progress" : "planned", implementationDate: "2026-12-26",
  confidence: 0, expectedLifetimeYears: 5, difficulty: (["low", "low", "medium", "high", "medium", "low"] as const)[index],
}));

export function PreviewDashboard({ section = "overview" }: { section?: "overview" | "opportunities" | "suppliers" }) {
  const { locale, t } = useLocale();
  const activeHref = section === "overview" ? "/preview-dashboard" : "/preview-dashboard/" + section;
  const workspaceHref = section === "overview" ? "/dashboard/overview" : section === "suppliers" ? "/dashboard/suppliers" : "/dashboard/reduction-planner";
  const nav = [
    ["/preview-dashboard", t("dashNav.overview"), Gauge],
    ["/preview-dashboard/opportunities", t("decision.opportunitiesNav"), TrendingDown],
    ["/preview-dashboard/suppliers", t("resourcesPage.suppliers"), UsersRound],
    ["/dashboard/resources", t("decision.resourcesNav"), Layers2],
    ["/dashboard/risk-monitor", t("decision.riskMonitor"), ShieldAlert],
    ["/dashboard/carbon-reporting", t("decision.carbonNav"), Factory],
    ["/dashboard/data-collection", t("dashNav.dataCollection"), DatabaseZap],
    ["/dashboard/settings", t("dashNav.settings"), Settings2],
  ] as const;

  return <div className="decision-dark min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
    <aside className="decision-chrome flex flex-col border-b p-5 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
      <DashboardBrand href="/preview-dashboard" />
      <nav aria-label={t("decision.workspace")} className="mt-7 grid grid-cols-2 gap-1.5 lg:grid-cols-1">
        {nav.map(([href, label, Icon]) => <Link key={href} href={href}
          aria-current={href === activeHref ? "page" : undefined}
          className={"decision-nav flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium " + (href === activeHref ? "decision-nav-active" : "")}>
          <Icon className="h-[19px] w-[19px] shrink-0" strokeWidth={1.75} aria-hidden />{label}
        </Link>)}
      </nav>
      <div className="mt-6 hidden border-t border-border pt-4 lg:mt-auto lg:block">
        <Link href={workspaceHref} className="decision-nav flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium">{locale === "de" ? "Zum Arbeitsbereich" : "Open workspace"}<ArrowRight className="ml-auto h-4 w-4" aria-hidden /></Link>
      </div>
    </aside>
    <div className="min-w-0">
      <header className="decision-chrome flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 md:px-7">
        <p className="text-sm font-medium text-[#c5cec4]">{(locale === "de" ? "Vorschau / " : "Preview / ") + t(section === "overview" ? "decision.title" : section === "suppliers" ? "resourcesPage.suppliers" : "decision.opportunitiesTitle")}</p>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="decision-secondary rounded-xl px-3.5 py-2 text-xs font-semibold">Nordwerk (demo)</span>
          <span className="decision-secondary inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold"><CalendarDays className="h-4 w-4 text-[#9be476]" aria-hidden />FY 2026</span>
          <LanguageToggle />
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] space-y-4 p-4 md:p-7">
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#4b5033] bg-[#24271a] px-4 py-3 text-xs text-[#d6ddbd]">
          <p>{locale === "de" ? "Schreibgeschützte Vorschau · ausschließlich Beispieldaten. Arbeitsbereich und Änderungen erfordern eine Anmeldung." : "Read-only preview · illustrative data only. Workspace data and changes require sign-in."}</p>
          <Link href={workspaceHref} className="inline-flex items-center gap-1 font-semibold text-[#b5ef86] hover:underline">{locale === "de" ? "Zum echten Arbeitsbereich" : "Open authenticated workspace"}<ArrowRight className="h-4 w-4" /></Link>
        </div>
        {section === "suppliers" ? <SuppliersContent suppliers={suppliers} initiatives={opportunities} activities={activities} opportunitiesHref="/preview-dashboard/opportunities" /> : section === "opportunities" ? <OpportunitiesContent initiatives={opportunities} /> : <BusinessOverviewContent
          opportunitiesHref="/preview-dashboard/opportunities"
          suppliersHref="/preview-dashboard/suppliers"
          filteredActivities={activities}
          suppliers={suppliers}
          reductionInitiatives={opportunities}
          totalTCO2e={sumEmissionsTCO2e(activities)}
          filters={DEFAULT_FILTERS}
        />}
      </main>
    </div>
  </div>;
}
