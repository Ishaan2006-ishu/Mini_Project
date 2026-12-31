# MockMate Pro — Release 1.0 Progress

Last initialized: 22 December 2026. This is a handoff record based on the conversation and Codex's reported actions; reverify current Git state and files in the local repository. It is not an independent audit or evidence that functional tests passed.

## Owner-approved operating decisions
- Repository: Ishaan2006-ishu/Mini_Project; existing deployed resume/portfolio project with no active external users, according to owner.
- Integration branch: develop-v1 (renamed from develop/v1 because remote develop already exists); main is reserved for production, existing develop untouched.
- Codex manages routine development branches, commits, permitted pushes and approved feature merges into develop-v1. Owner reviews feature functionality and personally controls final main merge.
- Simplified local development: reuse existing MongoDB and AI credentials when necessary; no dedicated staging or credentials now. This is a temporary local-dev trade-off, not evidence of isolation. Never delete shared data, run shared migrations/seeds, conduct shared automated-write tests or perform real payments. Prefer mocks/disposable fixtures; bounded manual test records only after owner approval.
- Original public-release requirements, provider/price approvals, staging and proper data isolation remain in force.

## STAGE-01 Personal review · 29 December 2026

Owner requested one branch matching the running app before considering main. Created local `staging/personal-review` from `0ff72a1`, including `develop-v1` at `9ad97c0`, the M8 dashboard at `171ccb5` and the M9 removal. The original preparation coach remains. Owner approved including the five existing edits unchanged in this checkpoint.

- Backend files are `config/local.js`, `services/coding.js` and `services/resume/assets.js` for plan provisioning, shared quota handling and current resume review context. Client files are `src/pages/InterviewSetup.jsx` and `src/pages/PracticeZone.jsx` for role and difficulty presets.
- Client `npm.cmd test` passed 45/45. `npm.cmd run lint -- --max-warnings 0` and `npm.cmd run build` passed. Backend `node --permission --allow-fs-read=. --test --test-isolation=none` passed 161 checks in separate groups. Complementary name and skip filters split tests/baseline.test.js into 33 and 98 to avoid the known shared request throttle. Coach, Lab and M7 passed 28 together. Resume worker passed 2 with `--allow-child-process`.
- Local dashboard, coach and proxied API readiness returned HTTP 200. No live provider, payment, provisioning or deployment action. No push or integration merge. Next step is personal review, then owner acceptance and deployment branch confirmation before publication. Main remains owner-controlled.

## Setup history
| Item | Status | Evidence / next action |
| --- | --- | --- |
| Existing work | Reported preserved | AuthContext.jsx local change stashed during initial setup; leave stash intact. Confirm identity and existence with read-only Git checks. |
| develop-v1 | Reported created and pushed | Codex reported correct upstream origin/develop-v1 and main/develop untouched. Recheck branch/tracking and working tree. |
| Environment safety audit | Reported complete | Earlier local frontend pointed to deployed API; possible shared DB risk. No execution during audit. |
| Local environment configuration | Reported changed | Codex reported local frontend configured for local backend, existing production configuration preserved, Razorpay test mode verified. Reverify current diff/commits, config and startup side effects. |
| Vercel production branch | Awaiting owner confirmation | Owner must confirm production branch main and preview behavior safe. |
| Render backend branch | Awaiting owner confirmation | Owner must confirm connected branch main and no develop-v1 production deploy. |
| Documentation | Package prepared | Owner must place files into local repo; Codex must verify exact paths and review changes before commit. |
| Application/runtime baseline | Not verified | No evidence of successful isolated functional tests or completed full build. |
| Shared data | Accepted risk for local phase | No destructive or automated shared writes; use mocks/fixtures. Inspect startup hooks before execution. |

## Release milestones
| ID | Status | Notes |
| --- | --- | --- |
| M0 | Completed and integrated locally on develop-v1 | M0-01 through M0-07 approved. Public release remains blocked. See RELEASE_BLOCKERS.md. |
| M1 | Completed and integrated locally | M1-01 through M1-04 approved. Billing and external validation gates remain open. |
| M2 | Integrated locally | Approved and fast-forwarded to f6205ac on develop-v1. |
| M3 | Integrated locally | Owner approved M3-03 and M3-04. Integrated at 7c6f823. |
| M4 | Accepted and integrated locally | Included in develop-v1 through 8f36201. |
| M5 | Noncoding Full Mock approved | Coding Lab deferred. See [review record](M5.md). |
| M6 | Owner-approved and integrated locally | Preparation Coach integrated into develop-v1 at cff2304. Manual owner testing is deferred. |
| M7 | Planned | Admin and release gates. |

## Known baseline from the source documents
Main commit 919b3fd (reviewed in the original planning documents): OTP/JWT, MCQ practice, voice interviews, history, company catalogue and Razorpay checkout were identified by source review, not runtime-validated. No Release 1.0 module is marked complete from this observation.

## M0-01 — approved by owner, 22 December 2026
Read-only audit of develop-v1 at 919b3fd delivered in chat. Reviewed R01–R10 and prioritized payment ownership, OTP controls, MCQ answer secrecy and finalization, interview turn authority and report persistence. No changes or runtime tests. Owner authorized M0-02.

## Open decisions / blockers
- Deployment branch confirmations for Vercel and Render remain pending.
- Strict frontend lint is clean. The earlier Browserslist warning did not recur in the M0-07 clean build.
- Final prices/credits, existing entitlement migration, budget/model/provider, judge vendor, retention/refunds, content sources/review, hosting/monitoring and staged rollout before public release.
- No public launch or real purchase approved.

## Update template (append for each task)
- Date / task ID / owner acceptance:
- State (planned | in progress | blocked | review | merged):
- Branch / commits / PR:
- Scope and files changed:
- Tests actually run and result; skipped and why:
- Manual review steps:
- Compatibility / security / external service checks:
- Blockers / next task:

## M0-02 - 22 December 2026 - ready for owner review

