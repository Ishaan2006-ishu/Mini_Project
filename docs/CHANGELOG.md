# Changelog

This record groups changes by student workflow and engineering milestone. Dates refer to repository work. Deployment and public acceptance require separate verification.

## Unreleased

- Consolidated milestone records and release checks. Added a local setup path, API overview and contribution guide. Application code and workflows are unchanged.

## December 2026

### Accounts and credits · M1, PC-01 and portfolio update

- Added direct registration, password recovery codes, optional Google sign-in and explicit account linking. Added rotating refresh sessions, profile goals, account export and deletion requests.
- Introduced a wallet with server quotes, reservations, settlement, releases and transaction history. Added sandbox order verification and reconciliation.
- Extended the one-time 100-credit welcome award to new production students on first login. Existing accounts receive no retroactive award. Production uses default activity units and excludes sandbox offers and checkout.

### Practice and feedback · M2–M4, PC-02–04

- Added scanned PDF and DOCX ingestion, editable private resume versions, optional original retention, analysis and job comparison.
- Added configurable interviews, pinned context, follow-ups and recoverable turns. Voice input stops on silence and leaves an editable draft. Reports reference confirmed answers and support review, export and retries.
- Connected company guides and goals to targeted practice. Added a searchable library, daily practice, bookmarks, mistake review and comparable performance trends.

### Full Mock and Preparation Coach · M5–M6

- Combined four noncoding stage types under one mock with shared context, partial reports and a single credit reservation. Coding Lab and judge dispatch were deferred.
- Added evidence-based daily plans, rescheduling, completion history, proposed revisions and bounded coach chat. The later Personal Mentor experiment was reverted. Preparation Coach remains available.

### Interface · M8 and sign-in refresh

- Introduced the Volcanic Ember theme, persistent light and dark preferences, reduced-motion styles, responsive navigation, dashboard analytics and interactive sign-in previews.

### Reliability and operations · M0 and M7

- Hardened authentication, payment ownership checks, server-side grading, deadline enforcement and interview retries. Added network-restricted tests and pull request checks for both integration and production targets.
- Added request IDs, response headers, process-local rate limits, health probes, limited admin metrics, production configuration validation and graceful shutdown. Disabled automatic Mongoose collection and index provisioning at server startup.

See [remaining release gates](ROADMAP.md#public-release-gates) for device, provider, recovery and operational validation.
