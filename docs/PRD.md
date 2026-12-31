# MockMate Pro — Product Requirements Document

## Owner amendment · M0–M4 product completion

**Production portfolio update, 31 December 2026.** The owner extended the one-time 100-credit welcome award to newly registered students in production, including password and Google sign-in. Prior accounts receive no retroactive grant. A zero balance leaves free practice available. Public purchases and changes to commercial pricing remain separately gated.

This amendment takes priority over earlier milestone sequencing and local demo assumptions. The owner accepted M0–M4, approved noncoding Full Mock, deferred Coding Lab and authorized M6 on 25 December 2026. M7 requires explicit approval. Production eligibility, pricing, live billing and rollout remain separate owner decisions.

- **PC-01 · Account and wallet.** Each newly registered student receives 100 test credits once on first successful password or Google sign-in. Previously designated demo accounts retain eligibility. After spending the balance, paid activities require a top-up or an applicable entitlement. Use only mockmate_dev on the configured Atlas cluster for development. Show available and reserved balances, quotes, history, test packs, insufficient funds and recoverable payment states. Reserve and settle once. Release failed or cancelled work. Verify captured sandbox payments before granting a benefit. Keep basic curated questions free.
- **PC-02 · Resume Studio.** Accept scanned PDF and DOCX files. Protect originals and expose upload progress and actionable failures. Support multiple versions, extraction, correction, selection, actual AI feedback and optional job comparison. Use saved projects, skills, experience and education when selected. Keep evidence scoped to its owner and version.
- **PC-03 · Interview Studio.** Default to voice. Offer microphone and speaker tests, spoken introduction, matching question text, play, pause, resume, stop, replay and mute. Start listening on explicit activation only. Stop on silence without submitting. Support live drafts, append, clear and correction. Only Send answer confirms an answer. Provide manual review, typing, silence recovery, microphone controls, interruption, pause, resume and reconnection. Adapt to the last confirmed answer and selected evidence. Omit unsupported scores and claims. Never infer attributes from appearance, voice or accent.
- **PC-04 · Connected preparation.** Students can move between profile goals, resume-based rounds, company guides, practice, reports, history and compatible trends. Link evidence to specific answers and practical next steps. Use responsive layouts with keyboard access and clear in-progress, empty and error states. Ground simulations in published role context filtered by round, topic and difficulty. Distinguish public references, historical drives, original exercises, generated simulations and general curated practice. Do not imply previous-year authenticity.

Acceptance requires the [workflow checks](PRODUCT_COMPLETION.md), including observed browser and integration results. A mocked pass alone cannot establish client readiness.

> Source: MockMate_Release_1.0_PRD.docx, dated 22 December 2026; original planning baseline reviewed at main commit 919b3fd. This is the Markdown reference conversion, not a claim that the target features exist. Current Git and local environment decisions are recorded in AGENTS.md and docs/PROGRESS.md; public-release acceptance gates remain in force.

Release 1.0 — Planning baseline for owner approval
Prepared 22 December 2026. Existing repository: Ishaan2006-ishu/Mini_Project, main (reviewed
commit 919b3fd).

## 1. Product direction and release objective
Build a student-first, AI-powered placement preparation platform. A student should be able to
start with a target role, company or upcoming drive; assess their ability; practise relevant skills;
complete personalized interviews; review clear feedback; and repeat weak topics until their
preparation improves.

Initial users and success
- Primary audience: Indian engineering students preparing for internships and campus
  placements, and fresh graduates pursuing entry-level software roles.
- Core outcome: the student receives an actionable next step after every interview or
  assessment, rather than only an isolated score.
- Pilot goal (proposed): 20–30 consenting students; at least 15 complete onboarding and one
  practice activity, and at least 10 return within seven days. These targets are hypotheses, not
    observed results.
- Guardrail: practice is coaching, not actual recruitment, a hiring guarantee or a definitive
  measure of employability.

Scope and release control
Release 1.0 includes the ten modules agreed in our planning conversation, delivered in
milestones. Keep the current MERN codebase. A core pilot may begin after the interview,
resume, feedback, credit and basic practice flows work; public release requires every mandatory
module and release gate.
Existing baseline: repository main (919b3fd). Source review found OTP/JWT, MCQ practice,
voice interviews, history, company catalogue and Razorpay checkout; the application and
external services were not runtime-tested.
Market inspiration: Phiny, Mavenbase, Yoodli, PrepInsta, Unstop, InterviewBuddy. Public
product features informed scope; they are not hands-on competitor test results.

## 2. Scope map, personas and user journeys

