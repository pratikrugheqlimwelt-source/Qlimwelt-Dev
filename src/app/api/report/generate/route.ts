import { NextResponse } from "next/server";
import { requireCompanyAuth } from "@/lib/export/auth";
import { loadComplianceWorkspace } from "@/lib/compliance/workspace";
import { sumByScope, sumEmissionsTCO2e, parseReportScope2Basis, selectReportScope2Basis } from "@/lib/calculations/engine";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const runtime = "nodejs";
const templates: Record<string, string> = {
  csrd: "CSRD", esrs: "ESRS", ghg: "GHG inventory", cdp: "CDP", investor: "Investor ESG", audit: "Audit evidence",
};
// Preserve every glyph supported by the embedded standard font; fall back only for unsupported glyphs.
const safe = (s: string, supported: ReadonlySet<number>) => Array.from(s.normalize("NFC")).slice(0, 115)
  .map(char => supported.has(char.codePointAt(0)!) ? char : /\s/u.test(char) ? " " : "?").join("");
const format = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 3 });

export async function POST(request: Request) {
  const auth = await requireCompanyAuth();
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const key = typeof body?.templateId === "string" ? body.templateId.replace(/^exp-/, "") : "";
  if (!Object.hasOwn(templates, key)) return NextResponse.json({ error: "Unknown report template." }, { status: 400 });
  const scope2Basis = parseReportScope2Basis(body?.scope2Basis);
  if (!scope2Basis) return NextResponse.json({ error: "Unsupported Scope 2 reporting basis." }, { status: 400 });
  try {
    const { dashboard, activities: allActivities, companyName } = await loadComplianceWorkspace(auth.ctx);
    const { selected: activities, excludedScope2ActivityCount } = selectReportScope2Basis(allActivities, scope2Basis);
    const scope = sumByScope(activities);
    const total = sumEmissionsTCO2e(activities);
    if (!Number.isFinite(total) || Object.values(scope).some(x => !Number.isFinite(x))) throw new Error("Invalid emissions total.");
    const pdf = await PDFDocument.create();
    const [font, bold] = await Promise.all([pdf.embedFont(StandardFonts.Helvetica), pdf.embedFont(StandardFonts.HelveticaBold)]);
    const normalGlyphs = new Set(font.getCharacterSet()), boldGlyphs = new Set(bold.getCharacterSet());
    const page = pdf.addPage([595, 842]);
    const ink = rgb(.10, .15, .20), muted = rgb(.35, .42, .48), green = rgb(.25, .57, .22);
    const draw = (text: string, y: number, size = 11, strong = false) => {
      const f = strong ? bold : font;
      let line = safe(text, strong ? boldGlyphs : normalGlyphs);
      while (f.widthOfTextAtSize(line, size) > 500) line = line.slice(0, -1);
      page.drawText(line, { x: 45, y, size, font: f, color: strong ? ink : muted });
    };
    page.drawRectangle({ x: 0, y: 832, width: 595, height: 10, color: green });
    draw("QLIMWELT  /  CLIMATE INTELLIGENCE", 786, 11, true);
    draw(templates[key] + " - draft inventory summary", 748, 21, true);
    draw(companyName, 716, 14, true);
    draw("Scope 2: " + scope2Basis + " | Alternative records excluded: " + excludedScope2ActivityCount + " | " + new Date().toISOString().slice(0, 10), 690);
    draw(dashboard.workspace?.containsSampleData ? "Workspace contains previously seeded sample data." : "Source: saved workspace inventory and evidence metadata.", 666);
    draw("Not an audited disclosure, submission or regulatory compliance assessment.", 644, 10, true);
    page.drawLine({ start: { x: 45, y: 625 }, end: { x: 550, y: 625 }, color: green, thickness: 1 });
    const n = activities.length;
    const rows: [string, string][] = [
      ["Inventory records", String(n)],
      ["Scope 1 (tCO2e)", activities.some(a => a.scope === "scope1") ? format(scope.scope1) : "No records"],
      ["Scope 2 (tCO2e)", activities.some(a => a.scope === "scope2") ? format(scope.scope2) : "No records"],
      ["Scope 3 (tCO2e)", activities.some(a => a.scope === "scope3") ? format(scope.scope3) : "No records"],
      ["Total recorded emissions (tCO2e)", n ? format(total) : "No records"],
      ["Activity evidence marked verified", String(activities.filter(a => a.evidenceStatus === "verified").length) + " / " + n],
      ["Activity evidence marked uploaded", String(activities.filter(a => a.evidenceStatus === "uploaded").length) + " / " + n],
      ["Documents verified / rejected / pending", dashboard.workspace?.evidenceReviewAvailable ? ["verified","rejected","pending"].map(status=>dashboard.evidence.filter(e=>e.verified===status).length).join(" / ") : "Review unavailable"],
      ["Indicative inventory readiness", n ? dashboard.overview.overallCompliance + "%" : "No records"],
      ["Data gap indicators", String(dashboard.overview.openIssues)],
    ];
    rows.forEach(([label, value], i) => {
      const y = 596 - i * 29;
      draw(label, y);
      page.drawText(value, { x: 550 - bold.widthOfTextAtSize(value, 11), y, size: 11, font: bold, color: ink });
      page.drawLine({ start: { x: 45, y: y - 9 }, end: { x: 550, y: y - 9 }, color: rgb(.9,.92,.93), thickness: .5 });
    });
    draw("Method and limitations", 278, 13, true);
    draw("Recorded emissions = activity quantity x factor x conversion / 1,000.", 253);
    draw("Readiness covers all workspace records, not just the selected Scope 2 basis.", 233);
    draw("Zero totals do not establish zero emissions or full scope coverage.", 213);
    draw("Document review is a recorded internal human decision, not assurance.", 193);
    draw("Download the separate evidence CSV index for document-level detail.", 173);
    draw("Review applicability, boundaries, completeness and assurance independently.", 153);
    draw("Confidential | Internal review only", 52, 9);
    const bytes = await pdf.save();
    return new NextResponse(new Uint8Array(bytes).buffer, { headers: {
      "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="qlimwelt-${key}-draft.pdf"`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return NextResponse.json({ error: "Report generation failed; no report was created." }, { status: 503 }); }
}
