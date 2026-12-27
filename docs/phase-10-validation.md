# Phase 10: isolated workspace validation

**Release gate:** do not merge or apply migrations to production until the staging checks below pass. Preview and production currently share inherited Supabase configuration; a working demo preview is not evidence of live database health.

## Preview setup
* The branch has a Preview-only QLIMWELT_FORCE_PREVIEW_ISOLATION=1 override. The build locks live login and API requests on Vercel Preview by default. Synthetic pages remain read-only and available at /preview-dashboard.
* Create or identify a **separate non-production Supabase project** (no copied customer data). Verify its identity before changing anything. Do not provision a paid project/branch without approval.
* Set **only for this Git branch's Preview environment**: QLIMWELT_STAGING_SUPABASE_URL and QLIMWELT_STAGING_SUPABASE_ANON_KEY (public/publishable key from the same staging project). The URL must differ from inherited NEXT_PUBLIC_SUPABASE_URL. Do not use a service-role key; isolated preview never inherits one.
* Configure Google's OAuth redirect allowlist in the staging project for the exact preview origin and /auth/callback. Use test accounts. Redeploy the preview. No production settings should be changed.

## Database gate
1. Inspect staging schema and migration records. Apply missing migrations 001–013 **only in staging**, in numerical order and following dependencies. Migration 012 enables action records; 013 restricts core inventory writes for viewers. Assess actual role definitions from the database, not just source.
2. Run supabase/tests/phase10_workspace_rls.sql only against the verified staging database. The synthetic fixture uses a transaction and rolls back; if a statement fails, roll back immediately. Confirm PASS, tenant isolation, admin setting initialization, viewer denial, member edits, manager outcome review. No production data should be present.
3. Sign in with a staged user. Validate onboarding, the membership's role and company, sign-out, protected redirects and callback on the same origin.
4. Visit /api/workspace-readiness while signed in. Require HTTP 200 and ready=true. This endpoint probes schema/read permissions only, and cannot prove write rights or RLS isolation. Do not interpret empty rows as verified membership.
5. Create a synthetic facility, post an activity using Data Hub, refresh the dashboard and compare with the actual stored record. Verify the measured carbon number, duplicate rejection, opportunity/action persistence and export. Repeat with a viewer (no core inventory writes) and a second tenant (no cross-tenant visibility); if any check fails, keep the release blocked.
6. Verify failed database requests display a clear unavailable state and no local-cache substitutes. Run CI and the Vercel preview build. Check server/browser logs for errors without storing secrets or customer data.

## Limitations
The SQL fixture covers core inventory and actions, not every legacy BOM, PACT, settings, notifications, or integration endpoint. Database policy coverage must be expanded before enterprise release. Settings are not silently initialized by dashboard reads; a new tenant remains an empty workspace until explicit user edits. Demo sample seeding is admin-only and not atomic across tables; use it only in a disposable staging workspace. Production release, production schema changes and customer-data access are out of scope.
