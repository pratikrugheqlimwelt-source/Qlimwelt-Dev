import assert from "node:assert/strict";
import { buildBusinessOverview, formatBusinessEuro } from "./business-overview";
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
