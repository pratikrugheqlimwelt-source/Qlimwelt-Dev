import { NextResponse } from "next/server";
import { requireCompanyAuth, type ExportAuthContext, toCsv } from "@/lib/export/auth";
import { listReviewEvents, enrichEvidence } from "@/lib/compliance/evidence-reviews";
import type { ComplianceEvidence } from "@/types/compliance";

const MAX_BYTES = 4 * 1024 * 1024;
const PAGE = 500;
const MAX_ROWS = 5000;
const MIME: Record<string, string> = {
  pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel", csv: "text/csv", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const prefix = (companyId: string) => `${companyId}/compliance/`;
const columns = "id,file_name,storage_path,uploaded_by,created_at,size_bytes";
type Row = { id: string; file_name: string; storage_path: string; uploaded_by: string | null; created_at: string; size_bytes: number };
const failure = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "private, no-store" } });

function evidence(row: Row, ctx: ExportAuthContext): ComplianceEvidence {
  return {
    id: row.id, name: row.file_name,
    framework: row.storage_path.split("/")[2] || "General",
    fileUrl: `/api/compliance/evidence?download=${encodeURIComponent(row.id)}`,
    verified: "pending",
    uploadedBy: row.uploaded_by === ctx.userId ? "You" : "Workspace member",
    canReview: ["admin","manager"].includes(ctx.role) && row.uploaded_by !== ctx.userId,
    canDelete: ctx.role === "admin" || (["manager","member"].includes(ctx.role) && row.uploaded_by === ctx.userId),
    uploadDate: row.created_at.slice(0, 10),
  };
}

export async function listComplianceEvidence(ctx: ExportAuthContext) {
  const rows: Row[] = [];
  for (let offset = 0; offset <= MAX_ROWS; offset += PAGE) {
    const { data, error } = await ctx.supabase.from("evidence_files").select(columns)
      .eq("company_id", ctx.companyId).is("activity_id", null)
      .like("storage_path", prefix(ctx.companyId) + "%")
      .order("created_at", { ascending: false }).order("id").range(offset, offset + PAGE - 1);
    if (error || !data) throw new Error("Evidence library could not be read.");
    rows.push(...(data as Row[]));
    if (rows.length > MAX_ROWS) throw new Error("Evidence library exceeds the supported 5,000-document limit.");
    if (data.length < PAGE) break;
  }
  return rows.map(row => evidence(row, ctx));
}

