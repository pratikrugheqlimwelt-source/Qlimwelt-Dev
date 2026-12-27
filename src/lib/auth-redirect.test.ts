import assert from "node:assert/strict";
import { safeRedirectPath } from "./auth-redirect";
assert.equal(safeRedirectPath("/dashboard/action-plans?filter=open"), "/dashboard/action-plans?filter=open");
for (const bad of [null,"https://external.example","//external.example","/\\external.example","/\n/external.example","not-absolute"]) assert.equal(safeRedirectPath(bad),"/dashboard/overview");
console.log("Authentication redirect tests passed");
