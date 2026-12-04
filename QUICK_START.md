# Quick Start Guide - Step by Step

Follow these steps in order to get the Handy Man application running on your machine.

## Step 1: Install Dependencies

### 1.1 Open Terminal/Command Prompt

- **Windows**: Open PowerShell or Command Prompt
- **Mac/Linux**: Open Terminal

### 1.2 Navigate to Project Directory

```bash
cd C:\Users\lenovo\handyman
```

(Or wherever your project is located)

### 1.3 Install Root Dependencies

```bash
npm install
```

This will install `concurrently` which is used to run both server and client together.

### 1.4 Install Server Dependencies

```bash
cd server
npm install
```

Wait for installation to complete. This installs Express, Prisma, Socket.IO, and other backend dependencies.

### 1.5 Install Client Dependencies

```bash
cd ../client
npm install
```

Wait for installation to complete. This installs Next.js, React, Tailwind CSS, and other frontend dependencies.

### 1.6 Go Back to Root Directory

```bash
cd ..
```

**✅ Checkpoint**: You should see `node_modules` folders in both `server/` and `client/` directories.

---

## Step 2: Set Up PostgreSQL Database

**📖 For detailed PostgreSQL setup instructions, see `POSTGRESQL_SETUP.md`**

### 2.1 Install PostgreSQL (if not already installed)

- **Download**: https://www.postgresql.org/download/
- **Windows**: Use the Windows installer (remember the password you set!)
- **Mac**: `brew install postgresql@14` then `brew services start postgresql@14`
- **Linux**: `sudo apt-get install postgresql` then `sudo service postgresql start`

### 2.2 Connect to PostgreSQL

**Windows:**
```bash
psql -U postgres
```
(Enter your password when prompted)

**Mac/Linux:**
```bash
sudo -u postgres psql
```

### 2.3 Run SQL Commands

