"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, ChartNoAxesCombined, CircleCheck, Coins, FileText, Leaf, ShieldAlert, Sparkles, Upload } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { activityToCalculation } from "@/lib/calculations/engine";
import { buildBusinessOverview, formatBusinessEuro } from "@/lib/business-overview";
import { DEFAULT_FILTERS } from "@/types/carbon";
import type { DashboardFilters, EmissionActivity, ReductionInitiative, Supplier } from "@/types/carbon";
import type { LucideIcon } from "lucide-react";

const panel = "min-w-0 rounded-xl border border-[#dfe5e0] bg-white p-5 shadow-sm shadow-slate-900/[0.02]";
const linkStyle = "inline-flex items-center gap-1 text-sm font-semibold text-[#14562f] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

function Kpi({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: LucideIcon }) {
  return (
    <div className={panel + " flex items-start gap-3"}>
      <div className="rounded-lg bg-[#e7f3e8] p-2.5 text-[#15562f]"><Icon className="h-5 w-5" aria-hidden /></div>
      <div className="min-w-0">
        <p className="text-sm text-slate-600">{label}</p>
        <p className="mt-1 break-words text-2xl font-bold tracking-tight text-slate-950 tabular-nums xl:text-[26px]">{value}</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">{detail}</p>
      </div>
    </div>
  );
}

