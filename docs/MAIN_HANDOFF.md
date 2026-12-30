# MockMate Pro · M7 production handoff

**30 December 2026 · Hold production.** The application candidate passed local regression checks. Only the owner may authorize the release and merge to main. This preparation adds documentation and extends PR checks to main. It changes no runtime settings.

## Scope and baseline

| Reference at review | Commit | Meaning |
| --- | --- | --- |
| origin/main and origin/develop-v1 | 919b3fd4e6c44ad2333b6c88636a799ed479225f | Remote comparison baseline. Confirm the actual deployed revisions separately. |
| local develop-v1 | 9ad97c0 | 65 commits ahead of remote integration |
| feature/m1-auth-landing | 76178f5c7607dc9c2c9bdc7b35d173904d9e5296 | Application snapshot, 15 more commits including UI, practice and wallet changes |
| chore/m7-release-prep | Local review branch | Application snapshot plus this handoff and PR coverage |

The application delta spans 175 files, including 95 backend and 65 client files. It changes authentication, sessions, database models, payments, AI workflows, reports, practice, company prep, full mocks, resumes, coach and navigation. The registration OTP page is removed. Password recovery still uses a code. The separate historical verification-copy branch is outside this lineage and was left untouched.

Both local integration and remote main are ancestors of the application snapshot. Git merge-tree for each returned the exact candidate tree. Repeat the comparison after fetching again if any reference moves. Local main is behind origin/main and must not be used as the comparison baseline.

## Release blockers

| Area | Evidence needed before release |
| --- | --- |
| Deployment | Confirm the front and API services both track main, record both currently healthy deployment IDs and commit hashes, and check preview hooks and credentials. Validate client and backend roots, install/build commands and Node compatibility. Check the hosted PR run. |
| Credits and AI spend | The UI advertises 100 credits. In production, backend/services/pricing.js disables the wallet and catalogue. New students receive no award and the generated MCQ path can call the provider without a credit reservation. Owner must resolve the advertised offer, provider budget, pricing and abuse controls before public traffic. Do not enable development mode on the host. Keep live payments off. |
| Database | Production uses default Mongoose automatic collection and index creation. Rehearse startup on a restored, disposable replica set before connecting the candidate to production. Review unique constraints, TTL effects, existing data compatibility, transaction contention, legacy orders and entitlements. Verify the Google subject unique sparse index separately. Development provisioning is not a migration. |
| Routing and sessions | Verify the production build uses the intended API base including /api. The checked-in Vercel rewrite only serves the SPA. Check HTTPS CORS origins, credentials, proxy hop count and refresh cookie settings for the deployed domains. Test direct deep links, re-login, refresh after reload, two tabs and logout. The previous client stored tokens locally. Test old and new clients against the planned API cutover. |
| Startup and providers | Validate production mode and required settings privately via backend/config/production.js. Live Razorpay keys block startup. Check mail, Google, model configuration, storage, scanner and webhook behavior in isolation. Complete [M7](M7.md) and [release gates](RELEASE_BLOCKERS.md) including load, monitoring and recovery. |

## Rehearsal evidence

From a clean Git archive without local environment files, Windows Node 26.13.1 and npm 11.20.0 installed both lockfiles offline. These commands were run at the archive root.

```powershell
npm.cmd --prefix backend ci --offline --ignore-scripts --no-audit --no-fund
npm.cmd --prefix client ci --offline --ignore-scripts --no-audit --no-fund
npm.cmd --prefix backend test
npm.cmd --prefix client test
npm.cmd --prefix client run lint -- --max-warnings 0
npm.cmd --prefix client run build
```

Backend passed 162 service/API tests and 2 isolated worker tests. Client passed 53 tests, strict lint and production build. Verified generated asset references and all ten logo files. Production configuration and app import passed with synthetic settings and a disconnected database. Git whitespace checks passed. No tracked real environment files or matches for the selected secret patterns were found in the new commit range. This limited scan cannot clear historical exposures. No hosted run, Linux container, dependency advisory refresh, staging deployment, live data access, payment or external provider test was performed.

## Owner review and rollback

1. Review the application delta and the release checklist. Confirm preview isolation before publishing any branch. Keep main and legacy develop untouched. After explicit acceptance, integrate through develop-v1, rerun the clean checks and verify the resulting application tree before publishing integration.
2. Open a develop-v1 to main PR only when requested. Verify the regression workflow actually runs and succeeds. Check both staging services against the approved candidate. Record backup recovery evidence and both prior deployment IDs. The owner controls the final merge and deployment.
3. Check API /api/health/live and /api/health/ready, then sign in with an authorized synthetic account. Verify refresh, dashboard, an untimed curated attempt, feedback, history and logout. Confirm the agreed wallet behavior. Monitor authentication failures, server errors, startup logs, data integrity, latency and provider spend.
4. If readiness, login or critical flows fail, pause rollout and restrict affected traffic. For inconsistent data or charges, stop affected writes and preserve evidence. The owner should restore the last known compatible frontend and API deployment pair after checking database compatibility. Code rollback does not undo index, schema, ledger or data changes. Use the rehearsed recovery process with explicit approval for any data restoration. Repeat the smoke checks before reopening traffic. Do not rewrite Git history.
