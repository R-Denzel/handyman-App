# Setup Guide

This guide will help you set up the Handy Man application from scratch.

## Step 1: Prerequisites

Make sure you have the following installed:
- **Node.js** (v18 or higher) - [Download](https://nodejs.org/)
- **PostgreSQL** (v12 or higher) - [Download](https://www.postgresql.org/download/)
- **npm** (comes with Node.js)

## Step 2: Database Setup

1. Create a new PostgreSQL database:
```sql
CREATE DATABASE handyman;
```

2. Note your database credentials (username, password, host, port).

## Step 3: Environment Variables

### Backend (.env)

Create `server/.env` file:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/handyman?schema=public"
JWT_SECRET="your-super-secret-jwt-key-min-32-characters-long"
JWT_EXPIRES_IN="7d"
OPENAI_API_KEY="sk-your-openai-api-key"
PORT=5000
NODE_ENV=development
CORS_ORIGIN="http://localhost:3000"
```

**Important**: 
- Replace `username`, `password`, and database name with your PostgreSQL credentials
- Generate a strong JWT_SECRET (you can use: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
- Get your OpenAI API key from https://platform.openai.com/api-keys

### Frontend (.env.local)

Create `client/.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

**Important**:
- Get your Google Maps API key from https://console.cloud.google.com/
- Enable the following APIs: Maps JavaScript API, Geocoding API

## Step 4: Install Dependencies

From the root directory, run:

```bash
npm install
```

This will install dependencies for both the server and client.

## Step 5: Database Migration

Run Prisma migrations to create database tables:

```bash
cd server
npm run prisma:generate
npm run prisma:migrate
```

When prompted, enter a migration name (e.g., "init").

## Step 6: Start Development Servers

From the root directory:

```bash
npm run dev
```

This starts both:
- Backend server on http://localhost:5000
- Frontend Next.js app on http://localhost:3000

Or start them separately:

**Terminal 1 - Backend:**
```bash
cd server
npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd client
npm run dev
```

## Step 7: Access the Application

1. Open http://localhost:3000 in your browser
2. Register a new account (choose Customer or Handyman role)
3. If registering as a Handyman, go to Profile to set your service categories and location
4. Start using the application!

## Troubleshooting

### Database Connection Issues
- Verify PostgreSQL is running: `pg_isready`
- Check your DATABASE_URL format
- Ensure the database exists

### Port Already in Use
- Change PORT in server/.env
- Update NEXT_PUBLIC_API_URL in client/.env.local accordingly

### Prisma Errors
- Run `npm run prisma:generate` again
- Check your DATABASE_URL is correct
- Ensure Prisma CLI is installed: `npm install -g prisma`

### Google Maps Not Loading
- Verify your API key is correct
- Check API key restrictions in Google Cloud Console
- Ensure Maps JavaScript API is enabled

### OpenAI API Errors
- Verify your API key is valid
- Check you have credits in your OpenAI account
- The app will fallback to keyword matching if API fails

## Next Steps

- Read the main README.md for API documentation
- Explore the codebase structure
- Customize service categories and pricing in `server/routes/jobs.js`
- Add more features as needed!

