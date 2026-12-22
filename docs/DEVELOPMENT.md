# MockMate development baseline

Run from the repository root. Verified with Node 26.13.1 and npm 11.20.0 on Windows. Use this Node version for the network permission flags. In PowerShell use npm.cmd if script execution is restricted.

## Setup and offline checks

On a fresh checkout with registry access, install the locked dependencies once.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix client ci
```

With dependencies installed, run these without starting either server.

```powershell
npm.cmd --prefix backend test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
```

The backend suite needs no .env. The npm script explicitly selects tests/*.test.js and uses Node permissions without network, subprocess or filesystem write grants. Keep the permission flags. Running bare node --test risks discovering backend/scripts/test_*.js, which use real AI services. The baseline checks network denial before loading app code, uses a synthetic process environment, disables Mongoose buffering and automatic index/collection creation, and replaces database writes and provider calls with in-memory doubles. Tests share one runner process. Provider replacements last for that process and per-test model mocks are restored after each test.

Expect five passing tests. The client build writes ignored client/dist assets. See PROGRESS.md for existing lint failures.

## Local development

Use backend/.env.example and client/.env.example as configuration references. Preserve existing local overrides. Never put secrets in VITE_* variables, which are public. Set client/.env.development.local to use VITE_API_BASE_URL=http://localhost:5800/api. A shell override takes precedence. The alternative /api path uses the Vite proxy with a default target of http://localhost:5800. Check shell overrides before relying on that default.

For backend/.env use PORT=5800 and allow http://localhost:3000 in CORS_ORIGIN. Verify MONGO_URI and JWT_SECRET privately. Provider settings include OPENROUTER_API_KEY, RESEND_API_KEY, sender settings and RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET. Only use matching test-mode public checkout IDs in development. Keep production settings separate.

For authorized manual development with a safe database target, run in separate terminals.

```powershell
npm.cmd --prefix backend run dev
npm.cmd --prefix client run dev
```

Verify the frontend origin is http://localhost:3000 and the API root at http://localhost:5800/ returns the MockMate message. Inspect the browser Network panel for local /api requests. Stop if the destination is remote. Never use shared data for automated checks.

## Database and provider side effects

Importing backend/app.js or backend/server.js opens no connection or listener. Launching server.js directly loads dotenv, initiates MongoDB connection and starts listening as before. Listening alone does not prove database readiness. Mongoose model initialization can create collections and indexes, including OTP expiry indexes.

Authenticated GET requests to /api/sessions/roles, /api/sessions/config, /api/companies and /api/plans can insert missing defaults. See backend/controllers/session.controller.js, company.controller.js and plan.controller.js. This behavior remains in normal development for compatibility. Avoid these requests on shared data. Registration and recovery may send mail, session generation can call paid AI and checkout can create provider orders. Use the offline tests for routine validation.