export async function handleComplianceEvidenceUpload(request: Request) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;
  if (!["admin", "manager", "member"].includes(ctx.role)) return failure("Your role cannot upload evidence.", 403);
  if (Number(request.headers.get("content-length") || 0) > MAX_BYTES + 32768) return failure("Maximum file size is 4 MB.", 413);
  let form: FormData;
  try { form = await request.formData(); } catch { return failure("Invalid multipart upload.", 400); }
  const file = form.get("file");
  const framework = String(form.get("framework") ?? "CSRD").trim();
  if (!(file instanceof File) || !file.size) return failure("A non-empty file is required.", 400);
  if (file.size > MAX_BYTES) return failure("Maximum file size is 4 MB.", 413);
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/.test(framework) || framework === "." || framework === "..")
    return failure("Invalid framework.", 400);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!Object.hasOwn(MIME, ext) || file.name.length > 240 || /[\x00-\x1f\x7f]/.test(file.name))
    return failure("Accepted: PDF, Excel, CSV, PNG or JPEG with a valid filename.", 400);
  const safeName = file.name.replace(/[^\w.-]/g, "_");
  const path = `${prefix(ctx.companyId)}${framework}/${crypto.randomUUID()}-${safeName}`;
  const bucket = ctx.supabase.storage.from("evidence");
  const { error: uploadError } = await bucket.upload(path, await file.arrayBuffer(), { contentType: MIME[ext], upsert: false });
  if (uploadError) return failure("Evidence storage could not save the file.", 503);
  const { data, error } = await ctx.supabase.from("evidence_files").insert({
    company_id: ctx.companyId, activity_id: null, file_name: file.name, storage_path: path,
    mime_type: MIME[ext], size_bytes: file.size, uploaded_by: ctx.userId, notes: null,
  }).select(columns).single();
  if (error || !data) {
    const cleanup = await bucket.remove([path]);
    if (cleanup.error) console.error("Compliance upload metadata failure: storage cleanup failed");
    return failure("Evidence metadata could not be saved. Upload not confirmed.", 503);
  }
  return NextResponse.json({ ok: true, source: "workspace", evidence: evidence(data as Row, ctx) }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

function csvSafe(value: string) { return /^[\s\u0000-\u001f]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value; }

export async function handleComplianceEvidenceGet(request: Request) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;
  const params = new URL(request.url).searchParams;
  const download = params.get("download");
  try {
    if (download !== null) {
      if (!uuid.test(download)) return failure("Invalid evidence ID.", 400);
      const { data, error } = await ctx.supabase.from("evidence_files").select(columns)
        .eq("company_id", ctx.companyId).is("activity_id", null).eq("id", download)
        .like("storage_path", prefix(ctx.companyId) + "%").maybeSingle();
      if (error) return failure("Evidence lookup failed.", 503);
      if (!data || !data.storage_path.startsWith(prefix(ctx.companyId))) return failure("Evidence not found.", 404);
      const result = await ctx.supabase.storage.from("evidence").download(data.storage_path);
      if (result.error || !result.data) return failure("Evidence file is unavailable.", 503);
      const name = data.file_name.replace(/[^\w.-]/g, "_");
      return new NextResponse(result.data, { headers: {
        "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      } });
    }
    const [original, reviews] = await Promise.all([listComplianceEvidence(ctx), listReviewEvents(ctx)]);
    const rows = enrichEvidence(original, reviews);
    if (params.get("format") === "csv") {
      return new NextResponse(toCsv([["ID", "Document", "Framework", "Uploaded", "Verification", "Reviewer", "Reviewed at", "Review note"], ...rows.map(r => [r.id, csvSafe(r.name), csvSafe(r.framework), r.uploadDate, reviews.available ? r.verified : "review unavailable", r.latestReview?.reviewer ?? "", r.latestReview?.createdAt ?? "", csvSafe(r.latestReview?.note ?? "")])]), { headers: {
        "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="qlimwelt-evidence-index.csv"',
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      } });
    }
    return NextResponse.json({ source: "workspace", evidence: rows, reviewAvailable: reviews.available }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return failure("Evidence library could not be read.", 503); }
}

/** Explicitly requested deletion of ONE library document, never activity attachments. */
export async function handleComplianceEvidenceDelete(request: Request) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;
  const ctx = auth.ctx;
  if (!["admin","manager","member"].includes(ctx.role)) return failure("Your role cannot delete evidence.", 403);
  const body = await request.json().catch(() => null);
  if (typeof body?.id !== "string" || !uuid.test(body.id) || body.confirm !== true) return failure("Explicit document deletion confirmation required.", 400);
  try {
    const { data, error } = await ctx.supabase.from("evidence_files").select(columns)
      .eq("company_id", ctx.companyId).is("activity_id", null).eq("id", body.id)
      .like("storage_path", prefix(ctx.companyId) + "%").maybeSingle();
    if (error) return failure("Evidence lookup failed.", 503);
    if (!data || !data.storage_path.startsWith(prefix(ctx.companyId))) return failure("Evidence not found.", 404);
    if (ctx.role !== "admin" && data.uploaded_by !== ctx.userId) return failure("Only an admin or the uploader may delete this document.", 403);
    const removal = await ctx.supabase.storage.from("evidence").remove([data.storage_path]);
    if (removal.error || removal.data?.length !== 1) return failure("Storage deletion was not confirmed; metadata has been retained.", 503);
    const removed = await ctx.supabase.from("evidence_files").delete().eq("id", body.id)
      .eq("company_id", ctx.companyId).is("activity_id", null).eq("storage_path", data.storage_path).select("id").maybeSingle();
    if (removed.error || !removed.data) return failure("File was removed but its metadata could not be reconciled. Contact a workspace administrator.", 503);
    return NextResponse.json({ ok: true, id: body.id }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return failure("Deletion could not be confirmed.", 503); }
}
