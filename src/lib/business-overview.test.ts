import assert from "node:assert/strict";
import { buildBusinessOverview, buildOpportunityPortfolio, buildSupplierPortfolio, buildEnergyPortfolio, buildRiskPortfolio, buildCarbonPortfolio, carbonCsv, carbonInventoryCsv, estimateElectricityCost, fleetPostingValue, formatBusinessEuro } from "./business-overview";
import type { EmissionActivity, Facility, ReductionInitiative, Supplier, Vehicle } from "@/types/carbon";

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

const site = { id:"plant", name:"Plant", country:"DE", type:"Plant", businessUnitId:"ops", floorAreaM2:100 } as Facility;
const electricity = (id:string,unit:string,value:number,method:EmissionActivity["method"]="location_based",facilityId="plant",period="2026-01") => ({id,period,facilityId,scope:"scope2",category:"Purchased electricity",activityUnit:unit,activityValue:value,method,dataQualityScore:80,isEstimated:false}) as EmissionActivity;
const energy = buildEnergyPortfolio([electricity("a","kWh",100),electricity("b","MWh",2),electricity("c","kWh",2100,"market_based"),electricity("d","EUR",100),electricity("e","kWh",25,"location_based","unknown"),electricity("f","kWh",1000,"location_based","plant","2025-12")],[site],[initiative("energy",1000,100,"planned","Energy"),initiative("procurement",1000,0,"planned","Procurement")],"2026","all","location_based");
assert.equal(energy.totalKwh,2125);
assert.equal(energy.excludedCount,1);
assert.equal(energy.facilityRows[0].intensity,21);
assert.equal(energy.unknownKwh,25);
assert.equal(energy.savings,900);
assert.equal(buildEnergyPortfolio([electricity("c","kWh",2100,"market_based")],[site],[],"2026","all","location_based").totalKwh,null);
assert.deepEqual(estimateElectricityCost(1000,.2,10),{base:200,saving:20,after:180});
assert.equal(estimateElectricityCost(1000,-.2,10),null);
const ev={fuelLitres:0,electricityKwh:1000,emissionFactor:.385} as Vehicle;
assert.equal(fleetPostingValue(ev)?.tonnes,.385);
assert.equal(fleetPostingValue({...ev,fuelLitres:10}),null);
assert.equal(fleetPostingValue({...ev,emissionFactor:0}),null);
console.log("Energy portfolio and fleet calculation tests passed.");

const completeActivity={...electricity("valid","kWh",1000),emissionFactorId:"factor-id",emissionFactorSource:"Recorded source",emissionFactorUnit:"kgCO₂e/kWh",emissionFactorYear:2026,emissionFactorValue:.385,conversionFactor:1,evidenceStatus:"verified"} as EmissionActivity;
const risk=buildRiskPortfolio([
  completeActivity,
  {...completeActivity,id:"overlap",isEstimated:true,dataQualityScore:50,evidenceStatus:"pending"},
  {...completeActivity,id:"legacy",emissionFactorValue:.000385},
  {...completeActivity,id:"old-factor",emissionFactorYear:2023},
  {...completeActivity,id:"invalid",activityValue:NaN,facilityId:"unknown",dataQualityScore:NaN},
],[supplier("review",55),supplier("good",70)], [site]);
assert.equal(risk.flagged.length,4);
assert.equal(risk.counts.quality,2);
assert.equal(risk.counts.evidence,1);
assert.equal(risk.counts.legacy_electricity,1);
assert.equal(risk.counts.factor_year,1);
assert.equal(risk.counts.inputs,1);
assert.equal(risk.counts.allocation,1);
assert.equal(risk.checkFirst,2);
assert.equal(risk.invalidCalculationCount,1);
assert.equal(risk.suppliersToReview.length,1);
assert.equal(risk.facilityRows[0].flagged,3);
assert.equal(risk.rows[0].priority,"clear");
assert.equal(risk.unknownFacilityRecords,1);
assert.equal(buildRiskPortfolio([],[],[]).flaggedRecordedTonnes,null);
console.log("Risk portfolio review tests passed.");

const selection={year:"2026",facilityId:"all",scope:"all",basis:"location_based"} as const;
const carbonRecords=[completeActivity,{...completeActivity,id:"market",method:"market_based",emissionFactorValue:.2},{...completeActivity,id:"direct",scope:"scope1",method:"fuel_based",category:"Stationary combustion",emissionFactorValue:.1},{...completeActivity,id:"invalid",activityValue:NaN},{...completeActivity,id:"previous",period:"2025-12"},{...completeActivity,id:"zero",activityValue:0,scope:"scope3",category:"Category 1",evidenceStatus:"pending",isEstimated:true},{...completeActivity,id:"other",method:"average_data"}] as EmissionActivity[];
const cp=buildCarbonPortfolio(carbonRecords,[site],selection);
assert.equal(cp.rows.length,4);
assert.equal(cp.excludedBasis,2);
assert.equal(cp.invalidCount,1);
assert.equal(cp.verifiedCount,3);
assert.equal(cp.estimatedCount,1);
assert.equal(cp.total,.485);
assert.equal(cp.scopeRows[2].tonnes,0);
const mp=buildCarbonPortfolio(carbonRecords,[site],{...selection,basis:"market_based"});
assert.ok(Math.abs((mp.total??0)-.3)<1e-12);
assert.equal(mp.excludedBasis,3);
assert.equal(buildCarbonPortfolio([],[],selection).total,null);
assert.equal(buildCarbonPortfolio([completeActivity],[site],selection).scopeRows[2].tonnes,null);
assert.equal(buildCarbonPortfolio(carbonRecords,[site],{...selection,facilityId:"missing"}).total,null);
const csv=carbonInventoryCsv(cp,selection,"=Demo",true,"2026-12-26");
assert.ok(csv.includes("ILLUSTRATIVE DEMO"));
assert.ok(csv.includes("'=Demo"));
assert.ok(csv.includes('"invalid"'));
assert.ok(!csv.includes('"market"'));
assert.equal(carbonCsv([["a,b",'a"b'," @cmd",-2,NaN]]),'\uFEFF"a,b","a""b","\' @cmd","-2",""');
console.log("Carbon reporting accounting and CSV tests passed.");
