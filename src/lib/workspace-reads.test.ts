import assert from "node:assert/strict";
import { readWorkspacePages } from "./workspace-reads";
async function run() {
 const data=Array.from({length:1103},(_,i)=>({id:i}));
 const pages: number[]=[];
 assert.deepEqual(await readWorkspacePages("inventory", async (from,to)=>{pages.push(from); return {data:data.slice(from,to+1),error:null};}), data);
 assert.deepEqual(pages,[0,500,1000]);
 assert.deepEqual(await readWorkspacePages("empty",async()=>({data:[],error:null})),[]);
 await assert.rejects(()=>readWorkspacePages("inventory",async()=>({data:null,error:{code:"42P01"}})), /Could not read inventory/);
 await assert.rejects(()=>readWorkspacePages("inventory",async(from,to)=>({data:data.slice(from,to+1),error:null}),500,1000),/exceeds/);
 console.log("Workspace pagination and failure tests passed");
}
void run().catch(err=>{console.error(err);process.exitCode=1;});
