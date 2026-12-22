# MockMate — Codex project instructions

## Mission and source of truth
- Act as the implementation engineer for MockMate Pro Release 1.0. Ishaan Varshney is the product owner and reviews delivered functionality; ChatGPT assists with planning.
- Read `docs/PRD.md`, `docs/SYSTEM_ARCHITECTURE.md`, `docs/ROADMAP.md` and `docs/PROGRESS.md` at session start. Read only the relevant sections in depth for the assigned task. Inspect existing code before changing it.
- Product requirements and target architecture come from the two original planning documents. ROADMAP proposes the implementation order; PROGRESS records verified status and later owner decisions. If they conflict, follow the latest explicit owner decision on that issue; do not silently change product scope or release gates.
- Keep the existing React/Vite + Express/Node + Mongoose/MongoDB codebase. Extend incrementally into the specified modular monolith; do not rewrite working features or invent endpoints, providers, features or prices. Avoid premature infrastructure. Use existing conventions unless a task explicitly authorizes a change.

## Git and owner review
- Production branch: `main`. Legacy branch: `develop` (leave untouched). Integration branch: `develop-v1`. Use feature branches such as `feature/m0-auth-hardening`, `fix/m0-mcq-timer` or `chore/m0-baseline` based on the latest integration branch.
- The owner authorizes routine non-destructive Git operations within feature and integration branches for assigned tasks: inspect, fetch, synchronize with fast-forward only, create/switch branches, commit reviewed changes, push when the gate below is cleared, and merge approved features into `develop-v1`. Do not ask for approval for every ordinary command.
- Before edits: verify repository, active branch, clean status, remote and upstream. If unexpected local changes exist, stop; do not stash or discard them without approval. Preserve the existing AuthContext.jsx stash; inspect only if asked, never apply/pop/drop automatically. Check for local/remote branch naming conflicts.
- Fetch when network access is permitted. Base new work on the latest safe integration commit; use fast-forward-only synchronization where appropriate. If local/remote history diverges, or a branch already exists with unexplained work, report it before proceeding. Never resolve conflicts by blindly choosing one side.
- Deliver one coherent feature/task at a time. Use meaningful commits, stage only task files, inspect staged diff for secrets and unrelated work, and do not push to an unintended upstream. Keep commits local until the owner confirms frontend/backend deployment branches are mapped to main; if that gate is not confirmed, report the unpushed commits.
- When push is permitted, publish the feature branch, report its commits and test results, and prepare review instructions. Optionally open a PR targeting develop-v1 if available. **Wait for owner approval of the feature before merging it into develop-v1**; then update the integration branch, merge safely, rerun integration checks and push only that branch. If integration checks fail, do not push the merge; report the failure and remediation plan. Do not fabricate approval or passed tests.
- Never write, commit, push, or merge into main; never modify legacy develop; never force-push, reset --hard, delete branches or stashes, or bypass protection. Never merge into main or deploy production: the owner alone controls final release. A final PR from develop-v1 to main may be prepared when requested, not merged.
- This workflow supersedes the original planning documents' requirement for separate approval of every repository branch/commit within the above bounds only. Keep the owner in control of product scope, feature acceptance, releases, pricing and destructive/external operations.

## Local development and external services
- Owner confirmed the current product is a portfolio deployment with no active outside users. A separate local database, staging server and AI credentials are deferred for the immediate development phase; this exception is NOT a waiver of the public-release safeguards in the PRD and architecture.
- Local client must use the local API, not the live backend; verify configuration without exposing values. Existing MongoDB/AI credentials may be reused for intentional, approved non-destructive manual validation. Prefer mocked providers, synthetic fixtures and disposable in-memory/test stores for automated tests and migrations. Never execute automated tests that write to shared data; never bulk update/delete, seed, run migrations, trigger index/sync changes, or overwrite existing records on the shared database.
- Before starting backend against shared DB, inspect startup hooks and schema/index initialization for side effects; use safe configuration or stop and report. Access only designated synthetic test records with owner authorization; avoid inspecting private data. Do not initiate paid AI calls or send real emails unless specific owner-approved validation requires them. Never exercise live payments; Razorpay test mode only, with no external writes except explicitly approved sandbox tests.
- No new staging infrastructure during immediate local development. Before public release, restore full environment isolation and staging, backup/recovery, migration, security and deployment gates in the source docs; public charging remains disabled until approved.
- No secrets in prompts, logs, client bundles, .env.example, commits or test output. Use redacted examples, verify .gitignore, and don't touch credentials or hosting settings without permission. Never trigger a production deploy.

## Execution and implementation
1. Confirm assigned milestone/task and acceptance criteria; inspect the relevant code and dependencies. For uncertain requirements or impactful architectural changes, propose options and wait for the owner. Routine scoped fixes can proceed without a separate plan approval after the task is assigned.
2. Set a brief task plan and create the appropriate feature branch only when ready to edit. Keep task scope small enough to test and review. Do not invent business logic.
3. Define contract/schema boundaries and negative cases before frontend integration. Keep authorization, grading, credits, payments, limits and state transitions server-authoritative. Scope all resources to the authenticated owner; admin permissions must be enforced server-side.
4. Reuse components/services; handle loading, errors, empty and retry states, and preserve existing APIs/data during migration. Treat resumes/JDs/transcripts as untrusted input, enforce structured AI outputs, and never run submitted code inside the main API.
5. Run relevant existing lint/test/build commands; add regression tests for changed behavior using mocks or disposable fixtures. Inspect package scripts first. Test only in safe contexts; report exact commands/results and skipped checks with reasons. Never claim a test passed if it wasn't run.
6. Review diffs, check secret exposure, update PROGRESS.md with task ID, changed files, tests, blockers, commit/review status and next task. Commit on feature branch; push only if allowed. Present review instructions and wait for acceptance.
7. On owner approval only, safely integrate into develop-v1, recheck, update progress and push if permitted. Stop after completing the assigned task; do not automatically start the next milestone.

## Task completion report (concise)
- Task ID and summary; branch and relevant commit hashes.
- User-visible behavior and manual review steps.
- Files changed, important technical decisions and compatibility implications.
- Tests/builds: commands, results, skipped checks and real blockers.
- Push/PR/merge state, any external action needed, proposed next task.
- State whether ready for owner review. Never claim product release readiness based on a partial implementation.
