"use client";

import Link from "next/link";
import { ArrowRight, BrainCircuit, CalendarDays, ClipboardList, DatabaseZap, Factory, Gauge, Layers2, Plug, Settings2, ShieldAlert, TrendingDown, UsersRound } from "lucide-react";
import { ActionPlansContent } from "@/components/dashboard/pages/action-plans-page";
import type { DecisionAction } from "@/lib/decision-actions";
import { QaiDecisionContent } from "@/components/dashboard/pages/qai-decision-page";
import { DataHubContent } from "@/components/dashboard/pages/data-hub-page";
import { CarbonReportingContent } from "@/components/dashboard/pages/carbon-reporting-page";
import { RiskMonitorContent } from "@/components/dashboard/pages/risk-monitor-page";
import { ResourcesContent } from "@/components/dashboard/pages/resources-page";
import { SuppliersContent } from "@/components/dashboard/pages/suppliers-page";
import { OpportunitiesContent } from "@/components/dashboard/pages/opportunities-page";
import { BusinessOverviewContent } from "@/components/dashboard/pages/business-overview-page";
import { releaseForPath, PREVIEW_ROUTES } from "@/lib/release-status";
import { ReleaseBadge, ReleasePageStatus, ReleaseRoadmap } from "@/components/dashboard/shared/release-status";
import { DashboardBrand } from "@/components/dashboard/shell/dashboard-brand";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { useLocale } from "@/components/i18n/locale-provider";
import { DEFAULT_FILTERS } from "@/types/carbon";
import type { EmissionActivity, Facility, ReductionInitiative, Supplier, Vehicle } from "@/types/carbon";
import { sumEmissionsTCO2e } from "@/lib/calculations/engine";

// Synthetic fixtures only. This public, read-only route never reads company data or writes to Supabase.
const monthlyTco2e = [120, 117, 121, 110, 112, 104, 101, 99, 97, 102, 98, 103];
const facilities: Facility[] = [
  { id:"preview-plant",name:"Nordwerk production plant",country:"Germany",type:"Factory",floorAreaM2:12000,businessUnitId:"preview-unit" },
  { id:"preview-warehouse",name:"Nordwerk warehouse",country:"Germany",type:"Warehouse",floorAreaM2:6500,businessUnitId:"preview-unit" },
  { id:"preview-office",name:"Nordwerk office",country:"Germany",type:"Office",floorAreaM2:3200,businessUnitId:"preview-unit" },
];
const activities: EmissionActivity[] = monthlyTco2e.flatMap((value,index) => [
  ...facilities.map((facility,i): EmissionActivity => ({
    id:"preview-electricity-"+index+"-"+i,period:"2026-"+String(index+1).padStart(2,"0"),
    facilityId:facility.id,country:facility.country,businessUnitId:facility.businessUnitId,
    scope:"scope2",category:"Purchased electricity",subcategory:"Electricity",source:"Illustrative energy data",
    activityValue:value*0.85*[0.6,0.25,0.15][i]*1000/0.2,activityUnit:"kWh",
    emissionFactorId:"illustrative-electricity",emissionFactorValue:0.2,emissionFactorUnit:"kgCO₂e/kWh",emissionFactorSource:"Illustrative assumption",emissionFactorYear:2026,
    conversionFactor:1,ghg:"CO2",gwp:1,method:"location_based",dataQualityScore:i===0&&index<2?50:85,uncertaintyPct:10,evidenceStatus:i===0&&index<4?"pending":"verified",isEstimated:i===0&&index<2,
  })),
  ...([{id:"gas",scope:"scope1",category:"Stationary combustion",subcategory:"Natural gas",share:0.10,factor:0.202,facility:facilities[0],method:"fuel_based"},{id:"heat",scope:"scope2",category:"Purchased heat",subcategory:"District heat",share:0.05,factor:0.22,facility:facilities[2],method:"location_based"}] as const).map((item):EmissionActivity=>({
    id:"preview-"+item.id+"-"+index,period:"2026-"+String(index+1).padStart(2,"0"),
    facilityId:item.facility.id,country:item.facility.country,businessUnitId:item.facility.businessUnitId,
    scope:item.scope,category:item.category,subcategory:item.subcategory,source:item.id==="heat"&&index===5?"Illustrative heat factor without source":item.id==="gas"&&index===7?"Illustrative historical gas factor":"Illustrative energy data",
    activityValue:value*item.share*1000/item.factor,activityUnit:"kWh",emissionFactorId:"illustrative-"+item.id,
    emissionFactorValue:item.factor,emissionFactorUnit:"kgCO₂e/kWh",emissionFactorSource:item.id==="heat"&&index===5?"":"Illustrative assumption",emissionFactorYear:item.id==="gas"&&index===7?2023:2026,conversionFactor:1,ghg:"CO2",gwp:1,method:item.method,dataQualityScore:85,uncertaintyPct:10,evidenceStatus:"verified",isEstimated:false,
  })),
]);
const vehicles: Vehicle[] = [
  {id:"preview-van1",name:"Sample delivery van",manufacturer:"Sample",model:"delivery van",registration:"DEMO-01",category:"Van",fuelType:"Diesel",ownership:"owned",facilityId:facilities[1].id,country:"Germany",year:2022,distanceKm:18000,fuelLitres:1440,electricityKwh:0,emissionFactor:2.68,status:"active"},
  {id:"preview-van2",name:"Sample electric van",manufacturer:"Sample",model:"electric van",registration:"DEMO-02",category:"Van",fuelType:"Battery electric",ownership:"owned",facilityId:facilities[1].id,country:"Germany",year:2025,distanceKm:15000,fuelLitres:0,electricityKwh:3000,emissionFactor:0.385,status:"active"},
  {id:"preview-car",name:"Sample service car",manufacturer:"Sample",model:"service car",registration:"DEMO-03",category:"Car",fuelType:"Petrol",ownership:"owned",facilityId:facilities[0].id,country:"Germany",year:2023,distanceKm:9500,fuelLitres:650,electricityKwh:0,emissionFactor:2.31,status:"active"},
  {id:"preview-car2",name:"Sample office car",manufacturer:"Sample",model:"office car",registration:"DEMO-04",category:"Car",fuelType:"Battery electric",ownership:"owned",facilityId:facilities[2].id,country:"Germany",year:2025,distanceKm:7200,fuelLitres:0,electricityKwh:1300,emissionFactor:0.385,status:"active"},
];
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

