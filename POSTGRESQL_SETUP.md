# PostgreSQL Setup Guide - Step by Step

This guide will walk you through setting up PostgreSQL and creating the database for the Handy Man application.

## Part 1: Install PostgreSQL

### Windows

1. **Download PostgreSQL:**
   - Go to https://www.postgresql.org/download/windows/
   - Click "Download the installer"
   - Download PostgreSQL 14 or higher

2. **Run the Installer:**
   - Double-click the downloaded file
   - Click "Next" through the setup wizard
   - Choose installation directory (default is fine)
   - Select components: Keep all checked (PostgreSQL Server, pgAdmin, Stack Builder, Command Line Tools)
   - Choose data directory (default is fine)
   - **Set password**: Enter a password for the `postgres` superuser (remember this password!)
   - Choose port: Default is 5432 (keep this)
   - Choose locale: Default is fine
   - Click "Next" to install
   - Wait for installation to complete
   - Uncheck "Launch Stack Builder" (we don't need it)
   - Click "Finish"

3. **Verify Installation:**
   - Open Command Prompt or PowerShell
   - Type: `psql --version`
   - You should see the version number

### Mac (using Homebrew)

1. **Install Homebrew** (if not already installed):
   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```

2. **Install PostgreSQL:**
   ```bash
   brew install postgresql@14
   ```

3. **Start PostgreSQL:**
   ```bash
   brew services start postgresql@14
   ```

4. **Verify Installation:**
   ```bash
   psql --version
   ```

### Linux (Ubuntu/Debian)

1. **Update package list:**
   ```bash
   sudo apt update
   ```

2. **Install PostgreSQL:**
   ```bash
   sudo apt install postgresql postgresql-contrib
   ```

3. **Start PostgreSQL service:**
   ```bash
   sudo service postgresql start
   ```

4. **Verify Installation:**
   ```bash
   psql --version
   ```

---

## Part 2: Connect to PostgreSQL

### Windows

**Option A: Using Command Prompt/PowerShell**

1. Open Command Prompt or PowerShell
2. Navigate to PostgreSQL bin directory (usually):
   ```bash
   cd "C:\Program Files\PostgreSQL\14\bin"
   ```
3. Connect as postgres user:
   ```bash
   psql -U postgres
   ```
4. Enter your password when prompted

**Option B: Using SQL Shell (psql)**

1. Search for "SQL Shell (psql)" in Start Menu
2. Press Enter 4 times (for default values)
3. Enter your password when prompted

### Mac/Linux

1. **Connect as postgres user:**
   ```bash
   sudo -u postgres psql
   ```

   Or if you created your own PostgreSQL user:
   ```bash
   psql -U your_username
   ```

2. You should see the PostgreSQL prompt: `postgres=#`

---

## Part 3: SQL Commands to Create Database

Once you're connected to PostgreSQL (you'll see the `postgres=#` prompt), run these SQL commands:

### Step 1: Check Current Databases

```sql
\l
```

This lists all existing databases. You should see `postgres`, `template0`, `template1`.

### Step 2: Create the Handyman Database

```sql
CREATE DATABASE handyman;
```

**Expected output:** `CREATE DATABASE`

### Step 3: Verify Database Was Created

```sql
\l
```

You should now see `handyman` in the list of databases.

### Step 4: Connect to the Handyman Database (Optional)

```sql
\c handyman
```

The prompt should change to `handyman=#` indicating you're now connected to the handyman database.

### Step 5: Check Tables (They'll be empty for now)

```sql
\dt
```

This will show "Did not find any relations" because we haven't run migrations yet. That's fine!

### Step 6: Exit PostgreSQL

```sql
\q
```

---

## Part 4: Verify Database Connection from Application

After setting up your `.env` file, you can test the connection:

### Test Connection Command

**Windows (PowerShell):**
```powershell
cd server
node -e "require('dotenv').config(); const { PrismaClient } = require('@prisma/client'); const prisma = new PrismaClient(); prisma.$connect().then(() => { console.log('✅ Database connected successfully!'); process.exit(0); }).catch(err => { console.error('❌ Connection failed:', err.message); process.exit(1); });"
```

**Mac/Linux:**
```bash
cd server
node -e "require('dotenv').config(); const { PrismaClient } = require('@prisma/client'); const prisma = new PrismaClient(); prisma.\$connect().then(() => { console.log('✅ Database connected successfully!'); process.exit(0); }).catch(err => { console.error('❌ Connection failed:', err.message); process.exit(1); });"
```

