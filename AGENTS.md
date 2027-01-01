# MockMate engineering guide

## Scope and structure

Start with the [requirements](docs/PRD.md), [architecture](docs/SYSTEM_ARCHITECTURE.md), [roadmap](docs/ROADMAP.md) and [changelog](docs/CHANGELOG.md). Read relevant sections in depth and check the implementation. The latest explicit owner decision takes precedence. Confirm the assigned task, acceptance criteria and a short plan. Ask before changing scope, release gates, architecture, providers or pricing.

- `client/src` contains React/Vite pages, shared components, context and browser services. Reuse existing patterns for loading, errors, empty results, retries and accessibility.
- `backend` is an Express modular monolith. Follow route, middleware, controller, service and Mongoose model boundaries. Define contracts, schema compatibility and negative cases before UI integration.
- Keep changes incremental. Match surrounding JavaScript conventions. Preserve working APIs, data and features. Avoid speculative infrastructure, endpoints and business rules.

## Security and data

- Enforce ownership and admin permissions on the server. Keep grading, limits, payments, credits and state transitions server-authoritative. Test replay, failure and concurrency boundaries.
- Treat resumes, job descriptions and transcripts as untrusted. Validate structured AI responses. Never execute submitted code inside the API.
- Keep credentials, private data and raw provider errors out of prompts, output, logs, examples, commits and client bundles. Verify ignore rules. Do not change credentials or hosting settings without permission.
- Local clients must use the local API. Check startup hooks and indexes first. The development launcher provisions data and runs repairs. Use disposable fixtures for automated writes, migrations and database tests. Never seed, migrate, synchronize indexes, bulk modify, delete or overwrite shared records.
- Existing shared credentials are limited to specifically approved non-destructive manual checks on designated synthetic records. Stop if startup could write to shared data. No paid AI, real mail or external sandbox writes without specific approval. Razorpay test mode only.
- No new staging infrastructure for routine local work. Restore environment isolation, staging, backups, recovery, migration and security checks before public release. Keep public charging disabled.

## Branches and review

1. Check repository, status, branch, remote, upstream and naming conflicts. Fetch when permitted. Stop on unexpected edits, unexplained branch work or divergence. Preserve stashes, including AuthContext.jsx. Inspect a stash only on request.
2. Base a focused `feature/`, `fix/` or `chore/` branch on current `develop-v1`. Synchronize by fast-forward only. Routine safe branch work and local commits are authorized. Never force-push, hard reset, delete branches or stashes, bypass protections or resolve conflicts blindly.
3. Follow the [offline checks](docs/DEVELOPMENT.md#setup-and-offline-checks). Inspect scripts first. Add regression tests for behavior changes using mocks or disposable stores. Record exact commands, results and skipped checks. Never infer live behavior from synthetic tests.
4. Review staged files, whitespace, secrets and scope. Commit only task files. Update the changelog for delivered work and roadmap for unresolved gates. Keep execution notes in ignored `.internal/`. Report task ID, files, compatibility, checks, blockers, commits, publication status, review steps and proposed next task.
5. Publish only to the intended branch after owner confirmation that both hosts track `main` for production. Report unpushed commits otherwise. Target `develop-v1` for review. Wait for explicit feature acceptance before integrating. Rerun integration checks and push only the integration branch if they pass. Report failures and remediation before proceeding.
6. Leave legacy `develop` untouched. Never write, commit, push or merge into `main` or deploy production. Only prepare a final PR to `main` on request. The owner controls release. Stop after the assigned task.
