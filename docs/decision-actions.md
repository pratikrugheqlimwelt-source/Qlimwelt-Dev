# Phase 9: Decision-to-action management

Action records are separate from existing initiative estimates. One record per initiative; progress and measured differences do not edit original initiative status or estimated annual savings.

## Staging deployment

1. Apply `supabase/migrations/012_decision_actions.sql` to the staging database using the standard Supabase migration process. Vercel does not apply SQL migrations.
2. Confirm the environment points to the intended staging project; verify the composite foreign key, RLS policies and guard trigger.
3. With two test companies and separate authenticated accounts, verify manager/admin can review, member can save but not review, viewer can read but not save, and a foreign initiative ID fails. Verify a stale revision returns 409.
4. Save a completed measurement with baseline, actual costs and evidence. Verify negative cost differences remain negative, changes to measurement reset review, and owner/notes edits preserve review.
5. Test public preview without session; it uses synthetic data and has no write controls.
6. Deploy or migrate production only after review and explicit approval.

Unavailable action storage is an explicit unavailable state, never a fake confirmed write or zero measured outcome.

## Measurement limitations

Baseline operating expenditure minus actual expenditure for comparable completed period and scope, excluding one-time implementation costs, not annualized. No aggregate across overlapping initiatives or different windows. Workspace manager/admin review is not independent audit. Owners are manual labels, not linked accounts or automated reminders. One outcome per initiative, not a historical measurement series.
