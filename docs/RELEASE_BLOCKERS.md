# M0 review and public-release blockers

See [M0–M4 acceptance](PRODUCT_COMPLETION.md) for observed local results and outstanding device, sandbox and provider checks. Development validation does not close public-release gates.

22 December 2026 · M0 integrated locally · Public release blocked

Checked items describe offline evidence only. An unchecked item requires separate validation or an explicit owner decision.

## M0 acceptance review

- [x] M0-01 · Reviewed inventory and Git history against the roadmap. The approved priority fixes cover auth, payments, MCQ and interview integrity.
- [x] M0-02 · Reproduced installation, tests, lint and production build without local environment files. Verified local API routing, Git exclusions and documented startup and catalogue writes.
- [x] M0-03 · Synthetic registration, OTP expiry and reuse, throttling, reset revocation, profile ownership and account changes passed. Profile reads ignore stale responses.
- [x] M0-04 · Mocked owner, snapshot, amount, capture, replay, cancellation and settlement cases passed. The checkout stub rejects mismatched test accounts. No real orders were created.
- [x] M0-05 · Tested answer secrecy, revisions, expiry, grading and repeated submission. Client checks cover saved choices, reconnect and manual or deadline completion.
- [x] M0-06 · Tested owner-scoped turns, retries, competing answers, limits, partial and completed reports, refresh and legacy data. Local integration approved and checked.
- [x] M0-07 · Redacted generic errors and database logs, prevented API caching and removed report data from navigation state. Persisted synthetic regression checks. Added a pull-request workflow and reviewed its configuration.

## Local integration and publication checks

- [x] Owner approved M0-07. Integrated locally at d06ead2. All 86 tests, strict lint and production build passed.
- [ ] Before any push, owner confirms Vercel and Render production tracking is main only. Check preview environments for production credentials and independent hosting hooks.
- [ ] After push authorization, verify the first hosted PR run, container availability, locked Linux installs and network isolation. Keep deployment permissions and production secrets out of CI.

## Critical and high-priority release gates

- [ ] Validate OTP races, MCQ deadline and revision races, interview claim recovery and payment transaction rollback on disposable MongoDB infrastructure with appropriate replica-set support. Include competing writes and ambiguous acknowledgements.
- [ ] Verify Razorpay test-mode interoperability, browser checkout, late capture, reconciliation, replay and entitlement consistency. Keep live charging disabled. Confirm pricing and legacy entitlement policy with the owner.
- [ ] Run real-browser auth, expiry, refresh, two-tab submission, lost-network recovery, microphone denial and history checks. Verify Resend and AI timeouts, output validation, budget limits and delivery using approved isolated providers.
- [ ] Verify M1 token rotation and revocation, Google subject uniqueness, linking and role boundaries with real browser and disposable database fixtures. Confirm proxy-aware limits, production CORS, TLS, privacy, retention, account export and deletion handling. Review historical credential exposure privately and rotate any confirmed secrets.
- [ ] Restore staging and environment isolation before public release. Verify backup restoration, migration dry runs, startup index and catalogue effects, rollback, monitoring, incident response and the PRD load and release gates.

## Dependency follow-up

Registry review found no remaining critical or high advisories in either lockfile. Backend runtime and all client dependencies reported zero findings. Backend development still reports two moderate entries for minimatch and its parent Nodemon. npm suggested a forced downgrade outside the declared range. Recheck for a compatible patch before release. Keep development tooling out of production. A clean advisory result cannot establish application security.

## M1 credits and billing gates

- [x] Mocked holds, replay, spending limits, release, refund, callback and webhook checks pass locally. Live checkout remains disabled.
- [ ] Verify collections, indexes, contention, ambiguous commits, stale holds, crash recovery and rollback on a disposable MongoDB replica set. Exercise two independent clients racing to spend the last credits and the last plan use.
- [ ] Verify Razorpay sandbox account matching, order receipt retries, signed raw webhook delivery, closed checkout, late capture, partial and full refund handling and operator reconciliation in isolation.
- [ ] Verify real browser journeys, plan expiry and support handling. Approve grant eligibility and abuse controls, prices, benefits, renewals, expiry, refunds, legacy premium treatment and outstanding legacy orders. Existing release and deployment gates remain in force.

## M2 Resume Studio gates

- [x] Offline synthetic PDF and DOCX parsing, type and archive rejection, mocked scan failures, manual fallback, original removal, owner boundaries, selection, review, deletion, concurrency and simulated credit recovery passed.
- [ ] Before real uploads, validate ClamAV service availability, signature freshness, detection and scan limits. Verify parser isolation, native libraries, memory and CPU containment, abuse controls and resource limits on the target host.
- [ ] Review private storage and encryption at rest, key custody and rotation, access logs, capacity, retention, account erasure and backup expiry. Verify authenticated downloads with two isolated accounts. No public file URLs.
- [ ] Exercise real replica-set transactions, competing edits and deletes, crash recovery, expired holds, retry and ambiguous acknowledgements. Confirm no duplicate billing or stale selection.
- [ ] Validate approved AI privacy and retention terms, consent, redaction limits, output quality and estimate calibration. Check browser upload, download, mobile, accessibility and error recovery with synthetic documents. Keep real charging disabled.

## M3-01 and M3-02 verification gates

- [x] Synthetic mode validation, owner controls, deadline checks, frozen resume evidence, retry leases, cancellation, simulated credit accounting and React setup/reconnect checks passed.
- [ ] Verify MongoDB server clock comparisons, version races, replica-set transactions, interrupted jobs, stale reservation repair and concurrent deletion on disposable infrastructure.
- [ ] Verify approved provider behavior, feedback quality, prompt isolation, privacy of derived transcripts, retention and free-call abuse limits. Approve resume and JD interview pricing before any charging.
- [ ] Verify real browsers, mobile layout, microphone and text fallback, network interruption and accessibility. Complete advanced voice UX and analytics separately. All earlier release gates remain open.

## M3-03 and M3-04 verification gates

- [ ] Check actual device permission prompts, microphone release, silence, browser speech support, keyboard and screen-reader operation and mobile layout in an isolated review environment.
- [ ] Validate rubric quality and evidence relevance with approved synthetic provider runs. Automated validation checks ranges, references and literal quotes. It cannot judge coaching quality.
- [ ] Verify conditional retry writes under concurrency, large-history query performance, document growth from repeated practice, and report export privacy with disposable MongoDB data before release.

## M4 verification gates

- [ ] Before pilot, have the owner or content reviewer check the starter bank for accuracy and difficulty, review employer references and confirm local recruitment guidance. The proposed launch floor is subject to editorial acceptance. Generated questions have structural checks and still need semantic quality review.
- [ ] Exercise concurrent goal and guide revisions, snapshots, bookmarking, retry idempotency, deadline races and credit settlement on an isolated replica set. Review abandoned untimed AI reservations before enabling any paid use. Current development holds remain until explicit submission.
- [ ] Verify narrow and wide browser layouts, keyboard navigation, reconnect behavior and the student/admin publishing flow. Complete the existing isolation, administration, monitoring and owner approval gates before a pilot.
