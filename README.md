# Handy Man - On-Demand Handyman Services Platform

A full-stack web application connecting customers with skilled handymen in their area, featuring real-time communication, AI-powered issue categorization, and live location tracking.

## Tech Stack

- **Frontend**: Next.js 14 (App Router), React, TypeScript, Tailwind CSS
- **Backend**: Node.js, Express (JavaScript/ES Modules)
- **Database**: PostgreSQL with Prisma ORM
- **Real-time**: Socket.IO
- **Maps**: Google Maps API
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
   - Google Maps integration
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
- Google Maps API key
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

Create `server/.env` file:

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
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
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

- Plumbing: $50
- Electrical: $60
- Carpentry: $45
- Painting: $40
- Appliance Repair: $55
- HVAC: $70
- General: $35

## Development Notes

- Speech-to-text uses the browser's built-in Web Speech API (webkitSpeechRecognition)
- AI categorization uses OpenAI GPT-3.5-turbo with fallback to keyword matching
- Location tracking updates every 10 seconds when a job is active
- Socket.IO is used for real-time updates (chat, job status, location)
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

## License

MIT
