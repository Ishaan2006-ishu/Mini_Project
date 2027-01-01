# MockMate release roadmap

The [changelog](CHANGELOG.md) records delivered work. The [PRD](PRD.md) defines acceptance criteria and the [architecture](SYSTEM_ARCHITECTURE.md) describes the target design. A portfolio deployment does not establish public release readiness.

## Current scope

| Workstream | Repository status | Next verification |
| --- | --- | --- |
| M0–M1 · Stability, identity and wallet | Regression coverage, direct signup, account linking and credit accounting | Concurrent requests, session revocation and transaction recovery |
| M2–M4 · Resume, interview, reports and practice | Connected student workflows and searchable practice sets | Device tests, content review and private document lifecycle |
| M5 · Full Mock | Four noncoding stage types available | Combined recovery and settlement under failure |
| M6 · Preparation Coach | Daily plans, revision and chat | Advice quality, task usefulness, quotas and retention |
| M7 · Administration and operations | Selected admin actions, metrics and startup guards | Complete R10 permissions, audit, reconciliation and operational coverage |
| M8 · Interface | Shared themes and responsive navigation | Keyboard, screen reader and device checks across workflows |

## Deferred work

Coding Lab (R08) remains disabled. Keep the editor, judge adapter and existing private results intact. Reopening M5-01 through M5-03 requires owner approval of the provider, budget, licensing, privacy, quotas and isolation. Verify hidden cases, language support, resource limits, timeouts, outage recovery, grading accuracy and combined mock settlement before enabling execution. Keep submitted code outside the API. Resolve R08 against the full R01–R10 release criteria explicitly before public launch.

## Public release gates

Use isolated infrastructure, synthetic accounts and approved provider access for these checks. The [development guide](DEVELOPMENT.md#acceptance-checks) gives a starting sequence.

- [ ] **Security and identity.** Confirm historical credential rotation privately. Verify password recovery races, signup abuse limits, Google subject uniqueness, explicit linking, token replay and revocation, two-tab behavior and student/admin isolation. Review export, deletion, retention, logs and privacy terms.
- [ ] **Database consistency.** Rehearse migrations on a restored replica set. Check unique and TTL indexes, legacy orders and entitlements, missing collections and first writes. Race the last credit or plan use, edits, deletes, bookmarks, deadlines and interview leases. Exercise ambiguous commits, retries, rollback, stale holds and abandoned untimed AI attempts.
- [ ] **Sandbox payments.** Check account matching, order retries, browser closure, late capture, signed raw webhook replay, refunds, reconciliation and exactly one grant. Obtain owner decisions on pricing, eligibility, legacy benefits, renewals, expiry, support and refunds. Keep public purchases off.
- [ ] **Resume privacy.** Verify scanner signatures and limits, parser containment, storage capacity, encryption and key rotation, owner-only downloads, backup expiry and erasure. Test concurrent edits and deletions with pinned versions.
- [ ] **Providers and content.** Check mail delivery, model timeouts, consent, prompt isolation, quotas, free-call abuse and cost ceilings. Review rubric evidence, calibration, generated answers and coach quality. Validate question difficulty, employer sources and local recruitment guidance before pilot.
- [ ] **Browser and accessibility.** Exercise microphone denial and release, speech interruptions, typing, reconnect, expired sessions, mobile layouts, keyboard and screen readers. Test guide publication and withdrawal across roles. Check history growth, export privacy and large-query performance.
- [ ] **Operations.** Restore staging and environment isolation. Check preview secrets, hosted CI and Linux installs. Refresh full and runtime dependency audits, including prior Nodemon/minimatch findings. Validate TLS, proxy settings, cookies, load targets, monitoring, alerting, incident response, backups and rollback. Recheck Google configuration in the deployed client and API readiness.
- [ ] **Acceptance.** Complete PRD pilot and release checks, including return rate, completion, AI failure rate and cost review. Resolve critical and high risks. Obtain owner approval for scope, commercial policy and release.

## Release and recovery

1. Record healthy client and API deployment IDs, configuration versions and a tested restore point. Verify the candidate in staging, including migration compatibility with older clients and the previous token storage scheme.
2. The owner controls the final merge and deployment. Verify both health endpoints, login, refresh, direct navigation, curated practice, history, wallet and logout. Monitor errors, latency, data integrity and provider spend.
3. On critical failure, pause rollout and affected writes. Preserve evidence. Check schema compatibility before restoring a known-good deployment pair. Code rollback cannot reverse data or index changes. Preserve ledger entries, reconcile holds and obtain explicit approval for data restoration. Repeat smoke checks before reopening traffic.
