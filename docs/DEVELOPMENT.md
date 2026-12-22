# MockMate development baseline

Run from the repository root. Verified with Node 26.13.1 and npm 11.20.0 on Windows. Use this Node version for the network permission flags. In PowerShell use npm.cmd if script execution is restricted.

## Setup and offline checks

On a fresh checkout with registry access, install the locked dependencies once.

```powershell
npm.cmd --prefix backend ci --ignore-scripts --no-audit --no-fund
npm.cmd --prefix client ci --ignore-scripts --no-audit --no-fund
```

With dependencies installed, run these without starting either server.

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix client test
npm.cmd --prefix client run lint -- --max-warnings 0
npm.cmd --prefix client run build
```

The backend suite needs no .env. The npm script explicitly selects tests/*.test.js and uses Node permissions without network, subprocess or filesystem write grants. Keep the permission flags. The baseline checks network denial before loading app code, uses a synthetic process environment, disables Mongoose buffering and automatic index/collection creation, and replaces database writes and provider calls with in-memory doubles. Tests share one runner process. Provider replacements last for that process and per-test model mocks are restored after each test. The two manual AI scripts now exit before loading credentials unless explicitly opted in. Keep them out of regression runs.

### M0-07 regression baseline

The clean Windows run passed 69 backend and 17 frontend cases, strict lint and production build. The build writes ignored client/dist assets. The backend covers access control, authentication, checkout, MCQ, interviews, error redaction and caching. Feedback now fetches the owner's saved result on every visit, including immediately after submission.

The client runner uses React rendering, jsdom, controlled timers and an in-memory API replacement. It checks account changes, OTP, checkout, report navigation, interview recovery, MCQ autosave, reconnect and deadline handling. It loads JSX through Vite's native compiler. Node warns that native addons can bypass its permission model. Run only trusted locked code locally. Tests check for denied Node network access and require no environment files. Real-browser checks remain open.

The regression workflow runs on pull requests targeting develop-v1 only. Checkout uses read-only contents permission without persisted credentials. Dependency installation uses networked containers with only manifests, lockfiles and module directories mounted and install scripts disabled. Tests, lint and build run in a separate container with networking disabled. No secrets, hosting environment, services, publishing or deployment steps are configured. Docker execution and the hosted workflow still need verification. Hosting auto-deployment is independent of CI.

Run npm.cmd --prefix backend audit and npm.cmd --prefix client audit separately with trusted registry access. Add --omit=dev to check runtime dependencies. Avoid forced fixes. See [release blockers](RELEASE_BLOCKERS.md) for the recorded findings and limits.

### M0-06 interview recovery

Use synthetic fixtures for review. The ordinary backend connects to shared data and interview actions can incur provider charges.

- Keep the existing interview routes. Start with role, level and a stable requestKey. Read GET /api/sessions/:id after reload or an uncertain response. Only the owner can retrieve the saved session.
- Respond with seq, answer, answerMode and requestKey. The server persists the answer before evaluation. An evaluating session exposes pendingKey for retrying that exact answer. A generating session exposes startKey. Wait for busyUntil before reclaiming interrupted work.
- Finish with the current version. Finalizing freezes the transcript. After three failed provider attempts, opening fails, evaluation advances to report preparation, or reporting completes without a score, respectively. A report can be partial after early finish or expiry. Legacy interviews are read-only.
- Single-document conditional updates guard stored results. A lost provider response may still cost another provider call. Offline mocks do not validate MongoDB concurrency, microphone behavior or provider interoperability.

## Local development

Use backend/.env.example and client/.env.example as configuration references. Preserve existing local overrides. Never put secrets in VITE_* variables, which are public. Use VITE_API_BASE_URL=http://localhost:5800/api in client/.env.development.local. In Vite development mode only localhost or 127.0.0.1 on HTTP port 5800 with the /api path are accepted directly. Other values fall back to /api through the fixed local proxy. Production builds retain the configured API URL. Do not use a production preview to test shared services.

For backend/.env use PORT=5800 and allow http://localhost:3000 in CORS_ORIGIN. Verify MONGO_URI and JWT_SECRET privately. Provider settings include OPENROUTER_API_KEY, RESEND_API_KEY, sender settings and RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET. Only use matching test-mode public checkout IDs in development. Keep production settings separate.

For authorized manual development with a safe database target, run in separate terminals.

```powershell
npm.cmd --prefix backend run dev
npm.cmd --prefix client run dev
```

Verify the frontend origin is http://localhost:3000 and the API root at http://localhost:5800/ returns the MockMate message. Inspect the browser Network panel for local /api requests. Stop if the destination is remote. Never use shared data for automated checks.

## Database and provider side effects

Importing backend/app.js or backend/server.js opens no connection or listener. Launching server.js directly loads dotenv, initiates MongoDB connection and starts listening as before. Listening alone does not prove database readiness. Mongoose model initialization can create collections and indexes, including OTP expiry indexes.

Authenticated GET requests to /api/sessions/roles, /api/sessions/config, /api/companies and /api/plans can insert missing defaults. See backend/controllers/session.controller.js, company.controller.js and plan.controller.js. This behavior remains in normal development for compatibility. Avoid these requests on shared data. Registration and recovery may send mail, session generation can call paid AI and checkout can create provider orders. Use the offline tests for routine validation.

## Authentication baseline (M0-03)

Use the existing auth routes and keep OTP_LENGTH=6 and OTP_EXPIRY_SECONDS=600 for the current six-digit UI and countdown. The default OTP_MAX_ATTEMPTS is 5. The API checks expiry on use independently of TTL cleanup. The existing JWT_SECRET also keys domain-separated OTP hashes. Rotating it invalidates active tokens and challenges. No new secret or database index is required.

Each email and purpose has one slot using the existing MongoDB _id index. Issuance replaces that slot. Resending a registration code preserves attempts. Fresh registration or password recovery starts a new challenge under the same request budgets. A valid code can be consumed once. On expiry, lockout or failed account persistence after consumption, restart registration or request a new password reset. Pending plaintext challenges from the old version are ignored and left for TTL cleanup. Avoid mixed old and new API versions during rollout.

| Requests per ten-minute window | Per normalized email | Per IP |
| --- | ---: | ---: |
| Register, resend and forgot-password combined | 5 | 30 |
| Verify registration and reset password combined | 10 | 60 |
| Login | 10 | 60 |

Excess requests return 429. The bounded counters are per process and reset on restart. Verify proxy topology before deployment because Express may see the proxy address. Use shared enforcement before scaling to multiple API instances. Password recovery uses the same normal response for known and unknown emails. Delivery timing and provider failures can still differ. Existing registration conflicts still return 409.

Existing bcrypt accounts and legacy signed token ID formats remain supported. Password reset increments the account token version and invalidates earlier tokens. New passwords require six or more characters and at most 72 UTF-8 bytes. No migration is required. Refresh cookies, account linking and admin roles remain M1 work.

Run the complete network-denied backend suite for review. It exercises Express routes with synthetic requests, mocked delivery and isolated storage. MongoDB concurrency and real mail delivery still require separate isolated validation before release.

## Payment integrity (M0-04)

Review with npm.cmd --prefix backend test. The network-denied runner injects a fake Razorpay client before importing the application. backend/tests/payment.cases.js exercises Express and Mongoose queries with synthetic users, orders, provider responses and in-memory records. No provider account or database is needed.

- The existing create-order route accepts an active plan ID as a selector. The server snapshots the catalogue fields, integer paise amount, INR currency, authenticated owner, receipt and provider order ID in immutable Transaction fields with snapshotVersion 1. Only test-mode key IDs are accepted.
- Verification ignores client pricing and plan fields. It requires an owner match, signature over the stored order ID and payment ID, paid provider order with matching notes and receipt, and a matching captured, unrefunded payment. Unconfirmed or malformed callbacks never change status. Provider outages leave pending orders retryable.
- Settlement conditionally changes pending to success, inserts a PaymentClaim keyed by provider payment ID and sets the existing premium flag using one MongoDB session. Exact signed replays return the existing result without another grant. Legacy transactions without a complete versioned snapshot are read-only history and require manual review. Never infer missing evidence from current catalogue data.
- Cancellation changes only a pending local record after the provider reports an unattempted created order. It does not cancel or refund the provider order. A late capture, abandoned checkout or ambiguous result needs reconciliation. Do not advise a duplicate purchase. Webhooks, automated reconciliation, wallet and entitlement lifecycle remain future work.
- Before any approved sandbox validation, use an isolated transaction-capable MongoDB replica set. Verify the unique order index and the paymentclaims collection with its unique _id index. Automatic collection creation for PaymentClaim is disabled at startup. Verify collection availability, competing commits, retry behavior and rollback after each write against that isolated database. The offline suite serializes simulated transactions and cannot establish database-level guarantees. Missing transaction support fails closed.

## MCQ integrity (M0-05)

Run npm.cmd --prefix backend test. The runner includes backend/tests/mcq.cases.js with a controlled clock, mocked generation and an in-memory collection double. No online generation is needed.

### Attempt contract

- POST /api/sessions/start accepts the existing practice and role-based interview selectors. New multiple-choice attempts use kind mcq. Voice interviews have a separate kind. The default remains 20 minutes. The server accepts whole minutes from 1 through 20 and 1 through 30 questions. It sets the immutable deadline after validating the generated set. No late extension is available.
- GET /api/sessions/:id requires ownership. The active view contains prompts, labelled options, the student's own saved choices, revision, deadline and server time. The client refreshes from this view on mount, reconnect and return to the tab. History contains summaries only. Neither route returns answer keys for open attempts.
- PUT /api/sessions/:id/answers replaces the full draft with an answers array and the current revision. Each item contains questionId and userAnswer. Select A through D or the exact labelled option. Blank or omitted choices are skipped. A successful save advances answerRevision. A stale draft returns 409. Reload saved choices after a conflict. Unconfirmed local selections can be lost on reconnect or refresh.
- POST /api/sessions/:id/submit accepts the same full answer snapshot. Before expiry the revision must match. Omission is compatible only with revision zero. Each correct answer earns ten points and the overall score is the mean across all questions rounded to one decimal. Skipped choices earn zero and are counted separately. The first successful conditional write freezes the report. Subsequent valid submissions return that report even if their choices differ.
- At or after the deadline, late edits are rejected. The next authorized detail read or valid submission grades only the saved draft, with no saved answers scoring zero. The UI requests this read on timeout. **Opening an expired attempt can write a completed result.** History listing alone does not finalize attempts. There is no background worker in M0. Completion time for expiry is the stored deadline.
- Completed legacy reports remain readable. No deadlines are inferred for pre-existing unfinished attempts. Start a fresh test when a session cannot be resumed. No migration is performed.

### Remaining validation

Test concurrent saves, submissions, deadline races, clock synchronization and retry after a lost acknowledgement on isolated MongoDB before release. The suite checks generated conditional updates including the database time expression, but simulates the collection and concurrency. It does not verify actual MongoDB atomicity or deployment clock drift. Question schema checks and rejection of explicit answer annotations cannot establish factual accuracy or detect every semantic hint in generated prose. Validate provider quality separately. Use an isolated browser and synthetic accounts to verify reload, disconnected saves and recovery before release.
