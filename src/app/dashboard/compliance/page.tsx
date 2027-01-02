"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  Download,
  FileText,
  FileUp,
  History,
  Loader2,
  Scale,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/dashboard/shared/page-header";
import { MetricCard } from "@/components/dashboard/shared/metric-card";
import { ChartCard } from "@/components/dashboard/shared/chart-card";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/dashboard/shared/data-table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { HelpCorner } from "@/components/ui/tooltip";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import Link from "next/link";
import type {
  ComplianceDashboardPayload,
  ComplianceEvidence,
  EvidenceReviewEvent,
  ComplianceFramework,
  ComplianceRequirement,
  ComplianceStatus,
  EvidenceVerification,
  RequirementStatus,
} from "@/types/compliance";

const ACCEPTED_EXT = ".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg";

function statusAccent(score: number): "success" | "warning" | "brand" {
  if (score >= 85) return "success";
  if (score >= 65) return "warning";
  return "brand";
}

function frameworkStatusBadge(status: ComplianceStatus): {
  variant: "success" | "warning" | "destructive" | "secondary";
  key: string;
} {
  switch (status) {
    case "complete":
    case "on_track":
      return { variant: "success", key: "compliancePage.statusOnTrack" };
    case "at_risk":
      return { variant: "warning", key: "compliancePage.statusAtRisk" };
    case "critical":
      return { variant: "destructive", key: "compliancePage.statusCritical" };
    default:
      return { variant: "secondary", key: "compliancePage.workspaceNotAssessed" };
  }
}

function progressIndicatorClass(pct: number) {
  if (pct >= 85) return "bg-emerald-500";
  if (pct >= 65) return "bg-amber-500";
  return "bg-red-500";
}

function ReqIcon({ status }: { status: RequirementStatus }) {
  if (status === "not_assessed") return <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />;
  if (status === "complete") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />;
  }
  if (status === "in_progress") {
    return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" aria-hidden />;
  }
  return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />;
}

function VerificationBadge({ status, t }: { status: EvidenceVerification; t: (k: string) => string }) {
  const map: Record<EvidenceVerification, { variant: "success" | "warning" | "destructive"; label: string }> = {
    verified: { variant: "success", label: t("compliancePage.verified") },
    pending: { variant: "warning", label: t("compliancePage.pending") },
    rejected: { variant: "destructive", label: t("compliancePage.rejected") },
  };
  const m = map[status];
  return <Badge variant={m.variant}>{m.label}</Badge>;
}

function ComplianceSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-40 rounded-xl" />
      <Skeleton className="h-10 w-full max-w-xl rounded-lg" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </div>
  );
}

