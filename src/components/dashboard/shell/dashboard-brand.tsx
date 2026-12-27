import Link from "next/link";
import Image from "next/image";

/** Qlimwelt's existing supplied mark and original wordmark, adapted for charcoal surfaces. */
export function DashboardBrand({ href = "/", iconOnly = false }: { href?: string; iconOnly?: boolean }) {
  return (
    <Link href={href} aria-label="Qlimwelt" className="inline-flex w-fit shrink-0 items-center gap-2.5 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#82D953]">
      <span className="relative block h-9 w-9 shrink-0 overflow-hidden" aria-hidden>
        <Image src="/logo-mark-on-dark.png" alt="" width={60} height={60} className="absolute left-1/2 top-1/2 !max-w-none -translate-x-1/2 -translate-y-1/2 mix-blend-screen" priority />
      </span>
      {!iconOnly && <span className="decision-wordmark" aria-hidden />}
    </Link>
  );
}