- Branch chore/m0-baseline from develop-v1 at 919b3fd. Local commits c777262 (approved documents and audit acceptance) and 172fb18 (application split and offline tests). No push, PR or merge. Deployment mapping remains unconfirmed.
- Added AGENTS.md and the four planning files under docs/. See docs/DEVELOPMENT.md for reproduction and database side effects. Preserved the existing stash.
- Split backend/app.js from backend/server.js. Updated backend/package.json and added backend/tests/baseline.test.js. Existing routes and runtime catalogue initialization retained.
- Verified local development API on port 5800 via configuration, CORS for port 3000, ignored env files, required settings present and matching test-mode Razorpay key IDs. No server or shared database started. No provider requests, payments or migrations. Runtime connectivity remains unverified.
- npm.cmd --prefix backend test passed 5/5 with network denied. npm.cmd --prefix client run build passed with a Browserslist freshness warning. Used existing dependencies.
- npm.cmd --prefix client run lint failed on unchanged files. Errors in AuthContext.jsx (unused variable and Fast Refresh), Feedback.jsx (effect state update), Login.jsx (unused variable) and vite.config.js (process global). Hook dependency warnings in Session.jsx and VerifyOtp.jsx.
- Review the offline commands in DEVELOPMENT.md. Await owner approval before integration. Next planned task is M0-03 authentication hardening.

## M0-02 frontend lint follow-up - 22 December 2026 - ready for review

- Local branch chore/m0-baseline. Reproduced five errors and two warnings at c3583fa. No ESLint configuration changes. Removed two existing hook dependency suppressions.
- AuthContext.jsx and Login.jsx had unused exception bindings. Retained both fallback paths. Moved the context and hook to context/useAuth.js and updated consumers so the provider module exports only a component for Fast Refresh.
- Feedback.jsx redundantly set loading in an effect. Initialize from navigation data per session ID and ignore obsolete requests. Session.jsx captured old answers in its interval. Initialize the timer per attempt and use React's useEffectEvent for current answers at expiry. VerifyOtp.jsx now tracks email and navigation dependencies.
- vite.config.js now imports the Node process module explicitly because browser globals exclude process. Proxy behavior is unchanged.
- npm.cmd --prefix client run lint -- --max-warnings 0 passed with zero errors and warnings. npm.cmd --prefix client run build passed with the existing nine-month-old Browserslist caniuse-lite data warning. npm.cmd --prefix backend test passed 5/5 offline. No dependency changes or live browser checks.
- Await owner review before integration or M0-03. No push or merge.

## M0-02 local integration - 22 December 2026

Owner approved the baseline and lint cleanup. Fast-forwarded develop-v1 from 919b3fd to 4f34f82. Backend 5/5, strict lint and client build passed after integration with only the existing Browserslist data warning. Temporary network-denied jsdom checks passed for auth login/logout, OTP countdown and missing-email redirect, feedback navigation/fetch/error and MCQ timeout using the latest answer. These component checks were run separately from the committed suite. No push. Owner authorized M0-03.

## M0-03 - 22 December 2026 - ready for owner review

- Local feature/m0-auth-hardening from develop-v1 f665a26. Implementation and tests in a37b642. No push, PR or integration of M0-03. Deployment mapping is pending.
- Updated backend auth controller, routes, middleware, User and Otp models, constants, email utility and client ForgotPassword.jsx. Added services/otp.service.js, middleware/authLimits.js and tests/auth.cases.js wired into baseline.test.js.
- Cryptographic, purpose-bound hashed OTPs, explicit expiry, atomic attempt and single-use checks, account/IP limits, neutral recovery messaging, safe auth errors and reset token revocation. Existing users require no migration. See DEVELOPMENT.md for chosen limits and legacy challenge behavior.
- npm.cmd --prefix backend test passed 14/14 offline including concurrent verification, expiry, retry limits, token compatibility, reset, profile/session ownership and mail failures. npm.cmd --prefix client run lint -- --max-warnings 0 passed. npm.cmd --prefix client run build passed with the existing Browserslist freshness warning. Repeated all four temporary component checks successfully.
- No shared data, real provider calls, migrations or live browser checks. The component harness used cached jsdom after npm registry TLS verification failed. No dependency changes. Request counters are process-local. Validate proxy configuration, database behavior and mail delivery in isolation before release.
- Review with the commands in DEVELOPMENT.md and git diff develop-v1...HEAD. Await owner approval before merging. Next planned task is M0-04 payment integrity.

## M0-03 approved local integration - 22 December 2026

Owner approved M0-03. Fast-forwarded develop-v1 from f665a26 to 80fde20. Post-integration checks passed with 14/14 network-denied backend tests, strict frontend lint and client build. The existing Browserslist warning remains. No push.

Production authentication limitations still open:

- Request budgets are process-local and reset on restart. Validate proxy/IP handling and shared enforcement across instances.
- Recovery response timing or delivery failures and duplicate registration conflicts can reveal account existence. Validate real delivery, concurrency, TTL/index behavior and rollout in isolation. Legacy pending codes must be requested again.
- Access tokens remain in browser local storage. Complete short-lived access, secure rotating refresh cookies, logout revocation, verified account linking and role enforcement in M1. Validate HTTPS, CORS, privacy controls and operational isolation before launch.

## M0-04 - 22 December 2026 - ready for owner review

- Local feature/m0-payment-integrity based on develop-v1 at 0eb5272. Implementation and regression tests in 4a9ca72. No push, PR, deployment or M0-04 merge.
- Updated payment controller, routes, Transaction model and Premium/History pages. Added backend/services/payment.service.js and backend/models/PaymentClaim.js. Checkout now uses server snapshots, owner checks, signature and provider evidence, conditional transitions and transactional premium activation. Removed debug route and sensitive logs. History uses an allowlist. Existing accounts and historical records remain untouched.
- Legacy orders lacking evidence require manual review. Test-mode keys only. Cancellation is local and late provider events need reconciliation. No new subscription, credit or wallet behavior.
- npm.cmd --prefix backend test passed 36/36 including 22 additional payment cases. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed. Existing Browserslist freshness warning remains. Git diff checks passed.
- Mocked provider and isolated persistence only. No shared data, real Razorpay calls or migrations. Database-level atomicity, actual replica-set retries, provider interoperability and browser checkout remain unverified. See DEVELOPMENT.md for required validation before release.
- Review git diff develop-v1...HEAD and run the offline checks above. Await approval before integration. M0-05 is next in the roadmap.

## M0-04 approved local integration - 22 December 2026

Owner approved local integration. Fast-forwarded develop-v1 from 0eb5272 to a916e2d. All 36 isolated backend tests, strict lint and client build passed after integration. Existing Browserslist data warning remains. No push.

Production release remains blocked on actual MongoDB replica-set atomicity, rollback and competing commit tests, and approved isolated Razorpay interoperability and browser checkout validation. Mock success does not clear these gates. Late captures and ambiguous results still require reconciliation.

