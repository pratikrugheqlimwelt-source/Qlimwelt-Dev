"use client";

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { ArrowRight, Building2, CheckCircle2, ChevronDown, CircleDollarSign, Leaf, Plus, Search, ShieldAlert, UsersRound } from "lucide-react";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { useLocale } from "@/components/i18n/locale-provider";
import { buildSupplierPortfolio, formatBusinessEuro } from "@/lib/business-overview";
import type { EmissionActivity, ReductionInitiative, Supplier } from "@/types/carbon";

const panel = "decision-panel min-w-0 rounded-2xl border p-5";
const field = "decision-field min-h-10 w-full rounded-xl border px-3 py-2 text-sm";
const primary = "decision-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50";
const secondary = "decision-secondary inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold disabled:opacity-50";
type Row = ReturnType<typeof buildSupplierPortfolio>["rows"][number];

export function SuppliersPage() {
  const dashboard = useDashboard();
  return <SuppliersContent suppliers={dashboard.suppliers} initiatives={dashboard.reductionInitiatives} activities={dashboard.activities}
    loading={dashboard.loading} saving={dashboard.saving} facilityName={dashboard.facilities[0]?.name} onAdd={dashboard.addSupplier}
    onLog={dashboard.logSupplierEmissions} />;
}

/** The preview passes synthetic data and no mutation callbacks. */
export function SuppliersContent({ suppliers, initiatives, activities, loading = false, saving = false, onAdd, onLog, facilityName,
  opportunitiesHref = "/dashboard/reduction-planner" }: {
  suppliers: Supplier[]; initiatives: ReductionInitiative[]; activities: EmissionActivity[];
  loading?: boolean; saving?: boolean; facilityName?: string;
  onAdd?: (supplier: Supplier) => Promise<void>;
  onLog?: (supplier: Supplier, period: string) => Promise<void>;
  opportunitiesHref?: string;
}) {
  const { locale, t } = useLocale();
  const tr = (en: string, de: string) => locale === "de" ? de : en;
  const fmt = new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-IE", { maximumFractionDigits: 1 });
  const num = (value: number | null) => value === null ? "—" : fmt.format(value);
  const portfolio = useMemo(() => buildSupplierPortfolio(suppliers, initiatives, activities), [suppliers, initiatives, activities]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [qualityFilter, setQualityFilter] = useState<"all" | "review" | "adequate">("all");
  const [sort, setSort] = useState<"review" | "emissions" | "name">("review");
  const [selected, setSelected] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const categories = [...new Set(portfolio.rows.map(r => r.category))].sort();
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return portfolio.rows.filter(r => (category === "all" || r.category === category) &&
      (qualityFilter === "all" || (qualityFilter === "review" ? r.requiresReview : !r.requiresReview)) &&
      (!q || (r.name + " " + r.category + " " + r.country).toLowerCase().includes(q)))
      .sort((a,b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "emissions" ? (b.emissions ?? -1) - (a.emissions ?? -1) : (a.quality ?? -1) - (b.quality ?? -1));
  }, [portfolio, category, qualityFilter, search, sort]);
  const compared = selected.map(id => portfolio.rows.find(r => r.id === id)).filter((r): r is Row => !!r);
  const metrics = [
    { title: tr("Supplier network", "Lieferantennetzwerk"), value: num(portfolio.total), note: tr("Registered suppliers", "Erfasste Lieferanten"), icon: UsersRound },
    { title: tr("Suppliers to review", "Lieferanten zur Prüfung"), value: num(portfolio.review), note: tr("Data quality below 60% or invalid / missing", "Datenqualität unter 60 % oder ungültig / fehlend"), icon: ShieldAlert },
    { title: tr("Recorded supplier emissions", "Erfasste Lieferantenemissionen"), value: num(portfolio.rows.length === portfolio.missingEmissions ? null : portfolio.knownEmissions) + (portfolio.rows.length === portfolio.missingEmissions ? "" : " tCO₂e"), note: tr("Master data, not inventory total", "Stammdaten, keine Inventarsumme"), icon: Leaf },
    { title: tr("Procurement savings potential", "Einsparpotenzial im Einkauf"), value: formatBusinessEuro(portfolio.procurementSavings, locale), note: tr(String(portfolio.procurementCount) + " open initiatives · annual net estimate", String(portfolio.procurementCount) + " offene Maßnahmen · jährliche Nettoschätzung"), icon: CircleDollarSign },
  ];
  const needs = portfolio.review - portfolio.missingQuality;
  const adequate = portfolio.total - portfolio.review;
  const qualityGroups = [
    { label: tr("Meets review threshold", "Erfüllt Prüfgrenze"), count: adequate, color: "#82d653", filter: "adequate" as const },
    { label: tr("Below 60%", "Unter 60 %"), count: needs, color: "#e7ad62", filter: "review" as const },
    { label: tr("Missing / invalid", "Fehlend / ungültig"), count: portfolio.missingQuality, color: "#85928a", filter: "review" as const },
  ];
  const toggle = (id: string) => setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 2 ? [...prev,id] : prev);
  const status = (r: Row) => r.requiresReview ? tr("Review needed", "Prüfung erforderlich") : tr("Threshold met", "Prüfgrenze erfüllt");
  if (loading) return <div className={panel} role="status">{t("common.loading")}</div>;

  return <div className="decision-overview space-y-5 text-[#eff4ed]">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-[clamp(1.85rem,3vw,2.5rem)] font-semibold tracking-[-0.045em]">{tr("Supplier intelligence", "Lieferantenanalyse")}</h1>
        <p className="mt-1.5 text-sm text-[#aeb9ae]">{tr("Compare suppliers, prioritize data reviews and connect purchasing decisions to savings.", "Lieferanten vergleichen, Datenprüfungen priorisieren und Einkaufsentscheidungen mit Einsparungen verknüpfen.")}</p>
      </div>
      {onAdd ? <button type="button" className={primary} onClick={() => setShowForm(v => !v)} aria-expanded={showForm}><Plus className="h-4 w-4" />{t("resourcesPage.addSupplier")}</button>
      : <Link href="/dashboard/suppliers" className={secondary}>{tr("Open workspace to add suppliers", "Zum Arbeitsbereich für neue Lieferanten")}<ArrowRight className="h-4 w-4" /></Link>}
    </header>
    {showForm && onAdd && <SupplierForm onSave={async item => { await onAdd(item); setShowForm(false); }} onCancel={() => setShowForm(false)} saving={saving} />}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(({title,value,note,icon:Icon},i) => <section key={title} className={panel + " flex min-h-[156px] flex-col justify-between gap-3 " + (i === 3 ? "decision-savings-hero" : "")}>
        <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium text-[#c4cdc3]">{title}</p><span className={"rounded-xl border p-2 " + (i === 1 && portfolio.review ? "border-[#705536] bg-[#392e1d] text-[#edbb7a]" : "border-[#405b38] bg-[#263a25] text-[#a7e984]")}><Icon className="h-5 w-5" aria-hidden /></span></div>
        <div><p className={"break-words font-semibold leading-tight tracking-[-0.045em] tabular-nums " + (i === 3 ? "text-[clamp(1.85rem,3vw,2.75rem)] text-[#e1fbd3]" : "text-[clamp(1.5rem,2.3vw,2.15rem)] text-white")}>{value}</p><p className="mt-2 text-xs text-[#aeb9ae]">{note}</p></div>
      </section>)}
    </div>
    <section className="decision-insight flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4">
      <div className="flex min-w-0 items-start gap-3"><Building2 className="mt-0.5 h-5 w-5 shrink-0 text-[#9be476]" aria-hidden /><div>
        <h2 className="font-semibold">{tr("Purchasing decisions", "Einkaufsentscheidungen")}</h2>
        <p className="mt-1 text-xs leading-relaxed text-[#b4c4b1]">{tr("Procurement savings come from recorded initiatives, not supplier invoices. Supplier spend, unit price and delivery performance are not connected yet.", "Einkaufseinsparungen stammen aus erfassten Maßnahmen, nicht aus Lieferantenrechnungen. Ausgaben, Stückpreise und Lieferleistung sind noch nicht angebunden.")}</p>
      </div></div>
      <Link className={primary + " shrink-0"} href={opportunitiesHref}>{tr("Review savings initiatives", "Einsparmaßnahmen prüfen")}<ArrowRight className="h-4 w-4" /></Link>
    </section>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={panel}>
        <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{tr("Supplier data readiness", "Lieferantendatenqualität")}</h2><p className="mt-1 text-xs text-[#a3ada5]">{tr("Quality flags indicate where to review data, not disruption risk.", "Qualitätshinweise zeigen Prüfbedarf, kein Ausfallrisiko.")}</p></div></div>
        {portfolio.total > 0 ? <div className="mt-4 flex flex-wrap items-center gap-5">
          <div className="flex h-[124px] w-[124px] shrink-0 items-center justify-center rounded-full" style={{background:"conic-gradient(#82d653 0% " + adequate/portfolio.total*100 + "%, #e7ad62 " + adequate/portfolio.total*100 + "% " + (adequate+needs)/portfolio.total*100 + "%, #85928a " + (adequate+needs)/portfolio.total*100 + "% 100%)"}}>
            <div className="flex h-[94px] w-[94px] flex-col items-center justify-center rounded-full bg-[#1c231e]"><span className="text-3xl font-semibold tabular-nums">{num(portfolio.review)}</span><span className="text-xs text-[#c0c8be]">{tr("to review", "zur Prüfung")}</span></div>
          </div>
          <div className="min-w-[160px] flex-1 space-y-3">{qualityGroups.map(g => <div key={g.label} className="flex items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2 text-[#c4cdc3]"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{backgroundColor:g.color}} aria-hidden />{g.label}</span><span className="font-semibold tabular-nums">{g.count}</span></div>)}</div>
        </div> : <p className="mt-5 text-sm text-[#aeb9ae]">{t("decision.noSupplierData")}</p>}
        <button type="button" className={secondary + " mt-4"} onClick={() => { setQualityFilter("review"); setCategory("all"); setSearch(""); }} disabled={!portfolio.review}>{tr("Show suppliers needing review", "Lieferanten mit Prüfbedarf anzeigen")}<ArrowRight className="h-4 w-4" /></button>
      </section>
      <section className={panel}>
        <h2 className="text-lg font-semibold">{tr("Recorded emissions by category", "Erfasste Emissionen nach Kategorie")}</h2>
        <p className="mt-1 text-xs text-[#a3ada5]">{tr("Reported master values, not a like-for-like carbon-intensity comparison.", "Erfasste Stammdaten, kein vergleichbarer CO₂-Intensitätsvergleich.")}</p>
        {portfolio.categories.length ? <div className="mt-5 space-y-3">{portfolio.categories.map(c => <div key={c.category}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm"><span className="break-words text-[#c4cdc3]">{c.category}</span><span className="shrink-0 font-semibold tabular-nums">{num(c.value)} tCO₂e</span></div>
          <div className="h-2 rounded-full bg-[#343b35]" aria-hidden><div className="h-full rounded-full bg-[#82d653]" style={{width:(portfolio.knownEmissions > 0 ? c.value / portfolio.knownEmissions *100 : 0) + "%"}} /></div>
        </div>)}</div> : <p className="mt-5 text-sm text-[#aeb9ae]">{tr("No valid supplier emission values recorded.", "Keine gültigen Lieferantenemissionen erfasst.")}</p>}
        {portfolio.missingEmissions > 0 && <p className="mt-4 text-xs text-[#edbb7a]">{portfolio.missingEmissions} {tr("supplier records have missing or invalid emission values.", "Lieferantendatensätze ohne gültige Emissionswerte.")}</p>}
      </section>
    </div>
    {compared.length > 0 && <section aria-label={tr("Supplier comparison", "Lieferantenvergleich")} className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">{tr("Supplier comparison", "Lieferantenvergleich")}</h2><p className="mt-1 text-xs text-[#aeb9ae]">{tr("Select up to two suppliers. Absolute emissions depend on volume, scope and reporting boundaries.", "Bis zu zwei Lieferanten auswählen. Absolute Emissionen hängen von Menge, Umfang und Berichtsgrenzen ab.")}</p></div><button className={secondary} type="button" onClick={() => setSelected([])}>{tr("Clear comparison", "Vergleich löschen")}</button></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{compared.map(r => <div key={r.id} className="rounded-xl border border-[#414f40] bg-[#171e18] p-4">
        <p className="font-semibold">{r.name}</p><p className="mt-1 text-xs text-[#aeb9ae]">{r.country} · {r.category}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-[#aeb9ae]">{tr("Recorded emissions", "Erfasste Emissionen")}</dt><dd className="mt-1 font-semibold">{num(r.emissions)}{r.emissions !== null ? " tCO₂e" : ""}</dd></div><div><dt className="text-xs text-[#aeb9ae]">{t("resourcesPage.dataQuality")}</dt><dd className="mt-1 font-semibold">{num(r.quality)}{r.quality !== null ? "%" : ""}</dd></div><div className="col-span-2"><dt className="text-xs text-[#aeb9ae]">{tr("Review status", "Prüfstatus")}</dt><dd className={"mt-1 font-semibold " + (r.requiresReview ? "text-[#edbb7a]" : "text-[#a8e986]")}>{status(r)}</dd></div></dl>
      </div>)}</div>
      {compared.length === 1 && <p className="mt-3 text-xs text-[#aeb9ae]">{tr("Select one more supplier to compare.", "Einen weiteren Lieferanten zum Vergleich auswählen.")}</p>}
      <p className="mt-3 text-xs text-[#edbb7a]">{tr("Price, spend, volumes and delivery performance are unavailable. This is not a supplier-selection ranking.", "Preise, Ausgaben, Mengen und Lieferleistung sind nicht verfügbar. Dies ist keine Rangliste zur Lieferantenauswahl.")}</p>
    </section>}
    <section className={panel}>
      <div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-lg font-semibold">{tr("Supplier directory", "Lieferantenverzeichnis")}</h2><p className="mt-1 text-xs text-[#aeb9ae]">{tr("Filter records, compare suppliers and review inventory posting details.", "Datensätze filtern, Lieferanten vergleichen und Inventarbuchungen prüfen.")}</p></div><p className="text-sm text-[#aeb9ae]">{visible.length} / {portfolio.total} {tr("suppliers", "Lieferanten")} · {selected.length}/2 {tr("selected", "ausgewählt")}</p></div>
      <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div><label className="mb-1.5 block text-xs text-[#b4c1b5]" htmlFor="sup-search">{tr("Search suppliers", "Lieferanten suchen")}</label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-[#9cab9e]" aria-hidden /><input id="sup-search" className={field+" pl-9"} placeholder={tr("Name, country, category", "Name, Land, Kategorie")} value={search} onChange={e => setSearch(e.target.value)} /></div></div>
        <div><label className="mb-1.5 block text-xs text-[#b4c1b5]" htmlFor="sup-category">{t("resourcesPage.category")}</label><select id="sup-category" className={field} value={category} onChange={e => setCategory(e.target.value)}><option value="all">{tr("All categories", "Alle Kategorien")}</option>{categories.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
        <div><label className="mb-1.5 block text-xs text-[#b4c1b5]" htmlFor="sup-review">{tr("Review status", "Prüfstatus")}</label><select id="sup-review" className={field} value={qualityFilter} onChange={e => setQualityFilter(e.target.value as typeof qualityFilter)}><option value="all">{tr("All suppliers", "Alle Lieferanten")}</option><option value="review">{tr("Review needed", "Prüfung erforderlich")}</option><option value="adequate">{tr("Threshold met", "Prüfgrenze erfüllt")}</option></select></div>
        <div><label className="mb-1.5 block text-xs text-[#b4c1b5]" htmlFor="sup-sort">{tr("Sort by", "Sortieren nach")}</label><select id="sup-sort" className={field} value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="review">{tr("Lowest data quality", "Niedrigste Datenqualität")}</option><option value="emissions">{tr("Highest recorded emissions", "Höchste erfasste Emissionen")}</option><option value="name">{tr("Supplier name", "Lieferantenname")}</option></select></div>
      </div>
      {visible.length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-[#39423a] text-xs text-[#aeb9ae]"><tr><th scope="col" className="w-16 pb-3 pr-3 font-medium">{tr("Compare", "Vergleich")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("resourcesPage.supplier")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("resourcesPage.country")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("resourcesPage.scope3Tco2e")}</th><th scope="col" className="pb-3 pr-3 font-medium">{t("resourcesPage.dataQuality")}</th><th scope="col" className="pb-3 pr-3 font-medium">{tr("Review status", "Prüfstatus")}</th><th scope="col" className="pb-3 font-medium">{tr("Details", "Details")}</th></tr></thead>
        <tbody>{visible.map(r => <Fragment key={r.id}><tr className="border-b border-[#343c35]">
          <td className="py-3 pr-3"><input type="checkbox" className="h-4 w-4 accent-[#82d653]" aria-label={tr("Compare ", "Vergleichen: ") + r.name} checked={selected.includes(r.id)} disabled={selected.length === 2 && !selected.includes(r.id)} onChange={() => toggle(r.id)} /></td>
          <th scope="row" className="py-3.5 pr-3 font-medium"><span className="block text-[#f1f4ef]">{r.name}</span><span className="mt-0.5 block text-xs font-normal text-[#a3ada5]">{r.category}</span></th>
          <td className="py-3.5 pr-3">{r.country}</td><td className="whitespace-nowrap py-3.5 pr-3 tabular-nums">{num(r.emissions)}</td>
          <td className="py-3.5 pr-3"><span className="font-medium tabular-nums">{num(r.quality)}{r.quality !== null ? "%" : ""}</span>{r.quality !== null && <div className="mt-1 h-1.5 w-20 rounded-full bg-[#343c35]" aria-hidden><div className={"h-full rounded-full "+(r.requiresReview ? "bg-[#e7ad62]" : "bg-[#82d653]")} style={{width:r.quality+"%"}} /></div>}</td>
          <td className="py-3.5 pr-3"><span className={"inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium " + (r.requiresReview ? "border-[#695334] bg-[#392f20] text-[#efc68c]" : "border-[#47613e] bg-[#293e25] text-[#b5ef86]")}>{r.requiresReview ? <ShieldAlert className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}{status(r)}</span></td>
          <td className="py-3.5"><button type="button" aria-expanded={expanded === r.id} aria-label={tr("Details for ", "Details für ") + r.name} className="decision-secondary rounded-lg p-2" onClick={() => setExpanded(expanded === r.id ? null : r.id)}><ChevronDown className={"h-4 w-4 " + (expanded === r.id ? "rotate-180" : "")} /></button></td>
        </tr>{expanded === r.id && <tr className="border-b border-[#343c35]"><td colSpan={7} className="py-3"><SupplierDetail row={r} onLog={onLog} saving={saving} facilityName={facilityName} /></td></tr>}</Fragment>)}</tbody>
      </table></div> : <p className="mt-5 rounded-xl border border-[#39423a] bg-[#171e18] p-5 text-center text-sm text-[#aeb9ae]">{suppliers.length ? tr("No suppliers match these filters.", "Keine Lieferanten entsprechen den Filtern.") : t("decision.noSupplierData")}</p>}
      <p className="mt-4 text-xs text-[#a3ada5]">{tr("Master records do not change calculated emissions until explicitly added to the inventory. Quality status is not an audit or operational risk rating.", "Stammdaten verändern berechnete Emissionen erst nach expliziter Inventarbuchung. Der Qualitätsstatus ist keine Prüfung oder betriebliche Risikobewertung.")}</p>
    </section>
  </div>;
}

function SupplierDetail({row, onLog, saving, facilityName}: {row: Row; onLog?: (supplier: Supplier, period: string) => Promise<void>; saving: boolean; facilityName?: string}) {
  const { locale, t } = useLocale();
  const tr = (en: string, de: string) => locale === "de" ? de : en;
  const [period, setPeriod] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [failure, setFailure] = useState(false);
  const alreadyPosted = row.postedPeriods.includes(period);
  const valid = !!facilityName && row.emissions !== null && row.emissions > 0 && row.quality !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(period) && !alreadyPosted && confirmed;
  return <div className="rounded-xl border border-[#384339] bg-[#171e18] p-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{tr("Inventory posting details", "Inventarbuchungsdetails")}</p><p className="mt-1 text-xs text-[#aeb9ae]">{tr("Linked reporting months: ", "Verknüpfte Berichtsmonate: ")}{row.postedPeriods.length ? row.postedPeriods.join(", ") : tr("None", "Keine")}</p></div>
      <span className="text-xs text-[#aeb9ae]">{tr("Supplier master record", "Lieferantenstammdatensatz")}</span></div>
    {onLog ? <div className="mt-4 border-t border-[#303832] pt-3">
      {facilityName ? <p className="text-xs text-[#aeb9ae]">{tr("The existing inventory workflow posts the recorded amount to Scope 3, Category 1, allocated to ", "Der bestehende Inventarprozess bucht den erfassten Betrag in Scope 3, Kategorie 1, zugeordnet zu ")}{facilityName}.</p> : <p className="text-xs text-[#edbb7a]">{tr("Add a facility before posting supplier emissions.", "Vor der Buchung von Lieferantenemissionen einen Standort hinzufügen.")}</p>}
      <div className="mt-3 flex flex-wrap items-end gap-3"><div><label htmlFor={"sup-period-"+row.id} className="mb-1.5 block text-xs text-[#b4c1b5]">{tr("Reporting month", "Berichtsmonat")}</label><input id={"sup-period-"+row.id} type="month" className={field} value={period} onChange={e => {setPeriod(e.target.value);setConfirmed(false);setFailure(false);}} /></div>
        <label className="flex min-w-0 items-start gap-2 pb-2 text-xs text-[#c4cdc3]"><input type="checkbox" className="mt-0.5 accent-[#82d653]" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />{tr("I confirm the full recorded amount belongs to this month and category.", "Ich bestätige, dass der volle erfasste Betrag diesem Monat und dieser Kategorie zugeordnet ist.")}</label>
        <button type="button" className={primary} disabled={!valid || saving} onClick={async () => { if (!valid || saving) return; setFailure(false); try {await onLog(row,period); setConfirmed(false);} catch {setFailure(true);} }}>{t("resourcesPage.addToInventory")}</button>
      </div>
      {alreadyPosted && <p className="mt-2 text-xs text-[#edbb7a]">{tr("This supplier already has a linked Scope 3 record for this month. Review the inventory before posting again.", "Für diesen Lieferanten existiert bereits ein verknüpfter Scope-3-Datensatz in diesem Monat. Inventar vor erneuter Buchung prüfen.")}</p>}
      {failure && <p role="alert" className="mt-2 text-xs text-[#edbb7a]">{tr("Could not post to inventory. Please try again.", "Inventarbuchung fehlgeschlagen. Bitte erneut versuchen.")}</p>}
    </div> : <p className="mt-3 text-xs text-[#aeb9ae]">{tr("Posting to the emissions inventory requires sign-in.", "Die Buchung im Emissionsinventar erfordert eine Anmeldung.")}</p>}
  </div>;
}

function SupplierForm({onSave,onCancel,saving}: {onSave:(supplier:Supplier)=>Promise<void>;onCancel:()=>void;saving:boolean}) {
  const { t, locale } = useLocale();
  const tr = (en: string, de: string) => locale === "de" ? de : en;
  const [form,setForm] = useState({name:"",country:"",category:"",emissions:"",quality:""});
  const [failure,setFailure] = useState(false);
  const valid = [form.name,form.country,form.category,form.emissions,form.quality].every(v=>!!v.trim()) &&
    Number.isFinite(Number(form.emissions)) && Number(form.emissions)>=0 && Number.isFinite(Number(form.quality)) && Number(form.quality)>=0 && Number(form.quality)<=100;
  return <form className={panel+" space-y-4"} onSubmit={async e=>{ e.preventDefault(); if(!valid||saving) return; setFailure(false); try { await onSave({id:"sup-"+crypto.randomUUID(),name:form.name.trim(),country:form.country.trim(),category:form.category.trim(),scope3TCO2e:Number(form.emissions),dataQualityScore:Number(form.quality),influenceScore:0,reductionOpportunity:0}); } catch {setFailure(true);} }}>
    <h2 className="text-lg font-semibold">{t("resourcesPage.addSupplier")}</h2>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[
      {key:"name",label:t("resourcesPage.name")},{key:"country",label:t("resourcesPage.country")},{key:"category",label:t("resourcesPage.category")},{key:"emissions",label:t("resourcesPage.scope3Tco2e")},{key:"quality",label:tr("Data quality score (%)", "Datenqualität (%)")}
    ].map(({key,label})=>{const k=key as keyof typeof form; const numeric=k==="quality"||k==="emissions"; return <div key={key}><label className="mb-1.5 block text-xs text-[#c4cdc3]" htmlFor={"sup-new-"+key}>{label}</label><input className={field} id={"sup-new-"+key} required type={numeric?"number":"text"} min={numeric?0:undefined} max={k==="quality"?100:undefined} step={numeric?"any":undefined} value={form[k]} onChange={e=>setForm(prev=>({...prev,[k]:e.target.value}))} /></div>;})}</div>
    <p className="text-xs text-[#aeb9ae]">{tr("Enter your recorded emission value and assessed quality (0–100). Use zero only if the recorded emission value is zero; a quality score of zero means not assessed. Saving a supplier does not post emissions.", "Erfassten Emissionswert und bewertete Qualität (0–100) eingeben. Null nur bei einem erfassten Emissionswert von null; Datenqualität null bedeutet nicht bewertet. Speichern bucht keine Emissionen.")}</p>
    {failure&&<p role="alert" className="text-sm text-[#edbb7a]">{tr("Could not save the supplier. Please try again.", "Lieferant konnte nicht gespeichert werden. Bitte erneut versuchen.")}</p>}
    <div className="flex gap-3"><button type="submit" className={primary} disabled={!valid||saving}>{saving?t("common.saving"):t("common.save")}</button><button type="button" className={secondary} onClick={onCancel}>{t("common.cancel")}</button></div>
  </form>;
}