const sampleActions: DecisionAction[] = [
  {initiativeId:"preview-initiative-0",owner:"Procurement team",dueDate:"2026-12-15",progress:45,notes:"Compare supplier quotes and documented scope.",outcome:null,revision:1,reviewed:false,reviewedAt:null},
  {initiativeId:"preview-initiative-1",owner:"Purchasing lead",dueDate:"2027-01-15",progress:70,notes:"Illustrative comparison of purchasing costs for November.",outcome:{start:"2026-11-01",end:"2026-11-30",baseline:22000,actual:18500,evidence:"DEMO-FIN-011 · illustrative cost comparison"},revision:2,reviewed:true,reviewedAt:"2026-12-11T00:00:00Z"},
  {initiativeId:"preview-initiative-2",owner:"Energy manager",dueDate:"2027-02-15",progress:20,notes:"Review metered activity and invoices.",outcome:null,revision:1,reviewed:false,reviewedAt:null},
  {initiativeId:"preview-initiative-3",owner:"Maintenance team",dueDate:"2027-01-30",progress:60,notes:"Illustrative evidence awaits review.",outcome:{start:"2026-11-01",end:"2026-11-30",baseline:11500,actual:10200,evidence:"DEMO-ENERGY-002 · illustrative invoice comparison"},revision:1,reviewed:false,reviewedAt:null},
];

