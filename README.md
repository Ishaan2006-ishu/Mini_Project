# MockMate

MockMate helps students prepare for campus placements and technical interviews. A student can choose a target role, practise a topic, answer a mock interview and use feedback from specific answers to plan the next session.

**Portfolio status** · The application supports noncoding practice. Coding Lab is deferred and production checkout is disabled. See the [roadmap](docs/ROADMAP.md) for outstanding release checks.

## What students can do

| Goal | Workflow |
| --- | --- |
| Prepare for a role | Browse company guides, save a checklist and select a practice topic. Company simulations are practice material, without a guarantee of actual employer questions. |
| Check understanding | Search the curated question library, try timed or untimed MCQs, bookmark questions and retry mistakes. AI-generated sets require provider access. |
| Practise speaking | Choose HR, technical, company, resume or job-description context. Type or dictate a draft, confirm each answer and resume from the last saved turn. |
| Rehearse several rounds | Combine aptitude, technical MCQs, technical interview and HR stages in Full Mock. |
| Review progress | Revisit saved reports, inspect answer evidence and compare similar attempts. The Preparation Coach can propose daily tasks and reschedule work. |
| Tailor a session | With document processing configured, upload PDF or DOCX files, correct extracted fields and select a resume version for practice. |

New students receive **100 credits once** on first successful sign-in. The server quotes metered activities and tracks reservations and settlement. Curated practice remains available after credits run out.

## How it works

```text
React browser client  →  Express REST API  →  MongoDB
  speech and text         domain services      sessions, reports, ledger
                          provider adapters  →  optional external services
```

The client uses React 19, React Router, Vite, Axios and Tailwind CSS. The Node.js API uses Express 5 and Mongoose. Passwords use bcrypt. Short-lived JWTs and rotating refresh cookies support sessions.

Two implementation details are useful starting points for a code review.

- [Interview service](backend/services/interview.service.js) handles retried requests and interrupted turns. Silence stops recognition. Only an explicit submission confirms a draft.
- [Credit service](backend/services/credits.js) handles reservations and ledger entries. A retry must preserve the original charge decision.

The [architecture guide](docs/SYSTEM_ARCHITECTURE.md) separates current behavior from the proposed release design.

## Repository layout

| Path | Contents |
| --- | --- |
| [client/src](client/src) | Pages, components, authentication context, speech and API clients |
| [backend](backend) | Express app, startup configuration, routes, middleware, controllers, services and models |
| [backend/tests](backend/tests) and [client/tests](client/tests) | Synthetic API, parser worker and React regression tests |
| [.github/workflows](.github/workflows) | Pull request checks |
| [docs](docs) | [Requirements](docs/PRD.md), [development guide](docs/DEVELOPMENT.md), [changelog](docs/CHANGELOG.md) and release planning |

## Local setup

From the repository root, use Node.js 26.13.1 and npm as in CI. On Windows, substitute `npm.cmd` if PowerShell blocks the npm shim.

```sh
npm --prefix backend ci --ignore-scripts --no-audit --no-fund
npm --prefix client ci --ignore-scripts --no-audit --no-fund
```

### Run the checks

No database, environment files or provider credentials are required. Use a clean checkout so Vite cannot include local settings in the build.

```sh
npm --prefix backend test
npm --prefix client test
npm --prefix client run lint -- --max-warnings 0
npm --prefix client run build
```

### Run the application

**Development startup writes to MongoDB.** Use a disposable, transaction-capable Atlas cluster. The launcher pins `mockmate_dev`, creates collections and indexes, inserts missing catalogue references and schedules recovery of expired reservations. Never point it at shared or production data.

1. On a fresh checkout, copy [backend/.env.example](backend/.env.example) to `backend/.env`. Keep `NODE_ENV=development` and set `MONGO_URI` to an Atlas SRV URI. Preserve existing local files. The launcher creates separate session and document keys in ignored `backend/.env.development.local`. Windows needs the .NET Framework compiler and AMSI by default. Other platforms use local ClamAV for uploads.
2. The client defaults to the Vite `/api` proxy. Optional public settings are in [client/.env.example](client/.env.example). Keep `VITE_API_BASE_URL` local during development. All `VITE_*` values are public.
3. Run `npm --prefix backend run dev` and `npm --prefix client run dev` in separate terminals. Open `localhost:3000/login` over HTTP. The API listens on loopback port 5800.
4. Register a synthetic student, sign in and try an untimed curated set in Practice Zone. Submit, open the result from History and retry a question. This path needs no AI or email delivery.

| Optional capability | Configuration |
| --- | --- |
| Generated content and coach | Server `OPENROUTER_API_KEY`, `OPENROUTER_API_URL`, `OPENROUTER_MODEL`. Calls may incur real costs. |
| Google sign-in | Matching `GOOGLE_CLIENT_ID` and public `VITE_GOOGLE_CLIENT_ID` |
| Password recovery | `RESEND_API_KEY` and verified sender settings |
| Approved sandbox billing | Server Razorpay test credentials and corresponding public `VITE_RAZORPAY_KEY_ID` |

See the [development guide](docs/DEVELOPMENT.md#local-development) for provider restrictions, storage settings and manual checks.

## API overview

Representative routes under `/api` are listed below. Use the [route definitions](backend/routes) for request fields and access controls.

| Area | Examples |
| --- | --- |
| Identity | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Preparation | `GET /companies`, `GET /topics`, `POST /resumes` |
| Practice | `POST /sessions/start`, `PUT /sessions/:id/answers`, `POST /sessions/:id/submit` |
| Interviews | `POST /interview/start`, `POST /interview/:id/respond`, `POST /lab/mocks` |
| Feedback and planning | `GET /reports/:id`, `GET /analytics/summary`, `GET /plans/preparation`, `POST /coach/chat` |
| Credits | `GET /wallet`, `GET /wallet/ledger` |

## Deployment and limitations

The portfolio uses Vercel for `client/dist` and Render for the API. The client build needs the API URL including `/api`. The Vercel rewrite serves the SPA. The backend runs `npm start` from `backend` with separate production configuration. [CI](.github/workflows/regression.yml) checks pull requests to `develop-v1` and `main`. Deployment is managed separately by the owner.

Browser speech support varies and transcription may use a remote service. AI feedback needs human judgment. Scanner availability, payment recovery, provider budgets and staging validation remain [release gates](docs/ROADMAP.md#public-release-gates). Read [AGENTS.md](AGENTS.md) before contributing.
