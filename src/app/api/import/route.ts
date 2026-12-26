import { NextResponse } from "next/server";
/** Filename-only imports were simulated; use the validated Data Hub activity endpoint. */
export async function POST(){
 return NextResponse.json({error:"Filename-only simulated imports are retired. Use Data Hub to validate and post the actual activity rows.",replacement:"/api/data-hub/activities"},{status:410});
}
