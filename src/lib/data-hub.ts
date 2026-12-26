import type { CalculationMethod, EmissionActivity, Facility, Scope } from "@/types/carbon";

export const MAX_HUB_ROWS=200;
export const MAX_HUB_FILE_BYTES=3*1024*1024;
export const HUB_FIELDS=["period","facility_id","scope","category","source","quantity","unit","factor_kg_co2e_per_unit","factor_source","factor_year","method","estimated","quality_score","uncertainty_pct"] as const;
export type HubField=typeof HUB_FIELDS[number];
export type HubDraft=Record<HubField,string>;
export const HUB_REQUIRED=HUB_FIELDS.filter(f=>f!=="quality_score"&&f!=="uncertainty_pct");
export const HUB_METHODS:CalculationMethod[]=["supplier_specific","activity_specific","average_data","spend_based","distance_based","fuel_based","location_based","market_based","estimated","modelled"];
export const EMPTY_HUB_DRAFT:HubDraft={period:"",facility_id:"",scope:"scope2",category:"Purchased electricity",source:"",quantity:"",unit:"kWh",factor_kg_co2e_per_unit:"",factor_source:"",factor_year:"",method:"location_based",estimated:"no",quality_score:"",uncertainty_pct:""};
const asText=(value:unknown)=>typeof value==="string"?value.trim():typeof value==="number"&&Number.isFinite(value)?String(value):"";
const num=(s:string)=>/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)?Number(s):NaN;
const normal=(s:string)=>s.trim().replace(/\s+/g," ").toLowerCase();
export const hubRecordKey=(a:Pick<EmissionActivity,"period"|"facilityId"|"scope"|"category"|"source"|"method">)=>JSON.stringify([a.period,a.facilityId,a.scope,normal(a.category),normal(a.source),a.method]);

export type HubValidation={row:number;draft:HubDraft;errors:string[];warnings:string[];tonnes:number|null;activity:Omit<EmissionActivity,"id"|"emissionFactorId"|"metadata">|null};

export function validateHubRow(input:unknown,facilities:Facility[],row=2):HubValidation {
 const value=input&&typeof input==="object"&&!Array.isArray(input)?input as Record<string,unknown>:{};
 const draft=Object.fromEntries(HUB_FIELDS.map(k=>[k,asText(value[k])])) as HubDraft;
 const errors:string[]=[],warnings:string[]=[];
 const facility=facilities.find(f=>f.id===draft.facility_id);
 if(!facility)errors.push("Select a registered facility ID.");
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(draft.period)||Number(draft.period.slice(0,4))<1900)errors.push("Period must be YYYY-MM (e.g. 2026-01).");
 if(!["scope1","scope2","scope3"].includes(draft.scope))errors.push("Scope must be scope1, scope2 or scope3.");
 if(!draft.category||draft.category.length>160)errors.push("Category is required (max 160 characters).");
 if(!draft.source||draft.source.length>300)errors.push("Unique invoice or source line reference is required (max 300 characters).");
 if(!draft.unit||draft.unit.length>40)errors.push("Activity unit is required (max 40 characters).");
 if(!draft.factor_source||draft.factor_source.length>300)errors.push("Factor source is required (max 300 characters).");
 const quantity=num(draft.quantity),factor=num(draft.factor_kg_co2e_per_unit),year=num(draft.factor_year);
 if(!Number.isFinite(quantity)||quantity<0)errors.push("Quantity must be a non-negative decimal (dot separator).");
 if(!Number.isFinite(factor)||factor<0)errors.push("Factor must be non-negative kg CO2e per activity unit.");
 if(!Number.isInteger(year)||year<1900||year>Number(draft.period.slice(0,4)))errors.push("Factor year must be a valid year, not later than the reporting year.");
 else if(Number(draft.period.slice(0,4))-year>=2)warnings.push("Factor is at least two years older than the reporting period; confirm suitability.");
 if(!HUB_METHODS.includes(draft.method as CalculationMethod))errors.push("Choose a supported calculation method.");
 if(draft.scope==="scope2"&&!["location_based","market_based"].includes(draft.method))errors.push("Scope 2 requires location_based or market_based; report alternatives separately.");
 if(draft.scope!=="scope2"&&["location_based","market_based"].includes(draft.method))errors.push("Location- and market-based methods are reserved for Scope 2.");
 const estimate=draft.estimated.toLowerCase();if(!["yes","no","true","false","1","0"].includes(estimate))errors.push("Estimated must be yes or no.");
 const isEstimated=["yes","true","1"].includes(estimate);
 if(draft.method==="estimated"&&!isEstimated)errors.push("Estimated calculation method requires estimated=yes.");
 const quality=draft.quality_score===""?0:num(draft.quality_score);
 const uncertainty=draft.uncertainty_pct===""?100:num(draft.uncertainty_pct);
 if(!Number.isFinite(quality)||quality<0||quality>100)errors.push("Quality score must be between 0 and 100, or blank if unassessed.");
 if(!Number.isFinite(uncertainty)||uncertainty<0||uncertainty>100)errors.push("Uncertainty must be between 0 and 100, or blank if unassessed.");
 if(draft.quality_score==="")warnings.push("No assessed quality score; recorded as 0 (unassessed).");
 if(draft.uncertainty_pct==="")warnings.push("Uncertainty not assessed; legacy numeric field uses 100 as a placeholder.");
 if(isEstimated)warnings.push("Quantity is estimated and requires review.");
 if(factor===0&&Number.isFinite(quantity))warnings.push("Zero emission factor; verify the source and method before posting.");
 if(!Number.isFinite(quantity*factor))errors.push("Calculated emissions are outside the supported numeric range.");
 const activity=errors.length||!facility?null:{period:draft.period,facilityId:facility.id,country:facility.country,businessUnitId:facility.businessUnitId,scope:draft.scope as Scope,category:draft.category,subcategory:draft.category,source:draft.source,activityValue:quantity,activityUnit:draft.unit,emissionFactorValue:factor,emissionFactorUnit:"kgCO2e/"+draft.unit,emissionFactorSource:draft.factor_source,emissionFactorYear:year,conversionFactor:1,ghg:"CO2" as const,gwp:1,method:draft.method as CalculationMethod,dataQualityScore:quality,uncertaintyPct:uncertainty,evidenceStatus:"pending" as const,isEstimated};
 return {row,draft,errors,warnings,tonnes:activity?quantity*factor/1000:null,activity};
}
export function validateHubBatch(inputs:unknown[],facilities:Facility[],existing:Pick<EmissionActivity,"period"|"facilityId"|"scope"|"category"|"source"|"method">[]=[],startRow=2){
 if(!inputs.length||inputs.length>MAX_HUB_ROWS)throw new Error("A batch must contain 1–"+MAX_HUB_ROWS+" activity rows.");
 const seen=new Set(existing.map(hubRecordKey));
 const rows=inputs.map((input,index)=>validateHubRow(input,facilities,index+startRow));
 for(const row of rows){if(!row.activity)continue;const key=hubRecordKey(row.activity);if(seen.has(key)){row.errors.push("Duplicate source reference for this period, facility, scope, category and method. Use a distinct line reference or correct the existing record.");row.activity=null;row.tonnes=null;}else seen.add(key);}
 return rows;
}

