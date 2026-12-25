# MockMate Pro — Release 1.0 Roadmap

## Current priority · M8 brand and UI transformation

M0–M4 and the four noncoding Full Mock stages are integrated locally. M5 Coding Lab remains deferred. M6 is owner-approved and integrated locally. M7 release-readiness implementation is on `feature/m7-release-readiness`; external production gates remain open. M8 is the current UI transformation milestone.

1. PC-01 establishes Atlas startup pinned to mockmate_dev for manual development, sign-in, demo eligibility, credit history, quotes and test payments.
2. PC-02 connects scanned documents, private versions, corrections, provider feedback and job comparison to interview setup.
3. PC-03 delivers spoken questions and explicit answer confirmation, accessible fallback, evidence-based follow-ups, recovery and validated reports.
4. PC-04 connects dashboard, navigation, company goals, targeted practice, answer review and compatible analytics.
5. Verify [acceptance scenarios](PRODUCT_COMPLETION.md), offline regressions, lint, production build and approved provider checks. Record remaining device and provider gaps for owner review. No automatic integration, deployment or downstream work.

Source: milestone order in PRD section 9 and architecture section 11. This is a proposed engineering task breakdown (not extra product requirements). Task IDs below are local planning IDs; create GitHub issues only if the owner requests them. Do not implement downstream work before its dependencies pass. For each task: contract/schema → implementation and unit tests → frontend integration → relevant end-to-end checks → owner review → merge to develop-v1.

## Original baseline — M0: Stabilize the existing MVP
Before modifying app behavior, finish an evidence-based comparison with the current repository. Existing functionality noted in the original review is not proof of runtime correctness. Reuse code wherever possible.
| Task | Deliverable and acceptance gate |
| --- | --- |
| M0-01 | Read-only inventory: current repo paths, dependencies, routes, models, user flows, auth, MCQ, interview, company, payments, configuration, tests and known gaps against the PRD. Cite paths/line numbers and rank verified issues; distinguish assumptions. Review status of existing stash without applying or dropping it. Produce a small prioritized backlog. |
| M0-02 | Reproducible local setup: document verified commands, config names and safe mock/test approach. Confirm localhost API, inspect startup side effects, protect secrets, and identify deployment branch confirmation. Establish safe frontend build and backend test baseline. |
| M0-03 | Fix verified auth/authorization/OTP abuse risks with regression coverage. Preserve existing accounts; do not implement all M1 auth features here. |
| M0-04 | Fix verified payment ownership, amount verification, replay and other critical defects. Test mocked/test-mode payments, never live purchases. |
| M0-05 | Fix MCQ answer-key exposure, timer, scoring/finalization and duplicate submissions where verified. Tests cover invalid/stale submissions and no early answer leakage. |
| M0-06 | Fix server turn authority, session ownership, duplicate turns and report persistence issues in existing interviews where verified. |
| M0-07 | Review secrets/dependencies, establish regression and CI baseline, review current flows and fix other verified critical/high defects. CI must not trigger production deployment or shared writes. |
| M0 exit | Reproducible app setup, relevant tests/build checks, verified risks addressed or explicitly blocked, owner review. Do not imply untested features are complete. |

## M1: Identity and credits (R01, R09 foundation)
Depends on M0.
- M1-01: Direct password signup and login without registration OTP, password reset codes, Google sign-in and verified linking, refresh/logout, student/admin role boundaries, profile and onboarding.
- M1-02: Data export/deletion workflow and owner-safe profile endpoints; preserve accounts.
- M1-03: Wallet, immutable ledger, starter award, idempotent reservations, settlement/release and concurrency tests; transactions with replica-set support.
- M1-04: Billing catalogue, sandbox orders, verification/webhook replay protection, entitlement lifecycle/history; legacy premium migration policy remains owner approval-gated.
- Exit: secure auth and role/owner tests, atomic grants and ledger behavior, sandbox billing and migration checks in isolated test context. No live checkout.

