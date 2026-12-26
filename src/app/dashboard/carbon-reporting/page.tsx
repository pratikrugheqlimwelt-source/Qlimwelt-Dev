"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useT } from "@/components/i18n/locale-provider";
import { OverviewPage } from "@/components/dashboard/pages/overview-page";

const links = [
  ["emissions", "dashNav.emissions"], ["reports", "dashNav.reports"],
  ["compliance", "dashNav.compliance"], ["products", "dashNav.products"],
  ["data-quality", "dashNav.dataQuality"], ["targets", "dashNav.targets"],
];

export default function Page() {
  const t = useT();
  return <div className="space-y-5">
    <h1 className="text-3xl font-semibold">{t("decision.carbonNav")}</h1>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {links.map(([path, key]) => <Link key={path} href={"/dashboard/" + path} className="flex items-center justify-between gap-2 rounded-xl border border-[#dfe5e0] bg-white px-4 py-4 text-sm font-semibold text-[#15562f] hover:bg-[#eff6ef]">
        {t(key)} <ArrowRight className="h-4 w-4" />
      </Link>)}
    </div>
    <OverviewPage />
  </div>;
}
