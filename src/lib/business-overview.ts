import type { EmissionActivity, Facility, ReductionInitiative, Supplier, Vehicle } from "@/types/carbon";

/** Financial estimates are not actual savings, and quality flags are not risk predictions. */
export function buildBusinessOverview(
  initiatives: ReductionInitiative[],
  suppliers: Supplier[],
  activities: EmissionActivity[],
) {
  const opportunities = initiatives
    .filter((initiative) => initiative.status !== "completed")
    .map((initiative) => ({
      ...initiative,
      netAnnualSaving: initiative.annualFinancialSaving - initiative.annualOperatingCost,
    }))
    .filter((initiative) => Number.isFinite(initiative.netAnnualSaving) && initiative.netAnnualSaving > 0)
    .sort((a, b) => b.netAnnualSaving - a.netAnnualSaving);

  const categories = new Map<string, number>();
  for (const initiative of opportunities) {
    const category = initiative.category.trim() || "Other";
    categories.set(category, (categories.get(category) ?? 0) + initiative.netAnnualSaving);
  }

  const suppliersToReview = suppliers
    .filter((supplier) => supplierNeedsReview(supplier))
    .sort((a, b) => (validSupplierQuality(a.dataQualityScore) ?? -1) - (validSupplierQuality(b.dataQualityScore) ?? -1));

  const estimatedRecords = activities.filter(activityNeedsQualityReview);
  const unverifiedRecords = activities.filter((activity) => activity.evidenceStatus !== "verified");

  return {
    opportunities,
    estimatedAnnualSavings: opportunities.reduce((sum, item) => sum + item.netAnnualSaving, 0),
    savingsByCategory: [...categories].map(([category, value]) => ({ category, value })).sort((a, b) => b.value - a.value),
    completedCount: initiatives.filter((initiative) => initiative.status === "completed").length,
    suppliersToReview,
    estimatedRecords,
    unverifiedRecords,
  };
}