/** Small RFC-style CSV parser: quoted values, escaped quotes, CRLF, multiline cells, and German semicolon-delimited files. */
export function parseHubCsv(input:string):string[][] {
 const text=input.replace(/^\uFEFF/,"");const separator=text.split(/\r?\n/,1)[0].includes(";")&&!text.split(/\r?\n/,1)[0].includes(",")?";":",";
 const rows:string[][]=[];let row:string[]=[],field="",quoted=false,closed=false;
 const pushField=()=>{row.push(field);field="";closed=false;};
 const pushRow=()=>{pushField();if(row.some(c=>c.trim()))rows.push(row);row=[];if(rows.length>MAX_HUB_ROWS+1)throw new Error("Use at most "+MAX_HUB_ROWS+" data rows per import.");};
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=ch;continue;}
  if(ch===separator){pushField();continue;}if(ch==="\n"||ch==="\r"){if(ch==="\r"&&text[i+1]==="\n")i++;pushRow();continue;}
  if(closed){if(ch===" "||ch==="\t")continue;throw new Error("Unexpected character after quoted CSV cell.");}
  if(ch==='"'){if(field.trim())throw new Error("Unexpected quote in CSV cell.");field="";quoted=true;continue;}field+=ch;
 }
 if(quoted)throw new Error("Unclosed quoted CSV cell.");if(field||row.length||closed)pushRow();return rows;
}
export function hubMatrixToDrafts(matrix:unknown[][]):HubDraft[] {
 if(matrix.length<2)throw new Error("The file must contain a header and at least one activity row.");
 if(matrix.length>MAX_HUB_ROWS+1)throw new Error("Use at most "+MAX_HUB_ROWS+" activity rows per import.");
 const header=matrix[0].map(x=>asText(x).toLowerCase().replace(/^\uFEFF/,""));
 const duplicates=header.filter((h,i)=>h&&header.indexOf(h)!==i);
 if(duplicates.length)throw new Error("Duplicate column headers: "+[...new Set(duplicates)].join(", "));
 const missing=HUB_REQUIRED.filter(k=>!header.includes(k));if(missing.length)throw new Error("Missing required columns: "+missing.join(", "));
 const rows=matrix.slice(1).filter(r=>r.some(x=>asText(x)!==""));
 if(rows.some(r=>r.slice(header.length).some(x=>asText(x)!=="")))throw new Error("A row has values beyond the header columns; check delimiters and headers.");
 if(!rows.length)throw new Error("No non-empty activity rows.");
 return rows.map((r)=>Object.fromEntries(HUB_FIELDS.map(k=>[k,asText(r[header.indexOf(k)])])) as HubDraft);
}
export function hubTemplateCsv(){return HUB_FIELDS.join(",")+"\r\n";}
