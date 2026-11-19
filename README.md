# Handy Man

A customer/provider marketplace launching in Kampala, Ntinda. Customers post repair requests; available providers with matching service categories within 10 km can accept them. Minimum fees default to UGX 20,000 per category. Payment is made directly to the handyman by cash or mobile money.

## Stack

- Next.js 16, React 19, TypeScript, Tailwind CSS, Zustand
- Express, Prisma 5, PostgreSQL, JWT authentication
- Socket.IO for server-validated job, chat, and location updates
- Google Maps; optional AI categorization and browser speech recognition

## Local setup

Use Node.js 20.9 or newer, preferably a maintained LTS release, and PostgreSQL.

1. Run `npm ci` at the repository root. The postinstall installs the server and client packages.
2. Copy `server/.env.example` to `server/.env` and `client/.env.example` to `client/.env.local`, preserving any existing configured values.
3. Set a real `DATABASE_URL`, strong `JWT_SECRET`, and a restricted Google Maps browser key. Configure Gmail SMTP for password recovery.
4. For a new empty database, run `npm run prisma:generate --prefix server` and `npm run prisma:deploy --prefix server`. See DEPLOYMENT.md before touching an existing database.
5. Run `npm run dev` to start the frontend on port 3000 and backend on port 5000.

No actual credentials belong in version control. The AI key is optional. Service fees can be overridden through the seven `PRICE_*_UGX` server settings.

For local PostgreSQL, start Docker Desktop and run `npm run db:local`. The helper creates private local database settings, starts PostgreSQL on localhost port 5433, and applies migrations. Run `npm run test:database --prefix server` for the real database concurrency check. This local setup has been completed and the test passed.

`render.yaml` proposes paid hosting for both web services and a private managed database. No hosted resources have been created. See DEPLOYMENT.md before applying it.

## Checks and production

```sh
npm run typecheck
npm test
npm run build
npm start
```

The tests exercise real HTTP routes and Socket.IO against a controlled persistence adapter. They cover authorization, concurrent claims, price decisions, repeat-safe completion, recovery token reuse, registration/login, and approved booking prices. A staging PostgreSQL and browser acceptance run is still required.

Additional regression checks:

```sh
npm run test:database --prefix server
npx --prefix client playwright install chromium
npm run test:browser --prefix client
```

Run the browser suite after building. It starts an isolated production frontend on port 3100 and uses controlled API responses to check session restoration, logout, expiry, location/map failures, manual location confirmation, and job-loading retries. The PostgreSQL suite uses the local database and real HTTP/Socket.IO for persistence, permissions, price decisions, reassignment events, and competing claims/completions. CI runs both suites. These checks do not establish Gmail delivery, live Maps access, or hosted deployment readiness.

On Windows, the browser suite can use installed Edge instead of downloading Chromium: set `PLAYWRIGHT_CHANNEL=msedge` in the shell before running it. Stop the development app before dependency upgrades or Prisma generation to avoid Windows compiler/engine file locks.

To include the real two-account browser booking/chat test, start the local PostgreSQL database and `npm run dev`, then set `RUN_LIVE_BOOKING_TESTS=1` before running the browser suite. This mode uses the local frontend on port 3000 and API on port 5000, registers temporary accounts, and removes only their records afterward. The test refuses databases outside `localhost:5433/handyman`. Maps requests are blocked in the test; booking, discovery, chat, price approval, and completion use the real local backend and database.

`npm start` runs both production services after a successful build. Configure public HTTPS URLs and WebSocket routing before deployment. `/api/health` checks the process; `/api/ready` checks required launch settings and database connectivity.

See [DEPLOYMENT.md](DEPLOYMENT.md) for migration safety, Gmail setup, hosting settings, and the live acceptance checklist. [RELEASE_REVIEW.md](RELEASE_REVIEW.md) records the original findings and current implementation status.

## Booking flow

1. Customers register and select a service category, review the displayed UGX fee, describe the work, and confirm its location.
2. Providers complete their service categories, location, and availability in their profile.
3. Eligible providers inspect approximate request details and claim a job. Acceptance shares the precise location and contact information with the assigned provider.
4. Participants chat while active work proceeds; provider location is shared while the active job page is open with permission.
5. Providers can request one additional charge at a time during work. Customers approve or decline it before completion.
6. Completion records the final total. Customers pay the provider directly. Customers can cancel before work starts; providers can release accepted jobs before starting.

## Current limits

Provider identity verification, review submission, online payment collection, payouts, and an admin console are not implemented. Public support is handled by phone and the configured support email. The information and service terms pages describe these limits. Operators must establish backups, monitoring, dispute handling, and data deletion procedures before public launch.
