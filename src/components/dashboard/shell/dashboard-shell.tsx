"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Gauge,
  Factory,
  BadgeCheck,
  ListChecks,
  ClipboardList,
  DatabaseZap,
  Plug,
  Layers2,
  BrainCircuit,
  TrendingDown,
  Milestone,
  FileChartColumn,
  Scale,
  Settings2,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Bell,
  Search,
  Calendar,
  ChevronDown,
  UsersRound,
  Settings,
  ShieldAlert,
  Package,
} from "lucide-react";
import { releaseForPath } from "@/lib/release-status";
import { ReleaseBadge, ReleasePageStatus, ReleaseRoadmap } from "@/components/dashboard/shared/release-status";
import { DashboardBrand } from "@/components/dashboard/shell/dashboard-brand";
import { cn } from "@/lib/utils";
import { CalculationDrawer } from "@/components/dashboard/shared/calculation-drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDashboard } from "@/components/dashboard/providers/dashboard-provider";
import { AccountMenu } from "@/components/dashboard/AccountMenu";
import { LanguageToggle } from "@/components/i18n/language-toggle";
import { useLocale } from "@/components/i18n/locale-provider";
import { QlimAiFloatingChat } from "@/components/qlim-ai/qlim-ai-floating-chat";
import type { LucideIcon } from "lucide-react";

const NAV_GROUP_DEFS = [
  {
    id: "primary",
    labelKey: "decision.workspace",
    items: [
      { href: "/dashboard/overview", labelKey: "dashNav.overview", icon: Gauge },
      { href: "/dashboard/reduction-planner", labelKey: "decision.opportunitiesNav", icon: TrendingDown },
      { href: "/dashboard/action-plans", labelKey: "decision.actionPlans", icon: ClipboardList },
      { href: "/dashboard/suppliers", labelKey: "resourcesPage.suppliers", icon: UsersRound },
      { href: "/dashboard/resources", labelKey: "decision.resourcesNav", icon: Layers2 },
      { href: "/dashboard/risk-monitor", labelKey: "decision.riskMonitor", icon: ShieldAlert },
      { href: "/dashboard/carbon-reporting", labelKey: "decision.carbonNav", icon: Factory },
      { href: "/dashboard/climate-intelligence", labelKey: "dashNav.climateIntelligence", icon: BrainCircuit },
    ],
  },
  {
    id: "workspace",
    labelKey: "dashNav.administration",
    items: [
      { href: "/dashboard/data-collection", labelKey: "dashNav.dataCollection", icon: DatabaseZap },
      { href: "/dashboard/settings", labelKey: "dashNav.settings", icon: Settings2 },
    ],
  },
  {
    id: "more",
    labelKey: "decision.moreTools",
    items: [
      { href: "/dashboard/emissions", labelKey: "dashNav.emissions", icon: Factory },
      { href: "/dashboard/data-quality", labelKey: "dashNav.dataQuality", icon: BadgeCheck },
      { href: "/dashboard/assessments", labelKey: "dashNav.assessments", icon: ListChecks },
      { href: "/dashboard/products", labelKey: "dashNav.products", icon: Package },
      { href: "/dashboard/connected-systems", labelKey: "dashNav.connectedSystems", icon: Plug },
      { href: "/dashboard/targets", labelKey: "dashNav.targets", icon: Milestone },
      { href: "/dashboard/reports", labelKey: "dashNav.reports", icon: FileChartColumn },
      { href: "/dashboard/compliance", labelKey: "dashNav.compliance", icon: Scale },
      { href: "/dashboard/team", labelKey: "dashNav.team", icon: UsersRound },
    ],
  },
];

