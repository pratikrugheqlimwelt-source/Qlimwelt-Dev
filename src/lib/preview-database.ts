/** Build-time preview isolation. Never copy production credentials into preview. */
export type PreviewDatabaseState = "normal" | "locked" | "isolated";

function httpsOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

export function resolvePreviewDatabase(input: {
  preview: boolean;
  sharedUrl?: string;
  stagingUrl?: string;
  stagingAnonKey?: string;
}): { state: PreviewDatabaseState; url: string; key: string } {
  if (!input.preview) return { state: "normal", url: "", key: "" };
  const shared = httpsOrigin(input.sharedUrl);
  const staging = httpsOrigin(input.stagingUrl);
  // A distinct, explicitly supplied staging project is mandatory.
  if (!shared || !staging || shared === staging || !input.stagingAnonKey?.trim()) {
    return { state: "locked", url: "", key: "" };
  }
  return { state: "isolated", url: staging, key: input.stagingAnonKey.trim() };
}

export function previewDatabaseLocked(): boolean {
  return process.env.NEXT_PUBLIC_QLIMWELT_PREVIEW_DB_STATE === "locked";
}

export function isIsolatedPreview(): boolean {
  return process.env.NEXT_PUBLIC_QLIMWELT_PREVIEW_DB_STATE === "isolated";
}


/** Netlify is a staging-only migration target, including its "production" build context.
 * Never require, copy, or accept the shared production database URL/key here. */
export const QLIMWELT_STAGING_DATABASE = "https://yijbhapdgndraxqxeryv.supabase.co";

// Legacy JWT anon keys carry a project reference and role; new publishable keys
// have a dedicated prefix. Never bundle service-role or secret keys in Next.js.
function publicStagingKey(value: string | undefined): boolean {
  const key = value?.trim() ?? "";
  if (/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) return true;
  try {
    const parts = key.split(".");
    if (parts.length !== 3 || !parts.every(Boolean)) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role === "anon" && payload.ref === "yijbhapdgndraxqxeryv";
  } catch { return false; }
}

export function resolveNetlifyStagingDatabase(input: {
  enabled?: string;
  stagingUrl?: string;
  stagingAnonKey?: string;
  stagingHost?: string;
  sharedUrl?: string;
  sharedAnonKey?: string;
}): { state: PreviewDatabaseState; url: string; key: string; host: string } {
  const locked = { state: "locked" as const, url: "", key: "", host: "" };
  const host = input.stagingHost?.trim().toLowerCase() ?? "";
  if (input.enabled !== "1" || input.sharedUrl?.trim() || input.sharedAnonKey?.trim() ||
      httpsOrigin(input.stagingUrl) !== QLIMWELT_STAGING_DATABASE ||
      !publicStagingKey(input.stagingAnonKey) || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.netlify\.app$/.test(host)) {
    return locked;
  }
  return { state: "isolated", url: QLIMWELT_STAGING_DATABASE, key: input.stagingAnonKey!.trim(), host };
}
