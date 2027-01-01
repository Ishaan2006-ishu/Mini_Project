# MockMate development guide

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

The backend uses synthetic settings, in-memory data and provider doubles. The main suite denies network access, filesystem writes and child processes. Only the separate parser worker suite grants its parent subprocess permission. Keep the permission flags. Avoid the manual AI scripts during regression runs.

### Regression coverage

Backend tests cover access control, authentication, checkout, MCQ grading, interviews, error redaction and caching. The build writes ignored `client/dist` assets.

The client runner uses React rendering, jsdom, controlled timers and an in-memory API replacement. It checks account changes, OTP, checkout, report navigation, interview recovery, MCQ autosave, reconnect and deadline handling. It loads JSX through Vite's native compiler. Node warns that native addons can bypass its permission model. Run only trusted locked code locally. Tests check for denied Node network access and require no environment files. Real-browser checks remain open.

The regression workflow runs on pull requests targeting `develop-v1` and `main`. Checkout uses read-only contents permission without persisted credentials. Dependency installation uses networked containers with only manifests, lockfiles and module directories mounted and install scripts disabled. Tests, lint and build run in a separate container with networking disabled. No secrets, hosting environment, services, publishing or deployment steps are configured. Docker execution and the hosted workflow still need verification. Hosting auto-deployment is independent of CI.

With trusted registry access, run `npm --prefix backend audit` and `npm --prefix client audit`. Repeat with `--omit=dev` for runtime dependencies. Avoid forced fixes. Track unresolved findings in the [roadmap](ROADMAP.md).

### Interview recovery

Use synthetic fixtures. Connecting to a shared database risks unintended writes and interview actions can incur provider charges.

- Keep the existing interview routes. Start with role, level and a stable requestKey. Read GET /api/sessions/:id after reload or an uncertain response. Only the owner can retrieve the saved session.
- Respond with seq, answer, answerMode and requestKey. The server persists the answer before evaluation. An evaluating session exposes pendingKey for retrying that exact answer. A generating session exposes startKey. Wait for busyUntil before reclaiming interrupted work.
- Finish with the current version. Finalizing freezes the transcript. After three failed provider attempts, opening fails, evaluation advances to report preparation, or reporting completes without a score, respectively. A report can be partial after early finish or expiry. Legacy interviews are read-only.
- Single-document conditional updates guard stored results. A lost provider response may still cost another provider call. Offline mocks do not validate MongoDB concurrency, microphone behavior or provider interoperability.

## Local development

**Before starting either server**, use a disposable Atlas cluster with transaction support. The launcher performs provisioning and recovery writes even without browser activity. Do not run it against shared data. For a new installation copy [the server template](../backend/.env.example) to `backend/.env` and set `MONGO_URI` with `NODE_ENV=development`. Preserve existing settings. The [client template](../client/.env.example) is optional. Run these commands in separate terminals from the repository root.

~~~powershell
cd backend
npm run dev
~~~

~~~powershell
cd client
npm run dev
~~~

Open http://localhost:3000/login. Wait for the Atlas connection and the API at http://localhost:5800. If Windows blocks the npm PowerShell shim, npm.cmd run dev invokes the same script. Stop a running instance with Ctrl+C before starting another.

The dev launcher reads the Atlas SRV URI from backend/.env, preserves connection options and selects only mockmate_dev. It checks the database name before creating development collections and unique indexes or scheduling expired reservation recovery. It rejects a conflicting shell URI or non-development NODE_ENV. Development adds missing company reference documents using insert-only upserts. No deployment accounts are copied. Use synthetic records only. Standard regression tests stay offline.

First launch creates ignored backend/.env.development.local if missing. Preserve its unique session and document keys for subsequent runs. Windows uses AMSI with the installed antivirus and .NET Framework compiler. Other platforms require local clamd. Uploads fail closed if scanning fails.

Use an approved synthetic student account. The development launcher sets DEV_STARTER_POLICY to new-students. New password and Google students receive 100 credits on first successful login. Previously allowlisted demo students remain eligible. Repeated sign-ins never refill the balance. The wallet offers two test packs. Development prices and packs are configurable in the ignored file via DEV_CREDIT_PRICES and DEV_BILLING_OFFERS. These are sandbox examples only.