## M0-05 - 22 December 2026 - ready for owner review

- Branch feature/m0-mcq-integrity from develop-v1 at 91c2788. Backend and tests 79dffc8. Frontend 42e89f3. No M0-05 merge, push, PR or deployment.
- Updated Session model, session and interview controllers, routes, AI generation, API client, Session, Feedback, Dashboard and History. Added backend/services/mcq.service.js, backend/tests/mcq.cases.js and client/src/pages/useMcqAttempt.js.
- Public response allowlists, owner and kind checks, validated options and generated questions, persisted deadline, versioned draft saves and conditional single-document finalization. Manual submissions grade the submitted snapshot. Expiry grades the last persisted draft on the next authorized detail read or valid submit. Completed legacy history remains accessible. Unfinished legacy attempts without timing evidence cannot resume.
- npm.cmd --prefix backend test passed 50/50 with 14 new MCQ cases. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed. Existing Browserslist data warning remains. Git diff checks passed.
- Temporary network-denied jsdom checks passed for auth, OTP, feedback, MCQ autosave, refresh, reconnect, manual submission and timeout. These are separate from the committed backend suite. No shared data, real AI, payments or migrations.
- See DEVELOPMENT.md for limits, API behavior and open database and browser validation. Real MongoDB atomicity and clock behavior remain unverified. M0-04 payment database and Razorpay interoperability blockers remain open.
- Review with git diff develop-v1...HEAD and the offline checks above. Await approval before integration. M0-06 is next on the roadmap.

## M0-05 approved local integration - 22 December 2026

Fast-forwarded develop-v1 from 91c2788 to 69d31c7 after owner approval. All 50 network-denied backend cases passed after integration. Strict frontend lint and production build passed with only the existing Browserslist freshness warning. MongoDB deadline races, browser recovery and earlier release blockers remain open. No push.

## M0-06 - 22 December 2026 - ready for owner review

- Resumed the authorized work on feature/m0-interview-reliability from develop-v1 at 03a5e05. Local commits only. No merge, push, PR or deployment.
- f414636 covers interviewController, Session, interview, interviewAI, interviewReport and mcq services, baseline.test and interview.cases. Conditional versioned writes protect owner-scoped answers and final reports. Retries use the saved transcript. Legacy interviews remain read-only.
- 646e23f covers InterviewAnswer, InterviewReport, InterviewSetup, LiveInterview, Feedback, Dashboard, History and services/api. The live page reloads by ID, offers typed or spoken answers, and requires explicit finish to generate the report. See DEVELOPMENT.md for request and recovery details.
- Passed npm.cmd --prefix backend test (67/67 network-denied, including 17 interview cases), npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build (existing Browserslist warning). One-off Node React static render checks passed for scored, partial and legacy feedback, escaping, microphone availability and text fallback.
- No real browser interaction, MongoDB concurrency or provider checks. Validate refresh, two-tab submission, microphone denial and report recovery with disposable data and mocked providers before release. Earlier release blockers remain open.
- Review git diff develop-v1...HEAD and rerun offline checks. Await owner acceptance before integration. M0-07 is next and has not started.

## M0-06 approved local integration, 22 December 2026

Fast-forwarded develop-v1 from 03a5e05 to 009c70e. All 67 backend tests, strict client lint and production build passed on integration. No push. Created feature/m0-regression-ci at 009c70e.

## M0-07 regression and CI baseline, 22 December 2026

Ready for owner review. Local commits on feature/m0-regression-ci only.

- 3cb45c8 updates root ignore rules, API cache policy, database and error logging, manual provider scripts and backend baseline tests.
- f4ae4d4 updates auth context, Feedback, Premium, useMcqAttempt, API client, localConfig and Vite proxy. It prevents stale profile updates and history-based report disclosure, restricts development API routing and checks test checkout identifiers.
- 51024c2 updates manifests and locks, removes unused Nodemailer and adds the persistent client/tests/regression.test.mjs suite with jsdom as a dev dependency. The active Resend path is unchanged.
- 821c880 adds .github/workflows/regression.yml. Static YAML checks passed for target, permissions, absence of deployment and secret references, and offline execution settings. Docker was unavailable locally. Hosted execution awaits an authorized PR.
- Clean temporary export of the staged files without local environment files passed both npm ci installs with scripts disabled, 69/69 backend and 17/17 frontend tests, strict lint and production build. Exact commands and native compiler warning are in DEVELOPMENT.md. Manual AI script syntax and default skip paths passed with network denied. No shared data, live providers or payments used.
- npm audit initially reported 22 backend and 19 client findings. Compatible fixes and removal of the unused dependency left zero runtime findings and two moderate backend dev findings. No force or major upgrade. See RELEASE_BLOCKERS.md for the M0 acceptance review and open gates.
- Review git diff develop-v1...HEAD and repeat the offline commands. No push, PR, M0-07 integration or deployment. Recommend M1-01 only after owner acceptance and local integration with checks. Deployment mapping remains a push gate.

## M0 completed and integrated locally, 22 December 2026

After owner approval, develop-v1 fast-forwarded from 009c70e to d06ead2 on feature/m0-regression-ci. The integrated tree matched the approved feature exactly.

- npm.cmd --prefix backend test passed 69/69 and npm.cmd --prefix client test passed 17/17. No failures or skips. The existing Node native-addon permission warning remains.
- npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed. No regression was detected in the covered flows.
- All public-release blockers in RELEASE_BLOCKERS.md remain open. No push or deployment. M1 has not started.

## Direct signup ? owner change after M0

On fix/direct-signup from 71044c7, the owner superseded registration verification. The auth controller and routes now create the user immediately. Register redirects to Login. Removed the verification page, route and API helpers. Password recovery still requires email proof. Signup does not establish email ownership. Updated DEVELOPMENT.md and both auth regression suites. Backend 69/69, client 17/17, strict lint and build passed. Both local roots returned 200. No shared registration or real mail test. Local commit for owner review, no integration or push. M1 remains paused.

## M1-01 and M1-02 · 23 December 2026 · Integrated locally

Branch feature/m1-identity-profile includes the owner's direct signup commit a131d19 on top of develop-v1 at 71044c7. No registration code, mandatory email verification or signup mail. Reset codes remain required for recovery. The original M0 local-storage and pending identity notes above are historical.

