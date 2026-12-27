"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { ArrowDownUp, ArrowRight, CheckCircle2, ChevronDown, CircleDollarSign, Clock3, Leaf, ListChecks, Plus, Search, Wallet } from "lucide-react";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { buildOpportunityPortfolio, formatBusinessEuro } from "@/lib/business-overview";
import type { ReductionInitiative } from "@/types/carbon";

type Status = ReductionInitiative["status"];
type Sort = "saving" | "payback" | "carbon";
type Row = ReturnType<typeof buildOpportunityPortfolio>["rows"][number];
const panel = "decision-panel min-w-0 rounded-2xl border p-5";
const field = "decision-field min-h-10 w-full rounded-xl border px-3 py-2 text-sm";
const legendColors = ["#82d653", "#edbf7a", "#a5aea5"];

export function OpportunitiesPage() {
  const { reductionInitiatives, loading, saving, saveInitiative, setInitiativeStatus } = useDashboard();
  return <OpportunitiesContent initiatives={reductionInitiatives} loading={loading} saving={saving} onSave={saveInitiative} onStatusChange={setInitiativeStatus} />;
}

/** Presentation is shared with the read-only sample workspace; mutation callbacks are never provided there. */
export function OpportunitiesContent({ initiatives, loading = false, saving = false, onSave, onStatusChange }: {
  initiatives: ReductionInitiative[];
  loading?: boolean;
  saving?: boolean;
  onSave?: (initiative: ReductionInitiative) => Promise<void>;
  onStatusChange?: (id: string, status: Status) => Promise<void>;
}) {
  const { t, locale } = useLocale();
  const tr = (en: string, de: string) => locale === "de" ? de : en;
  const number = new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-IE", { maximumFractionDigits: 1 });
  const money = (v: number | null) => v === null ? "—" : formatBusinessEuro(v, locale);
  const decimal = (v: number | null) => v === null ? "—" : number.format(v);
  const months = (v: number | null) => v === null ? "—" : number.format(v * 12) + " " + tr("mo", "Mon.");
  const label = (category: string) => ["procurement","energy","logistics","other"].includes(category.toLowerCase()) ? t("decision.categories." + category.toLowerCase()) : category;
  const statusLabel = (status: Status) => t(status === "planned" ? "reductionPage.planned" : status === "in_progress" ? "reductionPage.inProgress" : "reductionPage.completed");
  const difficultyLabel = (difficulty: ReductionInitiative["difficulty"]) => t(difficulty === "low" ? "reductionPage.low" : difficulty === "medium" ? "reductionPage.med" : "reductionPage.high");
  const portfolio = useMemo(() => buildOpportunityPortfolio(initiatives), [initiatives]);
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>("saving");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const categories = [...new Set(portfolio.rows.map((row) => row.category))].sort();
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = portfolio.rows.filter((row) => (filter === "all" || row.status === filter) &&
      (category === "all" || row.category === category) &&
      (!q || (row.name + " " + row.category + " " + row.source).toLowerCase().includes(q)));
    const value = (row: Row) => sort === "saving" ? row.netSaving : sort === "payback" ? row.paybackYears : row.reduction;
    return filtered.sort((a, b) => {
      const av = value(a), bv = value(b);
      if (av === null && bv === null) return a.name.localeCompare(b.name);
      if (av === null) return 1;
      if (bv === null) return -1;
      return (sort === "payback" ? av - bv : bv - av) || a.name.localeCompare(b.name);
    });
  }, [portfolio, filter, category, search, sort]);
  const statuses = [
    { status: "planned" as const, count: portfolio.plannedCount },
    { status: "in_progress" as const, count: portfolio.inProgressCount },
    { status: "completed" as const, count: portfolio.completedCount },
  ];
  const stats = [
    { title: t("decision.savings"), value: money(portfolio.estimatedAnnualSavings), detail: tr("Positive estimates, open initiatives only", "Positive Schätzungen, nur offene Maßnahmen"), icon: CircleDollarSign, hero: true },
    { title: tr("Implementation cost", "Umsetzungskosten"), value: money(portfolio.implementationCost), detail: tr("One-time cost for positive-savings initiatives", "Einmalige Kosten für positive Einsparpotenziale"), icon: Wallet, hero: false },
    { title: tr("Annual CO₂ reduction potential", "Jährliches CO₂-Minderungspotenzial"), value: portfolio.annualReduction === null ? "—" : decimal(portfolio.annualReduction) + " tCO₂e", detail: tr("Estimated, all open initiatives", "Geschätzt, alle offenen Maßnahmen"), icon: Leaf, hero: false },
    { title: tr("Open initiatives", "Offene Maßnahmen"), value: number.format(portfolio.openCount), detail: tr(portfolio.inProgressCount + " in progress", portfolio.inProgressCount + " in Umsetzung"), icon: ListChecks, hero: false },
  ];

  if (loading) return <div role="status" className={panel}>{t("common.loading")}</div>;

  return <div className="decision-overview space-y-5 text-[#eff4ed]">
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-[clamp(1.85rem,3vw,2.5rem)] font-semibold tracking-[-0.045em]">{t("decision.opportunitiesTitle")}</h1>
        <p className="mt-1.5 text-sm text-[#aeb9ae]">{t("decision.opportunitiesSubtitle")}</p></div>
      <div className="flex flex-wrap gap-2"><Link href={onSave?"/dashboard/action-plans":"/preview-dashboard/action-plans"} className="decision-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold">{tr("Manage execution", "Umsetzung verwalten")}<ArrowRight className="h-4 w-4"/></Link>{onSave ? <button type="button" onClick={() => setShowForm((v) => !v)} aria-expanded={showForm} className="decision-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"><Plus className="h-4 w-4" />{t("reductionPage.addInitiative")}</button>
        : <Link href="/dashboard/reduction-planner" className="decision-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold">{tr("Open workspace to add initiatives", "Zum Arbeitsbereich für neue Maßnahmen")} <ArrowRight className="h-4 w-4" /></Link>}</div>
    </div>
    {showForm && onSave && <InitiativeForm saving={saving} onCancel={() => setShowForm(false)} onSave={async (item) => { await onSave(item); setShowForm(false); }} />}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(({title,value,detail,icon: Icon,hero}) => <section key={title} className={panel + " flex min-h-[156px] flex-col justify-between gap-3 " + (hero ? "decision-savings-hero" : "")}>
        <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium leading-snug text-[#c4cdc3]">{title}</p><Icon className="h-5 w-5 shrink-0 text-[#a8e986]" aria-hidden /></div>
        <div><p className={"break-words font-semibold leading-tight tracking-[-0.045em] tabular-nums " + (hero ? "text-[clamp(1.85rem,3vw,2.75rem)] text-[#e1fbd3]" : "text-[clamp(1.5rem,2.3vw,2.15rem)] text-white")}>{value}</p><p className="mt-2 text-xs text-[#aeb9ae]">{detail}</p></div>
      </section>)}
    </div>

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
      <section className={panel}>
        <h2 className="text-lg font-semibold">{tr("Savings by business area", "Einsparungen nach Geschäftsbereich")}</h2>
        <p className="mt-1 text-xs text-[#a3ada5]">{t("decision.categoryNote")}</p>
        {portfolio.savingsByCategory.length ? <div className="mt-5 space-y-4">
          {portfolio.savingsByCategory.map(({category,value},index) => <div key={category}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm"><span className="min-w-0 break-words text-[#d0d8cf]">{label(category)}</span><span className="shrink-0 font-semibold tabular-nums">{money(value)}</span></div>
            <div className="h-2 rounded-full bg-[#343b35]" aria-hidden><div className="h-full rounded-full" style={{width:(value / portfolio.estimatedAnnualSavings * 100) + "%",backgroundColor: index === 0 ? "#82d653" : index === 1 ? "#b5ef86" : "#65936a"}} /></div>
          </div>)}
        </div> : <p className="mt-5 text-sm text-[#a3ada5]">{t("decision.noSavings")}</p>}
      </section>
      <section className={panel}>
        <h2 className="text-lg font-semibold">{tr("Implementation pipeline", "Umsetzungspipeline")}</h2>
        <p className="mt-1 text-xs text-[#a3ada5]">{tr("Select a status to filter the table.", "Status wählen, um die Tabelle zu filtern.")}</p>
        {initiatives.length > 0 && <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-[#303832]" aria-hidden>{statuses.filter(s => s.count > 0).map(s => <div key={s.status} style={{width:(s.count/initiatives.length*100) + "%",backgroundColor: legendColors[statuses.indexOf(s)]}} />)}</div>}
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {statuses.map((item,index) => <button type="button" key={item.status} onClick={() => setFilter(filter === item.status ? "all" : item.status)} aria-pressed={filter === item.status} className={"rounded-xl border px-3 py-3 text-left transition-colors " + (filter === item.status ? "border-[#82d653] bg-[#293c27]" : "border-[#343c35] bg-[#242a25] hover:border-[#66875c]")}>
            <span className="flex items-center gap-1.5 text-xs text-[#c4cdc3]"><span className="h-2 w-2 shrink-0 rounded-full" style={{backgroundColor:legendColors[index]}} aria-hidden />{statusLabel(item.status)}</span>
            <span className="mt-2 block text-2xl font-semibold tabular-nums">{item.count}</span>
          </button>)}
        </div>
      </section>
    </div>

    <section className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-semibold">{tr("Initiative portfolio", "Maßnahmenportfolio")}</h2><p className="mt-1 text-xs text-[#a3ada5]">{tr("Review estimates and compare the business case before implementation.", "Schätzungen prüfen und Wirtschaftlichkeit vor der Umsetzung vergleichen.")}</p></div>
        <span className="text-sm text-[#aeb9ae]">{visible.length} / {initiatives.length} {tr("initiatives", "Maßnahmen")}</span>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]">
        <div><label htmlFor="op-search" className="mb-1.5 block text-xs font-medium text-[#b4c1b5]">{tr("Search initiatives", "Maßnahmen suchen")}</label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-[#9cab9e]" aria-hidden /><input id="op-search" className={field + " pl-9"} value={search} onChange={e => setSearch(e.target.value)} placeholder={tr("Name or category", "Name oder Kategorie")} /></div></div>
        <div><label htmlFor="op-status" className="mb-1.5 block text-xs font-medium text-[#b4c1b5]">{t("decision.status")}</label><select id="op-status" className={field} value={filter} onChange={e => setFilter(e.target.value as "all" | Status)}><option value="all">{tr("All statuses", "Alle Status")}</option>{statuses.map(s => <option key={s.status} value={s.status}>{statusLabel(s.status)}</option>)}</select></div>
        <div><label htmlFor="op-category" className="mb-1.5 block text-xs font-medium text-[#b4c1b5]">{t("decision.category")}</label><select id="op-category" className={field} value={category} onChange={e => setCategory(e.target.value)}><option value="all">{tr("All categories", "Alle Kategorien")}</option>{categories.map(c => <option key={c} value={c}>{label(c)}</option>)}</select></div>
        <div><label htmlFor="op-sort" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#b4c1b5]"><ArrowDownUp className="h-3.5 w-3.5" />{tr("Sort by", "Sortieren nach")}</label><select id="op-sort" className={field} value={sort} onChange={e => setSort(e.target.value as Sort)}><option value="saving">{tr("Highest net savings", "Höchste Nettoeinsparung")}</option><option value="payback">{tr("Shortest payback", "Kürzeste Amortisation")}</option><option value="carbon">{tr("Highest CO₂ reduction", "Höchste CO₂-Reduktion")}</option></select></div>
      </div>
      {visible.length ? <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="border-b border-[#39423a] text-xs text-[#aeb9ae]"><tr>
            <th scope="col" className="pb-3 pr-3 font-medium">{t("decision.action")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("decision.netPerYear")}</th>
            <th scope="col" className="pb-3 pr-3 font-medium">{tr("One-time cost", "Einmalige Kosten")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("reductionPage.payback")}</th>
            <th scope="col" className="pb-3 pr-3 font-medium">{t("reductionPage.reductionPerYear")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("decision.status")}</th><th scope="col" className="pb-3 font-medium">{tr("Details", "Details")}</th>
          </tr></thead>
          <tbody>{visible.map(item => {
            const isExpanded = expanded === item.id;
            const statusColor = item.status === "completed" ? "border-[#4b6350] bg-[#29362b] text-[#c7e6c0]" : item.status === "in_progress" ? "border-[#695334] bg-[#392f20] text-[#efc68c]" : "border-[#414b43] bg-[#29312a] text-[#c4cdc3]";
            return <Fragment key={item.id}>
              <tr className="border-b border-[#343c35] align-middle">
                <th scope="row" className="py-4 pr-4 font-medium"><span className="block text-[#f1f4ef]">{item.name}</span><span className="mt-1 block text-xs font-normal text-[#a3ada5]">{label(item.category)}</span></th>
                <td className={"whitespace-nowrap py-4 pr-3 font-semibold tabular-nums " + (item.netSaving !== null && item.netSaving > 0 ? "text-[#b5ef86]" : "text-[#efc68c]")}>{money(item.netSaving)}</td>
                <td className="whitespace-nowrap py-4 pr-3 tabular-nums">{money(item.implementation)}</td>
                <td className="whitespace-nowrap py-4 pr-3 tabular-nums">{months(item.paybackYears)}</td>
                <td className="whitespace-nowrap py-4 pr-3 tabular-nums">{decimal(item.reduction)}</td>
                <td className="py-4 pr-3"><span className={"inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium " + statusColor}>{statusLabel(item.status)}</span></td>
                <td className="py-4"><button type="button" aria-expanded={isExpanded} aria-label={tr("Details for ", "Details für ") + item.name} className="decision-secondary rounded-lg p-2" onClick={() => setExpanded(isExpanded ? null : item.id)}><ChevronDown className={"h-4 w-4 transition-transform " + (isExpanded ? "rotate-180" : "")} /></button></td>
              </tr>
              {isExpanded && <tr className="border-b border-[#343c35]"><td colSpan={7} className="p-3"><div className="rounded-xl border border-[#384339] bg-[#171e18] p-4">
                <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">{[
                  { name: tr("Gross savings / yr", "Bruttoeinsparung/Jahr"), value: money(item.gross) },
                  { name: tr("Operating cost / yr", "Betriebskosten/Jahr"), value: money(item.operating) },
                  { name: t("reductionPage.costPerTonne"), value: money(item.costPerTonne) },
                  { name: t("reductionPage.lifetimeReduction"), value: item.lifetimeReduction === null ? "—" : decimal(item.lifetimeReduction) + " tCO₂e" },
                  { name: t("reductionPage.difficulty"), value: difficultyLabel(item.difficulty) },
                  { name: tr("Source", "Quelle"), value: item.source },
                ].map(d => <div key={d.name}><p className="text-xs text-[#aeb9ae]">{d.name}</p><p className="mt-1 text-sm font-semibold">{d.value}</p></div>)}</div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#303832] pt-3"><p className="text-xs text-[#aeb9ae]">{tr("Simple payback = one-time cost ÷ annual net savings. Estimates are not verified results.", "Einfache Amortisation = einmalige Kosten ÷ jährliche Nettoeinsparung. Schätzungen sind keine verifizierten Ergebnisse.")}</p>
                  {onStatusChange && item.status !== "completed" && <button type="button" disabled={saving} onClick={() => void onStatusChange(item.id, item.status === "planned" ? "in_progress" : "completed").catch(() => undefined)} className="decision-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50">{item.status === "planned" ? <Clock3 className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}{item.status === "planned" ? t("reductionPage.startInitiative") : t("reductionPage.markCompleted")}</button>}</div>
              </div></td></tr>}
            </Fragment>;
          })}</tbody>
        </table>
      </div> : <div className="mt-5 rounded-xl border border-[#343c35] bg-[#171e18] p-6 text-center text-sm text-[#aeb9ae]">{initiatives.length ? tr("No initiatives match these filters.", "Keine Maßnahmen entsprechen diesen Filtern.") : tr("No initiatives yet. Add one to compare costs and savings.", "Noch keine Maßnahmen. Fügen Sie eine hinzu, um Kosten und Einsparungen zu vergleichen.")}</div>}
      <p className="mt-4 text-xs text-[#a3ada5]">{tr("All monetary figures are estimated EUR. Completed status does not establish realized savings. A dash means a value is unavailable or payback cannot be calculated.", "Alle Beträge sind geschätzte EUR-Werte. Abgeschlossen bedeutet nicht realisierte Einsparungen. Ein Strich steht für einen nicht verfügbaren Wert oder eine nicht berechenbare Amortisation.")}</p>
    </section>
  </div>;
}

function InitiativeForm({ onSave, onCancel, saving }: { onSave: (item: ReductionInitiative) => Promise<void>; onCancel: () => void; saving: boolean }) {
  const { t, locale } = useLocale();
  const tr = (en: string, de: string) => locale === "de" ? de : en;
  const [form, setForm] = useState({name:"",category:"Procurement",reduction:"0",cost:"0",gross:"0",running:"0",years:"10",difficulty:"medium"});
  const set = (key: keyof typeof form, value: string) => setForm(prev => ({...prev,[key]:value}));
  const [failure, setFailure] = useState(false);
  const inputs = [
    {key:"reduction" as const, name:t("reductionPage.reductionPerYear")},
    {key:"cost" as const, name:tr("One-time implementation cost (€)", "Einmalige Umsetzungskosten (€)")},
    {key:"gross" as const, name:t("decision.grossSavings")},
    {key:"running" as const, name:t("decision.annualOperatingCost")},
    {key:"years" as const, name:tr("Expected lifetime (years)", "Erwartete Lebensdauer (Jahre)")},
  ];
  const valid = form.name.trim().length > 0 && inputs.every(({key}) => form[key].trim() !== "" && Number.isFinite(Number(form[key])) && Number(form[key]) >= (key === "years" ? 1 : 0)) && (Number(form.reduction) > 0 || Number(form.gross) > 0);
  return <form className={panel + " space-y-4"} onSubmit={async e => {
    e.preventDefault(); if (!valid || saving) return; setFailure(false);
    try { await onSave({ id:"init-" + crypto.randomUUID(), name:form.name.trim(), category:form.category, source:"User", implementationCost:Number(form.cost), annualOperatingCost:Number(form.running), annualFinancialSaving:Number(form.gross), annualEmissionReductionTCO2e:Number(form.reduction), implementationDate:new Date().toISOString().slice(0,10), confidence:0, status:"planned", expectedLifetimeYears:Number(form.years), difficulty:form.difficulty as ReductionInitiative["difficulty"] }); } catch { setFailure(true); }
  }}>
    <h2 className="text-lg font-semibold">{t("reductionPage.addInitiative")}</h2>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className="sm:col-span-2"><label htmlFor="op-name" className="mb-1.5 block text-xs text-[#c4cdc3]">{t("reductionPage.name")}</label><input className={field} id="op-name" required value={form.name} onChange={e => set("name",e.target.value)} placeholder={t("reductionPage.namePlaceholder")} /></div>
      <div><label htmlFor="op-new-category" className="mb-1.5 block text-xs text-[#c4cdc3]">{t("decision.category")}</label><select className={field} id="op-new-category" value={form.category} onChange={e => set("category",e.target.value)}>{["Procurement","Energy","Logistics","Other"].map(c => <option key={c} value={c}>{t("decision.categories." + c.toLowerCase())}</option>)}</select></div>
      <div><label htmlFor="op-difficulty" className="mb-1.5 block text-xs text-[#c4cdc3]">{t("reductionPage.difficulty")}</label><select className={field} id="op-difficulty" value={form.difficulty} onChange={e => set("difficulty",e.target.value)}>{[["low","low"],["medium","med"],["high","high"]].map(([v,k]) => <option key={v} value={v}>{t("reductionPage." + k)}</option>)}</select></div>
      {inputs.map(({key,name}) => <div key={key}><label className="mb-1.5 block text-xs text-[#c4cdc3]" htmlFor={"op-new-" + key}>{name}</label><input className={field} type="number" required step="any" min={key === "years" ? 1 : 0} id={"op-new-" + key} value={form[key]} onChange={e => set(key,e.target.value)} /></div>)}
    </div>
    <p className="text-xs text-[#aeb9ae]">{t("decision.estimatedNote")} {tr("Enter an annual saving or an annual CO₂ reduction.", "Geben Sie eine jährliche Einsparung oder CO₂-Reduktion ein.")}</p>
    {failure && <p role="alert" className="text-sm text-[#efc68c]">{tr("The initiative could not be saved. Please try again.", "Die Maßnahme konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.")}</p>}
    <div className="flex gap-3"><button type="submit" disabled={!valid || saving} className="decision-primary rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{saving ? t("common.saving") : t("common.save")}</button><button type="button" onClick={onCancel} className="decision-secondary rounded-xl px-4 py-2.5 text-sm font-semibold">{t("common.cancel")}</button></div>
  </form>;
}