- Set VITE_API_BASE_URL=http://localhost:5800/api in client/.env.development.local or use the existing /api proxy. Set VITE_GOOGLE_CLIENT_ID to match GOOGLE_CLIENT_ID and authorize http://localhost and http://localhost:3000. Existing password accounts link Google through Profile using the same email. Password reset requires RESEND_API_KEY and a verified sender. Use approved test recipients only.
- For generated interviews, practice and resume feedback configure OPENROUTER_API_KEY, OPENROUTER_API_URL and OPENROUTER_MODEL in backend/.env. RESUME_AI in the local settings controls analysis. Model calls can consume real provider budget even when the application uses test credits. On Windows the dev server also trusts the system CA store. Never disable certificate verification.
- Match the public VITE_RAZORPAY_KEY_ID to the sandbox RAZORPAY_KEY_ID. Keep RAZORPAY_KEY_SECRET and optional RAZORPAY_WEBHOOK_SECRET server-side. Use only explicitly configured test offers. The launcher rejects live credentials for checkout. Confirm a payment only in the authorized sandbox.
- Restart after changing environment files. Keep all credentials out of Git, screenshots and VITE_* variables. Only public client identifiers belong in frontend settings. Launching server.js directly or running npm start uses the separate deployment configuration and can write to its configured database. Use the dev script for this workflow.