| ID / module | Release 1.0 requirement |
| --- | --- |
| R01 Identity & onboarding | Secure login, account profile, optional resume, goals. |
| R02 Resume Studio | Upload, extract, analyze, compare to JD, manage versions. |
| R03 Interview Studio | Seven modes using a shared interview engine. |
| R04 Company Prep | Source-dated company guides, targeted practice and mock rounds. |
| R05 Practice Zone | Topic and timed tests, revision, explanations. |
| R06 Feedback & analytics | Mode-specific reports, history, measurable progress. |
| R07 AI Preparation Coach | Adaptive roadmap, daily tasks and targeted remediation. |
| R08 Coding Lab | Sandboxed execution, coding interview rubric. |
| R09 Credits & Premium | Ledger, starter credits, checkout and entitlements. |
| R10 Admin & operations | Catalogue, users, usage, payments and moderation. |

The three primary journeys
- New student: register and sign in → complete profile and goal → claim starter credits
  automatically → baseline practice → view feedback → select next task.
- Upcoming interview: choose company/JD → attach selected resume or skip → configure
  round → complete interview → view report → practise weak topics → retake.
- Returning student: dashboard → resume roadmap or unfinished eligible session →
  practise/bookmark/revise → compare progress. Admin manages content and operational
      exceptions.
Navigation: Dashboard, AI Interviews, Resume Studio, Company Prep, Practice Zone, Full
Mock, AI Coach, My Performance, Credits and Profile. Admin routes are separate and restricted.

## 3. Accounts and credit system
### R01 — Authentication and onboarding
Owner decision for Release 1.0: register directly with email and password. Only password
recovery uses an emailed code. Add Google sign-in with explicit
verified account linking. Collect display name, optional college and graduation year, skills, target
role/company and preparation date; resume is optional. Allow editing, logout, data
export/deletion request and clear privacy controls. Student/admin are distinct roles.
Acceptance: Valid email/password or a verified Google identity permits sign-in. An email
address entered during registration is never proof of ownership for linking. Duplicate
accounts are handled safely. Expired OTPs fail, abuse is limited, unauthorized users cannot
access protected resources, and a student can skip optional fields. Existing users keep their
accounts.

### R09 — Credits and paid access
Maintain a server-side credit balance and transaction ledger. Grant one starter award per eligible
verified account. Show estimated credit cost before paid activity; reserve credit at start, settle on
success, release/refund on platform failure according to policy. Support credit packs, plan
catalogue, subscription period, usage limits, payment history, renewal/expiry and support
escalation.
Acceptance: Concurrent starts cannot overspend. Retrying verification or a payment event does
not double-grant credits. On cancellation or provider failure, ledger and balance remain
consistent; expired entitlements no longer authorize premium actions. A student sees amount,
status and available balance.

Launch policy to approve before charging
Development configuration may seed 100 welcome credits and sample action prices of 5 (MCQ),
10 (resume), 20 (HR), 25 (technical), 30 (company) and 40 (full mock). These are provisional
test values, not final commercial pricing. Decide JD/resume interview, coding and coach cost
from measured consumption. Basic curated question browsing and prior reports remain free;
limits also apply to free AI calls.
Existing premium users need an explicit migration policy and support resolution before paid
launch. No real purchase should be enabled until plan benefits, refunds, expiry and credit
deductions are clearly presented and tested.

## 4. Resume Studio and interview setup
### R02 — Resume Studio
Accept PDF or DOCX with a launch default 10 MB limit. Validate file type and scan; extract
text, skills, projects and work/education metadata. Show editable extracted fields, quality checks,
tailored suggestions and an estimated compatibility score against pasted JD. Let students select
or delete stored versions; the selected version is snapshotted into an interview context.
Acceptance: Unsupported, oversized or unreadable files give useful errors; scanned PDFs
without readable text prompt manual entry (OCR is later). Users can review extraction, control
retention and remove resume data. Results distinguish missing/uncertain information from
verified text; no promise of actual ATS acceptance.

### R03 — Configuration and interview modes
One shared engine supports distinct round configurations. Required: role and round type.
Optional: target company, custom JD (paste text), resume, topic focus, experience, difficulty and
interviewer tone. Offer 10/20/30 minute presets; choose voice or text. Candidate reviews
configuration, privacy notice and estimated cost before starting.
Acceptance: Resume mode requires a readable selected resume; JD mode requires pasted JD;
company mode requires a selected company/role; coding mode requires coding support; other
modes can run without resume. User can cancel setup with no debit, and invalid combinations
are explained.

