export function safeRedirectPath(path: string | null): string {
  const fallback = "/dashboard/overview";
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(path)) return fallback;
  try {
    const origin = "https://app.example.test";
    const url = new URL(path, origin);
    if (url.origin !== origin) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}
