# Phase 20 — release preparation (isolated staging)
 
## Release labels
- **Pilot validated**: previously exercised synthetic workflows, not a production service guarantee or external certification.
- **Beta**: implemented but comprehensive hosted/customer validation remains incomplete.
- **Beta Testing**: unavailable / unfinished capability; no simulated real-connection results. Unknown routes fail closed to this label.
- The read-only preview always uses illustrative records, never authenticates or writes. Existing connector operations continue returning 409 and accepting no credentials; spreadsheet exports are the alternative.

All authenticated and preview route labels are centralized in `src/lib/release-status.ts`, including dynamic product/BOM and assessment routes. New entries must pass the route-inventory test. The shared status UI and release theme cover existing page shells; the overview lists unavailable live connectors and external QAI capabilities explicitly. Advanced QAI is a rule-based feature in this release, not a hosted external model.

## Isolation and activation gate
- Work only on `feature/phase-20-release-preparation` (from Phase 19A). Do not merge to main, change Catly, publish external customer access, or incur charges.
- Keep Netlify's separate staging deployment backend locked until an independent encrypted hosted staging dump and private storage-object export have been verified by restoration to a disposable local target, and staging signup/access restrictions have been verified. Neither CI-local database restore nor synthetic application reconstruction is a substitute for hosted backup.
- No production secrets, backup data, or personal data in GitHub/CI; keep existing data preserved.
- CI must pass type checking, feature-route inventory coverage, prior tenant/data regression suites, and all preview acceptance checks. Verify the locked deployed frontend and API on the actual host, then separately perform the authenticated hosted verification when gates pass.
- Do not label any feature "Live" merely because the preview renders. Reclassify with actual test evidence and explicit release approval.
