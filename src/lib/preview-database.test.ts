import assert from "node:assert/strict";
import { resolvePreviewDatabase } from "./preview-database";

const sharedUrl = "https://prod.example.test";
const stagingUrl = "https://stage.example.test";
const stagingAnonKey = "example-public-test-key";
assert.deepEqual(resolvePreviewDatabase({preview:false,sharedUrl}), {state:"normal",url:"",key:""});
assert.deepEqual(resolvePreviewDatabase({preview:true,sharedUrl}), {state:"locked",url:"",key:""});
assert.equal(resolvePreviewDatabase({preview:true,sharedUrl,stagingUrl:sharedUrl+"/",stagingAnonKey}).state, "locked");
assert.equal(resolvePreviewDatabase({preview:true,sharedUrl,stagingUrl:"http://stage.example.test",stagingAnonKey}).state, "locked");
assert.equal(resolvePreviewDatabase({preview:true,sharedUrl,stagingUrl:"https://stage.example.test/path",stagingAnonKey}).state, "locked");
assert.equal(resolvePreviewDatabase({preview:true,sharedUrl,stagingUrl,stagingAnonKey:" "}).state, "locked");
assert.deepEqual(resolvePreviewDatabase({preview:true,sharedUrl,stagingUrl,stagingAnonKey}), {state:"isolated",url:stagingUrl,key:stagingAnonKey});
console.log("Preview database isolation tests passed");
