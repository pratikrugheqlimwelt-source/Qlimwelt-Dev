# Phase 16 staging release acceptance

Scope: branch feature/phase-11-cloud-staging only. Standard GitHub-hosted runner on the public repository; disposable loopback Supabase. No cloud Auth accounts, secrets, production, Catly, or existing hosted data changed.

## Changes
- Removed fake legacy framework/audit/regulatory/connector responses. Frameworks remain reference templates; regulatory feed and live external connector operations explicitly unavailable.
- Activity/summary/report exports paginate stable IDs, fail closed on read failure or over 5,000 rows and protect CSV cells against formula injection.
- API key mutations require admin; revocation returns 404 unless an active own-tenant key was actually updated.
- Confirmed role-scoped compliance library deletion uses existing Storage and metadata RLS. Storage and database are not transactional together; if storage deletion is confirmed but metadata deletion fails, the API reports a reconciliation error. Existing data is never deleted by this release.
- No hosted schema migration. Review/verification still needs an explicit persisted reviewer workflow (pending is not verified); do not claim full compliance.

## Release gates
- Run .github/workflows/phase16-release-acceptance.yml on this branch. Real disposable Supabase validates all 15 migrations, original SQL role fixture and authenticated Playwright flows including real storage bytes, tenant isolation, actual PDF parsing and >1,000-row export.
- Confirm staging deployment READY, login gate and unauthenticated endpoints. Disposable database tests are not hosted staging Google OAuth or hosted storage acceptance. No production promotion until those checks and review workflow meet agreed scope.
