import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";

// Real route bodies, synthetic dependencies. No network, database, or email sends.
const env={RESEND_API_KEY:"mock-nonfunctional-key"};
let sends=0, writes=0;
const context=vm.createContext({URL,Request,Response,process:{env},console:{info(){},warn(){},error(){}}});
const synth=(exports)=>new vm.SyntheticModule(Object.keys(exports),function(){
 for(const [key,value] of Object.entries(exports))this.setExport(key,value);
},{context});
const next=synth({NextResponse:{json:(body,init)=>Response.json(body,init)}});
const mail=synth({Resend:class {
 constructor(){this.emails={send:async()=>{sends++;return {data:{id:"mock"},error:null}}}}
}});
const isolate=new vm.SourceTextModule(stripTypeScriptTypes(readFileSync("src/lib/preview-database.ts","utf8")),{context});
await isolate.link(()=>{throw Error("Unexpected import");});
await isolate.evaluate();
const schema=synth({demoRequestSchema:{safeParse:input=>({success:true,data:input})}});
const supabase=synth({createServerSupabaseClient:async()=>({
 auth:{getUser:async()=>({data:{user:{id:"synthetic-user"}}})},
 from:table=>{
  const b={select(){return b},eq(){return b},order(){return b},limit(){return b},async maybeSingle(){
   return {data:table==="company_members"?{company_id:"synthetic-tenant",role:"admin"}:table==="companies"?{name:"Synthetic"}:null,error:null}
  },async insert(record){assert.equal(record.company_id,"synthetic-tenant");writes++;return {error:null}}};
  return b;
 }
})});
const linker=specifier=>{
 if(specifier==="next/server")return next;
 if(specifier==="resend")return mail;
 if(specifier==="@/lib/preview-database")return isolate;
 if(specifier==="@/lib/demo-request-schema")return schema;
 if(specifier==="@/lib/supabase/server")return supabase;
 throw Error("Unexpected import "+specifier);
};
async function route(path){
 const mod=new vm.SourceTextModule(stripTypeScriptTypes(readFileSync(path,"utf8")),{context});
 await mod.link(linker);await mod.evaluate();return mod.namespace.POST;
}
const demo=await route("src/app/api/demo-request/route.ts");
const invite=await route("src/app/api/team/invites/send/route.ts");
const request=(path,body)=>new Request("https://synthetic.example.invalid"+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
const demoBody={firstName:"Test",lastName:"User",email:"qa@example.invalid",company:"Synthetic",message:"Synthetic only"};
const inviteBody={email:"qa@example.invalid",role:"member"};
env.NEXT_PUBLIC_QLIMWELT_PREVIEW_DB_STATE="isolated";
const blocked=await demo(request("/api/demo-request",demoBody));
assert.equal(blocked.status,403);assert.equal(sends,0);
const recorded=await invite(request("/api/team/invites/send",inviteBody));
assert.equal(recorded.status,200);assert.deepEqual(await recorded.json(),{ok:true,emailed:false});
assert.equal(writes,2);assert.equal(sends,0);
env.NEXT_PUBLIC_QLIMWELT_PREVIEW_DB_STATE="normal";
assert.equal((await demo(request("/api/demo-request",demoBody))).status,200);
assert.equal(sends,1);
const normal=await invite(request("/api/team/invites/send",inviteBody));
assert.equal(normal.status,200);assert.deepEqual(await normal.json(),{ok:true,emailed:true});
assert.equal(sends,2);
console.log("PASS: isolated demo mail blocked, invitation persisted without delivery, normal routes retain mocked email behavior. No real emails sent.");