export default function CompliancePage() {
  const t = useT();
  const { locale } = useLocale();
  const { company, membership, user, loading: authLoading } = useAuth();
  const workspaceId = company?.id;
  const accountId = user?.id;
  const canUpload = !!membership && ["admin", "manager", "member"].includes(membership.role);
  const [loading, setLoading] = useState(true);
  const [baseData, setBaseData] = useState<ComplianceDashboardPayload | null>(null);
  const [loadedAccount, setLoadedAccount] = useState<string | undefined>();
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<ComplianceFramework | null>(null);
  const [expandedReq, setExpandedReq] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{ id: string | null; name: string; canReview: boolean; previousReviewId: string | null } | null>(null);
  const [reviewHistory, setReviewHistory] = useState<EvidenceReviewEvent[]>([]);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewDecision, setReviewDecision] = useState<EvidenceVerification | "">("");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(25);
  const reviewLoadGeneration = useRef(0);
  const [dragOver, setDragOver] = useState(false);
  const [framework, setFramework] = useState("CSRD");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setSelected(null);
    reviewLoadGeneration.current++;
    setReviewTarget(null);
    setBaseData(null);
    setLoadError("");
    if (authLoading) return;
    if (!workspaceId || !accountId) {
      setLoading(false);
      setLoadError(t("compliancePage.workspaceSignIn"));
      return;
    }
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(`/api/compliance?locale=${locale}`, { credentials: "include", cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error(t("compliancePage.workspaceLoadFailed"));
        const payload = await res.json() as ComplianceDashboardPayload;
        if (payload.workspace?.companyId !== workspaceId) throw new Error(t("compliancePage.workspaceLoadFailed"));
        if (!controller.signal.aborted) { setBaseData(payload); setLoadedAccount(accountId); }
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : t("compliancePage.workspaceLoadFailed"));
      } finally { if (!controller.signal.aborted) setLoading(false); }
    })();
    return () => controller.abort();
  }, [workspaceId, accountId, authLoading, locale, revision, t]);

  const data = !authLoading && baseData?.workspace?.companyId === workspaceId && loadedAccount === accountId ? baseData : null;
  const evidence = data?.evidence ?? [];

  const queueReport = useCallback(async (templateId = "csrd") => {
    if (reporting) return;
    setReporting(true);
    try {
      const res = await fetch("/api/report/generate", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ templateId }),
      });
      if (!res.ok || !res.headers.get("content-type")?.includes("application/pdf")) throw new Error("Report unavailable");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `qlimwelt-${templateId.replace(/^exp-/, "")}-draft.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast({ title: t("compliancePage.workspaceReportReady"), variant: "success" });
    } catch { toast({ title: t("compliancePage.toastReportFailed"), variant: "destructive" }); }
    finally { setReporting(false); }
  }, [reporting, t]);

  const uploadFiles = useCallback(async (files: FileList | File[]) => {
    if (uploading || !canUpload) return;
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(true);
    let saved = 0;
    try {
      for (const file of list) {
        if (file.size > 4 * 1024 * 1024) throw new Error(t("compliancePage.workspaceFileLimit"));
        const form = new FormData();
        form.append("file", file);
        form.append("framework", framework);
        const res = await fetch("/api/compliance/evidence", { method: "POST", credentials: "include", body: form });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.evidence?.id) throw new Error(json.error || t("compliancePage.toastUploadFailed"));
        saved++;
      }
      toast({ title: t("compliancePage.toastUploadOk"), description: t("compliancePage.toastUploadOkDesc", { count: String(saved) }), variant: "success" });
    } catch (error) {
      toast({ title: t("compliancePage.toastUploadFailed"), description: `${saved}/${list.length}. ${error instanceof Error ? error.message : ""}`, variant: "destructive" });
    } finally { setUploading(false); setRevision(n => n + 1); }
  }, [canUpload, framework, uploading, t]);

  const downloadEvidence = async (url: string, filename: string) => {
    try {
      const res = await fetch(url, { credentials: "include", cache: "no-store" });
      if (!res.ok) throw new Error("Download failed");
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement("a"); a.href = href; a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    } catch { toast({ title: t("compliancePage.workspaceDownloadFailed"), variant: "destructive" }); }
  };

  const deleteEvidence = async (id: string, name: string) => {
    if (deleting || !window.confirm(t("compliancePage.workspaceDeleteConfirm", { name }))) return;
    setDeleting(id);
    try {
      const res = await fetch("/api/compliance/evidence", { method: "DELETE", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, confirm: true }) });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.ok) throw new Error(result.error || t("compliancePage.workspaceDeleteFailed"));
      toast({ title: t("compliancePage.workspaceDeleteSuccess"), variant: "success" });
    } catch (error) { toast({ title: t("compliancePage.workspaceDeleteFailed"), description: error instanceof Error ? error.message : undefined, variant: "destructive" }); }
    finally { setDeleting(null); setRevision(n => n + 1); }
  };

  const openReviewHistory = async (row?: ComplianceEvidence) => {
    const generation = ++reviewLoadGeneration.current;
    setReviewTarget({ id: row?.id ?? null, name: row?.name ?? t("compliancePage.reviewHistory"), canReview: !!row?.canReview, previousReviewId: row?.latestReview?.id ?? null });
    setReviewHistory([]); setReviewDecision(""); setReviewNote(""); setReviewError(""); setHistoryLimit(25); setReviewLoading(true);
    try {
      const res = await fetch("/api/compliance/evidence/reviews" + (row ? "?id=" + encodeURIComponent(row.id) : ""), {credentials:"include",cache:"no-store"});
      const json = await res.json();
      if (!res.ok || !Array.isArray(json.events)) throw new Error(json.error || t("compliancePage.reviewFailed"));
      if(generation!==reviewLoadGeneration.current)return;
      const events = json.events as EvidenceReviewEvent[];
      setReviewHistory(events);
      if (row) setReviewTarget(prev => prev?.id === row.id ? {...prev,previousReviewId:events[0]?.id ?? null} : prev);
    } catch(error) { if(generation===reviewLoadGeneration.current)setReviewError(error instanceof Error ? error.message : t("compliancePage.reviewFailed")); }
    finally { if(generation===reviewLoadGeneration.current)setReviewLoading(false); }
  };

  const submitReview = async () => {
    if(!reviewTarget?.id || !reviewTarget.canReview || !reviewDecision || reviewNote.trim().length<3 || reviewSaving || reviewLoading || !!reviewError)return;
    setReviewSaving(true);
    try {
      const res = await fetch("/api/compliance/evidence/reviews",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:reviewTarget.id,decision:reviewDecision,note:reviewNote,previousReviewId:reviewTarget.previousReviewId})});
      const json = await res.json().catch(()=>({}));
      if(!res.ok||!json.ok)throw new Error(json.error||t("compliancePage.reviewFailed"));
      toast({title:t("compliancePage.reviewSaved"),variant:"success"});
      setReviewTarget(null);
      setRevision(n=>n+1);
    } catch(error) {
      const message=error instanceof Error?error.message:t("compliancePage.reviewFailed");
      setReviewError(message);
      toast({title:t("compliancePage.reviewFailed"),description:message,variant:"destructive"});
    } finally {setReviewSaving(false);}
  };

  if (loading || authLoading) {
    return (
      <div className="space-y-4">
        <PageHeader
          title={t("pages.compliance.title")}
          description={t("pages.compliance.description")}
          tip={t("compliancePage.tip")}
        />
        <ComplianceSkeleton />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <PageHeader
          title={t("pages.compliance.title")}
          description={t("pages.compliance.description")}
        />
        <div className="dash-card flex flex-col items-center justify-center gap-3 p-12 text-center">
          <ShieldCheck className="h-10 w-10 text-muted-foreground/50" />
          <h3 className="text-lg font-semibold">{t("compliancePage.emptyTitle")}</h3>
          <p className="max-w-md text-sm text-muted-foreground">{loadError || t("compliancePage.workspaceLoadFailed")}</p>
          <Button onClick={() => setRevision(n => n + 1)}>
            {t("compliancePage.workspaceRetry")}
          </Button>
        </div>
      </div>
    );
  }

  const ov = data.overview;
  const readiness = data.validation.readinessScore;
  const riskLabel =
    data.validation.auditRisk === "low"
      ? t("compliancePage.riskLow")
      : data.validation.auditRisk === "high"
        ? t("compliancePage.riskHigh")
        : t("compliancePage.riskMedium");
  const riskVariant =
    data.validation.auditRisk === "low"
      ? "success"
      : data.validation.auditRisk === "high"
        ? "destructive"
        : "warning";

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("pages.compliance.title")}
        description={t("pages.compliance.description")}
        tip={t("compliancePage.tip")}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadEvidence("/api/compliance/evidence?format=csv", "qlimwelt-evidence-index.csv")}
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              {t("compliancePage.exportEvidence")}
            </Button>
            <Button size="sm" disabled={reporting} onClick={() => queueReport("csrd")}>
              <FileText className="mr-1.5 h-3.5 w-3.5" />
              {t("compliancePage.generateReport")}
            </Button>
          </>
        }
      />

      <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground" role="status">
        {t("compliancePage.workspaceNotice", { count: data.workspace?.activityCount ?? 0 })}
        {data.workspace?.containsSampleData && <p className="mt-1 font-medium text-amber-700">{t("compliancePage.workspaceSample")}</p>}
      </div>
      {/* Readiness hero — Targets-style summary */}
      <div className="dash-card relative overflow-hidden">
        <HelpCorner content={t("compliancePage.overallTip")} />
        <div className="border-b border-border/40 bg-gradient-to-r from-brand/5 to-transparent p-6 pr-12">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand/15 text-brand-dark">
                <Scale className="h-6 w-6" />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {t("compliancePage.readinessHeroLabel")}
                </p>
                <h2 className="text-xl font-semibold tracking-tight">
                  {t("compliancePage.readinessScore")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("compliancePage.auditRiskInline", { risk: riskLabel })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={riskVariant} className="text-sm">
                {riskLabel}
              </Badge>
              <span className="dash-num text-2xl font-semibold tracking-tight">{readiness}%</span>
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex justify-between text-sm">
              <span className="font-medium">{t("compliancePage.readinessScore")}</span>
              <span className="dash-num">{readiness}%</span>
            </div>
            <Progress
              value={Math.min(100, readiness)}
              className="h-2.5"
              indicatorClassName={progressIndicatorClass(readiness)}
            />
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="dash-tab-list h-auto w-full justify-start">
          <TabsTrigger value="overview" className="dash-tab-trigger">
            {t("compliancePage.tabOverview")}
          </TabsTrigger>
          <TabsTrigger value="frameworks" className="dash-tab-trigger">
            {t("compliancePage.tabFrameworks")}
          </TabsTrigger>
          <TabsTrigger value="progress" className="dash-tab-trigger">
            {t("compliancePage.tabProgress")}
          </TabsTrigger>
          <TabsTrigger value="evidence" className="dash-tab-trigger">
            {t("compliancePage.tabEvidence")}
          </TabsTrigger>
          <TabsTrigger value="export" className="dash-tab-trigger">
            {t("compliancePage.tabExport")}
          </TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="mt-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              label={t("compliancePage.overallCompliance")}
              value={`${ov.overallCompliance}%`}
              sub={t("compliancePage.overallSub")}
              icon={ShieldCheck}
              accent={statusAccent(ov.overallCompliance)}
              progress={ov.overallCompliance}
              size="compact"
              tooltip={t("compliancePage.overallTip")}
            />
            <MetricCard
              label={t("compliancePage.frameworksActive")}
              value={String(ov.frameworksActive)}
              sub={t("compliancePage.frameworksActiveSub")}
              icon={Scale}
              accent="teal"
              progress={Math.round((ov.frameworksActive / data.frameworks.length) * 100)}
              size="compact"
              tooltip={t("compliancePage.frameworksActiveTip")}
            />
            <MetricCard
              label={t("compliancePage.openIssues")}
              value={String(ov.openIssues)}
              sub={t("compliancePage.openIssuesSub")}
              icon={AlertTriangle}
              accent={ov.openIssues > 10 ? "warning" : "success"}
              progress={Math.max(5, 100 - ov.openIssues * 4)}
              size="compact"
              tooltip={t("compliancePage.openIssuesTip")}
            />
            <MetricCard
              label={t("compliancePage.upcomingDeadlines")}
              value="—"
              sub={t("compliancePage.upcomingDeadlinesSub")}
              icon={FileText}
              accent="indigo"
              
              size="compact"
              tooltip={t("compliancePage.upcomingDeadlinesTip")}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={t("compliancePage.reportValidation")}
              tip={t("compliancePage.reportValidationDesc")}
              icon={CheckCircle2}
              accent="brand"
              expandable={false}
            >
              <ul className="space-y-3">
                {data.validation.items.map((item) => (
                  <li key={item.id} className="flex items-center gap-2.5 text-sm">
                    {item.status === "pass" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden />
                    )}
                    <span className={item.status === "warn" ? "text-foreground" : "text-muted-foreground"}>
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border/40 pt-4">
                <div>
                  <p className="dash-label">{t("compliancePage.readinessScore")}</p>
                  <p className="mt-0.5 text-2xl font-semibold tracking-tight dash-num">{readiness}%</p>
                </div>
                <div>
                  <p className="dash-label">{t("compliancePage.auditRisk")}</p>
                  <Badge variant={riskVariant} className="mt-1">
                    {riskLabel}
                  </Badge>
                </div>
              </div>
            </ChartCard>

            <ChartCard
              title={t("compliancePage.aiAdvisor")}
              tip={t("compliancePage.aiAdvisorSub")}
              description={t("compliancePage.aiAdvisorSub")}
              icon={Sparkles}
              accent="teal"
              expandable={false}
            >
              <div
                className="rounded-xl border border-border/50 bg-muted/30 p-4 text-sm leading-relaxed whitespace-pre-line text-foreground"
                role="status"
                aria-live="polite"
              >
                {data.aiInsight}
              </div>
            </ChartCard>
          </div>
        </TabsContent>

        {/* Frameworks */}
        <TabsContent value="frameworks" className="mt-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.frameworks.map((fw) => {
              const badge = frameworkStatusBadge(fw.status);
              return (
                <button
                  key={fw.id}
                  type="button"
                  onClick={() => setSelected(fw)}
                  className="dash-card group relative overflow-hidden p-4 text-left transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand-dark ring-1 ring-brand/20">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold tracking-normal">{fw.shortName}</h3>
                        <Badge variant={badge.variant} className="text-[10px]">
                          {t(badge.key)}
                        </Badge>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground">{fw.name}</p>
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="mb-1.5 flex justify-between text-xs">
                      <span className="text-muted-foreground">{t("compliancePage.completion")}</span>
                      <span className="dash-num font-medium">—</span>
                    </div>

                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {t("compliancePage.lastUpdated")}
                      {": "}
                      {fw.updatedAt}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </TabsContent>

        {/* Progress */}
        <TabsContent value="progress" className="mt-0 space-y-4">
          <ChartCard
            title={t("compliancePage.progress")}
            tip={t("compliancePage.progressDesc")}
            icon={CheckCircle2}
            accent="brand"
            expandable={false}
            noPadding
          >
            <div className="divide-y divide-border/40">
              {data.progressChecklist.map((req) => (
                <RequirementRow
                  key={req.id}
                  req={req}
                  expanded={expandedReq === req.id}
                  onToggle={() => setExpandedReq((id) => (id === req.id ? null : req.id))}
                  t={t}
                />
              ))}
            </div>
          </ChartCard>
        </TabsContent>

        {/* Evidence */}
        <TabsContent value="evidence" className="mt-0 space-y-4">
          <div
            className={cn(
              "dash-card flex flex-col items-center justify-center gap-2 border-2 border-dashed p-6 text-center transition-colors",
              dragOver ? "border-brand bg-brand/5" : "border-border/60"
            )}
            onDragOver={(e) => {
              e.preventDefault();
              if (canUpload) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (canUpload && e.dataTransfer.files?.length) void uploadFiles(e.dataTransfer.files);
            }}
          >
            <Upload className="h-7 w-7 text-muted-foreground" />
            <p className="text-sm font-medium">{t("compliancePage.dropTitle")}</p>
            <p className="max-w-lg text-xs text-muted-foreground">{canUpload ? t("compliancePage.workspaceFileLimit") : t("compliancePage.workspaceReadOnly")}</p>
            <label className="text-xs text-muted-foreground">
              {t("compliancePage.colFramework")}{" "}
              <select className="rounded border border-border bg-background px-2 py-1" value={framework} onChange={e => setFramework(e.target.value)} disabled={!canUpload || uploading}>
                {["CSRD","ESRS","GHG Protocol","CDP","ISSB","General"].map(f => <option key={f}>{f}</option>)}
              </select>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              className="sr-only"
              accept={ACCEPTED_EXT}
              multiple
              disabled={!canUpload || uploading}
              onChange={(e) => {
                if (e.target.files?.length) void uploadFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <Button
              size="sm"
              variant="outline"
              className="mt-1"
              disabled={uploading || !canUpload}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileUp className="mr-1.5 h-3.5 w-3.5" />
              )}
              {t("compliancePage.browseFiles")}
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/50 px-3 py-2 text-xs text-muted-foreground">
            <span>{data.workspace?.evidenceReviewAvailable ? t("compliancePage.reviewDisclaimer") : t("compliancePage.reviewUnavailable")}</span>
            {data.workspace?.evidenceReviewAvailable && <Button size="sm" variant="outline" onClick={()=>openReviewHistory()}><History className="mr-1 h-3.5 w-3.5"/>{t("compliancePage.reviewHistory")}</Button>}
          </div>
          {evidence.length === 0 ? (
            <div className="dash-card flex flex-col items-center gap-2 p-10 text-center">
              <FileText className="h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm font-medium">{t("compliancePage.evidenceEmpty")}</p>
              <p className="text-xs text-muted-foreground">{t("compliancePage.evidenceEmptyBody")}</p>
            </div>
          ) : (
            <DataTable tip={t("compliancePage.evidenceDesc")}>
              <table className="w-full min-w-[720px]">
                <DataTableHeader>
                  <DataTableHead>{t("compliancePage.colDocument")}</DataTableHead>
                  <DataTableHead>{t("compliancePage.colFramework")}</DataTableHead>
                  <DataTableHead>{t("compliancePage.colUploadedBy")}</DataTableHead>
                  <DataTableHead>{t("compliancePage.colUploadDate")}</DataTableHead>
                  <DataTableHead>{t("compliancePage.colVerification")}</DataTableHead>
                  <DataTableHead>{t("compliancePage.colActions")}</DataTableHead>
                </DataTableHeader>
                <DataTableBody>
                  {evidence.map((row) => (
                    <DataTableRow key={row.id}>
                      <DataTableCell className="font-medium">{row.name}</DataTableCell>
                      <DataTableCell className="text-muted-foreground">{row.framework}</DataTableCell>
                      <DataTableCell>{row.uploadedBy}</DataTableCell>
                      <DataTableCell className="text-muted-foreground">{row.uploadDate}</DataTableCell>
                      <DataTableCell>
                        <VerificationBadge status={row.verified} t={t} />
                        {row.latestReview && <p className="mt-1 text-xs text-muted-foreground">{row.latestReview.createdAt.slice(0,10)}</p>}
                      </DataTableCell>
                      <DataTableCell>
                        <Button size="sm" variant="ghost" onClick={() => downloadEvidence(row.fileUrl, row.name)}>
                          <Download className="mr-1 h-3.5 w-3.5" />{t("compliancePage.download")}
                        </Button>
                        {data.workspace?.evidenceReviewAvailable && <Button size="sm" variant="ghost" onClick={()=>openReviewHistory(row)}>{row.canReview ? t("compliancePage.reviewDocument") : t("compliancePage.reviewHistory")}</Button>}
                        {row.canDelete && <Button size="sm" variant="ghost" disabled={!!deleting} className="text-destructive" onClick={() => deleteEvidence(row.id, row.name)}>{t("compliancePage.workspaceDelete")}</Button>}
                      </DataTableCell>
                    </DataTableRow>
                  ))}
                </DataTableBody>
              </table>
            </DataTable>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title={t("compliancePage.auditTrail")}
              tip={t("compliancePage.workspaceUploadHistory")}
              icon={History}
              accent="slate"
              expandable={false}
            >
              {data.auditLog.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("compliancePage.auditEmpty")}</p>
              ) : (
                <ol className="relative ml-3 space-y-0 border-l border-border/60">
                  {data.auditLog.map((entry) => (
                    <li key={entry.id} className="relative space-y-1 pb-6 pl-6 last:pb-0">
                      <span className="absolute -left-1.5 top-1.5 h-3 w-3 rounded-full border-2 border-background bg-brand ring-2 ring-brand/20" />
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground [word-spacing:0.25em]">
                        {entry.relativeLabel}
                      </p>
                      <p className="text-sm leading-relaxed">
                        <span className="font-medium">{entry.user}</span>
                        <span className="text-muted-foreground">{` ${entry.action}`}</span>
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </ChartCard>

            <ChartCard
              title={t("compliancePage.regulatoryUpdates")}
              tip={t("compliancePage.workspaceNoRegulations")}
              icon={FileText}
              accent="amber"
              expandable={false}
            >
              <p className="text-sm text-muted-foreground">{t("compliancePage.workspaceNoRegulations")}</p>
            </ChartCard>
          </div>
        </TabsContent>

        {/* Export */}
        <TabsContent value="export" className="mt-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{t("compliancePage.exportCenterDesc")}</p>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/reports">
                <FileText className="mr-1.5 h-3.5 w-3.5" />
                {t("compliancePage.openReports")}
              </Link>
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.exports.map((exp) => (
              <div key={exp.id} className="dash-card flex flex-col p-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand/10 text-brand-dark">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-lg font-semibold tracking-tight">{exp.name}</h3>
                <p className="mt-1 flex-1 text-xs leading-relaxed text-muted-foreground">{exp.description}</p>
                <div className="mt-4">
                  <Button size="sm" disabled={reporting} onClick={() => queueReport(exp.id)}>
                    <Download className="mr-1.5 h-3.5 w-3.5" />{t("compliancePage.workspaceGenerateDownload")}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Framework detail panel */}
      <Sheet open={!!reviewTarget} onOpenChange={open=>{if(!open&&!reviewSaving){reviewLoadGeneration.current++;setReviewTarget(null);}}}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{reviewTarget?.name}</SheetTitle>
            <SheetDescription>{t("compliancePage.reviewDisclaimer")}</SheetDescription>
          </SheetHeader>
          <div className="mt-5 space-y-4">
            {reviewTarget?.canReview && <div className="space-y-3 rounded-lg border border-border p-4">
              <label className="block text-sm font-medium" htmlFor="review-decision">{t("compliancePage.reviewDecision")}</label>
              <select id="review-decision" value={reviewDecision} onChange={event=>setReviewDecision(event.target.value as EvidenceVerification|"")} disabled={reviewSaving||reviewLoading} className="w-full rounded border border-border bg-background p-2 text-sm">
                <option value="">{t("compliancePage.reviewSelect")}</option>
                <option value="verified">{t("compliancePage.verified")}</option>
                <option value="rejected">{t("compliancePage.rejected")}</option>
                <option value="pending">{t("compliancePage.reviewReopen")}</option>
              </select>
              <label className="block text-sm font-medium" htmlFor="review-note">{t("compliancePage.reviewNote")}</label>
              <textarea id="review-note" value={reviewNote} onChange={event=>setReviewNote(event.target.value)} maxLength={500} rows={3} disabled={reviewSaving||reviewLoading} className="w-full rounded border border-border bg-background p-2 text-sm"/>
              <Button disabled={reviewSaving||reviewLoading||!!reviewError||!reviewDecision||reviewNote.trim().length<3} onClick={submitReview}>{reviewSaving?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:null}{t("compliancePage.reviewRecord")}</Button>
            </div>}
            <h3 className="text-sm font-semibold">{t("compliancePage.reviewHistory")}</h3>
            {reviewLoading && <p className="text-sm text-muted-foreground">{t("compliancePage.reviewLoading")}</p>}
            {reviewError && <p role="alert" className="rounded border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{reviewError}</p>}
            {!reviewLoading&&!reviewError&&reviewHistory.length===0&&<p className="text-sm text-muted-foreground">{t("compliancePage.reviewEmpty")}</p>}
            <div className="space-y-2">
              {reviewHistory.slice(0,historyLimit).map(item=><div key={item.id} className="space-y-2 rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium break-all">{item.documentName}</span><VerificationBadge status={item.decision} t={t}/></div>
                <p className="text-xs text-muted-foreground">{item.reviewer} · {new Date(item.createdAt).toLocaleString()}</p>
                <p className="whitespace-pre-wrap break-words text-sm">{item.note}</p>
              </div>)}
            </div>
            {reviewHistory.length>historyLimit&&<Button variant="outline" onClick={()=>setHistoryLimit(n=>n+25)}>{t("compliancePage.reviewMore")}</Button>}
          </div>
        </SheetContent>
      </Sheet>
      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle>{selected.shortName}</SheetTitle>
                <SheetDescription>{selected.name}</SheetDescription>
              </SheetHeader>
              <div className="mt-6 space-y-6">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge variant={frameworkStatusBadge(selected.status).variant}>
                      {t(frameworkStatusBadge(selected.status).key)}
                    </Badge>
                    <span className="dash-num text-sm font-medium">—</span>
                  </div>

                  <p className="mt-2 text-xs text-muted-foreground">
                    {t("compliancePage.lastUpdated")}
                    {": "}
                    {selected.updatedAt}
                  </p>
                </div>

                <DetailBlock title={t("compliancePage.overview")}>{selected.description}</DetailBlock>

                <div>
                  <h4 className="text-sm font-semibold">{t("compliancePage.requirementsChecklist")}</h4>
                  <ul className="mt-2 space-y-2">
                    {selected.requirements.map((r) => (
                      <li key={r.id} className="rounded-lg border border-border/50 p-3 text-sm">
                        <div className="flex items-start gap-2">
                          <ReqIcon status={r.status} />
                          <div>
                            <p className="font-medium">{r.title}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{r.recommendation}</p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <DetailBlock title={t("compliancePage.currentStatus")}>
                  {t("compliancePage.workspaceNotAssessed")}
                </DetailBlock>


              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function DetailBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      <div className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

function RequirementRow({
  req,
  expanded,
  onToggle,
  t,
}: {
  req: ComplianceRequirement;
  expanded: boolean;
  onToggle: () => void;
  t: (k: string, p?: Record<string, string | number>) => string;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        aria-expanded={expanded}
      >
        <ReqIcon status={req.status} />
        <span className="min-w-0 flex-1 text-sm font-medium tracking-normal">{req.title}</span>
        <Badge variant={req.priority === "high" ? "warning" : "secondary"} className="text-[10px]">
          {req.priority === "high"
            ? t("compliancePage.priorityHigh")
            : req.priority === "medium"
              ? t("compliancePage.priorityMedium")
              : t("compliancePage.priorityLow")}
        </Badge>
        <ChevronDown
          className={cn("h-4 w-4 text-muted-foreground transition-transform", expanded && "rotate-180")}
        />
      </button>
      {expanded && (
        <div className="space-y-2 border-t border-border/30 bg-muted/10 px-4 py-3 pl-11 text-sm">
          {req.detail && <p className="text-muted-foreground">{req.detail}</p>}
          <p>
            <span className="font-medium">{t("compliancePage.recommendation")}: </span>
            {req.recommendation}
          </p>
        </div>
      )}
    </div>
  );
}
