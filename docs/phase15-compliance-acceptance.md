# Phase 15 — compliance workspace stabilization

Scope: feature/phase-11-cloud-staging only. No schema changes, new bucket, paid service, or production configuration. Uses existing private evidence bucket and evidence_files table; evidence directory is separate from activity attachments.

## Delivered
- Authenticated evidence list, upload, download and CSV index. Workspace filters are applied to all metadata queries. Uploads require an editor role, accept PDF/Excel/CSV/PNG/JPEG up to 4 MiB, and report success only after metadata and storage writes. Metadata failure attempts object cleanup.
- Readiness is a heuristic calculated from all saved workspace inventory records (35% scope presence / 40% mean recorded quality / 25% evidence flags). Empty inventory scores zero; reference frameworks remain not assessed. Not legal compliance/assurance. Seeded workspace data is explicitly identified if the stored seed marker exists. Document upload history is not a complete audit log.
- Six real draft PDF endpoints (same underlying inventory summary, template-specific headings). No queue, submission, legal certification, or paid AI. The separate CSV index supplies document details.
- Bounded reads fail closed above 5,000 activities or documents. No automatic deletion or edits of existing data; library file deletion and evidence verification workflow are not implemented.

## Local test
`node --experimental-vm-modules scripts/test-compliance-storage.mjs` (Node 24): 18/18 passed using actual source handlers and synthetic database, storage and PDF-renderer doubles. Covers auth, role validation, content-size/extension checks, failed upload, metadata cleanup, evidence reload/download, tenant separation, CSV injection, database failure, empty inventory, zero-emission record, unsupported report, all six report responses.

## Release gate
Verify staging build succeeds; verify unauthenticated endpoint responses and login gate. Authenticated staging browser upload/reload/download and actual generated PDF (including nonempty workspace) remain unverified until a staging session is available. Existing activity evidence functionality should be smoke-tested. No production promotion until those checks pass.