Or simply run the Prisma commands (which will test the connection):

```bash
cd server
npm run prisma:generate
npm run prisma:migrate
```

---

## Part 5: Complete SQL Reference

Here are all useful SQL commands for PostgreSQL:

### Database Management

```sql
-- List all databases
\l

-- Create a new database
CREATE DATABASE database_name;

-- Drop (delete) a database (⚠️ CAREFUL!)
DROP DATABASE database_name;

-- Connect to a database
\c database_name

-- Show current database
SELECT current_database();
```

### Table Management (After Migrations)

```sql
-- List all tables in current database
\dt

-- Describe a table structure
\d table_name

-- List all columns in a table
\d+ table_name

-- Show all data in a table
SELECT * FROM table_name;

-- Count rows in a table
SELECT COUNT(*) FROM table_name;
```

### User Management (Advanced - Optional)

```sql
-- Create a new user
CREATE USER username WITH PASSWORD 'password';

-- Grant privileges to user
GRANT ALL PRIVILEGES ON DATABASE handyman TO username;

-- List all users
\du

-- Change user password
ALTER USER username WITH PASSWORD 'new_password';
```

### Useful Commands

```sql
-- Show version
SELECT version();

-- Show current user
SELECT current_user;

-- Show current time
SELECT NOW();

-- Exit PostgreSQL
\q

-- Get help
\?
```

---

## Part 6: Common Issues and Solutions

### Issue 1: "psql: command not found"

**Windows Solution:**
- Add PostgreSQL to PATH:
  1. Find PostgreSQL bin directory (usually `C:\Program Files\PostgreSQL\14\bin`)
  2. Add it to Windows PATH environment variable
  3. Restart Command Prompt

**Mac/Linux Solution:**
```bash
# Check if PostgreSQL is installed
which psql

# If not found, add to PATH
export PATH="/usr/local/pgsql/bin:$PATH"
```

### Issue 2: "Password authentication failed"

**Solution:**
- Make sure you're using the correct password
- Try resetting the password (see below)
- Or create a new user with a known password

### Issue 3: "Database already exists"

**Solution:**
```sql
-- Check if it exists
\l

-- If it exists and you want to recreate it:
DROP DATABASE handyman;
CREATE DATABASE handyman;
```

⚠️ **Warning:** This will delete all data!

### Issue 4: "Permission denied"

**Solution:**
- Make sure you're connecting as the `postgres` superuser
- On Mac/Linux, use `sudo -u postgres psql`
- Or grant permissions to your user

### Issue 5: Reset PostgreSQL Password (Windows)

1. Open `pg_hba.conf` file (usually in `C:\Program Files\PostgreSQL\14\data\`)
2. Change authentication method from `md5` to `trust` for local connections
3. Restart PostgreSQL service
4. Connect without password: `psql -U postgres`
5. Change password:
   ```sql
   ALTER USER postgres WITH PASSWORD 'new_password';
   ```
6. Change `pg_hba.conf` back to `md5`
7. Restart PostgreSQL service

---

## Part 7: Quick Setup Script

If you want to automate the setup, here's a complete SQL script:

### Create `setup_database.sql`

```sql
-- Connect to PostgreSQL as superuser first, then run:

-- Create database
CREATE DATABASE handyman;

-- Connect to the new database
\c handyman

-- (Tables will be created by Prisma migrations, not here)
```

**Run the script:**
```bash
psql -U postgres -f setup_database.sql
```

Or copy and paste the commands directly into psql.

---

## Part 8: Check Connection String Format

Your `DATABASE_URL` in `server/.env` should look like:

```
postgresql://username:password@host:port/database?schema=public
```

**Examples:**

```env
# Default local setup
DATABASE_URL="postgresql://postgres:mypassword@localhost:5432/handyman?schema=public"

# Custom user
DATABASE_URL="postgresql://myuser:mypassword@localhost:5432/handyman?schema=public"

# Remote database
DATABASE_URL="postgresql://user:pass@example.com:5432/handyman?schema=public"
```

---

## Next Steps

After setting up PostgreSQL and creating the database:

1. ✅ Database created
2. ✅ Update `server/.env` with your `DATABASE_URL`
3. ✅ Run Prisma migrations to create tables
4. ✅ Start the application

Continue with the main setup guide for the remaining steps!


