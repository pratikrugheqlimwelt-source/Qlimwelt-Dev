# Phase 18 – pilot customer acceptance

This suite creates two independent, synthetic manufacturing customer identities using the official Auth admin API **only inside the disposable CI instance**. No existing hosted user, company, or secret is used. The user-facing onboarding and resource forms create each workspace and facility. A deliberately invalid CSV must be blocked, and a valid three-scope dataset must post exactly once.

| Synthetic workspace | Scope 1 (tCO2e) | Scope 2 (tCO2e) | Scope 3 (tCO2e) | Total |
|---|---:|---:|---:|---:|
| Metalworks | 10 | 8 | 10.5 | 28.5 |
| Packaging | 20 | 40 | 7 | 67 |

Factors are invented test fixtures, not verified emission factors. Scope 2 uses location-based only. The test checks persisted exports, QAI read-only footprint, evidence, PDF parsing, and both directions of access denial. It cannot prove Google OAuth or an authenticated hosted journey; a hosted test requires a real permitted auth session for separate synthetic identities. Keep production and Catly untouched, no deployment sharing links, no bypass, and no paid resources.

Run in the existing staging release acceptance workflow. Guard refuses non-local Supabase endpoints. Browser login is established using real disposable Supabase password sessions, not a synthetic identity cookie or an API bypass. All fixtures disappear when CI stops the local stack.


Additional stabilization: the summary, corporate report exports, and PDF inventory summaries select precisely one Scope 2 basis, defaulting to location-based to agree with the carbon reporting view. `scope2Basis=market_based`/`other` is explicit; alternatives are excluded and counted. The test now includes a market-based alternative without double counting. A staging-only normal password login is restricted to the isolated preview host, staging database and admin-provisioned synthetic Phase 18 email namespace. No public signup UI or auth bypass is introduced.
