# Handyman App - AI Coding Agent Instructions

## Project Overview

**Handy Man** is a full-stack on-demand handyman services platform connecting customers with skilled service providers. The architecture splits into three layers:

- **Frontend**: Next.js 14 (App Router) + Zustand store + Socket.IO client
- **Backend**: Node.js/Express (ES Modules) with Prisma ORM
- **Database**: PostgreSQL with real-time features via Socket.IO

### Core Data Model (Prisma)

The app centers on four main entities:
- **Users**: CUSTOMER or HANDYMAN role with geolocation fields (latitude, longitude, address)
- **Jobs**: Service requests with category enum, status workflow (PENDING → ACCEPTED → IN_PROGRESS → COMPLETED), and pricing (basePrice + optional extensionPrice)
- **Messages**: Real-time chat tied to jobs and users
- **LocationUpdates**: Handyman live tracking during active jobs

Key enums: `UserRole`, `JobStatus`, `ServiceCategory` (7 types: PLUMBING, ELECTRICAL, CARPENTRY, PAINTING, APPLIANCE_REPAIR, HVAC, GENERAL), `MessageType`.

## Architecture Patterns

### Frontend (client/)

**Next.js App Router Structure**:
- Pages live in `app/` with role-based routes: `auth/`, `customer/`, `handyman/`
- No traditional `/api/` folder; external API calls go via `lib/api.ts`

**State Management**:
- Single Zustand store (`lib/store.ts`) with `useAuthStore` containing user state and token
- Token persisted to localStorage; automatically injected in all API requests via Axios interceptor
- No component state lifting; store is the single source of truth for auth

**Socket.IO Integration** (`lib/socket.ts`):
- Singleton pattern: `getSocket()` creates connection once on first call
- Rooms use `job:${jobId}` naming convention for broadcast isolation
- Used for real-time chat, job status updates, location tracking

**API Layer** (`lib/api.ts`):
- Axios instance with `NEXT_PUBLIC_API_URL` env var (defaults to `http://localhost:5000/api`)
- Request interceptor auto-adds Bearer token from localStorage
- All backend calls go through this single instance

### Backend (server/)

**Express Server Pattern** (`server.js`):
- Separate HTTP and Socket.IO servers created explicitly (`createServer` + `Server` from socket.io)
- Routes mounted at `/api/*` path; health check at `/api/health`
- CORS configured to allow frontend origin (env: `CORS_ORIGIN`)

**Authentication Middleware** (`middleware/auth.js`):
- `authenticate()` middleware: Extracts JWT from `Authorization: Bearer <token>`, verifies with `process.env.JWT_SECRET`, fetches full user from DB, attaches to `req.user`
- `authorize(...roles)` middleware: Role-gating (takes variadic role list)
- **Convention**: Always call `authenticate` before `authorize` on protected routes

**AI Service Integration** (`services/aiService.js`):
- `categorizeIssue(description)` uses OpenAI GPT-3.5-turbo to classify job descriptions into ServiceCategory enums
- Fallback to keyword matching if API fails
- Temperature 0.3 for deterministic categorization
- Always uppercase enum names (PLUMBING, ELECTRICAL, etc.)

**Location Service** (`services/locationService.js`):
- `calculateDistance(lat1, lon1, lat2, lon2)`: Haversine formula returns km
- `findNearbyHandymen(prisma, latitude, longitude, category, radiusKm=10)`: Filters by role, availability, serviceCategories array membership, and distance

**Prisma Usage**:
- Always import `import prisma from '../config/database.js'`
- Use `.select()` for explicit field projection (security + performance)
- Relations use `@relation()` with explicit field mapping (e.g., `fields: [customerId], references: [id]`)
- `onDelete: Cascade` on Messages and LocationUpdates to prevent orphans

**Service Category Pricing**:
- Min prices hardcoded in `routes/jobs.js` (PLUMBING: $50, ELECTRICAL: $60, etc.)
- Job creation always sets `basePrice` from this map before saving