| Mode | Question focus |
| --- | --- |
| HR / behavioral | Introduction, teamwork, decisions, STAR practice. |
| Technical | Role skills, fundamentals, systems and scenarios. |
| Resume-based | Candidate projects, claims and experience. |
| JD-based / company | Skills from target role; source-dated preparation style. |
| Coding / full mock | Problem-solving with code; or combined round sequence. |

The full mock can include HR, technical and coding stages; it is not seven independent products.
Company-style questions are simulations, not guaranteed real questions.

## 5. Interview experience and feedback
### R03 (continued) — Live interview execution
The AI asks a question, accepts typed or transcribed speech, evaluates the answer and chooses a
useful follow-up. The server stores confirmed question/answer turns and progress. Audible
speech is optional. Provide microphone test, silence handling, text fallback, manual submit, skip,
pause, resume and end. Time/turn cap is enforced by the server and the remaining allowance is
visible.
Acceptance: Mic denial or unsupported speech APIs never blocks text practice. Refresh or
reconnect resumes the same eligible session without recharging; double-submit cannot create
duplicate turns. Provider errors permit retry without discarding confirmed answers. Ending early
produces a partial report with qualification.

### R06 — Reports, history and dashboard
Generate report from saved turns. Interview reports include overall score, rubric-specific
technical/behavioral reasoning, clarity and answer structure; quote answer evidence, strengths,
gaps, suggested answers and next actions. Coding reports include test results, reasoning and
complexity. MCQ reports include accuracy and explanations. Display transcript and permit retry
of weak answers; keep retries separate.
Acceptance: Reports use validated score ranges, distinguish missing evidence and incomplete
sessions, persist full feedback and open from history after refresh. Students see their own reports,
filter by mode/difficulty/date, export a readable report and compare like-for-like metrics.
Dashboard statistics use all eligible completed sessions, not only first page.

Feedback integrity
Do not invent experience, assess personality from appearance, infer confidence from facial
expressions, or treat accent as competence. Speech measures such as pace/filler words are
optional, descriptive and shown only when supported by actual transcript/timing. Scores depend
on mode and are coaching estimates, not selection predictions.

## 6. Company preparation and practice zone
### R04 — Company preparation
Create searchable company profiles for the agreed initial catalogue (Google, Microsoft, Amazon,
JPMorgan, PayPal, Accenture, TCS, Infosys, Wipro and Cognizant; retain other existing entries
if reviewed). Each profile lists roles, verified sources and last review date, recruitment-round
guidance, topics, practice and mock templates. Mark variable/unknown company processes. Save
company goals and completion checklist.
Acceptance: Student can choose company/role, practise relevant topics and start a company-
style mock directly. Missing or outdated content is clearly labelled, not invented. AI-generated
questions are practice simulations. Admin can publish/unpublish guides and update sourcing
without a code deployment.

### R05 — Practice Zone
Offer curated or AI-generated topic tests and daily tasks across DSA,
Java/Python/C++/JavaScript, DBMS, OS, CN, OOP, web development, APIs, Git, system
design, aptitude (quant/logical/verbal), HR and English. Select difficulty, length, topic and
timed/untimed mode. Allow save for revision, attempt tracking, answer explanations and
reattempts. Fullscreen is optional practice UX, not security enforcement.
Acceptance: Never leak answer keys before submission. Backend verifies deadline, scores
answers and finalizes attempt exactly once. On completion, show explanations and weak topics;
unanswered counts are accurate. Student can view incorrect/bookmarked questions and create a
new attempt. Questions must pass schema/quality checks; duplicates within an attempt are
rejected or regenerated.
Content launch floor (proposed): at least one reviewed guide per initial company and a starter
quality-checked question set for each major category. Admin may explicitly mark incomplete
topic coverage rather than misleading users with empty or fabricated content.

## 7. Coding Lab and adaptive coach
### R08 — Coding interview environment (deferred)
The requirements below are retained for a future judge decision. For the current release, exclude Coding Lab from navigation and prevent execution. Full Mock offers aptitude MCQs, technical MCQs, conversational technical and HR interviews. Score only the rounds the student chose.

The original scope included a configurable sequence of aptitude MCQs, technical MCQs, coding, conversational technical and HR rounds. Preserve company, role, resume and JD context, stage timers, recovery, credit accounting and partial results. See [M5 review evidence](M5.md).
Provide a browser editor with Java, Python, C++ and JavaScript configurations. Display problem
statement, constraints, examples and visible tests. Run and submit code through an isolated judge
service, never main API execution. Limit CPU, memory, runtime and output. Hidden tests
remain server side. AI interviewer asks about the approach and time/space complexity; feedback
separates verified results from AI coaching.
Acceptance: Valid solutions return test results; syntax error, time limit, memory limit and
provider failure are distinguishable. A failed run does not reveal hidden tests; unrestricted
network/file access is not allowed. Server links runs to student/session and caps usage.