- a676e90 covers User, Express auth and admin boundaries, account, session and Google services, environment examples, dependencies and offline backend tests. One active seven-day refresh family per account, 15-minute access tokens, replay revocation, subject-based Google sign-in and explicit same-email password-confirmed linking. Export and pending deletion are owner scoped. No deletion job.
- 9d9f5cd covers the API client, memory-only auth context, Login, Navbar, profile and onboarding routes, Google sign-in, admin status, privacy controls and React tests. Existing accounts default to student. A fresh sign-in may be necessary.
- Final checks passed. npm.cmd --prefix backend test ran 77 cases and npm.cmd --prefix client test ran 21. No failures or skips. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed. Existing native-addon permission warning and a Vite timing diagnostic were observed.
- Review git diff develop-v1...HEAD and follow DEVELOPMENT.md with isolated fixtures. Google client IDs were absent from local files. Google activation requires the client IDs, trusted origin and verified unique indexes. Live Google, cookie behavior across real browsers, database races, email delivery, admin provisioning and actual deletion handling remain unverified. No shared data tests, index changes, migration, merge, push or deployment.
- Owner approved M1-01 and M1-02. Fast-forwarded develop-v1 to 79c996e. All 77 backend and 21 client checks, strict lint and production build passed after integration.

## M1-03 and M1-04 | 23 December 2026 | Integrated locally

- Local feature/m1-credits-billing from develop-v1 at 79c996e. Backend 2ef13b3 adds accounting models, pricing, session holds, local repair, payment verification, reconciliation, wallet routes, exports and offline tests. Client 9a09609 adds Wallet, useQuote, activity setup, checkout, history and regression coverage.
- Registration still has no mandatory OTP. Unverified email registration receives no starter grant. The verified Google student policy, credit charges, repair worker and offers are opt-in for development. No premium flag conversion or automatic renewal.
- Targeted simulated spend, rollback, MCQ expiry, voice settlement, webhook replay, partial refund, permission and React checks passed. Final npm.cmd --prefix backend test passed 89/89. npm.cmd --prefix client test passed 22/22. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed. Node warned about native addons for the Vite test compiler.
- These checks used network-restricted test runners with synthetic data. MongoDB replica-set races, real Razorpay sandbox events, browser and provider behavior remain open. See DEVELOPMENT.md and RELEASE_BLOCKERS.md.
- No shared database, migrations, index changes, push, PR, deployment or M2 work. Owner subsequently approved local integration. Fast-forwarded develop-v1 from 79c996e to f839d5d. All 111 tests, strict lint and production build passed after integration.

## M2 Resume Studio | 23 December 2026 | Integrated locally

- Local feature/m2-resume-studio from f839d5d. Backend 842db5d covers M2-01 through M2-03 in ResumeAsset, resume.routes, services/resume, the shared AI adapter, credits, hold repair, account export and tests. Existing pdf-parse and Mammoth are reused. The already locked JSZip is now an explicit dependency.
- Client 8f5d6ca adds /resumes, API calls, dashboard and responsive navigation links, version review and manual corrections, retention and deletion, interview selection, quoted AI review and optional qualified JD comparison.
- Targeted synthetic document, scanner failure, owner scope, edit, expiry, retry, concurrency and React tests passed. Final npm.cmd --prefix backend test passed 99 service/API and 2 isolated worker tests. npm.cmd --prefix client test passed 24. All 125 tests passed with no skips. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed.
- Real parsing used synthetic documents. Scanner, AI, database and transaction behavior used test doubles. No shared data, real charging, migration, push, deployment or M3 work. New upload and analysis flags remain off. See DEVELOPMENT.md and RELEASE_BLOCKERS.md for manual validation and open gates.
- Owner approved M2. Fast-forwarded develop-v1 from f839d5d to f6205ac. All 125 baseline tests, strict lint and production build passed after integration.

## M3-01 and M3-02 | 24 December 2026 | Integrated locally

- Local feature/m3-interview-engine from f6205ac. Backend 6b15bb2 extends the M0-06 interview service, controller, routes, Session and ResumeAsset models, context validation, AI adapter, wallet, history, export and synthetic tests.
- Client 2c2a3dd extends InterviewSetup, LiveInterview, interview answer and report components, navigation, Company Prep, history, API and React regressions.
- Five non-coding modes, versioned configuration, owner snapshots, bounded generation recovery, pause/resume and cancellation. Resume and JD interviews remain uncharged. No commercial configuration changed.
- Targeted engine and React checks passed. Final npm.cmd --prefix backend test passed 109 service/API and 2 isolated worker tests. npm.cmd --prefix client test passed 27. All 138 tests passed with no skips. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed.
- Owner approved local integration. Fast-forwarded develop-v1 from f6205ac to eef27a2. Reran the 138-test baseline, strict lint and production build successfully.

## M3-03 and M3-04 | 24 December 2026 | Integrated locally

- Local feature/m3-experience-analytics from eef27a2. Commit 598f997 updates Session, account export, interview service and AI adapter, InterviewAnswer, LiveInterview and tests for separate skips, consent, silence and manual review.
- Commit 1e0354b extends app, session controller, report routes, Session, account, interview, MCQ, report and analytics services and backend tests. Versioned skills, verified quotes, saved retries, scoped history and exports, batched aggregation.
- Commit 7983904 updates InterviewSetup, InterviewAnswer, InterviewReport, Feedback, History, Dashboard, API and React tests. Preflight mic test, retry practice and grouped trends. DEVELOPMENT.md records behavior and review steps. RELEASE_BLOCKERS.md records remaining validation.
- During development, targeted mock cases covered skipped turns, speech timeout, late grants, owner isolation, evidence, replay, pagination and metric separation. Final npm.cmd --prefix backend test passed 115 API/service and 2 worker tests. npm.cmd --prefix client test passed 34. All 151 passed without skips. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed.
- Synthetic data, browser doubles, simulated persistence and mocked providers only. No shared data, live provider, billing change, push, PR or deployment. Owner approved local integration. Fast-forwarded develop-v1 from eef27a2 to 7c6f823. All 151 existing tests, strict lint and production build passed again on develop-v1.

## M4-01 through M4-03 | 24 December 2026 | Ready for owner review