## Key Development Workflows

### Setup & Running Locally

**First-time setup**:
```bash
npm install                    # Root installs concurrently + server/client deps
cd server && npm run prisma:generate
cd server && npm run prisma:migrate  # Runs pending Prisma migrations
```

**Development mode**:
```bash
npm run dev  # Runs both server (port 5000) and client (port 3000) concurrently
```

**Manual tasks**:
- `npm run dev:server` - Start Express only (port 5000)
- `npm run dev:client` - Start Next.js only (port 3000)
- `cd server && npm run prisma:studio` - Open Prisma Studio GUI

**Environment Variables**:
- Server needs: `DATABASE_URL`, `JWT_SECRET`, `OPENAI_API_KEY`, `CORS_ORIGIN` (frontend URL)
- Client needs: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL` (backend URL)

### Database Migrations

Prisma migrations are the single source of truth:
1. Modify `server/prisma/schema.prisma`
2. Run `npm run prisma:migrate` (creates migration, updates database)
3. Commit both schema and migration files to version control

### Common Modifications

**Adding a new route**:
1. Create file in `server/routes/newFeature.js`
2. Import in `server/server.js` and mount at `app.use('/api/newFeature', newFeatureRoutes)`
3. Apply `authenticate` and `authorize` middleware as needed
4. Return Prisma select projections (never raw user passwords)

**Adding Socket.IO events**:
1. Emit from backend in `server.js` with `io.to('job:${jobId}').emit('event-name', data)`
2. Listen on frontend: `getSocket().on('event-name', (data) => ...)`
3. Use room naming: `job:${id}`, `user:${id}` for broadcast isolation

**Frontend form validation**:
- No global validation library defined; handle client-side validation in components before API calls
- API errors returned as `{ error: 'message' }` JSON

## Code Style & Conventions

### Backend (JavaScript/Node)

- **Module format**: ES Modules (`import`/`export` only, no CommonJS `require`)
- **Error handling**: Try-catch blocks with console.error logging, then HTTP response codes (400, 401, 403, 404, 500)
- **Prisma queries**: Always select specific fields; never select password fields in responses
- **Env vars**: All accessed via `process.env.VAR_NAME`; no dotenv import needed in routes (handled in server.js)

### Frontend (TypeScript)

- **Styling**: Tailwind CSS only (no inline styles or CSS modules)
- **Page structure**: Each page imports and composes existing components (see `app/customer/dashboard/page.tsx`)
- **Zustand store**: Single global store; no local React state for auth

## Integration Points & External Dependencies

- **OpenAI API**: Used only in `aiService.js` for job categorization and (stub) speech-to-text
- **Google Maps API**: Loaded via `@googlemaps/js-api-loader` in components (no custom integration seen yet)
- **PostgreSQL**: Accessed exclusively through Prisma; never raw SQL
- **Socket.IO**: Backend broadcasts to rooms; frontend subscribes
- **JWT**: 7-day expiration default; signed with `process.env.JWT_SECRET`

## Debugging Tips

- Check logs: Backend logs queries/errors in dev mode (see Prisma config in `database.js`)
- Socket.IO: Server logs "Client connected" + socket ID; room joins logged in `server.js`
- Auth failures: Verify token in localStorage (`localStorage.getItem('token')`) matches `JWT_SECRET` on backend
- API calls: Use browser DevTools Network tab; Axios adds Authorization header automatically
- Database: `npm run prisma:studio` opens visual editor for live inspection

## When Modifying This Project

1. Always check which layer (frontend/backend) the feature belongs to
2. Verify Prisma schema changes before writing route handlers
3. Test Socket.IO events by emitting from backend, listening from frontend
4. Use role-based `authorize()` middleware for customer/handyman separation
5. Never commit `node_modules/` or `.env` files (use `.env.example`)
6. Run migrations in sequence (`prisma:migrate`, not manual SQL)
