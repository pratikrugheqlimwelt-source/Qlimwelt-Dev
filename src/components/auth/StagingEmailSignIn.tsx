"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase";
import { isIsolatedPreview, QLIMWELT_STAGING_DATABASE } from "@/lib/preview-database";
import { safeRedirectPath } from "@/lib/auth-redirect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STAGING_HOST = "qlimwelt-dev-git-feature-phase-11-cloud-staging-qlimwelt.vercel.app";
function stagingLoginAllowed() {
  return typeof window !== "undefined" && (window.location.hostname === STAGING_HOST || window.location.hostname === process.env.NEXT_PUBLIC_QLIMWELT_NETLIFY_STAGING_HOST)
    && isIsolatedPreview() && process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") === QLIMWELT_STAGING_DATABASE;
}

/** An ordinary Supabase sign-in, not an auth bypass. No signup or production use. */
export function StagingEmailSignIn({redirectTo}: {redirectTo: string}) {
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setVisible(stagingLoginAllowed()), []);
  if (!visible) return null;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !stagingLoginAllowed()) return;
    const identity = email.trim().toLowerCase();
    setError(null);
    if (!/^phase18-[a-z0-9-]+@example\.com$/.test(identity)) {
      setError("Use an admin-provisioned synthetic Phase 18 account.");
      return;
    }
    setBusy(true);
    try {
      const {data, error: authError} = await createClient().auth.signInWithPassword({email:identity,password});
      if (authError || !data.session || !data.user) throw new Error("Sign-in failed");
      setPassword("");
      window.location.assign(safeRedirectPath(redirectTo));
    } catch {
      setPassword("");
      setError("Unable to sign in. Check your staging test credentials.");
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-border p-4" aria-label="Staging synthetic account sign-in">
      <h2 className="text-sm font-semibold">Staging test account</h2>
      <p className="text-xs text-muted-foreground">Admin-provisioned synthetic accounts only. Google remains available.</p>
      <label htmlFor="staging-test-email" className="block text-sm">Test email</label>
      <Input id="staging-test-email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy}/>
      <label htmlFor="staging-test-password" className="block text-sm">Password</label>
      <Input id="staging-test-password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/>
      <Button type="submit" className="w-full" disabled={busy}>{busy?"Signing in…":"Sign in to staging"}</Button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </form>
  );
}
