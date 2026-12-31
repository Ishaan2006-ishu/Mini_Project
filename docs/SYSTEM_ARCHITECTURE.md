# MockMate Pro — System Architecture Blueprint

## Owner amendment · Integrated M0–M4 development

**Production portfolio update, 31 December 2026.** Production metering uses the existing activity units. New student registrations qualify through the server-set welcome marker. The ledger key protects against repeat grants. Development allowlists, configurable sandbox prices and checkout are excluded in production. Automatic Mongoose collection and index provisioning stays off at startup.

The React client and Express monolith continue using the existing owner-scoped contracts. The owner selected the Atlas URI in backend/.env for manual development. Development binds to loopback and pins both the URI and driver to mockmate_dev. Automatic schema initialization is disabled. The launcher verifies the selected database before explicit development provisioning and expired reservation recovery. Production startup remains separate. Local secrets and files stay outside Git. See [development setup](DEVELOPMENT.md).

- **Accounting.** The development launcher requires a student role, the approved development database and either a server-set registration marker or a designated demo email for the one-time 100-credit award. Session issuance and the unique welcome posting share a transaction. Activity, deltas and post-operation balances support history. Keep versioned server quotes, conditional reservations, settlement, release, immutable purchase snapshots, payment claims and verified Razorpay test evidence. External calls stay outside retried database transactions.
- **Documents.** Validate size, format and ownership before processing. The development Windows adapter sends bounded bytes via stdin to a compiled AMSI bridge and accepts only successful clean or no-detection results. Other installations use ClamAV INSTREAM. Reject outages and uncertain results before parsing. Keep restricted parsing, owner-bound encrypted originals and private version records. A selected revision is pinned for use by the interview engine. Changing the version cannot silently change an open session.
- **Conversation.** Use browser synthesis and recognition when supported. A single active utterance or recognizer owns its callbacks. Cleanup invalidates stale callbacks. Silence ends recognition. Final and interim drafts both require explicit submission. Reconnect reads confirmed progress. The API retains version checks, request keys, leases, deadlines and the pause budget. A provider citation must occur in the selected resume or the last answer as appropriate. A spoken follow-up can insert that verified phrase. Structured reports validate rubric labels, scores, referenced turns and verbatim evidence before persistence.
- **Turn handling.** The browser adapters in client/src/services/speech.js provide cancellable output and input operations. The React turn owns the active operation and draft. Output waits briefly for voices, selects English with a local preference and supports direct user playback. Interrupting cancels output before recognition starts. Recognition appends to the existing draft and stops on silence or timeout. Only submission and explicit interview actions reach the server. Retry keys remain stable for the same answer. Mute spans turns. Hiding the page, pausing and navigation invalidate active callbacks. Physical audio remains dependent on the device and speech service.
- **Design references.** [Yoodli](https://support.yoodli.ai/en/articles/9550465-practice-with-yoodli) combines prepared questions with contextual follow-ups. [Vapi](https://docs.vapi.ai/glossary) describes speech endpointing. [LiveKit](https://docs.livekit.io/agents/logic/turns/) supports manual turn boundaries and interruptions. MockMate keeps recognition termination separate from confirmation. These references require no SDK or account. If browser recognition is unreliable, evaluate streaming transcription behind the input adapter with explicit audio consent, retention limits, usage caps and owner approval for metered audio minutes. No paid voice integration is enabled.
- **Structured retrieval.** MongoDB Company guides retain publication status and audit history. The guarded development bootstrap adds missing reference documents with insert-only upserts. Published role selection resolves technical or behavioral exercises, focus topics and difficulty challenges. A source review date records when the cited context was read, without guaranteeing ongoing availability. Historical material stays labelled. Interview context pins the guide revision for subsequent turns. Topic-based generated practice uses the same retrieval before OpenRouter. Free MCQs stay in the general bank. No external question API, page fetching or vector search runs during a session. See [source checks](PRODUCT_COMPLETION.md).
- **Privacy and limits.** Browser speech may involve remote transcription. No microphone audio is retained by the API. Model requests use the existing provider integration. Never infer personal traits from voice or appearance. Existing approval, redaction, security and deployment gates remain in force.

> Source: MockMate_Release_1.0_System_Architecture.docx, dated 22 December 2026; original planning baseline reviewed at main commit 919b3fd. This is the Markdown reference conversion, not a claim that the target features exist. Current Git and local environment decisions are recorded in AGENTS.md and docs/PROGRESS.md; public-release acceptance gates remain in force.

Release 1.0 — Planning baseline for owner approval
Prepared 22 December 2026. Existing repository: Ishaan2006-ishu/Mini_Project, main (reviewed
commit 919b3fd).

## 1. Architecture decision and boundaries
This blueprint implements PRD Release 1.0 (R01–R10). Retain the existing React/Vite frontend
and Express/Mongoose/MongoDB backend. Evolve the backend into a modular monolith with
clearly defined service boundaries and a background worker. Avoid premature microservices;
separate untrusted code execution from the application.

### Target runtime topology

```text
React/Vite browser (voice APIs + text fallback)
  -> HTTPS REST API / Express modular monolith
     -> MongoDB (sessions, data, durable jobs)
     -> Worker (same codebase, possibly separate process)
     -> Provider adapters (AI, identity, email, private storage, payments, isolated code judge)
```

Figure 1 (textual reconstruction from the architecture description). Target runtime topology. The worker may run in a separate process from the same codebase; provider
interfaces are adapters, not new product services.

Client uses HTTPS + REST JSON for ordinary requests; poll durable jobs initially. Voice uses
browser speech APIs plus text fallback. Persist interview turns on the server. Long-running
extraction, question sets, evaluations and judge tasks run through durable jobs with bounded
retries; live turns have a short synchronous request or job-status fallback.
Source baseline: reviewed main commit 919b3fd. This target is not yet implemented or runtime-
validated.

## 2. Layering and repository structure

| Layer | Responsibilities and implementation |
| --- | --- |
| client/src | Pages, shared components, route guards, API client, feature modules and query/state adapters. No scoring, credit, permission or payment authority. |
| backend/routes + middleware | Versioned route contracts, authentication, roles, request validation, rate limits, error envelope and correlation ID. |
| backend/controllers | Thin HTTP handlers: parse validated input, call services and serialize output. |
| backend/services | Business logic grouped by feature; shared interview, practice, scoring, entitlements and user policy. |
| backend/models + repositories | Mongoose schemas, indexes, owner-scoped queries, transactions and migrations. |
| backend/providers | Adapters for AI, audio/browser support, storage, email, Google identity, Razorpay and external code judge. |
| backend/jobs + worker | Durable asynchronous work; leases, retries/backoff, dead-letter state and recovery. |
| backend/tests + docs | Unit, API integration, migration/contract, browser tests; env examples, API docs, operational runbook. |

Module dependency rules
- Identity/profile and ledger are foundational. Services authorize against them, not frontend
  flags.
- Resume, company, practice and coding publish typed context or evidence to the
  interview/report engine; one session service owns lifecycle.
- Reports and mastery summaries feed the dashboard and coach. Coach proposes tasks, never
  silently changes a completed report.
- Payments and admin use the same ledger/entitlement service; provider handlers cannot
  directly overwrite balances. UI uses a stable adapter during migration.

## 3. Data model: identity, content and sessions
MongoDB is the source of truth. Use ObjectId references and timestamps; validate enums,
schema versions and owner IDs. The existing User, Otp, Session, Role, Company,
InterviewConfig, Plan and Transaction are migration inputs, not automatically equivalent to new
schema.

| Collection | Core fields and relationships |
| --- | --- |
| User/Profile | emailNormalized unique; passwordHash or linked identity; roles, status; college, graduationYear, skills, targetRole, company, targetDate. Separate verified Google subject. |
| AuthChallenge / RefreshToken | purpose, challenge hash, attempts, expiresAt, consumedAt; token hash, family, revokedAt, expiresAt. TTL cleanup plus explicit expiry check. |
| ResumeAsset | userId, objectKey, version, hash, state, extractedFields, createdAt, retentionUntil, deletedAt; analysis(jobDescription version, score/rubric, suggestions). |
| Company / Role / Guide | slug, name, active role IDs, round templates, topics, source URLs, lastReviewedAt, publishedVersion. |
| Question / Problem | mode, topic, difficulty, prompt, rubric, options/answers or sample/hidden tests; visibility and provenance. Hidden fields never included in candidate payloads. |
| Session | userId, mode, role, level, contextSnapshot, state, start/deadline, pausedAt, turnLimit, version, creditReservationId, finalReportId; kind distinguishes MCQ/voice/coding. |
| Turn / AttemptAnswer | sessionId, seq, questionRef or prompt, confirmed answer, timestamps, evaluator result, request key; unique(sessionId, seq). |
| Report | unique sessionId for final report, rubricVersion, scores, evidence, strengths, improvements, incomplete flag, recommended topics, revision refs. |

Retain minimal snapshots to make results reproducible. Resume content in snapshots must be
minimized and redacted/deleted consistently when a user requests erasure.

## 4. Data model: usage, money and progress

| Collection | Fields and constraints |
| --- | --- |
| Wallet / LedgerEntry | wallet unique userId; available, reserved; immutable entries with delta, type, referenceId, idempotencyKey, actor and timestamp; unique(userId, key), no negative balance. |
| CreditReservation | userId, activityId, pricingVersion, amount, state (reserved/settled/released), expiry; unique activityId. |
| Plan / Entitlement | planId/version, period, benefits, priceMinorUnits/currency, limits; userId, sourcePaymentId, startsAt, expiresAt, status, renewal policy. |
| PaymentTransaction / WebhookEvent | userId, plan/pack snapshot, providerOrderId unique, providerPaymentId unique sparse, minor units, currency, state, processed event ID unique. |
| CodeRun | userId, sessionId, problem/version, language, submission ref, state, test summary, resource usage, judge job ID. |
| Mastery / PrepPlan | userId, topic, source report/attempt refs, score/evidence count; plan version, goal/date, tasks, status, completion history. |
| Job / AuditEvent | job type, entity ID, state, attempts, nextRunAt, leaseUntil; audit actor, action, resource, reason, result, correlationId; no secrets. |

Indexes, consistency and retention
- Index Session(userId, createdAt desc), Report(userId, createdAt desc), LedgerEntry(userId,
  createdAt desc), Question(topic, difficulty, active), PrepPlan(userId, status), Job(state,
      nextRunAt). Use cursor pagination.
- Use MongoDB transactions for wallet/reservation/ledger and payment-to-entitlement
  changes (replica set). Unique indexes protect duplicate requests and grants; validate new
      indexes and repair duplicates before enabling.
- Suggested retention defaults: unverified challenges expire in minutes; optional recordings off
  by default; resumes and transcripts retained only while needed/account is active, subject to an
      approved deletion policy. Separate backup retention and payment record obligations.

## 5. API contract and migration map
Target namespace /api/v1; existing /api routes remain compatibility adapters until the client is
migrated and regression-tested. Responses: success with data and optional cursor; errors with
code, message, requestId and optional field errors. All object access scoped to authenticated
owner; admin uses separate permission guards.

| Module | Target endpoints (relative to /api/v1) |
| --- | --- |
| R01 Auth/profile | Under /auth use POST /register, /login, /google, /refresh, /logout, /forgot-password, /reset-password. Use GET/PATCH /me and POST /me/export, /me/delete-request under the same prefix. Registration creates an account directly. Only password recovery uses an email challenge. |
| R02 Resume | POST /resumes; GET /resumes, /resumes/:id; PATCH/DELETE /resumes/:id; POST /resumes/:id/analyze. |
| R03/R05 Sessions | POST /sessions (kind/mode, config); GET /sessions, /sessions/:id; POST /sessions/:id/turns, /answers, /pause, /resume, /finish, /cancel; GET /sessions/:id/report. |
| R04 Company | GET /companies, /companies/:slug, /roles, /topics, /interview-config; POST/PATCH /goals. |
| R05 Practice | GET /questions/bookmarks, /practice/revision; POST/DELETE /questions/:id/bookmark; POST /sessions with kind=practice. |
| R06 Reports | GET /reports, /reports/:id, /reports/:id/export, /analytics/summary; POST /reports/:id/retry. |
| R07/R08 Coach/code | POST /plans/preparation, /plans/:id/tasks/:taskId/complete, /coach/chat; GET /plans/preparation; GET /problems/:id; POST /code-runs; GET /code-runs/:id. |
| R09 Payment/credits | GET /wallet, /wallet/ledger, /billing/plans, /billing/transactions; POST /billing/orders, /billing/verify, /billing/webhooks/razorpay (signed raw body). |
| R10 Admin/jobs | GET/PATCH /admin/users/:id; CRUD /admin/companies, /questions, /plans; POST /admin/credits/adjust, /admin/payments/:id/reconcile; GET /admin/metrics, /admin/audit, /jobs/:id. |

Contract conventions: POST mutating/charged calls accept Idempotency-Key (persist with user
& request hash). Use 202 + jobId for asynchronous tasks, 409 for stale state/turn, 429 for limits,
401/403 for auth and 502/503 for provider errors. Define request/response schemas and negative
tests before UI integration.

## 6. Interview engine and state transitions
Authoritative session state
States: CREATED → GENERATING → ACTIVE ↔ PAUSED → FINALIZING →
COMPLETED. Terminal variants: CANCELLED, EXPIRED, FAILED. Early end may finish
with an incomplete report. Server-start/deadline and duration/turn limits govern progress. Pause
consumes no new AI turns; bounded pause expiry prevents indefinite reservations. Resume
requires a nonterminal eligible session.

| Step | Backend invariant and user behavior |
| --- | --- |
| 1. Start | Validate config, profile/owner context and credit quote; reserve once in one transaction; persist context/version and state; generation via durable job if needed. Return sessionId, state, configuration and first question only. |
| 2. Candidate turn | Browser posts {seq, answer, answerMode, requestKey}; server checks owner, state, deadline, expected seq, size and dedupe; persists confirmed answer once. Do not accept client-supplied prior transcript/level. |
| 3. AI response | Use stored transcript/context and rubric; validate structured response; persist next question and interim feedback atomically, advance seq/version. Retry same job on failure, not new debit. |
| 4. Pause/resume | Server persists pausedAt/remaining allowance; next GET returns current question, transcript and progress; browser recovers by session ID. No toast-only state or client-only timer authority. |
| 5. Finish | Freeze turns; enqueue report generation; validate scores/evidence; persist final report and completion, settle credit exactly once. If permanent platform failure, mark and release/refund per policy. |
| 6. Read and retry | Return final report from DB on refresh; retry answer creates independent linked attempt. Cannot rewrite submitted turns or completed score by calling finish twice. |

MCQ and coding variants
The same session lifecycle supports attempts. MCQ start sends question/options only; answers
are persisted and graded server-side at deadline or submit; return correct answers after
finalization. Coding calls a judge run adapter; results and AI feedback attach to saved turns. Full
mock advances configured stages through the same state machine.

### M5 implementation boundary

The owner disabled the Coding Lab routes and new coding rounds. Existing judge code and private results remain for future review.

The owner-scoped FullMock document coordinates versioned begin, advance and finish actions. Beginning a round creates its MCQ or voice Session transactionally, or opens a timed coding slot. A separate CodeRun holds a source snapshot, problem version and sanitized evidence. The first submission claims the slot transactionally and an unavailable judge permits a retry. Provider job tokens stay in memory. Interrupted jobs fail closed. Only persisted child results can advance a round. The parent report and single credit transition commit together. See [M5](M5.md) for limits, operational dependencies and outstanding verification.

### M6 preparation plan

An authenticated plan route resolves one PrepPlan document using the signed-in account. A single revision guard covers active plan, proposed replacement, completed tasks and recent coaching messages. A short generation lease avoids duplicate provider calls. Network operations occur outside database transactions. A failed response leaves the active plan intact. Requests for another plan return no evidence.

The analytics service optionally adds source report references to its existing compatible groups. Coach uses selected resume skills and same-revision review suggestions. Only server-known topics become practice links. The server allocates time and calculates completion from persisted tasks. AI advice cannot change grades, wallet entries or report evidence. See [M6](M6.md).

## 7. AI, speech, resume and coding pipelines

| Pipeline | Implementation contract |
| --- | --- |
| AI provider adapter | Central client using OpenRouter-compatible API; per-task model config; timeout, capped retries with jitter and token limits; validate JSON schema, options and rubric bounds; regenerate invalid response within budget. |
| Prompt safety | Treat resume, JD, question text and transcript as untrusted data; delimit and instruct not to follow embedded commands. Never expose secrets/tools; restrict to role/question domain. Require evidence IDs and validate that feedback refers to existing turns. |
| Speech & browser | Feature detect SpeechRecognition and speechSynthesis. Explicit mic consent, transcript preview/edit where appropriate; text fallback available at all times. Stop and release streams/timers on unmount. No recording enabled by default. |
| Resume ingestion | Pre-authorized owner upload → private object key → file validation/scan → worker extracts bounded text → schema-checked extraction → review/edit → version metadata. Fail closed on scan error; no executable macros or direct public URLs. |
| Code judge | Submit only bounded source + language + problem test reference to isolated provider; CPU/memory/time/output/network/file restrictions and per-user quota; hidden tests stay private. Poll run status, map judge result, record resource metrics. |
| Coach & content | Use mastery evidence + goal; version generated tasks; show rationale and references; admin publishes sourced guides; no fabricated hiring process. Cache approved static guides, not private interview answers. |

Job execution and recovery
Use a Mongo-backed job collection with atomic claim/lease, explicit max attempts, retry
scheduling and dead-letter state; worker recovery handles expired leases. Persist job result before
acknowledgment; same entity/action key prevents duplicate effects. A future managed queue can
replace the adapter after measured need, not before.
AI service budget: count tokens, duration, retries and cost by task/model; no unbounded
histories. Summarize older context with preserved turn references when limits are reached. Track
latency/failure and route to text fallback or safe retry.

## 8. Credit and payment transaction design
Server-owned ledger and reservation
1. Quote cost from current pricing version and validated activity config. On start, atomically
   insert idempotent reservation + ledger entry and transfer available credits to reserved; reject
   insufficient balance.
2. For successful completion, atomically decrement reserved and append settlement. For
   platform failure or allowed cancellation, move reserved back to available and append release
   entry. Never edit historical ledger entries; reversals are new entries.
3. Scheduled repair checks stale reservations against session/job state; safe retries use the same
   operation key. Admin adjustments require reason and audit.

Razorpay and subscription lifecycle
4. Create an order server-side from a validated pack/plan snapshot and authenticated user; store
   pending transaction with amount in minor currency units. Client receives only public
   checkout config.
5. Verify callback/webhook signatures using provider secret and raw request body where
   required. Retrieve provider payment/order details; match owner (for client callback), internal
   order/plan snapshot, amount, currency and captured/eligible status.
6. Use a transaction with unique provider payment/event IDs to mark success and grant
   credit/entitlement exactly once. Replay or reordered events return existing state, not new
   credit.
7. Handle failed, cancelled, expired, refunded and reconciliation states. A signed
   webhook/reconciliation job completes payment if browser closes. Plan expiry and access
   checks use server time; do not rely on isPremium boolean.
Billing model: separate credit packs and time-limited entitlements, avoid automatic renewal until
compliant checkout and consent are agreed. Grant starter credits once per verified account;
configure abuse controls. Real prices, charges and refund windows remain approval-gated. Use
provider sandbox in staging.

## 9. Security, privacy and reliability

| Risk | Required control and test |
| --- | --- |
| Auth compromise | Cryptographic OTP, store challenge hash, expiry check + attempt/IP/account limits; bcrypt password hash, short access token and rotated revocable refresh cookie (Secure, HttpOnly and appropriate SameSite). Tests for expiry, reuse, account takeover/linking. |
| Unauthorized reads | Owner-scoped queries and least privilege roles; enforce admin permission at route/service; no reliance on React guard. Test cross-account IDs, private files, job status, reports and payments. |
| Input / abuse | Request schema validation, size caps, safe output serialization, allowlisted CORS and security headers, CSRF controls for cookie endpoints, no raw provider errors. Limit signup, OTP, AI, uploads, code runs and purchases. |
| PII / private files | Private storage/encryption, short-lived signed access after auth, sanitized file names, scan and extraction sandbox; least provider disclosure. User consent, deletion/export, backup retention documented; redact logs. |
| AI and cheating | Filter answer keys/hidden tests from API; prompts cannot make privileged calls; use verified evidence, bounded outputs and rate/cost caps. Audit quality without storing unnecessary raw data. |
| Operational failure | Timeouts, idempotency, bounded retries, health/readiness, database backup and restore test, graceful degradation and safe error messages; alert on queue backlog and payment mismatch. |

Policy: no biometric scoring or surveillance in Release 1.0. Voice transcription may involve the
browser/vendor; communicate this before capture and allow typed input. Do not claim regulatory
compliance until applicable obligations and data retention have been reviewed by the owner.

## 10. Deployment, testing and operational gates
Deployment shape
Separate React static hosting (existing Vercel/Netlify routing supported) and Node API plus
worker. Use MongoDB replica set, private object storage, isolated judge and AI/email/payment
adapters. Local, staging and production have separate databases, credentials, storage and
payment modes. Choose hosting vendors after budget/reliability validation.

| Stage | Required controls |
| --- | --- |
| Configuration | Validate environment at startup; require API base URL, CORS allowlist, DB URI, JWT secret, Google client config, storage/scan, AI model/key, email sender/key, Razorpay keys/webhook secret and judge credentials. Secrets never in client env. |
| CI / PR checks | Frontend lint/build; backend unit/integration tests; migration and API contract checks; dependency/secret scan; browser smoke tests. Owner authorizes branch/PR and deployment. |
| Staging release | Apply migration dry-run, use test payments and test AI/judge quotas; run auth/credits/interview/upload/MCQ/analytics/admin e2e; test 30 concurrent active students and non-AI p95 <500ms target. |
| Production operations | Health/readiness endpoint, structured logs with request ID, job/AI/payment alerts, error rate, spend budget, backups, rollback runbook and incident contact. |
| Launch/rollback | Snapshot and restore test before migration; deploy backward-compatible server then client; feature flags for paid/beta modes; rollback application and forward-repair data, never blindly reverse paid ledger. |

Test matrix (must pass)
Direct registration, recovery codes, Google linking and old accounts; owner isolation; answer-key leakage;
double-start/submit; stale turns/refresh; mic denial; provider timeout/refund; payment replay,
amount/owner mismatch; resume delete/scan; judge isolation; admin RBAC; responsive UI and
export. Unit tests verify scoring and credits; integration tests use replica-set transactions; E2E
tests stub providers and separately test sandbox integration.

## 11. Migration and development sequence
Do not replace production data in place without verification. Add schema versions and new
fields alongside baseline; generate backup and sample migration report. Preserve existing
sessions/history, role catalogue and transactions. Convert old feedback only when rubric/fields
are known; mark legacy reports instead of inventing missing dimensions.

| Milestone / PRD IDs | Engineering deliverable + exit gate |
| --- | --- |
| M0 Baseline | Reproduce app, inventory secrets/rotate any exposed keys, fix auth abuse, payment owner binding, MCQ key exposure/timer, server turn authority; start CI/test baseline. |
| M1 R01/R09 | Profiles/auth, RBAC, wallet/ledger, atomic grants, sandbox billing, migrate users. Existing isPremium grants reviewed before public charging. |
| M2 R02 | Private resume ingestion, extraction worker, versioning, review and deletion. |
| M3 R03/R06 | Shared session state, noncoding interview modes, voice/text recovery, validated persisted report, history and analytics. |
| M4 R04/R05 | Catalogue/guides, template selection, topics/tests, server grading and revision. Pilot core after baseline admin/monitoring. |
| M5 R08 | Judge adapter, coding session, combined full mock; isolation and quota tests. |
| M6 R07 | Mastery aggregation and versioned plans/tasks; evidence-based next practice. |
| M7 R10 + NFR | Admin console, audit, reconciliation, load/security tests, content checks, staging, approved live deployment. |

Each milestone: agree acceptance criteria → contract/schema → backend/unit tests → frontend
integration → end-to-end checks → owner review. Independent UI work can proceed against
agreed mock contracts, not invented APIs. Record decisions and scope changes in PRD and
architecture together.
Open owner decisions before public release: exact starter/pricing values and entitlement
migration; provider model/budget and judge vendor; retention/refund policy; hosting/monitoring;
content review ownership. Do not treat these proposals as implemented. No repository changes
authorized by this document.