export function PreviewDashboard({ section = "overview" }: { section?: "overview" | "opportunities" | "suppliers" | "resources" | "risk-monitor" | "carbon-reporting" | "data-hub" | "qai" | "action-plans" | "connections" }) {
  const { locale, t } = useLocale();
  const activeHref = section === "overview" ? "/preview-dashboard" : "/preview-dashboard/" + (section === "connections" ? "connected-systems" : section);
  const workspaceHref = PREVIEW_ROUTES[activeHref] ?? "/dashboard/overview";
  const nav = [
    ["/preview-dashboard", t("dashNav.overview"), Gauge],
    ["/preview-dashboard/opportunities", t("decision.opportunitiesNav"), TrendingDown],
    ["/preview-dashboard/action-plans", locale==="de"?"Maßnahmen":"Actions", ClipboardList],
    ["/preview-dashboard/suppliers", t("resourcesPage.suppliers"), UsersRound],
    ["/preview-dashboard/resources", t("decision.resourcesNav"), Layers2],
    ["/preview-dashboard/risk-monitor", t("decision.riskMonitor"), ShieldAlert],
    ["/preview-dashboard/carbon-reporting", t("decision.carbonNav"), Factory],
    ["/preview-dashboard/qai", "QAI", BrainCircuit],
    ["/preview-dashboard/data-hub", locale==="de"?"Daten-Hub":"Data Hub", DatabaseZap],
    ["/preview-dashboard/connected-systems", t("dashNav.connectedSystems"), Plug],
    ["/dashboard/settings", t("dashNav.settings"), Settings2],
  ] as const;

  return <div className="dash-root decision-shell decision-dark qlim-release-shell min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
    <aside className="decision-chrome flex flex-col border-b p-5 lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
      <DashboardBrand href="/preview-dashboard" />
      <nav aria-label={t("decision.workspace")} className="mt-7 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
        {nav.map(([href, label, Icon]) => <Link key={href} href={href}
          aria-current={href === activeHref ? "page" : undefined}
          className={"decision-nav flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium " + (href === activeHref ? "decision-nav-active" : "")}>
          <Icon className="h-[19px] w-[19px] shrink-0" strokeWidth={1.75} aria-hidden /><span className="min-w-0 flex-1">{label}</span>{releaseForPath(href).status !== "pilot" && <ReleaseBadge status={releaseForPath(href).status} compact/>}
        </Link>)}
      </nav>
      <div className="mt-6 hidden border-t border-border pt-4 lg:mt-auto lg:block">
        <Link href={workspaceHref} className="decision-nav flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-medium">{locale === "de" ? "Zum Arbeitsbereich" : "Open workspace"}<ArrowRight className="ml-auto h-4 w-4" aria-hidden /></Link>
      </div>
    </aside>
    <div className="min-w-0">
      <header className="decision-chrome flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 md:px-7">
        <p className="text-sm font-medium text-[#c5cec4]">{(locale === "de" ? "Vorschau / " : "Preview / ") + (section==="action-plans"?(locale==="de"?"Maßnahmen":"Actions"):section==="qai"?"QAI":section==="connections"?t("dashNav.connectedSystems"):section==="data-hub"?(locale==="de"?"Daten-Hub":"Data Hub"):t(section === "overview" ? "decision.title" : section === "suppliers" ? "resourcesPage.suppliers" : section === "resources" ? "decision.resourcesNav" : section === "risk-monitor" ? "decision.riskMonitor" : section === "carbon-reporting" ? "decision.carbonNav" : "decision.opportunitiesTitle"))}</p>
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
        <ReleasePageStatus pathname={activeHref} preview/>
        {section === "connections" ? <DataHubContent key="connections" activities={activities} facilities={facilities} initialView="connections" demo riskHref="/preview-dashboard/risk-monitor" inventoryHref="/preview-dashboard/carbon-reporting" /> : section === "action-plans" ? <ActionPlansContent initiatives={opportunities} actions={sampleActions} preview sample today="2026-12-26"/> : section === "qai" ? <QaiDecisionContent activities={activities} facilities={facilities} suppliers={suppliers} initiatives={opportunities} reportingYear={2026} source="demo" sample /> : section === "data-hub" ? <DataHubContent activities={activities} facilities={facilities} demo riskHref="/preview-dashboard/risk-monitor" inventoryHref="/preview-dashboard/carbon-reporting" /> : section === "carbon-reporting" ? <CarbonReportingContent activities={activities} facilities={facilities} company="Nordwerk (demo)" demo riskHref="/preview-dashboard/risk-monitor" /> : section === "risk-monitor" ? <RiskMonitorContent activities={activities} suppliers={suppliers} facilities={facilities} suppliersHref="/preview-dashboard/suppliers" inventoryHref="/preview-dashboard/carbon-reporting" /> : section === "resources" ? <ResourcesContent activities={activities} facilities={facilities} vehicles={vehicles} initiatives={opportunities} reportingYear={2026} opportunitiesHref="/preview-dashboard/opportunities" demo /> : section === "suppliers" ? <SuppliersContent suppliers={suppliers} initiatives={opportunities} activities={activities} opportunitiesHref="/preview-dashboard/opportunities" /> : section === "opportunities" ? <OpportunitiesContent initiatives={opportunities} /> : <BusinessOverviewContent
          opportunitiesHref="/preview-dashboard/opportunities"
          actionsHref="/preview-dashboard/action-plans"
          suppliersHref="/preview-dashboard/suppliers"
          riskHref="/preview-dashboard/risk-monitor"
          carbonHref="/preview-dashboard/carbon-reporting"
          filteredActivities={activities}
          suppliers={suppliers}
          reductionInitiatives={opportunities}
          totalTCO2e={sumEmissionsTCO2e(activities)}
          filters={DEFAULT_FILTERS}
        />}
        {section === "overview" && <ReleaseRoadmap preview/>}
      </main>
    </div>
  </div>;
}
