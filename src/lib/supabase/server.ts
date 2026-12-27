import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { previewDatabaseLocked } from "@/lib/preview-database";

export async function createServerSupabaseClient() {
  if (previewDatabaseLocked()) throw new Error("Preview database is locked.");
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from Server Component — ignore
          }
        },
      },
    }
  );
}