- Local feature/m4-company-practice from 7c6f823. API commit 0075f12 updates app, company controller and routes, Company, User, Session and accounting models, companyCatalogue, interviewConfig, AI adapters, practiceBank, MCQ and revision routes, reports, analytics, account export and interview/MCQ tests.
- M4-01 adds sourced guides for ten PRD companies and four older entries, role simulations, goals, checklists and audited guide publishing. Guidance identifies unverified or historical processes. Catalogue reads no longer seed the database.
- M4-02 adds 108 curated questions across 18 topics, daily practice, generated topic tests, optional timing and server grading. Existing development-only credit flags apply to generation. M4-03 adds completed-question bookmarks, mistake review, independent reattempts, reports and comparable topic analytics.
- Client commit 3223de8 updates App, Navbar, CompanyPrep, InterviewSetup, PracticeZone, PracticeSelect, PracticeActions, Session, useMcqAttempt, Feedback, History, Dashboard, API and regression tests.
- Targeted backend and React runs covered permissions, publication, source handling, goals, template selection, topic validation, active key protection, timed and untimed grading, holds, revision and dashboard separation. Final npm.cmd --prefix backend test passed 125 service/API tests and 2 worker tests. npm.cmd --prefix client test passed 38. All 165 passed with zero skips. npm.cmd --prefix client run lint -- --max-warnings 0 and npm.cmd --prefix client run build passed.
- Synthetic fixtures, simulated MongoDB operations and mocked providers only. Public employer references reviewed separately. No shared data, real charges, migration, push, PR or deployment. Review git diff develop-v1...HEAD and follow DEVELOPMENT.md. RELEASE_BLOCKERS.md records open validation. Next action is owner review before local integration. M5 has not started.

## PC-01 through PC-04 · 24 December 2026 · Owner review pending

- The owner paused M5–M7 for integrated completion. M4 f1917b9 is preserved. Local template cleanup f9e6b47 removed duplicate definitions and replaced sensitive examples with blank values. No existing provider setting needed copying. Ignored runtime files and the existing stash remain private.
- feature/product-completion contains 3c7051a for the local launcher, scanner, billing and resume library, 5512929 for voice, evidence and recovery, and e9e1931 for navigation, analytics and practice links. The documentation commit updates the PRD, architecture, roadmap, setup and [acceptance checklist](PRODUCT_COMPLETION.md).
- npm test in backend passed 128 service/API tests and 2 worker tests. npm test in client passed 40. All 170 passed with zero skips. Client npm run lint -- --max-warnings 0 and npm run build passed. The network-denied suite uses synthetic fixtures. Manual integration used the local replica set, Chrome, Windows AMSI and approved OpenRouter and Razorpay test orders. No live billing or shared test data.
- The original provider replies sometimes missed a skill label or an exact phrase. Validation rejected the response and preserved the confirmed turn. Updated templates, phrase insertion and retry were verified. A host interruption expired a separate synthetic attempt and its hold was released. A fresh voice flow passed with browser speech doubles.
- Open items include device audio, personal Google login, real email delivery, sandbox payment capture and webhooks. See the checklist for remaining evidence. Owner review is next. No merge, push, deployment or downstream milestone.

## Owner change ? Atlas development startup

The owner requested normal npm run dev against backend/.env. The development launcher no longer starts or provisions a local database. Windows uses system certificate verification. Development disables automatic collection and index creation and scheduled repairs. Runtime settings and provider credentials were preserved. Demo eligibility and Windows scanning require explicit opt-in on Atlas. Prior local test results remain historical.

Backend network-denied tests passed 129 service checks and two worker checks. Both development commands started and MongoDB connected. No automated account, billing or resume workflows were run against shared data. M5?M7 remain paused.

## PC-01 through PC-04 · Atlas owner review, 24 December 2026

This supersedes the previous startup entry. On feature/product-completion, aaa425d pins the dev launcher and driver to mockmate_dev, provisions only that development database, enables scanning and demo credits, and sets strict local ports. 84259fc adds checkout timeout and transaction recovery in Premium. fc6c2c6 updates the interview provider contract and resolves citations from saved answer excerpts. See docs/DEVELOPMENT.md and docs/PRODUCT_COMPLETION.md for startup and browser evidence.

Running npm test in backend passed 130 application checks and 2 worker checks. In client, npm test passed 40, npm run lint -- --max-warnings 0 and npm run build passed. Offline tests had no database access. Separate Chrome checks used synthetic Atlas development records, bounded OpenRouter requests and Razorpay test orders. The first checkout returned 502. A subsequent test order opened checkout. No payment was made. Repeated AI evidence validation failures were recovered without resetting progress or bypassing validation.

Owner checks remain for Google identity, password recovery email, microphone and speaker behavior, privileged UI, legacy role flows, sandbox capture and webhooks. No role changes or live payments. Review is local. No merge, push or deployment. M5 through M7 remain paused.

## PC-03 and PC-04 · Conversation and company review, 25 December 2026

Local branch feature/product-completion. Backend 532cb1a adds source metadata, role retrieval, development-only insert-on-missing guides, generated practice context and offline tests. Client 912e4c0 adds speech adapters and explicit turn review, company selection and editing, source labels and retry handling. See PRODUCT_COMPLETION.md for the before/after Chrome checks, employer references, limitations and device steps.

The initial parallel run had a PDF/DOCX worker failure and outdated UI expectations. Updated the fixtures for the new catalogue call and voice default. Reran sequentially without weakening the worker guard. Backend npm test passed 131 application checks plus two isolated worker checks. Client npm test passed 40. Client npm run lint -- --max-warnings 0 and npm run build passed.

Synthetic browser activity was confined to mockmate_dev with bounded OpenRouter calls. Native browser synthesis events passed. Network-restricted recognition failed and the editable fallback remained available. Injected transcript events were used for the answer lifecycle. No physical audio or real speech accuracy claims. Owner acceptance remains pending. No push, merge, deployment, paid voice integration or payment. M5 through M7 remain paused.

## Owner acceptance · 25 December 2026

Ishaan confirmed the corrected M0–M4 product through f7b6198 after manual testing and approved local integration including M4. M5 may proceed after integration checks. M6 remains gated.

## M5-01 through M5-03 · 25 December 2026

Recorded acceptance in 8f36201 and fast-forwarded develop-v1 locally from the approved product-completion branch, including M4. Baseline checks passed 131 service + 2 worker + 40 client tests, strict client lint and production build. Created feature/m5-coding-lab from 8f36201.

