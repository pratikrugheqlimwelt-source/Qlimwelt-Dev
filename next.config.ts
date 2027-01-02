import type { NextConfig } from "next";
import path from "path";
import { resolvePreviewDatabase, resolveNetlifyStagingDatabase } from "./src/lib/preview-database";

// A Netlify project is always an isolated staging deployment, regardless of its
// provider-specific production/preview context. No shared production credentials.
const netlify = process.env.NETLIFY === "true" || process.env.QLIMWELT_NETLIFY_STAGING === "1";
const netlifyDb = netlify ? resolveNetlifyStagingDatabase({
  enabled: process.env.QLIMWELT_ENABLE_NETLIFY_STAGING,
  stagingUrl: process.env.QLIMWELT_STAGING_SUPABASE_URL,
  stagingAnonKey: process.env.QLIMWELT_STAGING_SUPABASE_ANON_KEY,
  stagingHost: process.env.QLIMWELT_NETLIFY_STAGING_HOST,
  sharedUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  sharedAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
}) : null;
const previewDb = netlifyDb ?? resolvePreviewDatabase({
  preview: process.env.VERCEL_ENV === "preview" || process.env.QLIMWELT_FORCE_PREVIEW_ISOLATION === "1",
  sharedUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  stagingUrl: process.env.QLIMWELT_STAGING_SUPABASE_URL,
  stagingAnonKey: process.env.QLIMWELT_STAGING_SUPABASE_ANON_KEY,
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_QLIMWELT_PREVIEW_DB_STATE: previewDb.state,
    NEXT_PUBLIC_QLIMWELT_NETLIFY_STAGING_HOST: netlifyDb?.host ?? "",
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
