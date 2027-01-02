import { NextResponse } from "next/server";
import { requireCompanyAuth } from "@/lib/export/auth";
/** Do not accept credentials, create a simulated connection, or fabricate sync records. */
export async function POST() {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;
  return NextResponse.json({ error: "Live connector operations are unavailable. Import exported CSV or Excel data in Data Hub.", code: "CONNECTOR_NOT_LIVE" }, { status: 409 });
}
