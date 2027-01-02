import { NextResponse } from "next/server";
import { requireCompanyAuth } from "@/lib/export/auth";
export const dynamic = "force-dynamic";
export async function GET() {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;
  return NextResponse.json({ regulations: [], available: false, message: "No verified regulatory update feed is configured." }, { headers: { "Cache-Control": "private, no-store" } });
}
