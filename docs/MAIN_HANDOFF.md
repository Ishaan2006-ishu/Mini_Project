# MockMate Pro · M7 production handoff

**31 December 2026 · Portfolio release authorized.** The owner confirmed production settings and backup verification and explicitly delegated the main update and deployment for this release only. The remaining checklist records independent validation needs. Live payments remain disabled.

## Scope and baseline

| Reference at review | Commit | Meaning |
| --- | --- | --- |
| origin/main and origin/develop-v1 | 919b3fd4e6c44ad2333b6c88636a799ed479225f | Remote comparison baseline. Confirm the actual deployed revisions separately. |
| local develop-v1 | 9ad97c0 | 65 commits ahead of remote integration |
| feature/m1-auth-landing | 76178f5c7607dc9c2c9bdc7b35d173904d9e5296 | Application snapshot, 15 more commits including UI, practice and wallet changes |
| chore/m7-release-prep | Local review branch | Application snapshot plus this handoff and PR coverage |
| feature/m7-production-credits | Based on d38ce60 | Production welcome grant, metering, payment isolation and startup changes |

The application delta spans 175 files, including 95 backend and 65 client files. It changes authentication, sessions, database models, payments, AI workflows, reports, practice, company prep, full mocks, resumes, coach and navigation. The registration OTP page is removed. Password recovery still uses a code. The separate historical verification-copy branch is outside this lineage and was left untouched.

Both local integration and remote main are ancestors of the application snapshot. Git merge-tree for each returned the exact candidate tree. Repeat the comparison after fetching again if any reference moves. Local main is behind origin/main and must not be used as the comparison baseline.

## Release blockers

| Area | Evidence needed before release |
| --- | --- |
| Deployment | Confirm the front and API services both track main, record both currently healthy deployment IDs and commit hashes, and check preview hooks and credentials. Validate client and backend roots, install/build commands and Node compatibility. Check the hosted PR run. |
| Credits and AI spend | With NODE_ENV=production, new student accounts get 100 credits once on first login. Existing default activity units apply. No purchases, development overrides or retroactive grants. Confirm provider budgets, credit costs and abuse controls including repeated account creation. Review recovery for expired reservations before broad rollout. |
| Database | Automatic Mongoose collection and index initialization is disabled in production. Normal user actions can create missing collections on first write. Review unique constraints, TTL effects, legacy data, order and entitlement compatibility on a restored snapshot. Development provisioning is not a migration. |
| Routing and sessions | Verify the production build uses the intended API base including /api. The checked-in Vercel rewrite only serves the SPA. Check HTTPS CORS origins, credentials, proxy hop count and refresh cookie settings for the deployed domains. Test direct deep links, re-login, refresh after reload, two tabs and logout. The previous client stored tokens locally. Test old and new clients against the planned API cutover. |
| Startup and providers | Validate production mode and required settings privately via backend/config/production.js. Live Razorpay keys block startup. Check mail, Google, model configuration, storage, scanner and webhook behavior in isolation. Complete [M7](M7.md) and [release gates](RELEASE_BLOCKERS.md) including load, monitoring and recovery. |

## Production credit follow-up

- Retain the existing public login URL and the same hosting projects. The owner confirmed the configured Atlas target. Its URI selects the default database. Keep that target unchanged. The local launcher uses a different development database.
- Render needs NODE_ENV=production, the existing MONGO_URI and a stable JWT_SECRET of at least 32 characters, an explicit CORS_ORIGIN containing the exact frontend origin without /login or trailing slash, and the correct proxy hop count. For separate Vercel and Render sites, check REFRESH_CROSS_SITE=true and browser cookie support. Confirm Google Cloud allows the public frontend origin.
- Set GOOGLE_CLIENT_ID on the backend and the same public OAuth client ID as VITE_GOOGLE_CLIENT_ID in the Vercel **Production** build environment. Keep VITE_API_BASE_URL pointed at the existing Render API including /api. Rebuild after configuration. Never commit environment files, use client secrets in Vite variables or copy development credentials into production.
- Local development Google IDs matched. The frontend ID was present in the development override only. The [existing public login](https://mini-project-sandy-rho.vercel.app/login) and its JS returned HTTP 200 and the JS referenced the expected API but did not contain the matching ID. After two earlier HTTP 429 responses, the Render root returned HTTP 200 on 31 December with the expected API message and credentialed CORS headers for the public origin. Verify service logs and a real sign-in before rollout. The prior main commit reported a successful Vercel status. Neither a successful status nor a Git hash proves a recoverable deployment.
- Atlas metadata only, no document reads or writes. Replica set and session support, unique email, sparse unique Google subject, unique payment order and OTP TTL indexes were present. Wallet, ledger, reservation and entitlement collections were absent. No migration, index creation or production transaction was attempted.
- A disposable loopback MongoDB 8.0.16 replica set with synthetic data verified first login with missing wallet collections, password and simulated Google identity, repeat logins, unchanged legacy eligibility, cookie flags and CORS. Of five competing reservations at 25 credits each, four settled and one returned 402. Repeat login left zero available with one welcome entry. This does not validate Atlas permissions, real Google sign-in, deployed browser cookies or restored production records.
- On recovery, retain the previous working frontend and backend deployment IDs, configuration versions and a tested database restore point. Confirm those exist before rollout. Preserve new ledger entries during rollback. Reconcile outstanding holds before reopening AI activities.

## Original rehearsal evidence at 76178f5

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
