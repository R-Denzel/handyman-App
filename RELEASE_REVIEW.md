# Release readiness review

## Verified follow-up — 19 November 2026

This follow-up checked source behavior and reran checks; the October notes below are historical and do not override these results.

Fixed customer room eviction after provider release: only the former provider's sockets leave the job room. Regression tests now verify continued customer updates through release and reassignment, using both simulated persistence and local PostgreSQL. Job creation immediately offers a manual location, bounds automatic lookup to ten seconds, requires location confirmation, and prevents a late lookup from overwriting a chosen location. Customer/provider job pages distinguish failed loading from missing or forbidden jobs and offer retries. Tracking errors have a separate message and retry action.

The production build exposed Next.js security advisories affecting the previous installed version. Next.js was updated to 16.4.6; the client installation audit reported zero known vulnerabilities. The full production build completed successfully after the update.

Checks actually completed in this session:

- `npm test`: five backend HTTP/Socket.IO regression tests passed. The opt-in database test is intentionally skipped by this command.
- `npm run test:database --prefix server`: the expanded real-PostgreSQL test passed, including competing claims/completion, persisted chat, access restrictions, price approval/decline, tracking permissions, and customer socket updates after release/reassignment.
- `npm run typecheck`: passed. The final production build also completed its TypeScript check.
- `npm run build`: passed on the final application changes.
- `PLAYWRIGHT_CHANNEL=msedge npm run test:browser --prefix client` (environment variable set using PowerShell syntax on Windows): six browser tests passed against the production frontend. They cover direct session restoration, refresh/logout/expiry, stalled and denied location, late-location overwrites, map failures, customer/provider retries, and a phone viewport. API responses and map failures are controlled by the tests; this is not a live external-integration acceptance run.
- `npm run db:local`: passed after stopping the development processes that had locked the Prisma engine on Windows.

`.github/workflows/verify.yml` now defines build, backend, isolated PostgreSQL, and Chromium browser checks. It has not been executed on GitHub in this session.

Remaining external launch gates: Gmail SMTP/support email and the Maps key are absent locally; real email delivery and live Maps access were not verified. Hosted staging/production, HTTPS/proxy configuration, backup/restore rehearsal, monitoring, and operator procedures remain separate launch requirements. This follow-up does not certify a deployed public service.

## Implementation update — 27 October 2026

Hosting follow-up: Docker PostgreSQL 16 is now running locally at port 5433 with privately generated credentials, and the initial migration has been applied to that new database. `compose.yaml` and `npm run db:local` make setup repeatable. `render.yaml` proposes paid web/database infrastructure; no hosted resources have been created. The owner has not yet selected/connected a hosting account. The original missing local database gate below has therefore been resolved; public database/hosting and live service checks remain outstanding.

The additional real-PostgreSQL integration test passed: competing job claims produce one winner, competing completion requests increment the stored provider job count once, and temporary test records are cleaned up. Hosted PostgreSQL, browser, Maps, and Gmail acceptance checks remain pending.

The findings below are the original audit, not a list of remaining unfixed defects. The subsequent implementation addresses authenticated API calls and session restoration; provider discovery and atomic acceptance; server-authorized sockets and broadcasts; chat payloads; job-state and repeat-completion guards; extension approval/decline; cancellation/release; profile privacy; request validation and per-process limits; tracking cleanup; map/location failure handling; versioned migrations; and password recovery with session revocation.

Product decisions confirmed by the owner: public launch in Kampala, Ntinda; UGX 20,000 minimum in each category; cash/mobile money paid directly to the handyman; support numbers +256768359818 and +256774861658; Gmail SMTP, with the actual email account still to be created. The customer booking screen now shows category and fee before submission. Provider verification claims were removed. Privacy/service information and public contacts were added.

The frontend was upgraded to Next.js 16/React 19 and both package dependency trees reported zero known vulnerabilities after updates. The final production build passed. Five regression tests passed, covering real HTTP and sockets with a controlled persistence adapter: booking/authorization/pricing/completion, release/cancellation, password reset/session revocation, registration/login, and UGX booking validation. Actual PostgreSQL concurrency, browser interactions, Gmail delivery, and live Maps integration remain unverified.

