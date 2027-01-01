# Phase 17 – persistent independent evidence review

Staging only. Additive migration supabase/migrations/20270101030521_evidence_review_history.sql; no mutation of existing evidence, inventory, users, storage objects or production. Existing hosted staging data remains in place.

- Admins and managers can record verified, rejected, or reopened/pending decisions with a 3–500 character note; uploader cannot review their own document. Human review is not third-party assurance or a regulatory determination.
- Immutable append-only events retain database-controlled reviewer, document name, timestamp, and prior decision ID. Column grants prevent forged reviewer and dates; RLS checks tenant, role and eligible document. Unique chain constraints and trigger reject stale/concurrent writes. Company-level and per-document review history remain after file deletion, subject to existing company lifecycle; reviewer account deletion nulls identity, not the event.
- Evidence library, CSV index, draft PDF and recent activity reflect recorded decisions. Explicit unavailable state before schema migration; non-missing-schema query errors fail closed. Bound reads at 5,000 events; no silent truncation.
- Real isolated CI uses all 16 migrations, established 22 regression commands, and seven authenticated Chromium tests including human review, stale/version conflict, direct PostgREST forged/unauthorized write attempts, RLS, deletion history and exports.
- Hosted staging schema must be applied only after successful disposable CI; verify the exact Supabase project identity and pre/post existing counts. Hosted OAuth sign-in, live third-party ERP and verified regulatory feed remain separate release gates.