Once connected (you'll see `postgres=#` prompt), run:

```sql
-- Create the database
CREATE DATABASE handyman;

-- Verify it was created
\l

-- Exit PostgreSQL
\q
```

You should see `handyman` in the database list.

**✅ Checkpoint**: Database `handyman` exists in PostgreSQL.

---

## Step 3: Configure Environment Variables

### 3.1 Create Server Environment File

Navigate to the server directory:

```bash
cd server
```

Create a new file named `.env`:

**Windows (PowerShell):**
```powershell
New-Item -Path .env -ItemType File
```

**Mac/Linux:**
```bash
touch .env
```

Or create it manually using your text editor.

### 3.2 Add Server Environment Variables

Open `server/.env` in a text editor and add:

```env
DATABASE_URL="postgresql://postgres:your_password@localhost:5432/handyman?schema=public"
JWT_SECRET="your-super-secret-jwt-key-minimum-32-characters-long-change-this"
JWT_EXPIRES_IN="7d"
OPENAI_API_KEY="sk-your-openai-api-key-here"
PORT=5000
NODE_ENV=development
CORS_ORIGIN="http://localhost:3000"
CLIENT_URL="http://localhost:3000"
SMTP_HOST="smtp.example.com"
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER="your-smtp-username"
SMTP_PASS="your-smtp-password"
SMTP_FROM="Handy <no-reply@example.com>"
```

**Important**: Replace these values:
- `your_password` → Your PostgreSQL password
- `postgres` → Your PostgreSQL username (if different)
- `your-super-secret-jwt-key...` → Generate a random secret key (see below)
- `sk-your-openai-api-key-here` → Your OpenAI API key from https://platform.openai.com/api-keys
- SMTP values → Your email provider's SMTP settings. Password reset emails won't send until these are configured.

### 3.3 Generate JWT Secret (Optional but Recommended)

In a new terminal:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the output and use it as your `JWT_SECRET`.

### 3.4 Get OpenAI API Key

1. Go to https://platform.openai.com/
2. Sign up or log in
3. Navigate to API Keys: https://platform.openai.com/api-keys
4. Click "Create new secret key"
5. Copy the key (starts with `sk-`)
6. Paste it in `OPENAI_API_KEY` in your `.env` file

**Note**: You'll need credits in your OpenAI account. Free tier may have limits.

### 3.5 Get Google Maps API Key

1. Go to https://console.cloud.google.com/
2. Create a new project or select existing one
3. Enable APIs:
   - Go to "APIs & Services" > "Library"
   - Search for "Maps JavaScript API" and enable it
   - Search for "Geocoding API" and enable it
4. Create API Key:
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "API Key"
   - Copy the key
5. (Optional) Restrict the key to your domain for security

### 3.6 Create Client Environment File

Navigate to the client directory:

```bash
cd ../client
```

Create `.env.local` file:

**Windows (PowerShell):**
```powershell
New-Item -Path .env.local -ItemType File
```

**Mac/Linux:**
```bash
touch .env.local
```

### 3.7 Add Client Environment Variables

Open `client/.env.local` and add:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-google-maps-api-key-here
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

Replace `your-google-maps-api-key-here` with the Google Maps API key from step 3.5.

### 3.8 Go Back to Root

```bash
cd ..
```

**✅ Checkpoint**: You should have:
- `server/.env` file with all variables filled in
- `client/.env.local` file with all variables filled in

---

## Step 4: Run Migrations

### 4.1 Navigate to Server Directory

```bash
cd server
```

### 4.2 Generate Prisma Client

```bash
npm run prisma:generate
```

This creates the Prisma Client that will be used to interact with the database.

**Expected output**: Should complete without errors.

### 4.3 Create Database Tables

```bash
npm run prisma:migrate
```

When prompted, enter a migration name (e.g., `init` or `initial_setup`) and press Enter.

**Expected output**: 
- Creates migration files in `prisma/migrations/`
- Applies migration to database
- Should show "Migration applied successfully"

### 4.4 (Optional) Verify Tables Created

You can check your database:

```bash
npm run prisma:studio
```

This opens Prisma Studio in your browser at http://localhost:5555 where you can view your database tables.

Press `Ctrl+C` to stop Prisma Studio when done.

**✅ Checkpoint**: Database tables are created. You can verify with Prisma Studio or by checking the database directly.

---

## Step 5: Start Development Servers

### Option A: Run Both Servers Together (Recommended)

From the root directory:

```bash
npm run dev
```

This starts both:
- Backend server on http://localhost:5000
- Frontend app on http://localhost:3000

### Option B: Run Servers Separately

**Terminal 1 - Backend Server:**

```bash
cd server
npm run dev
```

You should see: `Server running on port 5000`

**Terminal 2 - Frontend Server (open a new terminal):**

```bash
cd client
npm run dev
```

You should see: `Ready on http://localhost:3000`

### 5.1 Verify Servers Are Running

1. Open your browser
2. Go to http://localhost:3000
3. You should see the Handy Man homepage
4. Check http://localhost:5000/api/health - should return `{"status":"ok"}`

**✅ Checkpoint**: Both servers are running and accessible.

---

## Step 6: Test the Application

### 6.1 Create a Customer Account

1. Go to http://localhost:3000
2. Click "Sign Up"
3. Fill in:
   - Name: Test Customer
   - Email: customer@test.com
   - Password: (choose a password)
   - Role: Customer
4. Click "Sign Up"

### 6.2 Create a Handyman Account

1. Logout (or open in incognito/private window)
2. Click "Sign Up"
3. Fill in:
   - Name: Test Handyman
   - Email: handyman@test.com
   - Password: (choose a password)
   - Role: Handyman
4. Click "Sign Up"
5. Go to Profile page
6. Add:
   - Bio: "Experienced handyman"
   - Service Categories: Select at least one (e.g., Plumbing)
   - Address: Your address
   - Click "Update Profile"

### 6.3 Create a Job Request

1. Log in as Customer
2. Click "Create New Job"
3. Describe the problem (e.g., "Leaky faucet in kitchen")
4. Select location on map
5. Click "Create Job Request"

### 6.4 Accept Job as Handyman

1. Log in as Handyman
2. You should see the job in "Available Jobs"
3. Click "View Details"
4. Click "Accept Job"

### 6.5 Test Chat and Tracking

1. As Customer: Go to job details - you should see chat and tracking
2. As Handyman: Go to job details - click "Start Job" to begin tracking
3. Send messages in the chat

**✅ Checkpoint**: Application is working! You can create jobs, accept them, chat, and track locations.

---

## Troubleshooting

### Database Connection Error

**Error**: `Can't reach database server`

**Solutions**:
- Verify PostgreSQL is running: `pg_isready` or check Services
- Check `DATABASE_URL` in `server/.env` - ensure username, password, and database name are correct
- Try connecting manually: `psql -U postgres -d handyman`

### Port Already in Use

**Error**: `Port 5000 is already in use` or `Port 3000 is already in use`

**Solutions**:
- Find what's using the port: `netstat -ano | findstr :5000` (Windows) or `lsof -i :5000` (Mac/Linux)
- Change the port in `server/.env`: `PORT=5001`
- Update `client/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:5001`

### Prisma Migration Errors

**Error**: `Migration failed` or `Table already exists`

**Solutions**:
- Reset database: `npm run prisma:migrate reset` (⚠️ This deletes all data)
- Or manually drop database and recreate: `DROP DATABASE handyman; CREATE DATABASE handyman;`

### Module Not Found Errors

**Error**: `Cannot find module '...'`

**Solutions**:
- Make sure you ran `npm install` in both `server/` and `client/` directories
- Delete `node_modules` and `package-lock.json`, then run `npm install` again

### OpenAI API Errors

**Error**: API errors when creating jobs

**Solutions**:
- Verify your API key is correct and active
- Check you have credits in your OpenAI account
- The app will fallback to keyword matching if API fails, so it should still work

### Google Maps Not Loading

**Error**: Maps don't appear or show errors

**Solutions**:
- Verify `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in `client/.env.local`
- Check API key restrictions in Google Cloud Console
- Ensure Maps JavaScript API is enabled

---

## Next Steps

- Read `README.md` for API documentation
- Explore the codebase structure
- Customize service categories and pricing in `server/routes/jobs.js`
- Add more features as needed!

Happy coding! 🚀