**Remaining public-launch gates:** database and hosting configuration, Gmail credentials/support email, staging/browser acceptance, backups/restore, monitoring, and an agreed support/dispute/deletion process. Local `DATABASE_URL` is missing; a random local JWT secret and known configuration defaults have been added without exposing secrets. No database migration was applied. Historical dollar-priced jobs need review before any existing database is presented with UGX labels. See `DEPLOYMENT.md`.

## Original audit

Reviewed 27 October 2026. Scope: repository source, package scripts, database schema, and local build/type checks. No source fixes made during this review. Live database, browser flows, deployed infrastructure, and external service credentials were not verified.

## Assessment

This is an MVP foundation, with customer and handyman screens and backend routes for the intended features. It is not ready to hand over as a finished product: the booking journey has several disconnected steps and the client currently fails TypeScript checking.

## Release blockers, in priority order

| Priority | Finding and evidence | Required outcome |
| --- | --- | --- |
| P0 | `client/lib/api.ts` has no request interceptor supplying the Bearer token required by `server/middleware/auth.js`. | Authenticated jobs, profile, chat, and tracking requests work after login. |
| P0 | `client/lib/store.ts` saves only a token to localStorage, initializes user to null, and has no session restoration. Protected pages immediately redirect when user is null. | Refreshing or directly opening a protected page restores the session through `/auth/me`; expired sessions return to login. |
| P0 | `server/routes/jobs.js` lists only jobs belonging to the current user. A new handyman cannot see unassigned pending jobs, and the single-job route also denies access before assignment. | Eligible handymen can discover and inspect appropriate pending jobs while customer details remain appropriately restricted. |
| P0 | Customer job page `selectHandyman` only changes local state and shows a notification alert; no request is saved or delivered. | Selecting a handyman creates a real invitation/assignment flow, or the UI consistently uses an open job board with no false invitation claim. |
| P0 | TypeScript fails: handyman dashboard uses `job.handyman` without declaring it; Map lacks Google Maps types. | Type check and production build both pass. |
| P0 | `server/server.js` allows unauthenticated sockets to join arbitrary job rooms and relay arbitrary messages, locations, and status events. | Authenticate socket connections, authorize each room membership, and emit updates from validated server operations. |
| P0 | Chat emits `{ jobId, message }`, server relays that wrapper, but receiving UI expects a message with `sender.name`. | Two separate users exchange messages without refresh or rendering errors. |
| P0 | Job pages listen for status changes, but the job mutation routes never broadcast them. | Accept, start, complete, and price decisions update both participants reliably. |
| P1 | Extension requests are offered to handymen during `IN_PROGRESS`, but customer approval is displayed only during `ACCEPTED`. Approval uses presence of `finalPrice` rather than an explicit decision state. | A consistent pending/approved/declined price-change flow, including rules for replacement requests and completion. |
| P1 | Accept reads and then updates without a conditional claim; complete has no required prior state and increments totalJobs on every call. Reject can act on an assigned job regardless of state and leaves it REJECTED/unassigned. | Atomic acceptance, legal state transitions, repeat-safe completion and statistics, and a coherent decline/reopen flow. |
| P1 | Backend validation is mostly presence checks. Zero coordinates are rejected by truthiness checks, while coordinate ranges, lengths, enums, and price types lack consistent validation. | Validate every write and query, return actionable 400 errors, accept valid zero coordinates, and limit abusive requests. |
| P1 | Tracking begins only on acceptance, uses interval state captured by an earlier effect, and does not explicitly stop at completion. | Tracking resumes for active jobs after refresh, cleans up on navigation, and stops for finished jobs. |
| P1 | Public handyman profile endpoint returns email, phone, precise coordinates, and address without authentication. | Define public profile fields and restrict precise location/contact access to appropriate participants. |
| P1 | No migration files exist; `.gitignore` explicitly ignores Prisma migrations. Root start launches backend only. README API URL example omits `/api` although the client uses the value directly. | Versioned migrations, reproducible installation, correct environment examples, and documented startup for both production services. |