## M2: Resume Studio (R02)
Depends on identity/credit foundations.
- M2-01: Private PDF/DOCX upload, default 10 MB, type/scan validation, authorized storage and bounded extraction worker.
- M2-02: Review/edit extracted fields, version management and deletion; unreadable/scanned PDF manual fallback.
- M2-03: Resume analysis and JD compatibility with qualified feedback, UI and snapshot integration.
- Exit: valid/invalid/oversized/scan errors, ownership, deletion, retention, analysis costs and retry tests.

## M3: Interview Studio and feedback (R03, R06)
Depends on M1 and M2.
- M3-01: Shared session engine with server state, configuration, limits, credit billing, persisted turns, versioned contracts and recovery.
- M3-02: HR, technical, resume-based, JD-based and company-style configurations; company template data may be minimal until M4, code/full mock completed in M5.
- M3-03: Voice/text interaction, mic consent/denial fallback, repeat/retry/pause/resume/finish UX.
- M3-04: Validated persisted reports, evidence/rubrics/partial reports, history, export, dashboard, same-mode comparison, weak-answer retry.
- Exit: state transitions, ownership, refresh/recovery, evidence integrity, idempotency, failure/refund, responsive/text fallback verified.

## M4: Company Prep and Practice Zone (R04, R05)
Depends on M1/M3 session/report foundations.
- M4-01: Sourced company guides, roles, topics, goal checklist, mock templates; initial catalogue as specified in PRD.
- M4-02: Curated/generated questions across approved categories; validated content and server-side attempts/timing/scoring.
- M4-03: Revision/bookmarks, explanations, retries, topic results and company-to-practice/interview entry points.
- Exit: content source review, question/answer secrecy, exactly-once grading, practice and revision integration. Core pilot may occur after M4 and basic admin/monitoring only when isolation/pilot protections and owner approval are in place.

## M5: Full Mock integrated, Coding Lab deferred (R08)

The original judge deliverables and exit conditions below remain open. They no longer block M6.
Depends on M3 shared engine and M4 content foundations.
- M5-01: Problem catalogue and browser editor for Java, Python, C++, JavaScript.
- M5-02: Isolated judge adapter, bounded resource usage, hidden tests, quotas, failure handling and run results. Provider selection is approval-gated. Never execute student code inside API.
- M5-03: Coding session/AI rubric plus combined full mock stages; evidence-based coding report.
- Exit: judge isolation, quotas, result accuracy, failure/timeout behavior and combined stages verified.

## M6: AI Preparation Coach (R07)
Uses eligible noncoding assessment and report evidence from M3–M5. A student can also start without prior results or a resume.
- M6-01: Mastery evidence aggregation and goal-based plan generation with/without resume.
- M6-02: Versioned tasks, provenance, progress, rescheduling, accept/reject, coach chat and targeted remediation/reassessment.
- Exit: recommendation evidence, preserved completions, user controls, bounded cost and next-step loop.

## M7: Admin and release (R10, R09 completion + quality gates)
Depends on preceding modules.
- M7-01: Admin permissions, catalogue publishing, users, audit and privileged adjustments.
- M7-02: Usage/cost/latency/queue monitoring, billing reconciliation, payment/refund support and alerts.
- M7-03: Full R01–R10 E2E regression, accessibility, security/privacy, backup/restore, migrations and performance (proposed 30 concurrent active students; p95 non-AI below 500 ms).
- M7-04: Owner decisions on pricing/credits, plan migration/refunds, retention, provider budget, judge/hosting and content review. Separate staging/production test environments, deployment/rollback verification, pilot feedback as prescribed.
- Exit: all source PRD release criteria; owner approves final update and alone merges into main. No real purchase before policy, payment and release gates pass.

## Definition of done for each task
- Acceptance checks, negative cases and preservation of working flows verified.
- Relevant automated tests/lint/build pass or explicit blocker prevents completion; test only isolated mocks/fixtures unless owner authorizes bounded manual validation.
- No secrets, accidental service calls, unrelated changes or production edits.
- Commit and review report prepared; feature branch published only after deployment gate. Owner acceptance recorded before integration merge.
- PROGRESS.md reflects actual task state (planned/in progress/review/merged/blocked), not estimates as implementation evidence.
