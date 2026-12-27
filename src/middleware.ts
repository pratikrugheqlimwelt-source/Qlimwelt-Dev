import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { previewDatabaseLocked } from "@/lib/preview-database";

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  // Preview must not contact inherited production services before staging is configured.
  if (previewDatabaseLocked()) {
    if (pathname.startsWith("/api/") || pathname === "/auth/token") {
      return NextResponse.json({ error: "Preview backend is locked until a separate staging database is configured." }, { status: 503 });
    }
    if (pathname.startsWith("/dashboard") || pathname.startsWith("/qai-mobile") ||
        pathname === "/onboarding" || pathname.startsWith("/auth/")) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("error", "preview");
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) return NextResponse.next();

  // Supabase may redirect to Site URL with ?code= on / instead of /auth/callback
  if (request.nextUrl.pathname === "/" && request.nextUrl.searchParams.has("code")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    return NextResponse.redirect(url);
  }

  const needsAuth =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/qai-mobile") ||
    pathname === "/onboarding";

  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    if (needsAuth) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("error", "config");
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  return updateSession(request);
}

export const config = {
  // Keep matcher narrow — every hit pays Edge middleware cost.
  matcher: [
    "/",
    "/dashboard/:path*",
    "/qai-mobile",
    "/qai-mobile/:path*",
    "/login",
    "/onboarding",
    "/auth/:path*",
    "/api/:path*",
  ],
};
