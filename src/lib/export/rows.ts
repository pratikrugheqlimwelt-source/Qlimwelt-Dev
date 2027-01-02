import type { ExportAuthContext } from "@/lib/export/auth";

/** Explicitly bounded, deterministic paging. Never return partial data as a complete export. */
export async function readExportRows(ctx: ExportAuthContext, table: "emission_activities" | "facilities" | "vehicles" | "reduction_initiatives", period?: string | null) {
  const rows: Record<string, unknown>[] = [];
  const pageSize = 500;
  const limit = 5000;
  for (let offset = 0; offset <= limit; offset += pageSize) {
    let query = ctx.supabase.from(table).select("*").eq("company_id", ctx.companyId).order("id");
    if (table === "emission_activities" && period && period !== "all") query = query.eq("period", period);
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error || !data) throw new Error("Export data could not be read.");
    rows.push(...data as Record<string, unknown>[]);
    if (rows.length > limit) throw new Error("Export exceeds the supported 5,000-row limit.");
    if (data.length < pageSize) break;
  }
  return rows;
}