/** Use the application's existing EUR-valued initiative model, not the legacy USD formatter. */
export function formatBusinessEuro(value: number, locale: "en" | "de") {
  return new Intl.NumberFormat(locale === "de" ? "de-DE" : "en-IE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);
}


/** Financial or carbon fields that are absent or invalid must not become a fabricated zero. */
const validNonNegative = (value: number): number | null => Number.isFinite(value) && value >= 0 ? value : null;

export function buildOpportunityPortfolio(initiatives: ReductionInitiative[]) {
  const rows = initiatives.map((initiative) => {
    const gross = validNonNegative(initiative.annualFinancialSaving);
    const operating = validNonNegative(initiative.annualOperatingCost);
    const implementation = validNonNegative(initiative.implementationCost);
    const reduction = validNonNegative(initiative.annualEmissionReductionTCO2e);
    const years = validNonNegative(initiative.expectedLifetimeYears);
    const netSaving = gross !== null && operating !== null ? gross - operating : null;
    const paybackYears = netSaving !== null && netSaving > 0 && implementation !== null ? implementation / netSaving : null;
    const lifetimeReduction = reduction !== null && years !== null && years > 0 ? reduction * years : null;
    const costPerTonne = lifetimeReduction !== null && lifetimeReduction > 0 && implementation !== null ? implementation / lifetimeReduction : null;
    return { ...initiative, gross, operating, implementation, reduction, netSaving, paybackYears, lifetimeReduction, costPerTonne };
  });
  const open = rows.filter((item) => item.status !== "completed");
  const savingsRows = open.filter((item) => item.netSaving !== null && item.netSaving > 0);
  const summary = buildBusinessOverview(savingsRows, [], []);
  return {
    rows,
    openCount: open.length,
    estimatedAnnualSavings: savingsRows.reduce((sum, item) => sum + (item.netSaving ?? 0), 0),
    // Summaries align the cost and savings population; no completed initiatives are counted.
    implementationCost: savingsRows.some((item) => item.implementation === null) ? null : savingsRows.reduce((sum, item) => sum + (item.implementation ?? 0), 0),
    annualReduction: open.some((item) => item.reduction === null) ? null : open.reduce((sum, item) => sum + (item.reduction ?? 0), 0),
    plannedCount: rows.filter((item) => item.status === "planned").length,
    inProgressCount: rows.filter((item) => item.status === "in_progress").length,
    completedCount: rows.filter((item) => item.status === "completed").length,
    savingsByCategory: summary.savingsByCategory,
  };
}

/** Supplier master data is not calculated inventory or a disruption-risk prediction. */
export function validSupplierQuality(value: number): number | null {
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

export function supplierNeedsReview(supplier: Supplier): boolean {
  const score = validSupplierQuality(supplier.dataQualityScore);
  return score === null || score < 60;
}

export function buildSupplierPortfolio(suppliers: Supplier[], initiatives: ReductionInitiative[], activities: EmissionActivity[]) {
  const rows = suppliers.map(supplier => ({
    ...supplier,
    quality: validSupplierQuality(supplier.dataQualityScore),
    emissions: validNonNegative(supplier.scope3TCO2e),
    requiresReview: supplierNeedsReview(supplier),
    postedPeriods: [...new Set(activities.filter(a => a.scope === "scope3" && a.resourceId === supplier.id).map(a => a.period))].sort(),
  }));
  const byCategory = new Map<string, number>();
  for (const row of rows) {
    if (row.emissions === null) continue;
    const category = row.category.trim() || "Other";
    byCategory.set(category, (byCategory.get(category) ?? 0) + row.emissions);
  }
  const procurement = buildOpportunityPortfolio(initiatives.filter(i => i.category.trim().toLowerCase() === "procurement"));
  return {
    rows,
    total: rows.length,
    review: rows.filter(r => r.requiresReview).length,
    missingQuality: rows.filter(r => r.quality === null).length,
    missingEmissions: rows.filter(r => r.emissions === null).length,
    knownEmissions: rows.filter(r => r.emissions !== null).reduce((sum, r) => sum + (r.emissions ?? 0), 0),
    categories: [...byCategory].map(([category, value]) => ({ category, value })).sort((a,b) => b.value - a.value),
    procurementSavings: procurement.estimatedAnnualSavings,
    procurementCount: procurement.rows.filter(r => r.status !== "completed" && r.netSaving !== null && r.netSaving > 0).length,
  };
}

export type ElectricityMethod = "location_based" | "market_based" | "other";

/** Raw activity quantities: do not apply the carbon calculation's conversion factor to energy units. */
export function electricityKwh(activity: EmissionActivity): number | null {
  const value = validNonNegative(activity.activityValue);
  if (value === null) return null;
  const unit = activity.activityUnit.trim().toLowerCase();
  return unit === "kwh" ? value : unit === "mwh" ? value * 1000 : unit === "gwh" ? value * 1_000_000 : null;
}

export function isPurchasedElectricity(activity: EmissionActivity) {
  return activity.scope === "scope2" && activity.category.trim().toLowerCase() === "purchased electricity";
}

export function buildEnergyPortfolio(activities: EmissionActivity[], facilities: Facility[], initiatives: ReductionInitiative[], year: string, facilityId: string, method: ElectricityMethod) {
  // Location and market reporting can describe the same electricity; never combine them automatically.
  const candidates = activities.filter(a => isPurchasedElectricity(a) && /^\d{4}-(0[1-9]|1[0-2])$/.test(a.period) &&
    (year === "all" || a.period.startsWith(year + "-")) && (facilityId === "all" || a.facilityId === facilityId) &&
    (method === "other" ? a.method !== "location_based" && a.method !== "market_based" : a.method === method));
  const records = candidates.map(activity => ({activity,kwh:electricityKwh(activity)}));
  const valid = records.filter(r => r.kwh !== null);
  const totalKwh = valid.length ? valid.reduce((sum,r)=>sum+(r.kwh??0),0) : null;
  const months = new Map<string, number>();
  for (const row of valid) months.set(row.activity.period,(months.get(row.activity.period)??0)+(row.kwh??0));
  const knownIds = new Set(facilities.map(f=>f.id));
  const facilityRows = facilities.filter(f=>facilityId==="all"||f.id===facilityId).map(f=>{
    const entries = valid.filter(r=>r.activity.facilityId===f.id);
    const kwh = entries.length ? entries.reduce((sum,r)=>sum+(r.kwh??0),0) : null;
    const months = new Set(entries.map(r=>r.activity.period)).size;
    return {...f,kwh,months,intensity:kwh!==null && Number.isFinite(f.floorAreaM2) && f.floorAreaM2>0 ? kwh/f.floorAreaM2 : null};
  });
  const unknown = valid.filter(r=>!knownIds.has(r.activity.facilityId));
  const selected = activities.filter(a => /^\d{4}-(0[1-9]|1[0-2])$/.test(a.period) && (year === "all" || a.period.startsWith(year + "-")) && (facilityId === "all" || a.facilityId === facilityId));
  const sumQuantities = (records: EmissionActivity[], convert: (a: EmissionActivity) => number | null) => { const values=records.map(convert).filter((v):v is number=>v!==null); return values.length?values.reduce((sum,v)=>sum+v,0):null; };
  const stationaryKwh = sumQuantities(selected.filter(a=>a.scope==="scope1"&&a.category.trim().toLowerCase()==="stationary combustion"),electricityKwh);
  const heatKwh = sumQuantities(selected.filter(a=>a.scope==="scope2"&&["purchased heat","purchased heating","purchased steam"].includes(a.category.trim().toLowerCase())&&(method==="other"?a.method!=="location_based"&&a.method!=="market_based":a.method===method)),electricityKwh);
  const mobileLitres = sumQuantities(selected.filter(a=>a.scope==="scope1"&&a.category.trim().toLowerCase()==="mobile combustion"),a=>["l","litre","liter","litres","liters"].includes(a.activityUnit.trim().toLowerCase())?validNonNegative(a.activityValue):null);
  const energy = buildOpportunityPortfolio(initiatives.filter(i=>i.category.trim().toLowerCase()==="energy"));
  return {
    totalKwh, stationaryKwh, heatKwh, mobileLitres, recordCount: valid.length, excludedCount: records.length-valid.length,
    flaggedCount: valid.filter(r=>r.activity.isEstimated || !Number.isFinite(r.activity.dataQualityScore) || r.activity.dataQualityScore<60).length,
    monthly:[...months].sort(([a],[b])=>a.localeCompare(b)).map(([period,kwh])=>({period,kwh})),
    facilityRows, unknownKwh: unknown.length ? unknown.reduce((sum,r)=>sum+(r.kwh??0),0) : null,
    savings:energy.estimatedAnnualSavings,
    opportunities:energy.rows.filter(r=>r.status!=="completed" && r.netSaving!==null && r.netSaving>0).length,
  };
}

export function estimateElectricityCost(kwh: number | null, tariff: number, reductionPct: number) {
  if (kwh===null || !Number.isFinite(kwh) || kwh<0 || !Number.isFinite(tariff) || tariff<0 || !Number.isFinite(reductionPct) || reductionPct<0 || reductionPct>100) return null;
  const base = kwh*tariff;
  return {base, saving:base*reductionPct/100, after:base*(1-reductionPct/100)};
}

/** Only single-fuel master values with an explicit factor can be posted by the fleet shortcut. */
export function fleetPostingValue(vehicle: Vehicle) {
  const fuel=validNonNegative(vehicle.fuelLitres), electricity=validNonNegative(vehicle.electricityKwh), factor=validNonNegative(vehicle.emissionFactor);
  if (fuel===null || electricity===null || factor===null || factor===0 || (fuel>0 && electricity>0) || (fuel===0 && electricity===0)) return null;
  const isElectric=electricity>0;
  return { isElectric, value:isElectric?electricity:fuel, factor, unit:isElectric?"kWh":"litre", tonnes:(isElectric?electricity:fuel)*factor/1000 };
}

/** Review flags describe recorded data gaps, not forecasts of business loss or disruption. */
export function activityNeedsQualityReview(activity: EmissionActivity) {
  const score=validSupplierQuality(activity.dataQualityScore);
  return activity.isEstimated || score===null || score<60;
}

export type InventoryReviewFlag = "quality" | "evidence" | "inputs" | "factor" | "factor_year" | "legacy_electricity" | "allocation";
export function activityReviewFlags(activity: EmissionActivity, facilityIds: ReadonlySet<string>): InventoryReviewFlag[] {
  const flags: InventoryReviewFlag[]=[];
  if (activityNeedsQualityReview(activity)) flags.push("quality");
  if (activity.evidenceStatus!=="verified") flags.push("evidence");
  if (validNonNegative(activity.activityValue)===null || validNonNegative(activity.emissionFactorValue)===null ||
      !Number.isFinite(activity.conversionFactor) || activity.conversionFactor<=0 || !activity.activityUnit?.trim() ||
      !Number.isFinite(activity.activityValue*activity.emissionFactorValue*activity.conversionFactor)) flags.push("inputs");
  if (!activity.emissionFactorId?.trim() || !activity.emissionFactorSource?.trim() || !activity.emissionFactorUnit?.trim()) flags.push("factor");
  const periodValid=/^\d{4}-(0[1-9]|1[0-2])$/.test(activity.period);
  const year=Number(activity.period?.slice(0,4));
  const factorYear=activity.emissionFactorYear;
  // A factor from two or more years earlier is a review cue, not proof of invalidity.
  if (!Number.isInteger(factorYear) || factorYear<1900 || (periodValid && (factorYear>year || year-factorYear>=2))) flags.push("factor_year");
  // Exact known legacy preset only; never automatically rewrite a potentially valid user-specific factor.
  const unit=(activity.emissionFactorUnit??"").toLowerCase().replace(/₂/g,"2").replace(/\s/g,"");
  if (isPurchasedElectricity(activity) && activity.activityUnit?.trim().toLowerCase()==="kwh" &&
      unit==="kgco2e/kwh" && Math.abs(activity.emissionFactorValue-0.000385)<1e-9) flags.push("legacy_electricity");
  if (!periodValid || !facilityIds.has(activity.facilityId)) flags.push("allocation");
  return flags;
}

export function buildRiskPortfolio(activities: EmissionActivity[], suppliers: Supplier[], facilities: Facility[]) {
  const facilityIds=new Set(facilities.map(f=>f.id));
  const facilityNames=new Map(facilities.map(f=>[f.id,f.name]));
  const rows=activities.map(activity=>{
    const flags=activityReviewFlags(activity,facilityIds);
    const tonnes=flags.includes("inputs")?null:validNonNegative(activity.activityValue*activity.emissionFactorValue*activity.conversionFactor/1000);
    const priority=flags.some(f=>["inputs","factor","legacy_electricity","allocation"].includes(f))?"check_first":flags.length?"review":"clear";
    return {activity, flags, tonnes, priority, quality:validSupplierQuality(activity.dataQualityScore),facilityName:facilityNames.get(activity.facilityId)??null};
  });
  const flagged=rows.filter(r=>r.flags.length>0);
  const supplierRows=suppliers.map(supplier=>({supplier,quality:validSupplierQuality(supplier.dataQualityScore),emissions:validNonNegative(supplier.scope3TCO2e),requiresReview:supplierNeedsReview(supplier)}));
  const counts: Record<InventoryReviewFlag,number>={quality:0,evidence:0,inputs:0,factor:0,factor_year:0,legacy_electricity:0,allocation:0};
  for(const row of flagged) for(const flag of row.flags) counts[flag]++;
  const facilityRows=facilities.map(f=>{
    const records=rows.filter(r=>r.activity.facilityId===f.id);
    const flagged=records.filter(r=>r.flags.length>0);
    return {facility:f,records:records.length,flagged:flagged.length,checkFirst:flagged.filter(r=>r.priority==="check_first").length};
  });
  const knownFlagged=flagged.filter(r=>r.tonnes!==null);
  return {rows,flagged,counts,supplierRows,suppliersToReview:supplierRows.filter(r=>r.requiresReview),
    checkFirst:flagged.filter(r=>r.priority==="check_first").length,
    flaggedRecordedTonnes: knownFlagged.length?knownFlagged.reduce((sum,r)=>sum+(r.tonnes??0),0):null,
    invalidCalculationCount:flagged.length-knownFlagged.length,facilityRows,
    unknownFacilityRecords:rows.filter(r=>r.facilityName===null).length};
}

/** A reporting selection keeps alternative Scope 2 accounting methods separate. This is recorded inventory, not a completeness claim. */
export type CarbonBasis = "location_based" | "market_based" | "other";
export type CarbonSelection = { year: string; facilityId: string; scope: string; basis: CarbonBasis };
export const CARBON_SCOPES = ["scope1","scope2","scope3"] as const;
export function buildCarbonPortfolio(activities: EmissionActivity[], facilities: Facility[], selection: CarbonSelection) {
  const scoped = activities.filter(a=>(selection.year==="all"||a.period?.startsWith(selection.year+"-")) &&
    (selection.facilityId==="all"||a.facilityId===selection.facilityId) && (selection.scope==="all"||a.scope===selection.scope));
  const isBasis=(a:EmissionActivity)=>a.scope!=="scope2"||(selection.basis==="other"?a.method!=="location_based"&&a.method!=="market_based":a.method===selection.basis);
  const selected=scoped.filter(isBasis);
  const risk=buildRiskPortfolio(selected,[],facilities);
  const rows=risk.rows.map(row=>({...row,tonnes:CARBON_SCOPES.includes(row.activity.scope)?row.tonnes:null}));
  const valid=rows.filter(r=>r.tonnes!==null);
  const sum=(entries:typeof rows)=>entries.some(r=>r.tonnes!==null)?entries.reduce((s,r)=>s+(r.tonnes??0),0):null;
  const scopeRows=CARBON_SCOPES.map(scope=>{
    const records=rows.filter(r=>r.activity.scope===scope);
    return {scope,records:records.length,calculated:records.filter(r=>r.tonnes!==null).length,tonnes:sum(records)};
  });
  const grouped=(key:(r:typeof rows[number])=>string)=>{
    const groups=new Map<string,typeof rows>();
    for(const r of rows){const k=key(r);groups.set(k,[...(groups.get(k)??[]),r]);}
    return [...groups].map(([name,records])=>({name,records:records.length,tonnes:sum(records)}));
  };
  const categories=grouped(r=>r.activity.category?.trim()||"(Uncategorized)").sort((a,b)=>(b.tonnes??-1)-(a.tonnes??-1));
  const facilityNameMap=new Map(facilities.map(f=>[f.id,f.name]));
  const byFacility=grouped(r=>r.activity.facilityId||"(Unassigned facility)").map(r=>({...r,id:r.name,name:facilityNameMap.get(r.name)??("Unassigned / "+r.name)})).sort((a,b)=>(b.tonnes??-1)-(a.tonnes??-1));
  const monthly=grouped(r=>r.activity.period).filter(r=>/^\d{4}-(0[1-9]|1[0-2])$/.test(r.name)).sort((a,b)=>a.name.localeCompare(b.name));
  return {rows,total:sum(rows),scopeRows,categories,byFacility,monthly,
    excludedBasis:scoped.length-selected.length,
    scope2Available:scoped.filter(a=>a.scope==="scope2").length,
    invalidCount:rows.length-valid.length,
    unallocatedPeriod:rows.filter(r=>!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.activity.period)).length,
    verifiedCount:rows.filter(r=>r.activity.evidenceStatus==="verified").length,
    estimatedCount:rows.filter(r=>r.activity.isEstimated).length,
    qualityReviewCount:rows.filter(r=>r.flags.length>0).length,
  };
}

/** CSV escapes spreadsheet formulas on untrusted text while retaining actual numeric cells. */
export function carbonCsv(rows: (string | number | null | undefined)[][]) {
  const cell=(v:string|number|null|undefined)=>{
    if(v===null||v===undefined||typeof v==="number"&&!Number.isFinite(v))return '""';
    const raw=typeof v==="string"&&/^[\s\uFEFF]*[=+\-@]/.test(v)?"'"+v:String(v);
    return '"'+raw.replace(/"/g,'""')+'"';
  };
  return "\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n");
}

export function carbonInventoryCsv(portfolio:ReturnType<typeof buildCarbonPortfolio>, selection:CarbonSelection, company:string, demo:boolean, generatedAt:string) {
  return carbonCsv([
    ["Qlimwelt recorded inventory",demo?"ILLUSTRATIVE DEMO — NOT COMPANY DATA":"UNVERIFIED INVENTORY EXPORT"],
    ["Company",company],["Generated UTC",generatedAt],["Year filter",selection.year],["Facility filter",selection.facilityId],
    ["Scope filter",selection.scope],["Scope 2 basis",selection.basis],["Other Scope 2 records excluded",portfolio.excludedBasis],
    ["Invalid calculation records excluded from totals",portfolio.invalidCount],
    ["Note","Recorded activities only; alternative methods, master-data totals, and unrecorded sources not included. Not an assurance or compliance statement."],
    ["Record ID","Period","Facility","Facility ID","Country","Scope","Category","Source","Activity quantity","Activity unit","Factor ID","Factor value","Factor unit","Factor source","Factor year","Conversion factor","Method","Recorded tCO2e","Evidence status","Quality score","Estimated","Review flags"],
    ...portfolio.rows.map(r=>{const a=r.activity;return [a.id,a.period,r.facilityName,a.facilityId,a.country,a.scope,a.category,a.source,a.activityValue,a.activityUnit,a.emissionFactorId,a.emissionFactorValue,a.emissionFactorUnit,a.emissionFactorSource,a.emissionFactorYear,a.conversionFactor,a.method,r.tonnes,a.evidenceStatus,r.quality,a.isEstimated?"yes":"no",r.flags.join("; ")];})
  ]);
}