### R07 — AI Preparation Coach
The owner authorized this milestone independently of the judge. Use existing development credits for downstream interviews and practice. Planning and chat introduce no new charge. Display recorded results separately from self-reported task completion. See [M6](M6.md) for constraints and review steps.
Create a daily plan from target company/role/date, stated availability, resume skills and
assessment evidence. Recommend study resources with provenance, tasks and targeted tests;
allow students to mark progress, reschedule, regenerate and ask placement-related questions.
After failed concepts, create targeted practice and a short reassessment, then update readiness by
skill.
Acceptance: An initial plan is available with or without resume. Changes are tied to evidence or
user choices and preserve completed tasks. Student can accept or reject proposed changes, view
why a task was recommended and see the preparation timeline. No guaranteed offers or invented
interview dates.

Product loop
1.   Assess current skills and target role.
2.   Create realistic preparation tasks.
3.   Practise, interview and receive evidence-based feedback.
4.   Retry weak areas and update the plan.

## 8. Admin, non-functional and operational requirements
### R10 — Admin portal
Authorized staff can search and manage accounts, account state, roles, company guides, question
catalogue, pricing config, credit ledger adjustments, payment reconciliation and reported content.
Show usage, latency, AI cost and failure trends. Privileged operations require explicit reason and
audit trail; no direct secret exposure.
Acceptance: Students cannot access admin APIs. Role changes, content publishing, credit
adjustments and refunds are audited. Admin can correct content, suspend abuse and investigate
failed sessions without unrestricted access to private resumes.

Quality requirements and release targets

| Area | Required release behavior |
| --- | --- |
| Privacy/security | Least privilege, HTTPS, validation, rate limits, protected file access, secret management, deletion/export workflow. Avoid raw resume/transcript data in logs. |
| Reliability | Retry/reconnect, idempotent submit/payments, no double charges, durable session states, backup and tested recovery. |
| Performance | Proposed pilot targets: 95th percentile non-AI API < 500 ms; voice/AI response shows progress and has bounded timeout; load test 30 concurrent active students. |
| Accessibility | Keyboard, visible focus, clear labels and contrast; text alternatives for voice; responsive desktop/mobile. |
| Observability | Structured request IDs, AI costs/errors, queue age, payment alerts and basic uptime monitoring. |
| Readiness | Automated tests for auth, access, credits, answer secrecy, retries, completion, judge isolation and refunds; manual browser/voice path tests. |

Proposed targets are engineering acceptance goals, not measured production capacity. Review
actual pilot latency, costs, accessibility feedback and failures before public launch.

## 9. Milestones, approval gates and release checklist

| Milestone | Dependencies and exit gate |
| --- | --- |
| M0 Stabilize MVP | Audit/auth/payment/MCQ/session defects; reproducible setup and baseline tests. |
| M1 Identity + credits | R01/R09 foundation; ledger and authorization tested in staging; no live checkout. |
| M2 Resume | R02; private storage, validation, extraction, deletion tested. |
| M3 Interview + reports | R03/R06; core modes, refresh/resume, report integrity, retry/refund. |
| M4 Company + practice | R04/R05; content sourcing, test integrity, revision. Core pilot after M4 and basic ops. |
| M5 | Four noncoding Full Mock stages integrated. R08 execution deferred. |
| M6 Coach | R07; evidence-driven recommendations from results. |
| M7 Admin + release | R10 plus payments/reconciliation, hardening, monitoring, accessibility and deploy. |

Public release gate
- All R01–R10 acceptance criteria pass; no unresolved critical/high risk issues in core flows.
  Private data export/delete and payment recovery verified.
- Pilot feedback collected; onboarding, activity completion, 7-day return rate, AI failure rate
  and cost per completed session reviewed.
- Owner approves pricing/credit policy, provider budget, content sources and
  terms/privacy/retention. Staging and rollback verified; release tag created only with
      permission.

Explicitly excluded from Release 1.0
Human expert marketplace, peer mock interviews, institutional placement portals, job
listings/applications, social community, native mobile apps, OCR and webcam/proctoring
analytics. They are future candidates, not commitments.
Change control: new requirements must be reviewed, prioritized and assigned an ID. No
repository changes, branches, issues, commits or deploys without the owner’s explicit approval.
