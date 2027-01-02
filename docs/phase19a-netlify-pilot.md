# Phase 19A — Zero-cost pilot infrastructure
Current status: **source preparation only**. No hosted Netlify deployment or external customer authorization has been verified.

## Locked deployment and limits
- Dedicated branch: `feature/phase-19a-netlify-pilot` from the validated Phase 18 staging commit.
- Keep the existing Vercel preview, main branch, production, Catly, and hosted data intact.
- Netlify project must be on Free with the hard monthly credit limit and no paid services. Do not activate a trial, auto-recharge, or incur costs.
- Create the separate project with this branch as its only deployed branch, no domain changes, using the Next.js adapter. Verify access control before enabling the backend.
- Do not supply inherited `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, service-role keys, Resend or Groq keys. Only the exact existing Qlimwelt staging project can be used. Supply its public URL and anon/publishable key via deployment configuration, never commit them as secrets. Set `QLIMWELT_NETLIFY_STAGING_HOST` to the verified exact site hostname (one netlify.app label).
- Leave `QLIMWELT_ENABLE_NETLIFY_STAGING` unset until registration controls, restricted access and independent backup safeguards are verified. If unset, wrong project, wrong host, or shared database values, the backend is locked. Test the locked deployment: /api/workspace-readiness must return 503, and protected pages must redirect to login with the preview error.
- Isolated previews do not send external demo or invitation mail; invitations may be saved and report emailed:false. No launch emails are sent.
- The existing synthetic test sign-in remains ordinary Supabase password authentication and only accepts Phase 18 fixture identities; it remains limited to the exact configured staging host and project. No auth bypass.
- Real pilot participants require an approved onboarding process with controlled accounts. Existing signups are enabled at Supabase project level; do not change them or Google callback settings without verifying their impact. Hosted Google OAuth still needs an authorized Google user.
- Verify Netlify access controls and privacy before opening any pilot. The free credit limit may pause the site; Supabase Free may pause on inactivity. No SLA is claimed.

## Independent recovery gate
Supabase Free has no managed scheduled backups. Follow https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore for staging-only logical exports (roles, schema, and data; migration history and auth/storage modifications separately). Export actual private storage object bytes separately. Encrypt the files and keep an offsite copy under the owner's control, never in this public repository or CI artifacts. Verify credentials, object checksums, manifest and a restore into a disposable local instance; do not restore into or overwrite the live staging project. A disposable CI test exercises application-level reconstruction of an exported synthetic ledger and evidence bytes in a new tenant, not a full database restore. Document tested recovery limitations. Proposed recovery targets: 24-hour RPO, 4-hour RTO; not yet tested.

## Acceptance and pilot go/no-go
1. Netlify Free plan and project access verified.
2. Locked build and fail-closed API verified before enabling the backend.
3. Controlled onboarding and exact staging callback registered only if authorized.
4. Independent staging backup and disposable restore verified.
5. Full CI suite and live synthetic tenant onboarding, facility, CSV and Scope 1–3 reconciliation, QAI, evidence and PDF exports tested. Cross-tenant reads/writes denied.
6. Verify quota and logs and unchanged source tenant records. Record customer access consent, permitted non-sensitive test data, feedback and incident stop criteria.
7. Only after all gates pass, consider 2–3 named design partners; no external invitations issued automatically.

References: https://www.netlify.com/pricing/ ; https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/ ; https://supabase.com/docs/guides/platform/backups
