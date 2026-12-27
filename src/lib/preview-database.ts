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
