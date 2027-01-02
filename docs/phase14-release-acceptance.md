# Qlimwelt v2.0 — Phase 14 acceptance notes

Date: 31 December 2026. Scope: existing Qlimwelt staging only. No production or Catly changes; no paid services added.

## Stable staging
- Branch: `feature/phase-11-cloud-staging`.
- Preview: https://qlimwelt-dev-git-feature-phase-11-cloud-staging-qlimwelt.vercel.app/login
- Database: the isolated Qlimwelt staging project (not Catly).
- The staging Auth site URL and two exact branch callback URLs were set; old known staging URLs retained. No wildcard redirects were added.
- Apply only reviewed migrations to the intended project after independently checking its identity. Do not connect a different preview branch to production credentials.

## Verified results
- Existing callback source tests: 10/10 (mocked Supabase).
- Live staging: unauthenticated dashboard redirects to login; callback error returns a visible failure message; Google OAuth initiation reaches the Qlimwelt staging Supabase callback. Fresh Google registration not completed.
- Migration 015: invitation SELECT policies consolidated. Actual rollback-only SQL tests passed for invitation administrator, viewer, isolated invitee, role assignment, onboarding flag, repeat acceptance and anonymous isolation.
- Storage: 12 committed policy-predicate cases passed (allow/deny), including tenant, role and malformed path; a synthetic viewer could not read another tenant's actual evidence metadata. Actual post-hardening browser file transfer not tested.
- 1,000 synthetic invitation rows across two workspaces; authenticated administrator saw exactly 500. Filtered SQL query execution 7.386 ms in one staging run. This is not a concurrent or production-scale load test.
- Exact preservation check against Phase 11 recovery: all 455 original rows retained, 0 changed/missing, 461 total in those original tables, zero temporary QA users/workspaces/invites left, 36 RLS-enabled tables.
- Advisor: health and security errors zero; security warnings 7 (six authenticated SECURITY DEFINER functions retained and inspected, leaked-password feature disabled); performance warnings 1 (previously 17), information suggestions 91. No advisor findings have been suppressed.
- Source: QAI, business overview, calculation engine, decision-action suites passed. QAI uses a rule-based decision model, not an external LLM.
- Invitation API: reproduced a false success on failed INSERT; fixed server-side validation, persistence, optional email delivery, and preview links. Team page uses the server as the sole record writer and retains the form on failure. 17 mocked route cases passed, no real email sent.

## Repeat the source invitation tests
From the repository root (Node 24):
```sh
node --experimental-vm-modules scripts/qa-phase14-invites.mjs
```
The test installs no packages, creates no accounts, and cannot send mail or access the database. Continue existing application/unit tests and full build in CI.

## Release gate (not yet approved)
- Complete one genuine fresh Google identity registration and browser onboarding.
- Confirm actual evidence upload/download/delete with an authorized editor and negative viewer test.
- Confirm email delivery only with a separately approved test account/provider configuration; until then invitations are recorded, with manual link sharing when the email service is unavailable.
- Review remaining advisory notices, verify runtime logs during an authenticated session, and obtain owner approval for any real production migration. Redirection entries for historical production hosts remain in the staging allowlist; verify they are no longer required before removing them.
- Confirm current backup/recovery and qualified restore rehearsal. Do not promote, merge to main, or switch credentials without approval.

## Rollback
Only the isolated staging branch and staging database were modified. The previous preview build is retained. Application behavior can be restored by a reviewed revert commit on the same isolated branch. To reverse the policy-only change from 015, restore the original member SELECT predicate and the previous email SELECT policy from migration 003, first rehearsing it inside a rollback transaction. This does not reverse the earlier Phase 13 least-privilege improvements or modify business records. Never drop user data or restore the recovery schema over production as part of a rollback.