- e4e986d adds backend Lab models/routes, versioned problems, remote Judge0, coding and fullMock services, development provisioning, reuse of session, AI and credit services, recovery and 13 offline cases in tests/lab.test.js.
- 7a29fce adds client CodeMirror dependencies, CodingLab and FullMock pages, dashboard, navbar, routes, API and session/report links. Language modules load on demand.
- Targeted backend node --permission --allow-fs-read=. --test --test-isolation=none tests/lab.test.js passed 13. Final backend npm test passed 144 service and 2 worker checks. Client npm test passed 40. Total 186. Client npm run lint -- --max-warnings 0 and npm run build passed. Automated suites used network-denied fixtures.
- [M5 evidence and next checks](M5.md) record Chrome desktop and mobile checks with synthetic development data, actual OpenRouter responses, credit hold, release, settlement and recovery. Judge0 metadata succeeded but submissions returned HTTP 502. All five stages passed together only with simulated grading. Actual code execution and the live combined path are outstanding. Obtain authorized no-cost CE access before further live verification.

Local commits only. No M5 merge, push, production changes, payment or deployment. Await verified judge results and owner acceptance before M6.

## M5 scope decision · 25 December 2026

The owner deferred Coding Lab, accepted the noncoding baseline for integration and authorized M6. Student routes and execution requests are closed. Four configurable stages, preserved code, prior reports, holds and partial completion remain. See M5.md for historical evidence.

Pre-integration checks passed 145 service, 2 worker and 40 client tests, strict client lint and production build. Chrome confirmed the dashboard and direct coding route, four available stages and a saved noncoding report after refresh.

## M6 Preparation Coach · 25 December 2026

Local branch `feature/m6-preparation-coach`, integrated locally into `develop-v1` at `cff2304`. Manual owner testing is deferred.

- Focused Coach tests passed: 10/10.
- Final backend suite passed: 155 application checks plus 2 isolated resume-worker checks.
- Final client suite passed: 42/42; strict lint and production build passed.
- Synthetic browser review passed plan creation, task completion, rescheduling, coach chat, proposal regeneration/acceptance and reload persistence.
- Live provider quality and production provider/privacy review remain open. No credit debit occurs for planning or chat.
- No live payment, deployment, push or merge was performed.

## M9-03 Personal Mentor removed · 29 December 2026

Owner removed the GPT-style Personal Mentor. Local removal commit on `feature/m9-personal-mentor` reverses the code and tests of `5c936dc` and `090f61a`. All 13 affected backend and client paths listed below match M8 `171ccb5` in the index. The original study plan and its plan-specific Q&A remain. Five unrelated working edits remain unstaged. No stored data was deleted.

Client `npm.cmd test` passed 45/45, `npm.cmd run lint -- --max-warnings 0` and `npm.cmd run build` passed. Backend `node --permission --allow-fs-read=. --test --test-isolation=none tests/coach.test.js` passed 10/10 and the same runner with `--test-name-pattern=resume tests/baseline.test.js` passed 16/16. Used focused suites due to the known combined-run throttle. Local Coach module and proxied readiness returned HTTP 200. No live AI calls, push or merge. Next step is owner review of the restored Coach. Previous M9 follow-ups are cancelled.

## M9-02 Conversational Mentor · 29 December 2026

Owner requested one chat input with automatic portal context. Local review commit after `5c936dc` on `feature/m9-personal-mentor`. Removed the separate mentor input panel. The selected resume, profile and assessment evidence continue to inform replies. No selection is required for lessons. Existing plan and legacy chat data remain compatible.

- Updated client/src/components/Mentor.jsx, client/src/pages/Coach.jsx and client/tests/regression.test.mjs. Optional TXT/Markdown is read locally. PDF/DOCX uses authenticated scan and extraction through the chat route. Extracted text is editable before sending. Messages support 12,000 characters and recent questions share a 12,000-character follow-up budget.
- Updated backend/routes/{coach,resume}.routes.js, backend/middleware/documentUpload.js, backend/services/{coach,coachAI,coachPlan}.js and backend/tests/{coach.test,resume.cases}.js. Shared scan and parser limits. No resume record is created by chat.
- Client `npm.cmd test` passed 46/46, `npm.cmd run lint -- --max-warnings 0` and `npm.cmd run build` passed. Synthetic Chrome checked six widths from 320 to 1536 px. Backend `node --permission --allow-fs-read=. --test --test-isolation=none tests/coach.test.js` passed 12/12 and the same runner with `--test-name-pattern="resume|mentor document" tests/baseline.test.js` passed 17/17. Targeted runs avoid the known combined-suite throttle. Live AI and real upload scanning were not exercised.
- Pending owner review of the single-input lesson and attachment flow. Five inherited edits excluded. No push or merge. Proposed next task is longer-term learning continuity.

## M9-01 Personal Mentor · 29 December 2026

Owner authorized a personal tutor and career mentor on a new branch. Local review commit on `feature/m9-personal-mentor` from M8 `171ccb5`. Five inherited working tree edits remain outside the commit.

- Updated backend/models/PrepPlan.js, backend/services/{account,coach,coachAI,coachPlan}.js and backend/tests/coach.test.js. Reused the protected chat API, existing quotas and revision checks. Chat works before planning. Optional job description, syllabus and preferences persist with a successful turn and are included in account export. A single conversation retains 12 exchanges and sends excerpts of the last four. Clear removes conversation and mentor inputs after confirmation.
- Updated client/src/pages/Coach.jsx and client/tests/regression.test.mjs, added client/src/components/Mentor.jsx. Mentor opens first. Study plan retains the earlier workflow.
- Client `npm.cmd test` passed 46/46, `npm.cmd run lint -- --max-warnings 0` and `npm.cmd run build` passed. Synthetic Chrome layout checked at 320, 390, 768, 1024, 1280 and 1536 px.
- Backend `npm.cmd test` hit HTTP 429 in the shared API limiter during baseline cases and stalled. Stopped that run. With network denied and unchanged throttling, separate Node test processes passed 33 + 98 complementary baseline cases (name and skip filters), 29 coach/lab/M7 cases and 2 resume worker cases. Coach alone passed 11/11. Combined runner isolation remains open.
- No shared DB, live AI, billing, deployment, push or merge. Pending owner review of JD alignment and teaching quality with approved synthetic material. Next proposed task is longer-term learning continuity beyond the bounded conversation.

## M8 Volcanic Ember follow-up · 29 December 2026

Local review commit on `feature/m8-brand-ui` following `4c1e0ff`. Updated client/src main.jsx, theme.js, index.css, App.jsx, components/{Loader,Navbar,ThemeToggle}.jsx, context/AuthContext.jsx and pages/{Dashboard,Login,Register}.jsx. Added coverage in client/tests/regression.test.mjs. Auth screens now offer theme selection, system fallback survives until explicit selection, and blocked storage no longer prevents initial render. Updated navigation, loading, notifications and contrast across both palettes.

