"use client";

import Link from "next/link";
import { FlaskConical, Plug, BrainCircuit } from "lucide-react";
import { useLocale } from "@/components/i18n/locale-provider";
import { releaseForPath, releaseLabel, type ReleaseStatus } from "@/lib/release-status";

export function ReleaseBadge({status, compact=false}:{status:ReleaseStatus;compact?:boolean}) {
  const {locale}=useLocale();
  return <span data-release-status={status} className={`release-badge release-badge-${status} ${compact?"release-badge-compact":""}`}>{releaseLabel(status,locale)}</span>;
}

export function ReleasePageStatus({pathname,preview=false}:{pathname:string;preview?:boolean}) {
  const {locale}=useLocale();
  const release=releaseForPath(pathname);
  const de=locale==="de";
  return <section aria-label={de?"Funktionsstatus":"Feature status"} className="release-page-status" data-page-release={release.status}>
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <ReleaseBadge status={release.status}/>
      <p className="min-w-0 text-xs leading-relaxed text-[#c3cec2]">{de?release.de:release.en}</p>
    </div>
    {!preview && <span className="shrink-0 text-[11px] text-[#a4b2a3]">{de?"Pilotfreigabe ausstehend":"Pilot release pending"}</span>}
  </section>;
}

export function ReleaseRoadmap({preview=false}:{preview?:boolean}) {
  const {locale}=useLocale();
  const de=locale==="de";
  return <section aria-label={de?"Ausstehende Funktionen":"Features in beta testing"} className="decision-panel rounded-2xl border p-4 sm:p-5">
    <div className="flex flex-wrap items-center gap-2">
      <FlaskConical className="h-4 w-4 text-[#edbb7a]" aria-hidden/>
      <h2 className="text-base font-semibold">{de?"In Vorbereitung":"Coming features"}</h2>
      <ReleaseBadge status="beta-testing"/>
    </div>
    <p className="mt-1.5 text-xs leading-relaxed text-[#aeb9ae]">{de?"Diese Funktionen sind noch nicht für eine produktive Nutzung verfügbar.":"These capabilities are not available for production use yet."}</p>
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      <Link href={preview?"/preview-dashboard/connected-systems":"/dashboard/connected-systems"} className="release-roadmap-link">
        <Plug className="mt-0.5 h-5 w-5 shrink-0 text-[#a7e984]" aria-hidden/>
        <span><span className="block text-sm font-semibold">{de?"Live-ERP-Konnektoren":"Live ERP connectors"}</span><span className="mt-1 block text-xs text-[#aeb9ae]">{de?"Automatische Synchronisierung; CSV/Excel ist die aktuelle Alternative.":"Automated system sync; use CSV/Excel exports today."}</span></span>
      </Link>
      <Link href={preview?"/preview-dashboard/qai":"/dashboard/climate-intelligence"} className="release-roadmap-link">
        <BrainCircuit className="mt-0.5 h-5 w-5 shrink-0 text-[#a7e984]" aria-hidden/>
        <span><span className="block text-sm font-semibold">{de?"Erweiterte QAI-Modelle":"Advanced QAI models"}</span><span className="mt-1 block text-xs text-[#aeb9ae]">{de?"Externe Modelle und Prognosen sind nicht verfügbar; QAI nutzt Datenregeln.":"External models and forecasts are unavailable; QAI uses recorded-data rules."}</span></span>
      </Link>
    </div>
  </section>;
}