type BusinessOverviewContentProps = {
  filteredActivities: EmissionActivity[];
  suppliers: Supplier[];
  reductionInitiatives: ReductionInitiative[];
  totalTCO2e: number;
  filters: DashboardFilters;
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
  const largestCategory = result.savingsByCategory[0]?.value ?? 0;
  const formatPeriod = (period: string) => {
    const date = new Date(period + "-01T00:00:00Z");
    return Number.isNaN(date.getTime()) ? period : new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" }).format(date);
  };
  const statusText = (status: "planned" | "in_progress") => status === "planned" ? t("decision.planned") : t("decision.inProgress");

  if (loading) return <div className={panel} role="status">{t("common.loading")}</div>;

  return (
    <div className="space-y-5 text-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{t("decision.title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("decision.subtitle")}</p>
        </div>
        <Link href="/dashboard/reports" className="inline-flex items-center gap-2 rounded-lg border border-[#a5b9aa] bg-white px-4 py-2.5 text-sm font-semibold text-[#14562f] hover:bg-[#f0f7f0]">
          <FileText className="h-4 w-4" /> {t("decision.reports")}
        </Link>
      </div>

      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#d2ead5] bg-[#e8f5e8] p-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-1 h-5 w-5 shrink-0 text-[#15562f]" aria-hidden />
          <div>
            <p className="font-semibold text-[#164a2b]">{count ? t("decision.opportunityCount", { count }) : t("decision.noOpportunities")}</p>
            <p className="mt-1 text-xs text-[#386447]">{t("decision.bannerDetail")}</p>
          </div>
        </div>
        <Link href="/dashboard/reduction-planner" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#11502a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1d6437]">
          {t("decision.reviewOpportunities")} <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {isBlankWorkspace && (
        <div className={panel + " flex flex-wrap items-center justify-between gap-3"}>
          <div className="flex gap-3">
            <Upload className="mt-0.5 h-5 w-5 text-[#15562f]" aria-hidden />
            <div><p className="font-semibold">{t("decision.emptyTitle")}</p><p className="mt-1 text-sm text-slate-600">{t("decision.emptyBody")}</p></div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/dashboard/data-collection" className={linkStyle}>{t("decision.addData")} <ArrowRight className="h-4 w-4" /></Link>
            <button type="button" disabled={saving || !onLoadSampleData} onClick={() => void onLoadSampleData?.()} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50">{t("overview.loadSampleData")}</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={t("decision.savings")} value={money(result.estimatedAnnualSavings)} detail={t("decision.savingsDetail")} icon={Coins} />
        <Kpi label={t("decision.realized")} value="—" detail={t("decision.realizedDetail", { count: result.completedCount })} icon={CircleCheck} />
        <Kpi label={t("decision.supplierReview")} value={number.format(result.suppliersToReview.length)} detail={t("decision.supplierReviewDetail")} icon={ShieldAlert} />
        <Kpi label={t("decision.footprint")} value={filteredActivities.length ? number.format(totalTCO2e) + " tCO₂e" : "—"} detail={t("decision.footprintDetail")} icon={Leaf} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <p>{t("decision.filterScope")}</p>
        {filterActive && onResetFilters && <button type="button" onClick={onResetFilters} className={linkStyle}>{t("decision.clearFilters")}</button>}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="text-lg font-semibold">{t("decision.emissionsTrend")}</h2><p className="mt-1 text-sm text-slate-500">{t("decision.trendNote")}</p></div>
            <Link href="/dashboard/emissions" className={linkStyle}>{t("decision.viewInventory")} <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {trend.length ? (
            <div className="mt-5 h-[230px] min-w-0" aria-label={t("decision.emissionsTrend")}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 8, right: 16, bottom: 2, left: 5 }}>
                  <CartesianGrid stroke="#e6ede7" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={formatPeriod} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} />
                  <YAxis width={65} tickFormatter={(value: number) => number.format(value)} tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} />
                  <Tooltip labelFormatter={(label) => formatPeriod(String(label))} formatter={(value) => [number.format(Number(value)) + " tCO₂e", t("decision.footprint")]} />
                  <Line type="linear" dataKey="emissions" stroke="#24733e" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : <div className="mt-5 flex h-[230px] flex-col items-center justify-center rounded-lg bg-[#f5f8f5] px-5 text-center text-sm text-slate-500"><ChartNoAxesCombined className="mb-3 h-6 w-6 text-[#55845f]" />{t("decision.noEmissions")}</div>}
        </section>

        <section className={panel}>
          <h2 className="text-lg font-semibold">{t("decision.savingsByCategory")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("decision.categoryNote")}</p>
          {result.savingsByCategory.length ? <div className="mt-6 space-y-5">
            {result.savingsByCategory.slice(0, 6).map(({ category, value }) => (
              <div key={category}>
                <div className="mb-2 flex items-center justify-between gap-3 text-sm"><span className="min-w-0 break-words text-slate-700">{["procurement", "energy", "logistics", "other"].includes(category.toLowerCase()) ? t("decision.categories." + category.toLowerCase()) : category}</span><span className="shrink-0 font-semibold tabular-nums">{money(value)}</span></div>
                <div className="h-3 rounded-full bg-[#edf1ed]" aria-hidden><div className="h-3 rounded-full bg-[#42864a]" style={{ width: (value / largestCategory * 100) + "%" }} /></div>
              </div>
            ))}
          </div> : <p className="mt-6 rounded-lg bg-[#f5f8f5] px-4 py-5 text-sm text-slate-600">{t("decision.noSavings")}</p>}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t("decision.recommendedActions")}</h2>
            <Link href="/dashboard/reduction-planner" className={linkStyle}>{t("decision.viewAll")} <ArrowRight className="h-4 w-4" /></Link>
          </div>
          {count ? <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[450px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500"><tr><th scope="col" className="pb-3 font-medium">{t("decision.action")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("decision.netPerYear")}</th><th scope="col" className="pb-3 font-medium">{t("decision.status")}</th></tr></thead>
              <tbody>{result.opportunities.slice(0, 5).map((item) => (
                <tr key={item.id} className="border-b border-slate-100 last:border-0">
                  <th scope="row" className="py-3.5 pr-3 font-medium text-slate-800">{item.name}</th>
                  <td className="whitespace-nowrap py-3.5 pr-3 font-semibold tabular-nums">{money(item.netAnnualSaving)}</td>
                  <td className="py-3.5"><span className="inline-flex whitespace-nowrap rounded-md bg-[#eaf3e9] px-2 py-1 text-xs font-medium text-[#245d32]">{statusText(item.status === "in_progress" ? "in_progress" : "planned")}</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div> : <p className="mt-4 text-sm leading-relaxed text-slate-600">{t("decision.noSavings")}</p>}
        </section>
        <section className={panel}>
          <h2 className="text-lg font-semibold">{t("decision.riskMonitor")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("decision.riskNote")}</p>
          <div className="mt-3 divide-y divide-slate-100">
            {[
              { name: t("decision.supplierReview"), count: result.suppliersToReview.length },
              { name: t("decision.estimatedRecords"), count: result.estimatedRecords.length },
              { name: t("decision.unverifiedRecords"), count: result.unverifiedRecords.length },
            ].map((item) => <div key={item.name} className="flex items-center justify-between gap-3 py-3.5 text-sm">
              <div className="flex items-center gap-2"><span className={item.count ? "h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" : "h-2.5 w-2.5 shrink-0 rounded-full bg-slate-300"} aria-hidden />{item.name}</div>
              <span className="font-semibold tabular-nums">{item.count}</span>
            </div>)}
          </div>
          <Link href="/dashboard/risk-monitor" className={linkStyle + " mt-3"}>{t("decision.viewRisks")} <ArrowRight className="h-4 w-4" /></Link>
        </section>
      </div>
    </div>
  );
}