- Client `npm test` passed 45/45, `npm run lint -- --max-warnings 0` and `npm run build` passed.
- Headless Edge with API requests mocked checked login and registration at 320, 390, 768 and 1440px in both themes. Theme storage matched and no horizontal overflow occurred.
- Backend `npm install --no-audit --no-fund --no-save` was up to date. Existing development configuration used with provisioning, automatic index/collection creation and scheduled repair disabled. UI, direct readiness and proxied readiness returned HTTP 200. No authenticated live workflow tested.
- Five pre-existing working tree changes excluded. Pending owner UI review and deployment branch confirmation before publication. No push or merge. Next step is owner acceptance.

## M8 dashboard and navigation · 29 December 2026

Local review commit on `feature/m8-brand-ui` after `c522e6a`. Owner requested professional styling without game elements and authorized preserving five pre-existing edits.

- Updated `client/src/pages/Dashboard.jsx`, `client/src/components/Navbar.jsx` and `client/src/index.css`. Grouped secondary destinations under Tools, prioritized session actions and scores, added a single-result ring and restored shared card padding. No API changes.
- Updated `client/tests/regression.test.mjs`. In client, `npm.cmd test` passed 45/45, `npm.cmd run lint -- --max-warnings 0` and `npm.cmd run build` passed. Synthetic Chrome dashboard checks at 320, 390, 768, 1024, 1280 and 1536 px showed no page overflow. No live API or shared data used.
- Next step is owner review of navigation, comparison groups, recent sessions and Practice Zone spacing. No push or merge pending deployment branch confirmation and feature acceptance.

## M8 Volcanic Ember UI · 25 December 2026

Local branch `feature/m8-brand-ui`. Added the approved MockMate Volcanic Ember brand system, reusable mark and wordmark, dark/light theme persistence, responsive navigation, global motion/focus states and reduced-motion support.

- Frontend regression suite passed: 43/43.
- Strict frontend lint passed.
- Production build passed.
- Synthetic browser smoke passed for login, navigation, theme persistence and Coach at narrow, tablet and desktop widths.
- Direct interview/company/resume regression file passed.
- No live payment, deployment, push or merge was performed.

## M7 Release Readiness · 25 December 2026

Local branch `feature/m7-release-readiness`. Added request correlation, liveness/readiness, general API throttling, security headers, production configuration guards, graceful shutdown and admin process metrics.

- Focused M7 tests passed: 4/4.
- Live replica-set, external provider, staging and hosting validation remains blocked or owner-gated.
- Live Razorpay credentials fail closed in production startup.
- No live payment, deployment, push or merge was performed.

## M4-02 / M4-03 · R05 Practice library · 30 December 2026

Owner approved continuing the existing work on `feature/practice-library` at b8d0bb6. Local review commit pending owner acceptance. No push or merge pending deployment branch confirmation and approval.

- Backend changes in routes/practice.routes.js and services/{practiceBank.js,practiceLibrary.json,mcq.service.js} cover 540 distinct prompts, 18 topics, three levels, owner progress from latest answered free questions and validated selections. Existing topic prompts and random tests remain supported.
- Client changes in components/PracticeLibrary.jsx and pages/{PracticeZone,Feedback}.jsx add question and chapter search, selected sets, new questions, focused revision and return to the same difficulty.
- Regression coverage in client/tests/regression.test.mjs and backend/tests/mcq.cases.js. Separate synthetic IPs in MCQ and interview.cases.js fixtures resolved cross-suite HTTP 429 failures without changing production throttling.
- Backend `npm.cmd test` passed 160 + 2. Client `npm.cmd test` passed 47, `npm.cmd run lint` and `npm.cmd run build` passed. No live DB or provider calls. Browser layout and editorial quality still need review.
- Next task is owner review of mobile and desktop search, set selection, submission, explanations and mistake recovery.

## PC-01 / R09 · Welcome credits · 30 December 2026

Owner extended eligibility to all new student accounts. Branch `feature/m1-welcome-credits` follows the local Practice Zone review build 27bf911. Local commit for review only. No integration, push or deployment.

- auth.controller.js and User.js mark new password and Google registrations. scripts/development.js and services/credits.js grant 100 credits on first successful login via the existing transactional ledger. Previously designated demo accounts remain eligible. No retroactive migration or refill. Dashboard.jsx shows balance and links to the wallet or credit packs. Curated practice stays free.
- Updated PRD, SYSTEM_ARCHITECTURE, DEVELOPMENT and PRODUCT_COMPLETION. Regression tests in credits.cases.js, identity.cases.js and regression.test.mjs cover signup, concurrent returns, exhaustion, simulated pack credit and wallet links.
- Backend `npm.cmd test` passed 162 + 2. Client `npm.cmd test` passed 49, `npm.cmd run lint` and `npm.cmd run build` passed. No shared database, real provider or checkout validation.
- Next task is owner review of first login, credit history, repeat login and zero-balance navigation. Production billing and signup abuse safeguards remain gated.

## M1-01 / R01 · Login and registration pages · 30 December 2026

Local review branch `feature/m1-auth-landing` follows 8291011. Login.jsx and Register.jsx now share AuthExplore.jsx and index.css for a pausable row of example employers and six expandable FAQs. No verified company adoption or user count was available. The page describes career goals and avoids customer claims. Authentication behavior is unchanged.

Client regression.test.mjs covers both pages. Client `npm.cmd test` passed 49/49, `npm.cmd run lint` and `npm.cmd run build` passed. Headless Chrome verified both localhost pages at 1366px and 375px with no horizontal overflow, FAQ toggles, pause/resume controls and reduced motion. Backend checks skipped for this UI-only change.

Next step is owner review of /login and /register. Local commit only. Push and merge remain gated.

### M1-01 follow-up · Company logos and practice preview

