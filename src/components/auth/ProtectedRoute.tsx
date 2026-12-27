"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { AuthLoadingScreen } from "@/components/auth/AuthLoadingScreen";
import { useAuth } from "@/hooks/useAuth";

const DEV_SEED_KEY = "qlimwelt_dev_seed";

function isDevSeedPreview() {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return false;
  if (new URLSearchParams(window.location.search).get("seed") === "1") return true;
  try {
    if (sessionStorage.getItem(DEV_SEED_KEY) === "1") return true;
  } catch {
    /* ignore */
  }
  return document.cookie.split(";").some((c) => c.trim().startsWith(`${DEV_SEED_KEY}=1`));
}

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireOnboarding?: boolean;
  requireWorkspace?: boolean;
}

export function ProtectedRoute({ children, requireOnboarding = true, requireWorkspace = false }: ProtectedRouteProps) {
  const { user, profile, company, membership, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [allowDevPreview, setAllowDevPreview] = useState(false);
  const [seedChecked, setSeedChecked] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") {
      setAllowDevPreview(false);
      setSeedChecked(true);
      return;
    }
    const fromQuery = new URLSearchParams(window.location.search).get("seed") === "1";
    if (fromQuery) {
      try {
        sessionStorage.setItem(DEV_SEED_KEY, "1");
      } catch {
        /* ignore */
      }
    }
    setAllowDevPreview(isDevSeedPreview());
    setSeedChecked(true);
  }, [pathname]);

  useEffect(() => {
    if (!seedChecked || loading) return;
    if (allowDevPreview && !user) return;

    if (!user) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }

    if (requireOnboarding && profile && !profile.onboarding_completed) {
      router.replace("/onboarding");
    }
  }, [user, profile, loading, router, pathname, requireOnboarding, allowDevPreview, seedChecked]);

  if (allowDevPreview && !user && !loading) {
    return <>{children}</>;
  }

  if (!seedChecked || loading || !user || (requireOnboarding && profile && !profile.onboarding_completed)) {
    return <AuthLoadingScreen message="Checking your session…" />;
  }

  if ((requireOnboarding && !profile) ||
      (requireWorkspace && (!company || !membership || membership.company_id !== company.id || membership.user_id !== user.id))) {
    return <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <section role="alert" className="w-full max-w-md rounded-2xl border bg-card p-6 text-card-foreground shadow-sm">
        <h1 className="text-xl font-semibold">Workspace access could not be verified</h1>
        <p className="mt-3 text-sm text-muted-foreground">No workspace data has been loaded. Retry or ask your administrator to check your profile and company membership.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Retry verification</button>
      </section>
    </main>;
  }
  return <>{children}</>;
}