See [acceptance checks](#acceptance-checks) for cross-feature review.

## Database and provider side effects

Importing `backend/app.js` or `backend/server.js` opens no connection or listener. Direct startup validates deployment settings, disables Mongoose autoCreate and autoIndex, connects to MongoDB and then listens. Normal writes can still create collections. Review unique and TTL indexes separately before rollout.

Authenticated GET requests to /api/sessions/roles and /api/sessions/config can insert missing defaults. See backend/controllers/session.controller.js and plan.controller.js. This behavior remains in normal development for compatibility. Avoid these requests on shared data. Registration writes a user directly. Password recovery may send mail, session generation can call paid AI and checkout can create provider orders. Use the offline tests for routine validation.

## Authentication, onboarding and privacy

Keep OTP_LENGTH=6 and OTP_EXPIRY_SECONDS=600 for password recovery. The default OTP_MAX_ATTEMPTS is 5. The API checks expiry on use independently of TTL cleanup. The existing JWT_SECRET also keys domain-separated OTP hashes. Rotating it invalidates active tokens and challenges.

Registration creates a password-hashed account immediately (201) without email verification. Treat addresses as unverified for identity linking. Pending registration codes cannot be redeemed. Only password recovery uses a single-use email code.

| Requests per ten-minute window | Per normalized email | Per IP |
| --- | ---: | ---: |
| Register and forgot-password combined | 5 | 30 |
| Reset password | 10 | 60 |
| Login | 10 | 60 |
| Google sign-in and linking | N/A | 30 |

Excess requests return 429. The bounded counters are per process and reset on restart. Verify proxy topology before deployment because Express may see the proxy address. Use shared enforcement before scaling to multiple API instances. Password recovery uses the same normal response for known and unknown emails. Delivery timing and provider failures can still differ. Existing registration conflicts still return 409.

Existing bcrypt accounts and legacy signed token ID formats remain supported. New passwords require six or more characters and at most 72 UTF-8 bytes. Existing users default to student with optional onboarding. The browser removes the old local-storage entries. Sign in again after updating.

### Session and provider settings

- The current API retains /api/auth. Access tokens live in memory for 15 minutes. One seven-day refresh family per account is stored as a digest, family ID and expiry on User. Refresh replaces the digest conditionally. Replay revokes that family. Login on another device, reset and logout invalidate previous access. No background cleanup runs. Expiry is enforced on use.
- Set CORS_ORIGIN to explicit trusted frontend origins separated by commas. Use localhost consistently on both local ports. Wildcard configuration falls back to localhost:3000 in development and denies browser origins in production. Refresh/logout require a trusted Origin. Production requires HTTPS and NODE_ENV=production for Secure HttpOnly cookies. Prefer same-site hosting. Only use REFRESH_CROSS_SITE=true for an approved cross-site HTTPS deployment. Browser policies may still block third-party cookies.
- Google is optional. Configure GOOGLE_CLIENT_ID on the API and the matching public VITE_GOOGLE_CLIENT_ID on the frontend. Register the exact frontend origin with Google Identity Services. Never provide a client secret to Vite. Restart after configuration changes.
- Outside the development launcher, an authorized database owner must first verify the existing unique email index and provision a unique sparse ascending index on users.googleSub in an isolated database after duplicate review. The development launcher creates these only in mockmate_dev. Google is unavailable without its subject index. Password signup needs neither Google nor email credentials.
- The server checks Google ID tokens using google-auth-library. Returning users are identified by subject. If an existing password account matches only by email, sign in with its password and explicitly link the same Google email from Profile with password confirmation.

### Manual acceptance using disposable data

1. Register and sign in without requesting a code. Skip onboarding, then edit Profile and reload. Verify optional fields can be cleared. Repeat with an existing bcrypt fixture.
2. Confirm reload restores the session and logout removes access. In isolation check cookie rotation, replay, two tabs, expired cookies, foreign origins and reset revocation. Do not log credentials.
3. With approved Google fixtures, check a new sign-in, refused silent linking, a wrong password, wrong email, successful linking and subsequent sign-in.
4. Compare JSON downloads from two fixture accounts. Check that only the signed-in user's profile, sessions and transaction summaries appear. No active answer keys, credential material or payment signatures should be included.
5. Cancel, then confirm a deletion request. Reload and check the same pending timestamp. This records a request only. No automated erasure is authorized. An existing admin fixture can look up account ID, role and pending date in Profile through GET /api/admin/users/:id. Students must receive 403. No role promotion endpoint exists.

Run the complete network-denied backend suite for review. It exercises Express routes with synthetic requests, mocked delivery and isolated storage. MongoDB concurrency and real mail delivery still require separate isolated validation before release.

## Payment integrity

Review with npm.cmd --prefix backend test. The network-denied runner injects a fake Razorpay client before importing the application. backend/tests/payment.cases.js exercises Express and Mongoose queries with synthetic users, orders, provider responses and in-memory records. No provider account or database is needed.

- The existing create-order route requires a configured offer ID, version and stable request key. The server snapshots the catalogue fields, integer paise amount, INR currency, authenticated owner, receipt and provider order ID in immutable Transaction fields with snapshotVersion 2. Only test-mode key IDs are accepted.
- Verification ignores client pricing and plan fields. It requires an owner match, signature over the stored order ID and payment ID, paid provider order with matching notes and receipt, and a matching captured, unrefunded payment. Unconfirmed or malformed callbacks never change status. Provider outages leave pending orders retryable.
- Settlement conditionally changes pending to success, inserts a PaymentClaim keyed by provider payment ID and grants the purchased credits or time-limited entitlement using one MongoDB session. Exact signed replays return the existing result without another grant. Legacy transactions including version 1 are read-only history and require manual review. Never infer missing evidence from current catalogue data.
- Cancellation changes only a pending local record after the provider reports an unattempted created order. It does not cancel or refund the provider order. A late capture, abandoned checkout or ambiguous result needs reconciliation. Do not advise a duplicate purchase. See the billing recovery paths below.
- Before any approved sandbox validation, use an isolated transaction-capable MongoDB replica set. Verify the unique order index and the paymentclaims collection with its unique _id index. Automatic collection creation for PaymentClaim is disabled at startup. Verify collection availability, competing commits, retry behavior and rollback after each write against that isolated database. The offline suite serializes simulated transactions and cannot establish database-level guarantees. Missing transaction support fails closed.

## MCQ integrity

Run npm.cmd --prefix backend test. The runner includes backend/tests/mcq.cases.js with a controlled clock, mocked generation and an in-memory collection double. No online generation is needed.

### Attempt contract

- POST /api/sessions/start accepts the existing practice and role-based interview selectors. New multiple-choice attempts use kind mcq. Voice interviews have a separate kind. The default remains 20 minutes. The server accepts whole minutes from 1 through 20 and 1 through 30 questions. It sets the immutable deadline after validating the generated set. No late extension is available.
- GET /api/sessions/:id requires ownership. The active view contains prompts, labelled options, the student's own saved choices, revision, deadline and server time. The client refreshes from this view on mount, reconnect and return to the tab. History contains summaries only. Neither route returns answer keys for open attempts.
- PUT /api/sessions/:id/answers replaces the full draft with an answers array and the current revision. Each item contains questionId and userAnswer. Select A through D or the exact labelled option. Blank or omitted choices are skipped. A successful save advances answerRevision. A stale draft returns 409. Reload saved choices after a conflict. Unconfirmed local selections can be lost on reconnect or refresh.
- POST /api/sessions/:id/submit accepts the same full answer snapshot. Before expiry the revision must match. Omission is compatible only with revision zero. Each correct answer earns ten points and the overall score is the mean across all questions rounded to one decimal. Skipped choices earn zero and are counted separately. The first successful conditional write freezes the report. Subsequent valid submissions return that report even if their choices differ.
- At or after the deadline, late edits are rejected. The next authorized detail read or valid submission grades only the saved draft, with no saved answers scoring zero. The UI requests this read on timeout. **Opening an expired attempt can write a completed result.** History listing alone does not finalize attempts. Development repair may also process expired holds. Completion time for expiry is the stored deadline.
- Completed legacy reports remain readable. No deadlines are inferred for pre-existing unfinished attempts. Start a fresh test when a session cannot be resumed. No migration is performed.

### Remaining validation

Test concurrent saves, submissions, deadline races, clock synchronization and retry after a lost acknowledgement on isolated MongoDB before release. The suite checks generated conditional updates including the database time expression, but simulates the collection and concurrency. It does not verify actual MongoDB atomicity or deployment clock drift. Question schema checks and rejection of explicit answer annotations cannot establish factual accuracy or detect every semantic hint in generated prose. Validate provider quality separately. Use an isolated browser and synthetic accounts to verify reload, disconnected saves and recovery before release.

## Credits and billing

### Configuration and activity accounting

- Production enables activity metering and a one-time grant for new students. Sandbox configuration and checkout are excluded. Use a disposable replica set and synthetic users for development. Never run repair or billing tests against shared records.
- Set NODE_ENV to development and DEV_CREDITS to true only in that isolated backend. DEV_STARTER_POLICY defaults to off. The optional google value gives a student with a verified Google link one starter award at session issuance. The google policy excludes password-only accounts. The launcher uses the separate new-students policy with a fixed 100-credit award regardless of starter price overrides. Public signup abuse controls and live billing remain release gates.
- DEV_CREDIT_PRICES accepts JSON positive integer overrides for starter (100), mcq (5), resume (10), hr (20), technical (25), company (30) and full (40). Generated MCQ sessions, HR, technical and company interviews and enabled Resume Studio analysis consume development credits.
- GET /api/wallet returns a server quote for each implemented activity. Submit quoteVersion and a stable requestKey with the existing start payload. Refresh after a changed price or exhausted plan. The earliest expiring applicable allowance takes precedence and consumes one use at reservation. A stale quote cannot silently switch to paid credits.
- Inspect Credits at /premium. Check available and reserved balances, plan dates, usage and Show credit history. Start a synthetic MCQ or interview with mocked generation, retry the same start, finish and refresh. Expect one hold and one settlement. Failed MCQ generation, failed opening after retries and unscored interviews release the hold. Existing unmetered sessions finish without new charges.
- The development launcher schedules repair automatically. The separate DEV_LOCAL_REPAIR=true loopback path scans up to 50 expired holds each minute on loopback MongoDB only. It grades expired MCQs, releases abandoned generation after an hour and closes unscored interviews an hour after the deadline. Keep this off on shared environments. A failed transaction has no standalone fallback.
- POST /api/admin/credits/adjust is limited to reversing a settled activity. Send userId, reservationId and reason as an admin. The compensating ledger entry records actor and reason. It does not issue money refunds.

### Test checkout and recovery

- DEV_BILLING_OFFERS is a JSON array. The launcher supplies two sample packs on initial setup. Each item needs a unique lowercase planId, name, integer INR amount in paise and kind. A pack needs credits. A plan needs days, activity (mcq or technical) and limit. Quantities are positive integers. Use synthetic fixture values only. Old Plan records are left in place and catalogue reads no longer seed them.
- GET /api/billing/plans supplies versioned offers. POST /api/billing/orders accepts planId, version and requestKey. POST /api/billing/verify checks the signed callback. The client and server must agree on the same test key. Production and live keys are disabled. Never put backend secrets into Vite.
- Test webhooks at POST /api/billing/webhooks/razorpay use RAZORPAY_WEBHOOK_SECRET and verify the original JSON bytes before parsing. Supported events are payment.captured, payment.failed, order.paid and refund.processed. Event IDs bind to the payload digest. The payment claim and grant commit together, so a retry between that commit and the event outcome write is safe.
- In the offline tests, retry checkout, simulate closing the browser, replay capture, change the signature and refund the payment. History shows the latest 50 owner transactions. An admin can enter a transaction ID in History to POST /api/admin/payments/:id/reconcile. The server checks current order and payment evidence. Late capture can supersede local cancellation or failure. A full refund reverses an available pack or revokes a plan. Partial refunds and insufficient available balance require support review. A new plan purchase has its own start and expiry, with no automatic renewal.
- Retain legacy premium flags and payment history. Older pending orders need manual review. Commercial prices, usage, refund rules, entitlement migration and any real provider tests still need approval.

## Resume Studio

### Offline review

Run these from the repository root with the existing Node 26 toolchain.

- npm.cmd --prefix backend test runs the network-restricted suite and a separate parser worker suite. Only the worker test parent receives subprocess permission. The child has a clean environment, a read allowlist, native addon access for PDF parsing, no Node network permission, a 192 MiB V8 heap setting and a 15 second timeout. Node warns about subprocess and native addon permissions. These controls do not constitute an OS sandbox.
- npm.cmd --prefix client test exercises the React flow in jsdom using a mocked API. Run npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build.
- Synthetic fixtures live in backend/tests/resumeDocuments.js. The worker tests use real PDF and DOCX parsers. Service tests substitute scanner verdicts, AI responses and persistence. They require no API keys, scanner, network or shared data.

### Operational safeguards

Leave RESUME_UPLOADS and RESUME_AI false on the shared portfolio environment. No client-side keys or public storage URLs are required. For an approved isolated validation environment only, use a disposable database, test accounts and synthetic documents. Check existing startup index and role bootstrap behavior before starting the API.

- Outside the Windows development adapter, upload requires RESUME_UPLOADS=true, RESUME_SCANNER=clamd and a dedicated randomly generated 32-byte RESUME_STORAGE_KEY encoded as 64 hexadecimal characters in secure server configuration. Protect and back up the key separately. Losing or replacing it makes retained files unreadable. No key rotation migration is implemented.
- For RESUME_SCANNER=clamd, a trusted local ClamAV daemon must listen on loopback port 3310, accept INSTREAM, have current signatures and enforce appropriate archive and stream limits. Only an explicit clean verdict proceeds. Unavailable, indeterminate and infected responses stop before extraction. No mock scanner switch exists in the application.
- Each upload creates a private MongoDB document keyed by its version ID. The original is discarded by default. Opting in stores authenticated AES-256-GCM ciphertext bound to the owner and version in that document. The extracted text, metadata and feedback use owner-scoped MongoDB fields and require database encryption and restricted backup access. Removing the original preserves reviewed data. Deleting the version removes the active document and clears its selection. Account export includes reviewed fields and feedback. Originals are retrieved separately.
- The upload route accepts raw PDF or DOCX bytes, the exact media type, a percent-encoded X-Resume-Name header and optional X-Retain-Original=true. It limits files to 10 MiB and two concurrent uploads per process. Uploads and analyses share six requests per user per minute per process. The parser limits PDFs to 40 pages, DOCX archives to 300 entries and 24 MiB expanded, and extracted text to 30,000 characters. Unreadable scans need manual text entry. No OCR.
- The protected /api/resumes collection supports POST and GET. GET /:id returns owner detail, with ?download=1 for an authenticated attachment. PATCH /:id accepts a revision and either reviewed fields, selected or removeOriginal. DELETE /:id requires the revision. Each upload is independently selectable. Saving edits increments the revision in place and clears outdated feedback. The selected account reference resolves to a minimized, versioned context for future interview setup. No existing interview consumes it automatically.
- RESUME_AI=true opts into the existing provider adapter. Keep it off outside authorized isolated validation. POST /:id/analyze takes revision, requestKey, optional jobDescription up to 8,000 characters and the wallet quoteVersion when metered. The provider sees bounded resume excerpts and optional JD with best-effort contact masking. This is not anonymization. The raw JD is not stored as a separate field. Only the latest feedback is retained and it may quote submitted content.
- With development credits enabled, each new review or comparison quotes 10 credits by default. A claim and hold commit before the provider call. A valid result and settlement commit together. Failure releases the hold. Duplicate requests cannot authorize a second debit. Interrupted work expires after 90 seconds and is recovered on the next mutation or by the optional local hold repair worker.

### Manual review

1. With uploads and AI disabled in an isolated fixture, open Resume Studio from Dashboard or the navigation menu. Verify unavailable upload and AI controls. Use the offline tests for enabled flows without external services.
2. In isolated validation, upload two synthetic documents with and without original retention. Inspect the extracted sections, correct a field, save, select a version and refresh. Try a blank PDF and paste text manually. Verify a wrong type, oversized file and unavailable scanner fail safely.
3. With mocked AI, compare a synthetic role, inspect the estimate disclaimer and verify the wallet changes once. Simulate a timeout and verify release. Check a second account cannot read, download, edit, analyze or delete the first account's files.
4. Remove a retained original, confirm reviewed text remains, then delete that synthetic version and check selection, other versions and account export. Repeat navigation and editing at mobile width.

## Interview Studio

The versioned Studio contract extends the existing /api/interview routes. Legacy role and level starts retain their original technical round behavior. MCQ grading and existing reports remain separate.

- POST /start accepts mode, role, level, durationMinutes (10, 20 or 30), difficulty, tone, channel, optional company, topic and jobDescription, selected resumeId and resumeRevision when attached, quoteVersion and requestKey. Start and respond also accept the Idempotency-Key header. Reusing a key with changed configuration or answer is rejected. Experience retains the existing caps of 5, 8 and 10 questions.
- Modes are hr, technical, resume, jd and company. Company practice verifies an active catalogue role and is a simulation. JD requires pasted text up to 4,000 characters. Resume mode requires the account's selected readable revision. Profile skills and goals, bounded JD and settings are captured at start. Each attached resume revision is pinned once under its private asset. Removing the version removes that evidence. Further generation cannot silently substitute another revision. Previously saved turns and reports may contain derived details.
- POST /:id/respond accepts the next sequence, answer, answerMode and requestKey. POST /:id/pause, /:id/resume, /:id/cancel and /:id/finish use the current version. Studio pauses freeze the remaining time with a cumulative five-minute allowance per session. Expiry is checked on access and optional local reservation repair. Cancellation closes the session without a score. Finalization freezes answers.
- The MongoDB session embeds one job at a time. The API returns 202 and jobId for work lasting over 1.5 seconds. Poll GET /api/sessions/:id to read saved progress. After failure or an expired lease, Retry saved step uses the resume operation to reclaim that step. There is no independent background queue. Each step permits three attempts, a 30-second provider timeout, 40-second lease and one- then two-second retry delays. Stale writers cannot advance a newer version.
- Development metering uses the existing wallet flags. HR, technical and company use provisional 20, 25 and 30 credit quotes respectively unless covered by an eligible allowance. Resume interviews and JD interviews skip charging pending approval. The separate Resume Studio analysis price is unchanged. Scored reports settle once. Cancellation, terminal failure and unscored expiry release holds.

### Manual review

1. Use an isolated disposable database, synthetic accounts and provider doubles. The normal local environment can reach shared data and paid AI. Run the offline commands above for reproducible checks without those services.
2. Open /interview-setup. Review mode, role, level, duration, tone, channel, difficulty, topic, privacy and quote. Cancel setup and verify no session or debit. Open a company role from Company Prep and check its preselection.
3. Verify a missing JD or readable selected resume prevents starting the corresponding round. Start with a synthetic selection and edit it separately. Confirm saved context remains stable and other users cannot read or change the round.
4. Submit an answer, pause, refresh, resume and finish early. Check confirmed answers, remaining time, partial report, history and one settlement. Cancel another round and check the release.
5. Simulate delayed or malformed provider responses, restart during a lease and retry the saved step. Check that failed generation releases the reservation and late responses cannot reopen cancelled rounds.

## Interview experience and analytics

### Interaction and persistence

- Voice setup and live questions offer an optional local microphone signal check. Browser speech recognition may send audio for transcription. Voice defaults to spoken questions. Test speaker and microphone separately. Start recognition explicitly. Silence stops capture after 1.8 seconds. Review the draft and click Send answer. Only confirmed turns survive refresh.
- POST /api/interview/:id/respond accepts a Studio skip with seq, requestKey and skip set to true. It consumes one turn under the existing deadline and version checks. Skips never become evidence. A fully skipped interview finishes without a score. Early scored reports retain the original settlement rules.
- New Studio reports use studio-1. Each skill needs a confirmed answer reference or a missing-evidence explanation with a null score. Each reviewed answer needs a verbatim quote, feedback and suggested answer. Grades are coaching estimates. Historical results retain their stored fields.
- GET /api/reports and GET /api/sessions/history accept mode, difficulty, date (UTC completion date or creation date for open attempts) and page (one-based, 20 per page with hasMore). The first lists terminal records. GET /api/reports/:id and GET /api/reports/:id/export return the saved result and readable text in a JSON text field respectively.
- POST /api/reports/:id/retry takes seq, answer and requestKey. A conditional append stores an independent self-review attempt alongside the session, outside the frozen report. Replaying the same key cannot append twice. Each reviewed answer is eligible. No separate price, AI call or regrade is introduced.
- GET /api/analytics/summary streams projected owner records in batches of 100. Complete, scored MCQs and full interviews with known mode contribute to totals. Unknown-mode records, partial results, cancellations and retries stay out. UTC streaks start today. Comparison groups separate assessment type, mode, rubric version, role, difficulty, level, company and topic. Averages use every eligible record. The chart shows up to 12 recent points per group. Skill averages count only scored evidence.

### Offline review

1. Use the synthetic tests or a disposable local database with mocked services. Try mic denial, silence and manual transcript edits. Pause, refresh, resume, skip and finish early. Check the deadline and confirmed turns.
2. Reopen the partial report through History. Follow skill references to saved quotes, save a separate retry, refresh and download the report. Verify the original score is unchanged. Compare with an older interview and a timed MCQ.
3. Filter by mode, difficulty and UTC date. Change pages, then change filters. Check a dashboard group with over 20 synthetic completions. Switch between MCQ and interview metrics and verify the chart and evidence counts change together.

## Company Prep and Practice Zone

### Catalogue and sourcing

- Authenticated GET /api/companies and /api/companies/:slug overlay existing records on the starter catalogue. Inactive records suppress fallback. Reads never seed companies. The goals list and revision in the catalogue response belong to the current user. POST or PATCH /api/goals updates one company and role checklist using that revision.
- The student view shows the publication state, source and review date where available. Preparation roles describe practice targets. Topics, exercises and checklists are MockMate suggestions. Recruitment notes are limited to the linked source. Verify current stages against the specific invitation. Historical or unavailable details are flagged.
- Admins can edit role guidance, topics, source, review date and mock template in Company Prep. PATCH /api/admin/companies/:slug requires an admin, revision, reason, HTTPS reference and valid review date. The write includes actor, role, publication action, revision, timestamp and reason. Confirm the source manually before publishing. Withdrawal hides the guide and blocks new starts with that template. Existing interview snapshots remain unchanged.

Check the original source and publication date in each guide. See [company catalogue](../backend/services/companyCatalogue.js) and [role context](../backend/services/companyKnowledge.js) for the bundled references. Compare different roles with the same difficulty. Generated simulations should reflect the selected context without claiming employer authorship.

### Practice contract

- /practice-zone offers a daily curated task rotating at UTC midnight. Completing a curated set in the selected daily topic marks the task complete for that day. The existing /practice-select role flow remains available. GET /api/topics returns categories, prompts, coverage and task status without grading data.
- POST /api/sessions/start extends the existing practice contract with topic, source (curated or ai), untimed and requestKey. Curated set size depends on available prompts. The searchable library also supports targeted selections and mistake review. Options are shuffled on the server. The UI offers generated sets of 2, 5, 10, 15, 20, 25 or 30. The same question validation and grading apply to both sources.
- A timed attempt keeps the database deadline guard. Untimed attempts require explicit stored metadata and use revision and completion guards without a deadline. Development AI credits remain reserved until submission in untimed mode. Generation failure releases the hold. Curated practice, revision and reattempts never request a debit or provider call. Fullscreen is optional.
- POST or DELETE /api/questions/:id/bookmark uses the completed session ID and question ID joined by a colon. GET /api/questions/bookmarks and /api/practice/revision page through ten matching completed assessments at a time. Skips are separate from wrong choices. Reattempts use source retry, retryOf, optional questionId and a fresh requestKey. They copy the original question content into a new session with blank answers and separate grading.
- Dashboard grouping separates source, timing, set size, difficulty, company and role. Topic comparisons use matching assessments. Reattempts have their own group.

### Owner review

Use disposable local fixtures, a local API and mocked providers. Avoid starting the normal server against shared data. The offline commands above work without live services.

1. Search for a company and role. Check review date, source scope, guidance and simulation. Save a goal, check off a topic, reload and verify another synthetic account has a separate list.
2. Open a topic from a company and preview the free prompts. Start untimed, save an answer, refresh, skip one and submit. Verify the saved choices, explanations, separate skipped count and absence of a credit hold.
3. Start a timed generated test with a provider double. Save before expiry and try a late change. Check the original deadline and one final grade after repeated submissions. Test insufficient development credits and provider failure separately.
4. Bookmark a completed question. Visit Bookmarks and Incorrect answers. Retry a single question and the full set. Check the original report remains intact, then inspect History, export and Dashboard comparisons.
5. Configure a company mock and verify the selected role, suggested topics and cost. As an admin, edit and withdraw a guide with a reason. Check student visibility, rejected student writes, stale revisions, audit entry and republishing. Repeat on a narrow viewport with keyboard navigation.

## Full Mock and AI Coach

After signing in, open `/full-mock`. Choose noncoding stages and check that a reload restores the current stage. Verify a complete report settles once and an incomplete mock closes without a combined score and releases its hold. Coding Lab is deferred. No judge settings are needed.

At `/coach`, check a new plan with and without prior assessment evidence. Complete and reschedule tasks, preview a replacement and confirm that accepted changes preserve completion history. Check chat failures and quotas. The development launcher provisions `prepplans`. Generation, adaptation and chat can call OpenRouter. Use provider doubles unless specifically approved.

## Acceptance checks

Use synthetic records in an isolated environment. Follow the feature-specific checks above and verify the following across workflows.

1. Register, set a goal, sign in twice and confirm exactly one welcome entry. Verify a second account cannot read the first account's data. Check free practice at zero credits.
2. Select a corrected resume revision and start a contextual interview. Check spoken and displayed questions match. Interrupt playback, dictate, stop on silence, append or edit and confirm only with Send answer. Deny microphone access and continue by typing.
3. Pause, resume and reload. Verify recovery of confirmed turns, grounded follow-ups, report evidence, export and comparable dashboard trends. Check keyboard navigation and mobile widths.
4. Follow a company guide to a practice set. Check bookmarks and mistake review. Reopen the original result after retrying. Keep sandbox capture and external provider tests separate from offline evidence.

## Deployment configuration

Build the client with the public API base including `/api`. The [SPA rewrite](../client/vercel.json) routes browser paths to the entry page. Set matching public Google client IDs before rebuilding if Google is enabled.

For `npm start` in `backend`, set `NODE_ENV=production` and review [startup validation](../backend/config/production.js). Supply `MONGO_URI`, a stable `JWT_SECRET` of at least 32 characters and an explicit HTTPS `CORS_ORIGIN` allowlist without paths or trailing slashes. Verify `TRUST_PROXY` matches the proxy hop count and test cookie behavior for the actual domains. Never configure live payment keys.

Check `GET /api/health/live` and `GET /api/health/ready` separately. Readiness includes a database ping. See [release and recovery](ROADMAP.md#release-and-recovery) before rollout.