## Product gaps to scope before handover

- Customer cancellation and handyman decline/reassignment, with clear policies for active jobs.
- Password reset and account recovery; stronger registration validation and email normalization.
- A clear payment policy. There is pricing but no payment, receipt, refund, or payout model. Cash/offline settlement may be sufficient if explicitly agreed and presented honestly.
- Ratings are displayed/stored on users, but there is no review submission model or route.
- No administrator role or dispute/support workflow. At minimum, establish a support contact and operating process for a controlled pilot.
- No provider verification workflow despite the login page advertising “Verified Pros.” Implement verification or remove that claim.
- Replace the placeholder support phone number; decide supported region, currency, service prices, and service radius.
- Location permission denial silently defaults customer jobs to San Francisco; unsupported geolocation leaves the page loading. Offer explicit manual selection and useful map/API failure states.
- Several load failures are only logged to the console. Add visible error/retry states, including an explicit no-nearby-handymen result.
- Verify phone layouts, keyboard navigation, form labels, loading states, and map/microphone permission handling in supported browsers.
- Database backup/restore, deployment monitoring, HTTPS, and an incident/support owner must be established for a public launch.

## Deadline plan

Assume a Friday, 30 October handover; use the weekend for additional pilot hardening if available. This is a proposed sequence, not a guarantee of delivery.

1. **Tuesday 27 October:** repair type errors, authenticated API calls, session restoration, and decide the booking/assignment model. Confirm whether handover means a demonstration, controlled pilot, or public launch.
2. **Wednesday 28 October:** complete discovery, selection/acceptance, state transitions, cancellation/decline, and extension approval. Add focused integration checks for competing acceptance and repeated completion.
3. **Thursday 29 October:** secure sockets, fix chat/event payloads, implement server broadcasts and tracking lifecycle; test using two separate browser sessions. Prepare migrations, deployment configuration, and demo data.
4. **Friday 30 October:** deploy to staging, run the acceptance checklist, fix failures, and prepare handover instructions and a list of explicitly deferred features.

Prioritize a reliable booking journey over extra AI features or visual redesign. Payments, reviews, and admin tooling can be deferred only if the recipient agrees to a narrower release. Public launch should wait until security and operational blockers are resolved.

## Acceptance checklist

- [ ] Clean checkout installs, generates Prisma client, migrates a new database, and starts both services using documented commands.
- [ ] TypeScript check and production build succeed.
- [ ] Customer and handyman can register, log in, refresh, log out, and recover correctly from expired tokens.
- [ ] Handyman completes category/location onboarding and discovers eligible requests.
- [ ] Customer creates a job and a handyman can view/accept it through the agreed workflow.
- [ ] Two handymen cannot both claim one request.
- [ ] Both participants receive status changes and chat messages immediately; refreshing preserves saved state.
- [ ] A third account and an unauthenticated socket cannot access another job's chat or tracking.
- [ ] Handyman requests extra cost while working; customer approves or declines; both see the correct final price.
- [ ] Completion cannot be repeated to inflate job totals or bypass the required state.
- [ ] Cancellation/decline leaves each participant with a clear next action.
- [ ] Location tracks only active work, resumes appropriately, stops afterward, and handles denied permissions.
- [ ] Invalid input, unavailable maps/AI, database errors, and empty results produce usable responses.
- [ ] Staging works on a phone and desktop with real configured service keys and HTTPS.
- [ ] Handover includes URL, setup instructions, agreed scope, support contact, backup instructions, and known limitations.

## Checks performed

- `npx tsc --noEmit` in `client`: failed with seven errors concerning the handyman dashboard type and Google Maps namespace.
- `npm run build`: reached optimized production build, then repeatedly failed to fetch Inter from Google Fonts because the environment refused the network connection. The process returned exit code 0 despite these messages; this is not evidence of a successful deployable build. Recheck with network access or a locally supplied font after fixing the TypeScript errors.
- No automated test script or CI workflow was found in the inspected package manifests/repository files.
- Environment files are ignored and were not printed or inspected for credentials. External credentials and live integrations are unverified.
