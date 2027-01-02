import assert from "node:assert/strict";
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { DASHBOARD_RELEASE, PREVIEW_ROUTES, releaseForPath, releaseLabel } from "../src/lib/release-status.ts";

function pageRoutes(dir,path=""){
  return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    const full=join(dir,e.name);
    if(e.isDirectory())return pageRoutes(full,path+"/"+e.name);
    return e.name==="page.tsx"?[path]:[];
  });
}
const expected=pageRoutes("src/app/dashboard","/dashboard").sort();
assert.deepEqual(DASHBOARD_RELEASE.map(x=>x.pattern).sort(),expected,"Every dashboard page must have an explicit release status.");
assert.deepEqual(Object.keys(PREVIEW_ROUTES).sort(),pageRoutes("src/app/preview-dashboard","/preview-dashboard").sort());
assert.equal(new Set(DASHBOARD_RELEASE.map(x=>x.pattern)).size,DASHBOARD_RELEASE.length);
for(const entry of DASHBOARD_RELEASE){
 assert(entry.en.length>20 && entry.de.length>20);
 const concrete=entry.pattern.replace(/\[[^\]]+\]/g,"abc123");
 assert.equal(releaseForPath(concrete).pattern,entry.pattern);
}
for(const [p,target] of Object.entries(PREVIEW_ROUTES)){
 assert.equal(releaseForPath(p).pattern,target);
 assert(existsSync("src/app"+p+"/page.tsx"));
}
assert.equal(releaseForPath("/dashboard/connected-systems").status,"beta-testing");
assert.equal(releaseForPath("/preview-dashboard/connected-systems?test=1").status,"beta-testing");
assert.equal(releaseForPath("/dashboard/climate-intelligence").status,"beta");
assert.equal(releaseForPath("/dashboard/assessments/new").pattern,"/dashboard/assessments/new");
assert.equal(releaseForPath("/dashboard/products/example/bom/example").status,"beta");
assert.equal(releaseForPath("/dashboard/unrecognized").status,"beta-testing");
assert.equal(releaseLabel("beta-testing","de"),"Beta Testing");
assert.equal(releaseLabel("beta","en"),"Beta");
console.log(`Explicit statuses verified: ${expected.length} authenticated routes and ${Object.keys(PREVIEW_ROUTES).length} preview routes; dynamic routes and fail-closed unknown path verified.`);
