/** Release labels describe evidence and scope, not a production SLA.
 * Only synthetic workflows that passed Phase 16/18 acceptance receive "pilot".
 * Unverified or unfinished paths fail closed to beta-testing (never Live).
 */
export type ReleaseStatus = "pilot" | "beta" | "beta-testing";
type PageRelease = { pattern: string; status: ReleaseStatus; en: string; de: string };
export const DASHBOARD_RELEASE: readonly PageRelease[] = [
  {pattern:"/dashboard",status:"pilot",en:"Synthetic overview workflow validated; live customer access requires release approval.",de:"Synthetischer Übersichtsablauf geprüft; Kundenzugriff erfordert Freigabe."},
  {pattern:"/dashboard/overview",status:"pilot",en:"Synthetic workspace totals and tenant isolation validated.",de:"Synthetische Arbeitsbereichssummen und Mandantentrennung geprüft."},
  {pattern:"/dashboard/reduction-planner",status:"beta",en:"Opportunity estimates require source verification and customer validation.",de:"Maßnahmenschätzungen erfordern Quellen- und Kundenprüfung."},
  {pattern:"/dashboard/action-plans",status:"pilot",en:"Action persistence and role-restricted review tested with synthetic records.",de:"Speicherung und rollenbasierte Maßnahmenprüfung mit Beispieldaten getestet."},
  {pattern:"/dashboard/suppliers",status:"beta",en:"Manual supplier records are implemented; real supplier integrations and workflows are not yet verified.",de:"Manuelle Lieferantendaten sind implementiert; echte Integrationen und Abläufe sind noch nicht geprüft."},
  {pattern:"/dashboard/resources",status:"pilot",en:"Synthetic facility and resource workflows validated; live meter feeds are not available.",de:"Synthetische Standort- und Ressourcenabläufe geprüft; Live-Zählerdaten sind nicht verfügbar."},
  {pattern:"/dashboard/risk-monitor",status:"beta",en:"Recorded-data review tools are available; continuous external risk monitoring is not verified.",de:"Prüfwerkzeuge für erfasste Daten sind verfügbar; externe Echtzeitrisiken sind nicht geprüft."},
  {pattern:"/dashboard/carbon-reporting",status:"pilot",en:"Synthetic Scope 1–3 ledger and export workflows tested; not an independent assurance claim.",de:"Synthetisches Scope-1–3-Inventar und Exporte getestet; keine unabhängige Prüfung."},
  {pattern:"/dashboard/climate-intelligence",status:"beta",en:"QAI uses recorded data and deterministic decision rules. External AI, forecasts and automated decisions are not available.",de:"QAI nutzt erfasste Daten und deterministische Entscheidungsregeln. Externe KI, Prognosen und automatische Entscheidungen sind nicht verfügbar."},
  {pattern:"/dashboard/data-collection",status:"pilot",en:"Manual entry and validated spreadsheet import tested with synthetic data. Live connectors remain in Beta Testing.",de:"Manuelle Eingabe und Tabellenimport mit Beispieldaten geprüft. Live-Konnektoren bleiben im Beta Testing."},
  {pattern:"/dashboard/connected-systems",status:"beta-testing",en:"Live ERP, finance, energy and supplier sync are not available. Import source exports via Data Hub; no credentials or simulated sync.",de:"Live-Synchronisierung von ERP, Finanzen, Energie und Lieferanten ist nicht verfügbar. Quellexporte über den Daten-Hub importieren; keine Zugangsdaten oder simulierte Synchronisierung."},
  {pattern:"/dashboard/data-quality",status:"beta",en:"Recorded quality review is implemented; broader customer-quality checks remain under validation.",de:"Die Prüfung erfasster Daten ist implementiert; weitergehende Kundenprüfungen laufen noch."},
  {pattern:"/dashboard/emissions",status:"pilot",en:"Synthetic activity reconciliation and tenant isolation tested.",de:"Synthetische Aktivitätsabgleiche und Mandantentrennung getestet."},
  {pattern:"/dashboard/emissions/advanced",status:"beta",en:"Advanced analysis is undergoing customer validation.",de:"Erweiterte Analysen werden noch mit Kunden validiert."},
  {pattern:"/dashboard/assessments",status:"beta",en:"Assessment workflows are implemented; full customer validation remains outstanding.",de:"Bewertungsabläufe sind implementiert; die vollständige Kundenvalidierung steht aus."},
  {pattern:"/dashboard/assessments/new",status:"beta",en:"Assessment creation is undergoing validation.",de:"Die Erstellung von Bewertungen wird noch geprüft."},
  {pattern:"/dashboard/assessments/[id]",status:"beta",en:"Assessment calculations and review require customer validation.",de:"Bewertungsberechnungen und Prüfungen erfordern Kundenvalidierung."},
  {pattern:"/dashboard/products",status:"beta",en:"Product carbon and BOM workflows have component tests; full hosted workflow validation is pending.",de:"Produkt-CO₂- und Stücklistenabläufe sind komponentengeprüft; die vollständige gehostete Prüfung steht aus."},
  {pattern:"/dashboard/products/[id]",status:"beta",en:"Product-level results require factor and workflow validation.",de:"Produktergebnisse erfordern Faktor- und Ablaufprüfung."},
  {pattern:"/dashboard/products/[id]/bom/[bomId]",status:"beta",en:"BOM import, calculations and scenario tools are under workflow validation; vendor exports are not live connections.",de:"Stücklistenimport, Berechnungen und Szenarien werden geprüft; Lieferantenexporte sind keine Live-Verbindungen."},
  {pattern:"/dashboard/targets",status:"beta",en:"Targets are planning aids, not verified future emissions forecasts.",de:"Ziele sind Planungshilfen, keine verifizierten Emissionsprognosen."},
  {pattern:"/dashboard/reports",status:"pilot",en:"Synthetic inventory exports tested; customers must review reporting scope.",de:"Synthetische Inventarexporte geprüft; Kunden müssen den Berichtsumfang prüfen."},
  {pattern:"/dashboard/reports/advanced",status:"beta",en:"Advanced report formats are undergoing full customer validation.",de:"Erweiterte Berichtsformate werden noch vollständig mit Kunden validiert."},
  {pattern:"/dashboard/compliance",status:"beta",en:"Evidence, permission and PDF workflows tested; no legal compliance or audit certification implied.",de:"Nachweis-, Berechtigungs- und PDF-Abläufe geprüft; keine Rechtskonformitäts- oder Prüfungszertifizierung."},
  {pattern:"/dashboard/team",status:"beta",en:"Role controls are implemented; external email delivery is disabled in isolated staging.",de:"Rollensteuerung ist implementiert; externer E-Mail-Versand ist in der isolierten Testumgebung deaktiviert."},
  {pattern:"/dashboard/settings",status:"beta",en:"Workspace settings require full hosted validation; do not enter production credentials.",de:"Arbeitsbereichseinstellungen erfordern vollständige gehostete Validierung; keine Produktionszugangsdaten eingeben."},
];
export const PREVIEW_ROUTES: Readonly<Record<string,string>> = {
  "/preview-dashboard":"/dashboard/overview",
  "/preview-dashboard/opportunities":"/dashboard/reduction-planner",
  "/preview-dashboard/action-plans":"/dashboard/action-plans",
  "/preview-dashboard/suppliers":"/dashboard/suppliers",
  "/preview-dashboard/resources":"/dashboard/resources",
  "/preview-dashboard/risk-monitor":"/dashboard/risk-monitor",
  "/preview-dashboard/carbon-reporting":"/dashboard/carbon-reporting",
  "/preview-dashboard/qai":"/dashboard/climate-intelligence",
  "/preview-dashboard/data-hub":"/dashboard/data-collection",
  "/preview-dashboard/connected-systems":"/dashboard/connected-systems",
};
const UNKNOWN: PageRelease = {pattern:"*",status:"beta-testing",en:"This page has not been release-validated.",de:"Diese Seite ist noch nicht für die Veröffentlichung geprüft."};
function matches(pattern:string,path:string){
  const a=pattern.split("/"), b=path.split("/");
  return a.length===b.length && a.every((part,i)=>part===b[i] || (/^\[[^\]]+\]$/.test(part)&&Boolean(b[i])));
}
export function releaseForPath(pathname:string|null|undefined):PageRelease {
  const path=(pathname || "").split(/[?#]/)[0].replace(/\/$/,"") || "/";
  const actual=PREVIEW_ROUTES[path] ?? path;
  return DASHBOARD_RELEASE.find(entry=>entry.pattern===actual) ?? DASHBOARD_RELEASE.find(entry=>matches(entry.pattern,actual)) ?? UNKNOWN;
}
export function releaseLabel(status:ReleaseStatus, locale:string) {
  return status==="pilot" ? (locale==="de"?"Pilot-geprüft":"Pilot validated") : status==="beta"?"Beta":"Beta Testing";
}
