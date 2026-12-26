import { NextResponse } from "next/server";
import {
  listConnections,
} from "@/lib/connected-systems/service";
import { requireCompanyAuth } from "@/lib/export/auth";

export async function GET() {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;

  try {
    const connections = await listConnections(auth.ctx);
    return NextResponse.json({ connections });
  } catch (e) {
    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : "Failed to list connections",
        hint: "Apply migration 007_connected_systems.sql",
      },
      { status: 503 }
    );
  }
}

/** Connector extraction is not yet implemented. Do not accept credentials or promise scheduled sync. */
export async function POST(){
 const auth=await requireCompanyAuth();if(!auth.ok)return auth.response;
 return NextResponse.json({error:"Live connector setup is not available yet. Upload an exported CSV/Excel file in Data Hub.",code:"CONNECTOR_NOT_LIVE"},{status:409});
}
