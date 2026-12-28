# Handy Man - On-Demand Handyman Services Platform

A full-stack web application connecting customers with skilled handymen in their area, featuring real-time communication, AI-powered issue categorization, and live location tracking.

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React, TypeScript, Tailwind CSS
- **Backend**: Node.js, Express (JavaScript/ES Modules)
- **Database**: PostgreSQL with Prisma ORM
- **Real-time**: Socket.IO
- **Maps**: MapLibre GL with OpenStreetMap data from OpenFreeMap (no API key)
- **AI**: OpenAI API (GPT for categorization), Browser Web Speech API (speech-to-text)
- **Authentication**: JWT

## Features

1. **User Authentication**
   - Customer and Handyman registration/login
   - JWT-based authentication
   - Role-based access control

2. **Job Management**
   - Create job requests with text or voice description
   - AI-powered issue categorization
   - Find nearby handymen based on location and service category
   - Job status tracking (Pending, Accepted, In Progress, Completed)

3. **Pricing System**
   - Minimum service fee per category
   - Handyman can request price extensions
   - Customer approval required for extensions

4. **Real-time Features**
   - Live chat between customer and handyman
   - Real-time job status updates
   - Live location tracking during job execution

5. **Geolocation**
   - Light and dark street map with zoom, recentre and full screen
   - Location-based handyman discovery
   - Live tracking visualization

## Project Structure

```
handyman/
├── server/                 # Express backend
│   ├── config/            # Database and configuration
│   ├── middleware/        # Auth middleware
│   ├── routes/            # API routes
│   ├── services/          # Business logic (AI, location)
│   ├── prisma/            # Prisma schema and migrations
│   └── server.js          # Express server entry point
├── client/                # Next.js frontend
│   ├── app/               # Next.js app router pages
│   ├── components/        # React components
│   └── lib/               # Utilities and API client
└── package.json           # Root package.json
```

## Setup Instructions

### Prerequisites

- Node.js 18+ and npm
- PostgreSQL database
- OpenAI API key

### Installation

1. **Clone the repository and install dependencies:**

```bash
npm install
```

This will install dependencies for both server and client.

2. **Set up the database:**

Create a PostgreSQL database and update the connection string in `server/.env`:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/handyman?schema=public"
```

3. **Generate Prisma client and run migrations:**

```bash
cd server
npm run prisma:generate
npm run prisma:migrate
```

4. **Configure environment variables:**

Copy the examples and fill in your values: `server/.env.example` to `server/.env`, and `client/.env.example` to `client/.env.local`. The OpenAI and SMTP keys are optional, and the map needs no key.

Then seed the service categories (and, optionally, development test accounts):

```bash
cd server
npm run prisma:seed
```

The seeded minimum fees are placeholders, not validated prices. Replace them before a pilot.

For reference, `server/.env` looks like this:

```env
DATABASE_URL="postgresql://user:password@localhost:5432/handyman?schema=public"
JWT_SECRET="your-super-secret-jwt-key-change-this-in-production"
JWT_EXPIRES_IN="7d"
OPENAI_API_KEY="your-openai-api-key"
PORT=5000
NODE_ENV=development
CORS_ORIGIN="http://localhost:3000"
```

Create `client/.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

5. **Start the development servers:**

From the root directory:

```bash
npm run dev
```

This will start both:
- Backend server on http://localhost:5000
- Frontend Next.js app on http://localhost:3000

Or start them separately:

```bash
# Terminal 1 - Backend
cd server
npm run dev

# Terminal 2 - Frontend
cd client
npm run dev
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/google` - Google web client ID, or null when Google sign-in is off
- `POST /api/auth/google` - Sign in, sign up or link an account with a Google ID token
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/location` - Update user location

### Jobs
- `POST /api/jobs` - Create job (Customer)
- `GET /api/jobs` - Get user's jobs
- `GET /api/jobs/:id` - Get job details
- `GET /api/jobs/:id/handymen` - Get nearby handymen for job
- `POST /api/jobs/:id/accept` - Accept job (Handyman)
- `POST /api/jobs/:id/reject` - Reject job (Handyman)
- `POST /api/jobs/:id/start` - Start job (Handyman)
- `POST /api/jobs/:id/complete` - Complete job (Handyman)
- `POST /api/jobs/:id/request-extension` - Request price extension (Handyman)
- `POST /api/jobs/:id/approve-extension` - Approve extension (Customer)

### Messages
- `GET /api/messages/job/:jobId` - Get messages for job
- `POST /api/messages` - Send message

### Handymen
- `GET /api/handymen/:id` - Get handyman profile
- `PUT /api/handymen/:id` - Update handyman profile

### Location
- `POST /api/location/job/:jobId/update` - Update handyman location
- `GET /api/location/job/:jobId` - Get location updates

## Database Schema

The application uses the following main models:

- **User**: Customers and handymen with role-based fields
- **Job**: Job requests with status, pricing, and location
- **Message**: Chat messages between users
- **LocationUpdate**: Real-time location tracking data

See `server/prisma/schema.prisma` for the complete schema.

## Service Categories & Minimum Prices

Minimum fees per category are stored in the `service_category_configs` table and seeded by `npm run prisma:seed`. Prices are in Ugandan shillings (UGX). The seeded values are development placeholders, not validated market rates. Categories: Plumbing, Electrical, Carpentry, Painting, Appliance Repair, Heating and cooling (HVAC), Tiling, Tailoring, General.

## Development Notes

- Speech-to-text uses the browser's built-in Web Speech API (webkitSpeechRecognition)
- AI categorization uses OpenAI GPT-3.5-turbo with fallback to keyword matching
- Trip location sharing is opt-in: the handyman turns it on after accepting a job. It sends a position every 10 seconds and stops when the job starts, after 2 hours, or when turned off. Stored positions are deleted when sharing stops or the job starts or completes.
- Socket.IO is used for real-time updates (chat, job status, location). Where WebSockets are not available (Vercel), the client polls the same endpoints every 5 seconds instead
- The server uses ES modules (type: "module" in package.json)
- All server files use .js extension with ES6 import/export syntax

## Production Deployment

Before deploying to production:

1. Set strong `JWT_SECRET`
2. Configure proper CORS origins
3. Set up environment variables securely
4. Run database migrations in production
5. Configure proper error logging and monitoring
6. Set up HTTPS for secure connections
7. Implement rate limiting for API endpoints
8. Add input validation and sanitization

## iOS and Android apps

The client also ships as native iOS and Android apps (Capacitor). See [MOBILE.md](MOBILE.md).

## Google sign-in

Set `GOOGLE_CLIENT_ID` on the server to the web client ID from Google Cloud (Google Auth Platform > Clients). The button appears on the sign-in and sign-up pages only when it is set. The client secret is not used.

- Every web address that shows the button must be listed under the client's **Authorised JavaScript origins** (for local use, both `http://localhost` and `http://localhost:3000`). Vercel preview addresses are not listed, so the button does not work there.
- The Google app is published (Google Auth Platform > Audience shows **In production**), so any Google account can sign in. If it is switched back to **Testing**, only the listed test users can.
- If an email already has a password account, the person enters that password once to connect Google. Registration does not verify emails, so linking without it could hand someone an account another person opened.
- The Android app uses the same web client ID through a native plugin, and also needs an Android client in the same Google Cloud project. See [MOBILE.md](MOBILE.md#google-sign-in-on-android). The iPhone app shows no Google button until Sign in with Apple is added.

## Privacy, safety and store rules

- Public pages: `/privacy`, `/terms` and `/delete-account` (the web link Google Play asks for). The operator's name, address and email are in `client/lib/legal.ts`. Keep the policy true to the code: update it, `LEGAL_UPDATED` and the store privacy forms together.
- When the terms change in a way that matters, change `TERMS_VERSION` in both `client/lib/legal.ts` and `server/config/legal.js`. Everyone is asked to agree again before they can post.
- Deleting an account empties the user row and cancels or releases its open jobs. It cannot be undone.
- User reports are saved in the `reports` table (set `resolvedAt` when handled) and deleted after 12 months. Set `SUPPORT_EMAIL`, with the `SMTP_*` values, to get an email for each one. There is no admin screen yet, so someone must check the table.
- The abusive-language filter (`server/services/contentFilter.js`) is short and English only.

## Deploying on Vercel

`vercel.json` at the repo root deploys the app as one Vercel project with two services on one domain: `client` (Next.js) serves everything, and `server` (Express) serves `/api/*`. Because they share a domain, the browser calls `/api` directly and no CORS or API URL setting is needed.

1. **Database:** create a hosted Postgres (for example Neon or Supabase) and use its pooled connection string as `DATABASE_URL`.
2. **Environment variables** (Vercel project settings): `DATABASE_URL`, `JWT_SECRET`, and optionally `GOOGLE_CLIENT_ID`, `OPENAI_API_KEY`, the `SMTP_*` values, `CLIENT_URL` (your deployed address, for password reset links) and `OSRM_URL`.
3. **Migrations:** Vercel does not run them. Run `npx prisma migrate deploy` in `server/` from your machine with `DATABASE_URL` pointing at the hosted database (use the direct, non-pooled address if your provider gives one), and `npm run prisma:seed` once for the category fees.
4. **Real-time:** serverless functions cannot hold WebSockets, so the deployed app polls instead. Intervals are in `client/lib/realtime/config.ts`: about 4 to 6 seconds for a job being watched, 3 seconds for an open chat, 5 seconds for a shared trip position, and 5 seconds (handyman) or 8 seconds (customer) for the jobs list. Polling only runs for screens that are open, stops while the tab is hidden (and catches up when you return), slows down after 2 minutes of no activity, backs off after errors, and skips finished jobs. To move to Socket.IO on a long-running server, or to Ably or Pusher, set `NEXT_PUBLIC_SOCKET_URL` or add a client in `client/lib/realtime/index.ts`; the server publishes every live event through `server/services/realtime.js`, so routes and screens don't change.
5. Run all services locally with `vercel dev`.

## License

MIT
