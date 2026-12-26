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
    .filter((supplier) => !Number.isFinite(supplier.dataQualityScore) || supplier.dataQualityScore < 60)
    .sort((a, b) => (a.dataQualityScore || 0) - (b.dataQualityScore || 0));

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
