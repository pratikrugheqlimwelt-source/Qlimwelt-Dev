import type { EmissionActivity, ReductionInitiative, Supplier } from "@/types/carbon";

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

  const estimatedRecords = activities.filter((activity) => activity.isEstimated || activity.dataQualityScore < 60);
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
