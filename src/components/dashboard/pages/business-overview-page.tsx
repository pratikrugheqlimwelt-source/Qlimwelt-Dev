"use client";

import Link from "next/link";
import { useId, useMemo } from "react";
import { ArrowRight, ChartNoAxesCombined, CircleCheck, Coins, FileText, Leaf, ShieldAlert, Sparkles, Upload } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { activityToCalculation } from "@/lib/calculations/engine";
import { buildBusinessOverview, formatBusinessEuro } from "@/lib/business-overview";
import { DEFAULT_FILTERS } from "@/types/carbon";
import type { DashboardFilters, EmissionActivity, ReductionInitiative, Supplier } from "@/types/carbon";
import type { LucideIcon } from "lucide-react";

const panel = "decision-panel min-w-0 rounded-2xl border p-5 sm:p-6";
const linkStyle = "inline-flex items-center gap-1.5 text-sm font-semibold text-[#9be476] hover:text-[#c1f4a5] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4";
const categoryColors = ["#82D953", "#b5ef86", "#4d965d", "#809c84", "#d5e5d2", "#839095"];

function Kpi({ label, value, detail, icon: Icon, highlight = false, warning = false, href }: { label: string; value: string; detail: string; icon: LucideIcon; highlight?: boolean; warning?: boolean; href?:string }) {
  return (
    <section className={panel + " flex min-h-[164px] flex-col justify-between gap-3 " + (highlight ? "decision-savings-hero" : "")}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium leading-snug text-[#c4cdc3]">{label}</p>
        <div className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border " + (warning ? "border-[#725329] bg-[#3a2c1e] text-[#efb46d]" : "border-[#3e5c36] bg-[#253a24] text-[#a7e984]")}><Icon className="h-5 w-5" aria-hidden /></div>
      </div>
      <div>
        <p className={"break-words font-semibold leading-tight tracking-[-0.045em] tabular-nums " + (highlight ? "text-[clamp(1.9rem,3vw,3rem)] text-[#e1fbd3]" : "text-[clamp(1.55rem,2.4vw,2.25rem)] text-white")}>{href?<Link href={href} className="inline-flex items-center gap-2 hover:underline text-[#b5ef86]">{value}<ArrowRight className="h-5 w-5"/></Link>:value}</p>
        <p className="mt-2 text-xs leading-relaxed text-[#aeb9ae]">{detail}</p>
      </div>
    </section>
  );
}

type BusinessOverviewContentProps = {
  filteredActivities: EmissionActivity[];
  suppliers: Supplier[];
  reductionInitiatives: ReductionInitiative[];
  totalTCO2e: number;
  filters: DashboardFilters;
  opportunitiesHref?: string;
  actionsHref?:string;
  suppliersHref?: string;
  riskHref?: string;
  carbonHref?: string;
  isBlankWorkspace?: boolean;
  loading?: boolean;
  saving?: boolean;
  onResetFilters?: () => void;
  onLoadSampleData?: () => Promise<void>;
};

export function BusinessOverviewPage() {
  const dashboard = useDashboard();
  const isBlankWorkspace = !dashboard.activities.length && !dashboard.suppliers.length &&
    !dashboard.reductionInitiatives.length && !dashboard.facilities.length && !dashboard.vehicles.length && !dashboard.assessments.length;
  return <BusinessOverviewContent
    filteredActivities={dashboard.filteredActivities}
    suppliers={dashboard.suppliers}
    reductionInitiatives={dashboard.reductionInitiatives}
    totalTCO2e={dashboard.metrics.totalTCO2e}
    filters={dashboard.filters}
    loading={dashboard.loading}
    saving={dashboard.saving}
    isBlankWorkspace={isBlankWorkspace}
    onResetFilters={() => dashboard.setFilters(DEFAULT_FILTERS)}
    onLoadSampleData={dashboard.loadSampleData}
  />;
}

/** Shared presentation for the authenticated overview and the synthetic, read-only preview. */
export function BusinessOverviewContent({
  filteredActivities, suppliers, reductionInitiatives, totalTCO2e, filters,
  loading = false, saving = false, isBlankWorkspace = false, onResetFilters, onLoadSampleData,
  opportunitiesHref = "/dashboard/reduction-planner", actionsHref="/dashboard/action-plans", suppliersHref = "/dashboard/suppliers", riskHref = "/dashboard/risk-monitor", carbonHref,
}: BusinessOverviewContentProps) {
  const { t, locale } = useLocale();

  const result = useMemo(() => buildBusinessOverview(reductionInitiatives, suppliers, filteredActivities),
    [reductionInitiatives, suppliers, filteredActivities]);

  const trend = useMemo(() => {
    const months = new Map<string, number>();
    for (const activity of filteredActivities) {
      const value = activityToCalculation(activity).emissionsTCO2e;
      if (!/^\d{4}-\d{2}$/.test(activity.period) || !Number.isFinite(value)) continue;
      months.set(activity.period, (months.get(activity.period) ?? 0) + value);
    }
    return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, emissions]) => ({ month, emissions }));
  }, [filteredActivities]);
  const number = new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-IE", { maximumFractionDigits: 1 });
  const money = (value: number) => formatBusinessEuro(value, locale);
  const count = result.opportunities.length;
  const filterActive = Object.values(filters).some((value) => value !== "all");
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const categories = result.savingsByCategory.length > 6
    ? [...result.savingsByCategory.slice(0, 5), { category: locale === "de" ? "Weitere Kategorien" : "Other categories", value: result.savingsByCategory.slice(5).reduce((sum, item) => sum + item.value, 0) }]
    : result.savingsByCategory;
  let offset = 0;
  const categoryGradient = categories.map(({ value }, index) => {
    const start = offset;
    offset += value / result.estimatedAnnualSavings * 100;
    return categoryColors[index] + " " + start + "% " + offset + "%";
  }).join(", ");
  const formatPeriod = (period: string) => {
    const date = new Date(period + "-01T00:00:00Z");
    return Number.isNaN(date.getTime()) ? period : new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" }).format(date);
  };
  const statusText = (status: "planned" | "in_progress") => status === "planned" ? t("decision.planned") : t("decision.inProgress");

  if (loading) return <div className={panel} role="status">{t("common.loading")}</div>;

  return (
    <div className="decision-overview space-y-6 text-[#f1f4ef]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[clamp(1.85rem,3vw,2.5rem)] font-semibold tracking-[-0.045em] text-white">{t("decision.title")}</h1>
          <p className="mt-1 text-sm text-[#aeb9ae]">{t("decision.subtitle")}</p>
        </div>
        <Link href={carbonHref??"/dashboard/reports"} className="decision-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold">
          <FileText className="h-4 w-4" /> {t("decision.reports")}
        </Link>
      </div>

      {isBlankWorkspace && (
        <div className={panel + " flex flex-wrap items-center justify-between gap-3"}>
          <div className="flex gap-3">
            <Upload className="mt-0.5 h-5 w-5 text-[#9be476]" aria-hidden />
            <div><p className="font-semibold">{t("decision.emptyTitle")}</p><p className="mt-1 text-sm text-[#aeb9ae]">{t("decision.emptyBody")}</p></div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/dashboard/data-collection" className={linkStyle}>{t("decision.addData")} <ArrowRight className="h-4 w-4" /></Link>
            <button type="button" disabled={saving || !onLoadSampleData} onClick={() => void onLoadSampleData?.()} className="decision-secondary rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-50">{t("overview.loadSampleData")}</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.15fr)]">
        <Kpi label={t("decision.savings")} value={money(result.estimatedAnnualSavings)} detail={t("decision.savingsDetail")} icon={Coins} highlight />
        <Kpi label={locale==="de"?"Gemessene Ergebnisse":"Measured outcomes"} value={locale==="de"?"Ansehen":"Review"} detail={locale==="de"?"Nachweisbasierte Ergebnisse je Maßnahme":"Evidence-linked outcomes per initiative"} icon={CircleCheck} href={actionsHref} />
        <Kpi label={t("decision.supplierReview")} value={number.format(result.suppliersToReview.length)} detail={t("decision.supplierReviewDetail")} icon={ShieldAlert} warning={result.suppliersToReview.length > 0} />
        <Kpi label={t("decision.footprint")} value={filteredActivities.length ? number.format(totalTCO2e) + " tCO₂e" : "—"} detail={locale==="de"?"Erfasste Emissionen · alternative Scope-2-Methoden können enthalten sein":"Recorded emissions · may include alternative Scope 2 methods"} icon={Leaf} />
      </div>

      <div className="decision-insight flex flex-col justify-between gap-3 rounded-2xl border p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-1 h-5 w-5 shrink-0 text-[#9be476]" aria-hidden />
          <div>
            <p className="font-semibold text-[#e6f7df]">{count ? t("decision.opportunityCount", { count }) : t("decision.noOpportunities")}</p>
            <p className="mt-1 text-xs text-[#b1c4ae]">{t("decision.bannerDetail")}</p>
          </div>
        </div>
        <Link href={opportunitiesHref} className="decision-primary inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold">
          {t("decision.reviewOpportunities")} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#a3ada5]">
        <p>{t("decision.filterScope")}</p>
        {filterActive && onResetFilters && <button type="button" onClick={onResetFilters} className={linkStyle}>{t("decision.clearFilters")}</button>}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="text-lg font-semibold">{t("decision.emissionsTrend")}</h2><p className="mt-1 text-sm text-[#a3ada5]">{t("decision.trendNote")}</p></div>
            <Link href={carbonHref??"/dashboard/emissions"} className={linkStyle}>{t("decision.viewInventory")} <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {trend.length ? (
            <div className="mt-5 h-[230px] min-w-0" aria-label={t("decision.emissionsTrend")}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 8, right: 16, bottom: 2, left: 0 }}>
                  <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#82D953" stopOpacity={0.42} /><stop offset="100%" stopColor="#82D953" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid stroke="#343c35" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={formatPeriod} tick={{ fontSize: 11, fill: "#a3ada5" }} tickLine={false} axisLine={false} />
                  <YAxis width={54} tickFormatter={(value: number) => number.format(value)} tick={{ fontSize: 11, fill: "#a3ada5" }} tickLine={false} axisLine={false} />
                  <Tooltip labelFormatter={(label) => formatPeriod(String(label))} formatter={(value) => [number.format(Number(value)) + " tCO₂e", t("decision.footprint")]} contentStyle={{background:"#222a23",border:"1px solid #425143",borderRadius:12,color:"#f1f4ef"}} labelStyle={{color:"#c2c9c3"}} itemStyle={{color:"#a7e984"}} />
                  <Area type="linear" dataKey="emissions" stroke="#a0e976" strokeWidth={3} fill={"url(#" + gradientId + ")"} dot={{ r: 3, fill:"#a0e976", stroke:"#1b211b" }} activeDot={{ r: 5 }} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="mt-5 flex h-[230px] flex-col items-center justify-center rounded-lg bg-[#171d18] px-5 text-center text-sm text-[#a3ada5]"><ChartNoAxesCombined className="mb-3 h-6 w-6 text-[#9be476]" />{t("decision.noEmissions")}</div>}
        </section>

        <section className={panel}>
          <h2 className="text-lg font-semibold">{t("decision.savingsByCategory")}</h2>
          <p className="mt-1 text-sm text-[#a3ada5]">{t("decision.categoryNote")}</p>
          {categories.length ? <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row xl:flex-col 2xl:flex-row">
            <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-full" style={{background:"conic-gradient(" + categoryGradient + ")"}} aria-hidden>
              <div className="flex h-[106px] w-[106px] flex-col items-center justify-center rounded-full bg-[#1e231f]">
                <span className="text-3xl font-semibold text-white tabular-nums">{count}</span>
                <span className="mt-1 text-[10px] text-[#aeb9ae]">{locale === "de" ? "Maßnahmen" : "opportunities"}</span>
              </div>
            </div>
            <div className="w-full min-w-0 space-y-4">
              {categories.map(({ category, value }, index) => (
                <div key={category + "-" + index}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2 text-[#c4cdc3]"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: categoryColors[index] }} aria-hidden /><span className="break-words">{["procurement", "energy", "logistics", "other"].includes(category.toLowerCase()) ? t("decision.categories." + category.toLowerCase()) : category}</span></span>
                    <span className="shrink-0 font-semibold text-white tabular-nums">{money(value)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#343b35]" aria-hidden><div className="h-full rounded-full" style={{ width: (value / result.estimatedAnnualSavings * 100) + "%", backgroundColor: categoryColors[index] }} /></div>
                </div>
              ))}
            </div>
          </div> : <p className="mt-6 rounded-xl bg-[#171d18] px-4 py-5 text-sm text-[#a3ada5]">{t("decision.noSavings")}</p>}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t("decision.recommendedActions")}</h2>
            <Link href={actionsHref} className={linkStyle}>{locale==="de"?"Umsetzung verfolgen":"Track execution"} <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {count ? <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[450px] text-left text-sm">
              <thead className="border-b border-[#39423a] text-xs text-[#a3ada5]"><tr><th scope="col" className="pb-3 font-medium">{t("decision.action")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("decision.netPerYear")}</th><th scope="col" className="pb-3 font-medium">{t("decision.status")}</th></tr></thead>
              <tbody>{result.opportunities.slice(0, 5).map((item) => (
                <tr key={item.id} className="border-b border-[#303832] last:border-0 hover:bg-[#252d26]">
                  <th scope="row" className="py-3.5 pr-3 font-medium text-[#e7ede6]">{item.name}</th>
                  <td className="whitespace-nowrap py-3.5 pr-3 font-semibold text-[#b5ef86] tabular-nums">{money(item.netAnnualSaving)}</td>
                  <td className="py-3.5"><span className="inline-flex whitespace-nowrap rounded-md border border-[#496540] bg-[#293e25] px-2 py-1 text-xs font-medium text-[#b5ef86]">{statusText(item.status === "in_progress" ? "in_progress" : "planned")}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div> : <p className="mt-4 text-sm leading-relaxed text-[#aeb9ae]">{t("decision.noSavings")}</p>}
        </section>
        <section className={panel}>
          <h2 className="text-lg font-semibold">{t("decision.riskMonitor")}</h2>
          <p className="mt-1 text-sm text-[#a3ada5]">{t("decision.riskNote")}</p>
          <div className="mt-4 space-y-2">
            {[
              { name: t("decision.supplierReview"), count: result.suppliersToReview.length, href: suppliersHref },
              { name: t("decision.estimatedRecords"), count: result.estimatedRecords.length, href: undefined },
              { name: t("decision.unverifiedRecords"), count: result.unverifiedRecords.length, href: undefined },
            ].map((item) => <div key={item.name} className="flex items-center justify-between gap-3 rounded-xl border border-[#343c35] bg-[#252b26] px-3 py-3 text-sm">
              <div className="flex items-center gap-2"><span className={item.count ? "h-2.5 w-2.5 shrink-0 rounded-full bg-[#f3bc70]" : "h-2.5 w-2.5 shrink-0 rounded-full bg-[#82D953]"} aria-hidden />{item.href ? <Link href={item.href} className="hover:underline">{item.name}</Link> : item.name}</div>
              <span className="font-semibold tabular-nums">{item.count}</span>
            </div>)}
          </div>
          <Link href={riskHref} className={linkStyle + " mt-3"}>{t("decision.viewRisks")} <ArrowRight className="h-4 w-4" /></Link>
        </section>
      </div>
    </div>
  );
}