function NavIcon({ icon: Icon, active }: { icon: LucideIcon; active: boolean }) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors duration-150",
        active ? "text-[#14200f]" : "text-[#b6c1b7] group-hover:text-white"
      )}
      aria-hidden
    >
      <Icon className="h-4 w-4" strokeWidth={2} />
    </span>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale } = useLocale();
  const {
    company,
    filters,
    setFilters,
    notifications,
    unreadCount,
    markAllNotificationsRead,
    activities,
    openCalculation,
    dataMode,
    loading,
    isSampleData,
  } = useDashboard();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [seedPreview, setSeedPreview] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const periodRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const fromQuery = new URLSearchParams(window.location.search).get("seed") === "1";
    const fromStorage = (() => {
      try {
        return sessionStorage.getItem("qlimwelt_dev_seed") === "1";
      } catch {
        return false;
      }
    })();
    const fromCookie = document.cookie.split(";").some((c) => c.trim().startsWith("qlimwelt_dev_seed=1"));
    setSeedPreview(fromQuery || fromStorage || fromCookie);
  }, [pathname]);

  const withSeed = useCallback(
    (href: string) => (seedPreview ? `${href}${href.includes("?") ? "&" : "?"}seed=1` : href),
    [seedPreview]
  );

  const navGroups = useMemo(
    () =>
      NAV_GROUP_DEFS.map((g) => ({
        id: g.id,
        label: t(g.labelKey),
        items: g.items.map((item) => ({
          href: item.href,
          label: item.labelKey==="decision.actionPlans"?(locale==="de"?"Maßnahmen":"Actions"):item.labelKey==="dashNav.climateIntelligence"?"QAI":item.labelKey==="dashNav.dataCollection"?(locale==="de"?"Daten-Hub":"Data Hub"):t(item.labelKey),
          icon: item.icon,
        })),
      })),
    [t,locale]
  );

  const allNav = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  const periods = useMemo(() => {
    const values = new Set(activities.map((activity) => activity.period).filter((period) => /^\d{4}-\d{2}$/.test(period)));
    if (filters.period !== "all") values.add(filters.period);
    return ["all", ...[...values].sort((a, b) => b.localeCompare(a))];
  }, [activities, filters.period]);

  const periodLabel = useCallback((period: string) => {
    if (period === "all") return t("decision.allPeriods");
    const date = new Date(period + "-01T00:00:00Z");
    return Number.isNaN(date.getTime()) ? period : new Intl.DateTimeFormat(locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(date);
  }, [t, locale]);

  const isActive = (href: string) => pathname === href || pathname?.startsWith(href + "/");
  const pageTitle = allNav.find((n) => isActive(n.href))?.label ?? t("shell.dashboard");
  const moreActive = navGroups.find((group) => group.id === "more")?.items.some((item) => isActive(item.href)) ?? false;

  useEffect(() => {
    if (moreActive) setShowMore(true);
  }, [moreActive]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return { nav: [] as typeof allNav, activities: [] as typeof activities };
    const nav = allNav.filter((n) => n.label.toLowerCase().includes(q));
    const acts = activities
      .filter((a) =>
        `${a.source} ${a.category} ${a.period} ${a.scope}`.toLowerCase().includes(q)
      )
      .slice(0, 8);
    return { nav, activities: acts };
  }, [search, activities, allNav]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(t)) setSearchOpen(false);
      if (periodRef.current && !periodRef.current.contains(t)) setPeriodOpen(false);
      if (bellRef.current && !bellRef.current.contains(t)) setBellOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="dash-root decision-shell decision-dark qlim-release-shell min-h-screen">
      {mobileOpen && (
        <button
          type="button"
          aria-label={t("common.closeMenu")}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col decision-chrome border-r border-border transition-all duration-300",
          collapsed ? "w-[4.5rem]" : "w-60",
          mobileOpen ? "translate-x-0 shadow-lg" : "-translate-x-full lg:translate-x-0 lg:shadow-none"
        )}
      >
        <div className={cn("flex h-16 items-center border-b border-border px-4", collapsed && "justify-center px-2")}>
          <DashboardBrand href="/dashboard/overview" iconOnly={collapsed} />
          <button type="button" onClick={() => setMobileOpen(false)} className="ml-auto lg:hidden" aria-label={t("shell.closeNav")}>
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className={cn("hidden rounded-xl p-1.5 text-muted-foreground hover:bg-secondary lg:flex", !collapsed && "ml-auto")}
            aria-label={collapsed ? t("shell.expandSidebar") : t("shell.collapseSidebar")}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {!collapsed && (
          <div className="border-b border-border px-4 py-4">
            <Link
              href={withSeed("/dashboard/settings")}
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center gap-2 rounded-xl border border-border bg-[hsl(var(--siemens-surface))] px-3 py-3 text-left text-sm transition-colors hover:border-primary/30 hover:bg-secondary/70"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#82D153] text-[10px] font-bold text-[#172111]">
                {company.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{company.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {periodLabel(filters.period)}
                </p>
              </div>
              <Settings className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </Link>
          </div>
        )}

        <nav className="flex-1 space-y-5 overflow-y-auto p-3" aria-label={t("decision.workspace")}>
          {navGroups.map((group) => {
            const advanced = group.id === "more";
            const expanded = !advanced || showMore || collapsed;
            return (
              <div key={group.id}>
                {!collapsed && group.id !== "primary" && (
                  advanced ? (
                    <button type="button" onClick={() => setShowMore((value) => !value)} aria-expanded={expanded}
                      className="mb-1.5 flex w-full items-center justify-between rounded-md px-3 py-1.5 text-xs font-semibold text-[#a3ada5] hover:bg-[#232a24]">
                      {group.label}<ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
                    </button>
                  ) : <p className="mb-1.5 px-3 text-xs font-semibold text-[#a3ada5]">{group.label}</p>
                )}
                {expanded && <div className="space-y-1">
                  {group.items.map(({ href, label, icon: Icon }) => {
                    const active = isActive(href);
                    return (
                      <Link
                        key={href}
                        href={withSeed(href)}
                        onClick={() => setMobileOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium transition-colors",
                          active ? "decision-nav decision-nav-active" : "decision-nav",
                          collapsed && "justify-center"
                        )}
                        title={collapsed ? label : undefined}
                        aria-label={collapsed ? label + " · " + releaseForPath(href).status.replace("-", " ") : undefined}
                      >
                        <NavIcon icon={Icon} active={Boolean(active)} />
                        {!collapsed && <span className="min-w-0 flex-1">{label}</span>}
                        {!collapsed && releaseForPath(href).status !== "pilot" && <ReleaseBadge status={releaseForPath(href).status} compact/>}
                      </Link>
                    );
                  })}
                </div>}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-border p-3">
          {!collapsed ? (
            <Link href="/" className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
              ← {t("marketing.backToWebsite")}
            </Link>
          ) : (
            <Link href="/" className="flex justify-center rounded-xl p-2 text-muted-foreground hover:bg-secondary" title={t("marketing.backToWebsite")}>←</Link>
          )}
        </div>
      </aside>

      <div className={cn("flex min-h-screen flex-col transition-[padding] duration-300", collapsed ? "lg:pl-[4.5rem]" : "lg:pl-60")}>
        <header className="decision-chrome sticky top-0 z-30 border-b border-border backdrop-blur-[8px]">
          <div className="flex h-16 items-center gap-2 px-4 lg:gap-3 lg:px-6">
            <button type="button" className="rounded-xl p-2 hover:bg-secondary lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t("shell.openNav")}>
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0 max-w-[12rem] sm:max-w-[15rem] lg:max-w-[18rem]">
              <p className="siemens-eyebrow text-[10px]">{t("decision.workspace")}</p>
              <p className="truncate text-base font-semibold tracking-tight lg:text-lg">{pageTitle}</p>
            </div>

            <div className="flex-1" />

            <div className="flex shrink-0 items-center gap-2">
              <div className="relative hidden md:block" ref={searchRef}>
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder={t("common.search")}
                  className="h-8 w-28 rounded-xl border-border bg-secondary/50 pl-8 text-xs shadow-none lg:w-36"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSearchOpen(true);
                  }}
                  onFocus={() => setSearchOpen(true)}
                />
                {searchOpen && search.trim() && (
                  <div className="absolute right-0 top-full z-50 mt-1 w-80 overflow-hidden rounded-xl border border-border bg-background shadow-lg">
                    {searchResults.nav.length === 0 && searchResults.activities.length === 0 ? (
                      <p className="px-3 py-4 text-xs text-muted-foreground">{t("shell.noMatches")}</p>
                    ) : (
                      <>
                        {searchResults.nav.length > 0 && (
                          <div className="border-b border-border/50 p-2">
                            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t("shell.pages")}</p>
                            {searchResults.nav.map((n) => (
                              <button
                                key={n.href}
                                type="button"
                                className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-secondary"
                                onClick={() => {
                                  router.push(withSeed(n.href));
                                  setSearch("");
                                  setSearchOpen(false);
                                }}
                              >
                                <n.icon className="h-3.5 w-3.5 text-muted-foreground" />
                                {n.label}
                              </button>
                            ))}
                          </div>
                        )}
                        {searchResults.activities.length > 0 && (
                          <div className="p-2">
                            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t("shell.activities")}</p>
                            {searchResults.activities.map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                className="flex w-full flex-col rounded-xl px-2 py-2 text-left hover:bg-secondary"
                                onClick={() => {
                                  openCalculation(a);
                                  setSearch("");
                                  setSearchOpen(false);
                                  if (pathname !== "/dashboard/emissions") router.push(withSeed("/dashboard/emissions"));
                                }}
                              >
                                <span className="text-sm font-medium">{a.source}</span>
                                <span className="text-[11px] text-muted-foreground">{a.category} · {a.period}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="relative" ref={periodRef}>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 border-border/60 px-2 text-xs sm:px-3"
                  onClick={() => setPeriodOpen((v) => !v)}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span className="max-w-[5.5rem] truncate sm:max-w-none">
                    {periodLabel(filters.period)}
                  </span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </Button>
                {periodOpen && (
                  <div className="absolute right-0 top-full z-50 mt-1 max-h-64 w-40 overflow-auto rounded-xl border border-border bg-background p-1 shadow-lg">
                    {periods.map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={cn(
                          "flex w-full rounded-xl px-3 py-2 text-left text-xs hover:bg-secondary",
                          filters.period === p && "bg-secondary font-semibold text-primary"
                        )}
                        onClick={() => {
                          setFilters({ period: p });
                          setPeriodOpen(false);
                        }}
                      >
                        {periodLabel(p)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <LanguageToggle className="mr-1" />
              <div className="relative" ref={bellRef}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative h-9 w-9"
                  onClick={() => setBellOpen((v) => !v)}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-bold text-[#172111]">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Button>
                {bellOpen && (
                  <div className="absolute right-0 top-full z-50 mt-1 w-80 overflow-hidden rounded-xl border border-border bg-background shadow-lg">
                    <div className="flex items-center justify-between border-b border-border px-3 py-2">
                      <p className="text-xs font-semibold">{t("common.notifications")}</p>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-[10px]"
                        onClick={() => void markAllNotificationsRead()}
                      >
                        {t("common.markAllRead")}
                      </Button>
                    </div>
                    <div className="max-h-72 overflow-auto">
                      {notifications.length === 0 ? (
                        <p className="px-3 py-6 text-center text-xs text-muted-foreground">{t("common.noNotifications")}</p>
                      ) : (
                        notifications.slice(0, 20).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            className={cn(
                              "flex w-full flex-col gap-0.5 border-b border-border/40 px-3 py-2.5 text-left hover:bg-secondary/60",
                              !n.read && "bg-primary/5"
                            )}
                            onClick={() => {
                              setBellOpen(false);
                              if (n.href) router.push(withSeed(n.href));
                            }}
                          >
                            <span className="text-sm font-medium">{n.title}</span>
                            <span className="text-[11px] text-muted-foreground">{n.message}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
              <AccountMenu />
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 lg:px-8 lg:py-7">
          {!loading && isSampleData && (
            <p role="status" className="mx-auto mb-4 max-w-[1600px] rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{t("decision.sampleNotice")}</p>
          )}
          {dataMode === "local" && (
            <div className="mx-auto mb-4 max-w-[1600px] rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
              {t("common.localDataBanner")}
            </div>
          )}
          <div className="mx-auto max-w-[1600px] space-y-4">
            <ReleasePageStatus pathname={pathname ?? "/dashboard"}/>
            {children}
            {pathname === "/dashboard/overview" && <ReleaseRoadmap/>}
          </div>
        </main>
      </div>

      <CalculationDrawer />
      {!isActive("/dashboard/climate-intelligence") && <QlimAiFloatingChat /> }
    </div>
  );
}
