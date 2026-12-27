import { createClient } from "@supabase/supabase-js";
import { previewDatabaseLocked, isIsolatedPreview } from "@/lib/preview-database";

/** Server-only Supabase client. Prefers service role when available (bypasses RLS). */
export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (previewDatabaseLocked()) throw new Error("Preview database is locked.");
  // Never give a preview an inherited production service-role credential.
  const serviceKey = isIsolatedPreview() ? undefined : process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || (!serviceKey && !anonKey)) {
    throw new Error("Missing Supabase environment variables.");
  }

  return createClient(url, serviceKey || anonKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function hasServiceRole() {
  return !previewDatabaseLocked() && !isIsolatedPreview() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}