On `feature/m1-auth-landing` after 5cc19a7, AuthExplore.jsx and index.css now display ten locally stored SVG marks in client/public/companies from [Simple Icons 11.15.0](https://github.com/simple-icons/simple-icons/tree/11.15.0/icons) with color fills. Brand names illustrate career goals. Three original, unscored demo questions give immediate feedback without login, credits, provider calls or access to assessment keys.

Client regression.test.mjs covers the demo. Client `npm.cmd test` passed 50/50, `npm.cmd run lint` and `npm.cmd run build` passed. Chrome confirmed both routes at 375px and 1366px, loaded marks, feedback, motion controls and no horizontal overflow. Login needed a separate recheck after a slow initial load. No backend changes. Local review only, push and merge pending. Next step is owner review of the carousel and sample questions.

### M1-01 follow-up · Mobile sign-in layout

On `feature/m1-auth-landing` after 3e967c0, Login.jsx and index.css replace the fixed-height scrolling tips with one content-sized grid row and a fade. Register.jsx and Login.jsx use tighter mobile spacing and 16px mobile inputs. Added coverage in regression.test.mjs.

Client `npm.cmd test` passed 51/51, `npm.cmd run lint` and `npm.cmd run build` passed. Chrome emulation at 320, 360, 390, 430 and 1366px confirmed no horizontal overflow on either page and one complete tip at each of five sampled animation positions. Physical phone review pending. UI-only change, backend unchanged. Local commit for owner review, no push or merge.

### M1-01 / M8 · Cross-page UI review and account footer

Local branch `feature/m1-auth-landing` after 4928a16. AuthExplore.jsx adds a shared branded footer with the current year, practice and FAQ anchors, password reset and return to form. Login.jsx, Register.jsx and ForgotPassword.jsx improve labels, autofill and recovery branding. History.jsx, RoleSelect.jsx, PracticeSelect.jsx and index.css improve narrow-screen controls. Premium.jsx removes internal configuration instructions from the empty state. Tests in client/tests/regression.test.mjs.

Chrome checked the 19 student-facing route views in App.jsx at 320, 390, 768, 1024 and 1440px with both themes using intercepted synthetic API responses. The root and unknown path went to login. The retired coding path went to dashboard with a simulated account. No page-level horizontal overflow or uncaught exceptions on the final run. Checked both footer destinations and copyright, reviewed screenshots including empty dashboard, practice, saved MCQ, feedback, paused interview and wallet states.

Client `npm.cmd test` passed 52/52, `npm.cmd run lint` and `npm.cmd run build` passed. UI-only work. No backend changes, real accounts, live payments or AI tests. This covers representative page states, not all interactions, browsers or physical phones. Next is owner review of the public footer and mobile controls. Local commit only, no push or merge.

### M1-01 / M8 · Account panel theme correction

On `feature/m1-auth-landing` after 85bf03e, Login.jsx, Register.jsx and index.css now use theme colors for the left panel, wordmark, text, decoration and checks. Added regression coverage in client/tests/regression.test.mjs. Client `npm.cmd test` passed 52/52, `npm.cmd run lint` and `npm.cmd run build` passed. Chrome at 1366×900 verified the actual toggle and computed colors in both modes on both pages. No backend change. Local commit for owner review only. Next check is the light and dark appearance on the owner's display.

### M1-01 / M8 · Interactive account pages

On `feature/m1-auth-landing` after f155b23, Login.jsx and Register.jsx share AuthLayout.jsx and styles in index.css. Students can switch between three sample interview questions and reveal tips without an API call. On mobile, the form appears first. Registration shows password matching feedback. Authentication requests are unchanged.

Added coverage in client/tests/regression.test.mjs. Client `npm.cmd test` passed 53/53, `npm.cmd run lint` and `npm.cmd run build` passed. Chrome verified both pages at 320, 390, 768, 1024 and 1366px. Changing to HR and revealing a tip preserved form position without horizontal overflow. Checked theme toggles at 390 and 1366px. Local API readiness returned 200. No real signup or provider login. Local commit pending owner review of the preview and forms. No push or merge.

### M7 · Main release preparation

Local review branch `chore/m7-release-prep` based on 76178f5. Added [MAIN_HANDOFF.md](MAIN_HANDOFF.md) and extended .github/workflows/regression.yml to cover main PRs alongside develop-v1. Both merge rehearsals reproduced the application tree. A clean archive passed 164 backend and 53 client tests, strict lint and production build. Checked workflow YAML, asset references and disconnected production import. No feature approval, integration, push, PR, production changes or deployment performed.

Production remains on hold. Next review the production credit and AI budget mismatch, index creation and migration plan, host settings, staging evidence and rollback baseline with the owner.

### M7-04 / R09 · Production portfolio credits · 31 December 2026

Branch `feature/m7-production-credits` follows d38ce60. The owner extended the 100-credit grant to new production student accounts. Updated backend/server.js, services/{credits,pricing,payment.service}.js, client Dashboard.jsx and Premium.jsx. The server uses the existing activity units and one-time ledger transaction, ignores development overrides and keeps payment checkout disabled. Startup no longer asks Mongoose to provision collections or indexes. Updated PRD, SYSTEM_ARCHITECTURE and [MAIN_HANDOFF](MAIN_HANDOFF.md).

- Regression coverage in backend/tests/credits.cases.js and client/tests/regression.test.mjs. `npm.cmd --prefix backend test` passed 164 + 2, `npm.cmd --prefix client test` passed 54, `npm.cmd --prefix client run lint -- --max-warnings 0` and `npm.cmd --prefix client run build` passed.
- Metadata-only Atlas inspection confirmed replica set and relevant account indexes. A disposable local MongoDB replica set verified first wallet creation, repeat login, competing spends, settlement, legacy accounts and simulated Google identity. No writes to the hosted database. No real checkout, Google OAuth or restore test.
- Existing public login, JS and Render root returned HTTP 200 on recheck. Local development IDs matched. Deployed JS lacked the matching Google ID. Hosting settings, previous deploy IDs and backup restore evidence remain unverified.
- Local commit for owner review. No remote publication, merge or deployment. Next confirm production branch mapping and preview isolation, complete host configuration and recovery checks, then review the release candidate before integration.

### M7 · Portfolio integration and release authorization · 31 December 2026

The owner confirmed Vercel and Render track main, confirmed production settings and backup verification, and explicitly authorized the main update and deployment for this release only. Backup verification is owner-reported. The standing owner-only rule remains for later releases.

Published feature/m7-production-credits at 9495779 and fast-forwarded local develop-v1 from 9ad97c0 to that exact application tree. Integration rerun passed 166 backend tests and 54 client tests with `npm.cmd --prefix backend test` and `npm.cmd --prefix client test`. Strict client lint and production build also passed. Previous remote main was 919b3fd4e6c44ad2333b6c88636a799ed479225f. After publication, verify the existing Vercel login URL, Render health and readiness, Google configuration and authenticated smoke flow separately. See [release handoff](MAIN_HANDOFF.md).
