import assert from "node:assert/strict";
import { resolvePreviewDatabase, resolveNetlifyStagingDatabase, QLIMWELT_STAGING_DATABASE } from "./preview-database";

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

const valid = {
  enabled: "1",
  stagingUrl: QLIMWELT_STAGING_DATABASE,
  stagingAnonKey: "sb_publishable_example_test_only",
  stagingHost: "qlimwelt-pilot-test.netlify.app",
};
const netlifyLocked = {state:"locked",url:"",key:"",host:""};
const badSettings = [
  {enabled: undefined}, {enabled:"0"}, {stagingUrl:undefined},
  {stagingUrl:sharedUrl}, {stagingUrl:QLIMWELT_STAGING_DATABASE+"/path"},
  {stagingAnonKey:" "}, {stagingAnonKey:"sb_secret_do_not_use"}, {stagingAnonKey:"not-a-public-key"}, {stagingHost:undefined}, {stagingHost:"evil.example.com"},
  {stagingHost:"a.netlify.app.evil.com"}, {stagingHost:"*.netlify.app"},
  {stagingHost:"-test.netlify.app"}, {sharedUrl}, {sharedAnonKey:"not-for-netlify"},
];
for (const bad of badSettings) assert.deepEqual(resolveNetlifyStagingDatabase({...valid,...bad}), netlifyLocked);
assert.deepEqual(resolveNetlifyStagingDatabase(valid), {state:"isolated",url:QLIMWELT_STAGING_DATABASE,key:valid.stagingAnonKey,host:valid.stagingHost});
assert.deepEqual(resolveNetlifyStagingDatabase({...valid,stagingHost:"QLIMWELT-PILOT-TEST.NETLIFY.APP"}), {state:"isolated",url:QLIMWELT_STAGING_DATABASE,key:valid.stagingAnonKey,host:valid.stagingHost});
const jwt = (role: string, ref: string) => "header." + Buffer.from(JSON.stringify({role,ref})).toString("base64url") + ".signature";
const anonJwt = jwt("anon","yijbhapdgndraxqxeryv");
assert.equal(resolveNetlifyStagingDatabase({...valid,stagingAnonKey:anonJwt}).state,"isolated");
assert.deepEqual(resolveNetlifyStagingDatabase({...valid,stagingAnonKey:jwt("service_role","yijbhapdgndraxqxeryv")}),netlifyLocked);
assert.deepEqual(resolveNetlifyStagingDatabase({...valid,stagingAnonKey:jwt("anon","wrong-project")}),netlifyLocked);
console.log("Netlify staging isolation: 20 assertions passed (17 deny, 3 allow)");
