"use client";

import Link from "next/link";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { buildBusinessOverview } from "@/lib/business-overview";

export default function Page() {
  const { t, locale } = useLocale();
  const { reductionInitiatives, suppliers, filteredActivities, loading } = useDashboard();
  const result = buildBusinessOverview(reductionInitiatives, suppliers, filteredActivities);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const link = "inline-flex items-center gap-1.5 text-sm font-semibold text-[#15562f] hover:underline";
  if (loading) return <p role="status">{t("common.loading")}</p>;
  return <div className="space-y-5">
    <div><h1 className="text-3xl font-semibold">{t("decision.riskMonitor")}</h1><p className="mt-1 text-sm text-slate-600">{t("decision.riskNote")}</p></div>
    <div className="flex gap-3 rounded-xl border border-[#d6e5d7] bg-[#eef6ef] p-4 text-sm text-slate-700"><ShieldAlert className="h-5 w-5 shrink-0 text-[#15562f]" /><p>{t("decision.riskLimit")}</p></div>
    <div className="grid gap-3 sm:grid-cols-3">
      {[
        { label: t("decision.supplierReview"), count: result.suppliersToReview.length, path: "suppliers" },
        { label: t("decision.estimatedRecords"), count: result.estimatedRecords.length, path: "data-quality" },
        { label: t("decision.unverifiedRecords"), count: result.unverifiedRecords.length, path: "data-quality" },
      ].map((item) => <section key={item.label} className="rounded-xl border border-[#dfe5e0] bg-white p-5"><p className="text-sm text-slate-600">{item.label}</p><p className="mt-2 text-3xl font-semibold tabular-nums">{number.format(item.count)}</p><Link href={"/dashboard/" + item.path} className={link + " mt-3"}>{t("decision.reviewData")} <ArrowRight className="h-4 w-4" /></Link></section>)}
    </div>
    <section className="overflow-hidden rounded-xl border border-[#dfe5e0] bg-white p-5">
      <h2 className="text-lg font-semibold">{t("decision.supplierReview")}</h2>
      <p className="mt-1 text-sm text-slate-500">{t("decision.supplierReviewDetail")}</p>
      {result.suppliersToReview.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[360px] text-left text-sm">
        <thead className="border-b border-slate-200 text-xs text-slate-500"><tr><th scope="col" className="pb-3">{t("resourcesPage.supplier")}</th><th scope="col" className="pb-3">{t("resourcesPage.country")}</th><th scope="col" className="pb-3">{t("resourcesPage.dataQuality")}</th></tr></thead>
        <tbody>{result.suppliersToReview.map((supplier) => <tr key={supplier.id} className="border-b border-slate-100"><th scope="row" className="py-3 font-medium">{supplier.name}</th><td className="py-3">{supplier.country}</td><td className="py-3 font-semibold text-amber-800">{Number.isFinite(supplier.dataQualityScore) ? number.format(supplier.dataQualityScore) + "%" : "—"}</td></tr>)}</tbody>
      </table></div> : <p className="mt-4 text-sm text-slate-600">{suppliers.length ? t("decision.noSupplierFlags") : t("decision.noSupplierData")}</p>}
      <Link href="/dashboard/suppliers" className={link + " mt-4"}>{t("decision.manageSuppliers")} <ArrowRight className="h-4 w-4" /></Link>
    </section>
  </div>;
}
