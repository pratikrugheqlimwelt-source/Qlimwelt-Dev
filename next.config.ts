import type { NextConfig } from "next";
import path from "path";
import { resolvePreviewDatabase } from "./src/lib/preview-database";

const previewDb = resolvePreviewDatabase({
  preview: process.env.VERCEL_ENV === "preview" || process.env.QLIMWELT_FORCE_PREVIEW_ISOLATION === "1",
  sharedUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  stagingUrl: process.env.QLIMWELT_STAGING_SUPABASE_URL,
  stagingAnonKey: process.env.QLIMWELT_STAGING_SUPABASE_ANON_KEY,
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_QLIMWELT_PREVIEW_DB_STATE: previewDb.state,
    // Only the public anon/publishable key may be put in this Next.js build config.
    ...(previewDb.state !== "normal" ? {
      NEXT_PUBLIC_SUPABASE_URL: previewDb.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: previewDb.key,
    } : {}),
  },
  outputFileTracingRoot: path.join(__dirname),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "www.google.com",
        pathname: "/s2/favicons/**",
      },
    ],
  },
};

export default nextConfig;
