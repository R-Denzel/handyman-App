# Public launch setup

## Hosting configuration prepared

`render.yaml` proposes two paid Node web services and a paid PostgreSQL database in Frankfurt. It generates the backend JWT secret, connects the backend to PostgreSQL over the private network, and runs versioned migrations before deployment. No hosting resources have been created and no cost has been incurred by preparing this file. Review [current Render pricing](https://render.com/pricing) before applying it.

The backend uses a paid plan because [free Render services block Gmail SMTP ports](https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports). The proposed database rejects public connections (`ipAllowList: []`). The plans and fields were checked against the [Blueprint reference](https://render.com/docs/blueprint-spec); provider-side validation is still required before provisioning. Automatic deployments are disabled so later pushes do not publish changes unexpectedly.

To deploy after approving costs:

1. Commit/push the reviewed configuration and app changes to `https://github.com/R-Denzel/handyman-App`.
2. Create a Render account, authorize that GitHub repository, and create a Blueprint from `render.yaml`.
3. Supply the prompted Gmail account/app password, sender/support email, Maps key, and public URLs. `APP_ORIGIN` and `CORS_ORIGIN` must equal the frontend HTTPS origin; `NEXT_PUBLIC_API_URL` is the backend HTTPS origin plus `/api`; `NEXT_PUBLIC_SOCKET_URL` is the backend HTTPS origin. Use the actual allocated URLs, including any unique suffixes. If those are not known at first creation, correct the values before accepting traffic and rebuild the frontend.
4. Confirm migrations complete and `/api/ready` returns 200; run the live acceptance checklist below before announcing launch.

The SMTP account and Maps key are supplied privately in Render, not committed. The blueprint uses approved UGX pricing defaults. Frankfurt is a proposed shared region, not a measured latency result; assess performance from Kampala before launch. Add backup monitoring and complete a restore rehearsal.

## Local PostgreSQL with Docker

`compose.yaml` runs PostgreSQL 16 on `127.0.0.1:5433`, with a persistent volume. Start Docker Desktop, then run:

```sh
npm run db:local
```

The helper generates a random database password in ignored `server/.env`, starts PostgreSQL, generates Prisma Client, and applies the initial migration. It does not replace an existing non-local database connection or delete database volumes. This is local development infrastructure, separate from the public database. Do not run volume-deletion commands unless intentionally discarding local data.

The Docker engine must be available; if Docker Desktop requests WSL installation, an update, or a restart, complete that prerequisite before rerunning the helper.

Local setup was completed on 27 October 2026. The real PostgreSQL integration test passed for concurrent job acceptance and competing completion requests, including the stored provider job count. Temporary test accounts/jobs were removed. To repeat it against the local database, run `npm run test:database --prefix server`. This does not replace the hosted staging/browser acceptance checks.

Launch area: Kampala, Ntinda. Minimum fee: UGX 20,000 per category. Customers pay providers directly by cash or mobile money. Support: +256 768 359818 and +256 774 861658. The support email has not been supplied yet.

## Configuration

Use a maintained Node.js LTS release satisfying Next.js 16's Node 20.9+ requirement ([official upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16)). Install with `npm ci` at the root; the existing postinstall installs both application packages. Production builds need development dependencies installed during the build stage.

Copy the environment examples into the respective environment files or hosting environment settings. Never commit actual environment files. The local `server/.env` has been supplemented with a random JWT secret and the agreed non-secret settings; database and email credentials still need to be supplied.

- `DATABASE_URL`: PostgreSQL connection string. Use a dedicated application database and database credentials.
- `JWT_SECRET`: long random secret, shared consistently across backend instances. Changing it invalidates sessions.
- `APP_ORIGIN`: public HTTPS frontend URL used in recovery links.
- `CORS_ORIGIN`: the same public frontend origin; include the scheme, omit a trailing slash.
- Frontend `NEXT_PUBLIC_API_URL`: public backend URL ending in `/api`.
- Frontend `NEXT_PUBLIC_SOCKET_URL`: public backend origin, without `/api`.
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`: browser key with billing and required APIs enabled, restricted to the frontend domains.
- `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`.
- `SMTP_USER`: the Gmail address created for the service.
- `SMTP_PASSWORD`: a Gmail app password configured privately in hosting settings. Do not use a normal Gmail login password or paste it into chat.
- `MAIL_FROM`: that Gmail address; `SUPPORT_EMAIL`: the public support address.
- The example contains all seven `PRICE_*_UGX` overrides. Approved defaults are 20000. Existing job prices are historical records and are not automatically rewritten.

Frontend environment values are included at build time: configure them before building and rebuild when they change.

## Google Maps project/key errors

`ApiProjectMapError` means Google could not resolve the key or its associated project. The app skips loading Maps when the browser key is empty or an example placeholder, and handles Google's authentication-failure callback by showing the coordinate fallback. This does not repair an invalid Cloud project.

To enable live maps, select an active project in Google Cloud, enable the Maps JavaScript API and billing, and create a browser API key in that project. Restrict the key to the Maps JavaScript API and the frontend's website referrers, including `http://localhost:3000/*` for local development and the actual HTTPS production domain. Put it in `client/.env.local` as `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, or in the frontend host's build environment. Restart development after changing it; rebuild/redeploy production because Next.js embeds public environment values at build time. If Google still cannot resolve the project/key, create a replacement key in an active project and retry after it propagates. See [Google's error reference](https://developers.google.com/maps/documentation/javascript/error-messages#api-project-map-error).

## Database migrations

For a **new empty database**:

```sh
npm run prisma:generate --prefix server
npm run prisma:deploy --prefix server
```

The initial migration is now committed and has been applied to the new local Docker database. No hosted database has been created or migrated.

For an **existing database**, back it up and inspect its schema/data first. Do not run the initial migration against pre-existing tables. If its schema exactly matches the initial migration, baseline it with `npx prisma migrate resolve --applied 20261027000000_initial` from `server`, then use migration deploy. Review historical prices before presenting old jobs as UGX; the original application had dollar-denominated prices without a currency field.

## Checks and startup

```sh
npm run typecheck
npm test
npm run build
npm start
```

Root `npm start` now runs both frontend and backend. Separate hosts can instead run the relevant package's start script. The regression tests use real HTTP and Socket.IO with a controlled persistence adapter, not PostgreSQL; they do not establish production database correctness.

Publish both services behind HTTPS with WebSocket support. Backend health is `/api/health`; readiness is `/api/ready`. Readiness returns 503 when required launch configuration or database connectivity is missing. A healthy process alone does not mean bookings and email work.

Rate limiting currently uses a per-process store and the direct client IP. If deploying behind a reverse proxy, configure a verified trusted-proxy policy before relying on IP limits; do not blindly trust arbitrary forwarded headers. Multiple backend instances require shared rate limits and a Socket.IO adapter/sticky-session configuration. Start with one backend instance until those are configured.

## Required live acceptance checks

- Register a customer and provider using separate browser sessions; verify refresh, logout, and expired-token recovery.
- Configure provider categories and a real location near Ntinda; submit a nearby job and verify acceptance, start, chat, tracking, price approval/decline, cancellation/release, and completion.
- Run the acceptance flow against a separate staging PostgreSQL database. Verify competing acceptance and repeat completion against real transactions.
- Verify denied map/location/microphone permissions and a failed backend request on phone and desktop.
- Send a real Gmail recovery email; confirm expiry, single use, and old-session invalidation.
- Confirm the public support contact, service area, information notice, service/payment terms, and actual operating process with the operator.
- Establish database backups and perform a restore rehearsal. Configure error monitoring and an owner for failed mail delivery and customer disputes.
- Review data retention/deletion practices. The application currently retains historical messages and tracking records; deletion requests are handled manually.

Public launch remains pending database/hosting configuration, the support email/Gmail credentials, live integration checks, and the operational checks above. Ratings submission, provider identity verification, online payments, payouts, and an administrator console are not implemented. Provider verification claims have been removed, and direct payment/support policies are explicit.
