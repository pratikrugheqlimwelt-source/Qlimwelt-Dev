import assert from "node:assert/strict";
import { buildBusinessOverview, buildOpportunityPortfolio, buildSupplierPortfolio, formatBusinessEuro } from "./business-overview";
import type { EmissionActivity, ReductionInitiative, Supplier } from "@/types/carbon";

const initiative = (id: string, gross: number, operating: number, status: ReductionInitiative["status"], category = "Energy"): ReductionInitiative => ({
  id, name: id, category, source: "test", implementationCost: 0, annualOperatingCost: operating,
  annualFinancialSaving: gross, annualEmissionReductionTCO2e: 5, implementationDate: "2026-01-01",
  confidence: 0, status, expectedLifetimeYears: 1, difficulty: "medium",
});
const supplier = (id: string, dataQualityScore: number): Supplier => ({
  id, name: id, country: "DE", category: "Materials", scope3TCO2e: 0, dataQualityScore,
  influenceScore: 0, reductionOpportunity: 0,
});
const activities = [
  { id: "estimated", isEstimated: true, dataQualityScore: 88, evidenceStatus: "uploaded" },
  { id: "verified", isEstimated: false, dataQualityScore: 90, evidenceStatus: "verified" },
] as EmissionActivity[];
const result = buildBusinessOverview([
  initiative("a", 1000, 200, "planned"),
  initiative("b", 500, 100, "in_progress"),
  initiative("completed", 2000, 0, "completed"),
  initiative("negative", 200, 300, "planned"),
  initiative("invalid", NaN, 0, "planned"),
], [supplier("bad", 59), supplier("good", 60)], activities);
assert.equal(result.estimatedAnnualSavings, 1200);
assert.deepEqual(result.opportunities.map((item) => item.id), ["a", "b"]);
assert.deepEqual(result.savingsByCategory, [{ category: "Energy", value: 1200 }]);
assert.equal(result.completedCount, 1);
assert.deepEqual(result.suppliersToReview.map((item) => item.id), ["bad"]);
assert.deepEqual(result.estimatedRecords.map((item) => item.id), ["estimated"]);
assert.deepEqual(result.unverifiedRecords.map((item) => item.id), ["estimated"]);
assert.equal(buildBusinessOverview([], [], []).estimatedAnnualSavings, 0);
assert.ok(formatBusinessEuro(1000, "de").includes("€"));
console.log("Business overview calculation tests passed.");

const portfolio = buildOpportunityPortfolio([
  { ...initiative("first", 1200, 200, "planned"), implementationCost: 500 },
  { ...initiative("second", 500, 1500, "in_progress"), implementationCost: 800 },
  { ...initiative("finished", 9000, 200, "completed"), implementationCost: 1000 },
  { ...initiative("no-carbon", 100, 0, "planned"), annualEmissionReductionTCO2e: 0, implementationCost: 0 },
]);
assert.equal(portfolio.estimatedAnnualSavings, 1100);
assert.equal(portfolio.implementationCost, 500);
assert.equal(portfolio.annualReduction, 10);
assert.equal(portfolio.openCount, 3);
assert.equal(portfolio.rows[0].paybackYears, 0.5);
assert.equal(portfolio.rows[1].paybackYears, null);
assert.equal(portfolio.rows[3].costPerTonne, null);
assert.equal(portfolio.rows[3].paybackYears, 0);
assert.equal(portfolio.completedCount, 1);
const invalidPortfolio = buildOpportunityPortfolio([{ ...initiative("invalid-cost", 100, 0, "planned"), implementationCost: NaN }]);
assert.equal(invalidPortfolio.implementationCost, null);
assert.equal(invalidPortfolio.rows[0].paybackYears, null);
console.log("Opportunity portfolio calculation tests passed.");

const supplierPortfolio = buildSupplierPortfolio([
  { ...supplier("review", 55), scope3TCO2e: 120, category: "Materials" },
  { ...supplier("okay", 85), scope3TCO2e: 30, category: "Materials" },
  { ...supplier("missing", NaN), scope3TCO2e: NaN, category: "Other" },
  { ...supplier("invalid", 130), scope3TCO2e: 0, category: "Other" },
], [
  initiative("procurement", 600, 100, "planned", "Procurement"),
  initiative("energy", 2000, 0, "planned", "Energy"),
  initiative("closed", 2000, 0, "completed", "Procurement"),
], [{ resourceId: "review", scope: "scope3", period: "2026-12" }] as EmissionActivity[]);
assert.equal(supplierPortfolio.total, 4);
assert.equal(supplierPortfolio.review, 3);
assert.equal(supplierPortfolio.missingQuality, 2);
assert.equal(supplierPortfolio.missingEmissions, 1);
assert.equal(supplierPortfolio.knownEmissions, 150);
assert.equal(supplierPortfolio.procurementSavings, 500);
assert.equal(supplierPortfolio.procurementCount, 1);
assert.deepEqual(supplierPortfolio.rows[0].postedPeriods, ["2026-12"]);
assert.deepEqual(supplierPortfolio.rows[1].postedPeriods, []);
assert.equal(supplierPortfolio.rows[2].emissions, null);
assert.equal(buildSupplierPortfolio([], [], []).knownEmissions, 0);
console.log("Supplier portfolio calculation tests passed.");
