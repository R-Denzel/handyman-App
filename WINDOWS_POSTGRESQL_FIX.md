# Fixing PostgreSQL on Windows - PowerShell Guide

If you see `psql : The term 'psql' is not recognized`, here's how to fix it.

## Option 1: Check if PostgreSQL is Installed

First, let's check if PostgreSQL is installed but just not in PATH.

### Step 1: Check Common Installation Locations

Run these commands in PowerShell to check if PostgreSQL exists:

```powershell
# Check Program Files
Test-Path "C:\Program Files\PostgreSQL"

# Check if specific versions exist
Test-Path "C:\Program Files\PostgreSQL\14\bin\psql.exe"
Test-Path "C:\Program Files\PostgreSQL\15\bin\psql.exe"
Test-Path "C:\Program Files\PostgreSQL\16\bin\psql.exe"
```

If any of these return `True`, PostgreSQL is installed. Skip to Option 2.

If all return `False`, PostgreSQL is NOT installed. Go to Option 3.

---

## Option 2: Add PostgreSQL to PATH (If Already Installed)

### Step 1: Find PostgreSQL Installation

```powershell
# Find PostgreSQL installation directory
Get-ChildItem "C:\Program Files\PostgreSQL" -Directory
```

Look for a folder like `14`, `15`, or `16` (version number).

### Step 2: Add to PATH (Temporary - Current Session Only)

Replace `14` with your version number:

```powershell
$env:Path += ";C:\Program Files\PostgreSQL\14\bin"
```

### Step 3: Test

```powershell
psql --version
```

If this works, you'll need to add it permanently (see Step 4).

### Step 4: Add to PATH Permanently

Run PowerShell as Administrator, then:

```powershell
# Replace 14 with your version number
$postgresPath = "C:\Program Files\PostgreSQL\14\bin"
[Environment]::SetEnvironmentVariable("Path", $env:Path + ";$postgresPath", [EnvironmentVariableTarget]::User)
```

**Or do it manually:**
1. Press `Win + R`, type `sysdm.cpl`, press Enter
2. Click "Environment Variables"
3. Under "User variables", select "Path" and click "Edit"
4. Click "New" and add: `C:\Program Files\PostgreSQL\14\bin`
5. Click "OK" on all windows
6. **Close and reopen PowerShell** for changes to take effect

### Step 5: Verify in New PowerShell

Close PowerShell and open a new one, then:

```powershell
psql --version
```

---

## Option 3: Install PostgreSQL (If Not Installed)

### Step 1: Download PostgreSQL

1. Go to: https://www.postgresql.org/download/windows/
2. Click "Download the installer"
3. Download PostgreSQL 14 or newer (recommended: 14 or 15)

### Step 2: Run Installer

1. Double-click the downloaded `.exe` file
2. Click "Next" through the setup
3. **Important**: Note the installation directory (usually `C:\Program Files\PostgreSQL\14\`)
4. **Set Password**: Choose a password for the `postgres` superuser (REMEMBER THIS!)
5. Port: Keep default (5432)
6. Click "Next" and complete installation

### Step 3: Add to PATH During Installation

The installer should ask if you want to add PostgreSQL to PATH. **Check that box!**

If you already installed and didn't check it, use Option 2 to add it manually.

### Step 4: Verify Installation

Close and reopen PowerShell, then:

```powershell
psql --version
```

You should see: `psql (PostgreSQL) 14.x` or similar.

---

## Option 4: Use Full Path (Quick Fix)

If you don't want to modify PATH, you can use the full path to psql:

```powershell
# Replace 14 with your version number
& "C:\Program Files\PostgreSQL\14\bin\psql.exe" --version
```

To connect to PostgreSQL:

```powershell
& "C:\Program Files\PostgreSQL\14\bin\psql.exe" -U postgres
```

---

## Quick Diagnostic Script

Run this in PowerShell to diagnose your PostgreSQL installation:

```powershell
Write-Host "=== PostgreSQL Diagnostic ===" -ForegroundColor Cyan

# Check common locations
$paths = @(
    "C:\Program Files\PostgreSQL\14\bin\psql.exe",
    "C:\Program Files\PostgreSQL\15\bin\psql.exe",
    "C:\Program Files\PostgreSQL\16\bin\psql.exe"
)

$found = $false
foreach ($path in $paths) {
    if (Test-Path $path) {
        Write-Host "✅ Found PostgreSQL at: $path" -ForegroundColor Green
        $version = & $path --version
        Write-Host "   Version: $version" -ForegroundColor Green
        $found = $true
        break
    }
}

if (-not $found) {
    Write-Host "❌ PostgreSQL not found in common locations" -ForegroundColor Red
    Write-Host "   Please install PostgreSQL or check your installation path" -ForegroundColor Yellow
}

# Check if in PATH
try {
    $version = psql --version
    Write-Host "✅ PostgreSQL is in PATH" -ForegroundColor Green
    Write-Host "   Version: $version" -ForegroundColor Green
} catch {
    Write-Host "❌ PostgreSQL is NOT in PATH" -ForegroundColor Red
    Write-Host "   Use Option 2 above to add it to PATH" -ForegroundColor Yellow
}
```

---

## After Fixing: Create Database

Once `psql --version` works, continue with database setup:

```powershell
# Connect to PostgreSQL
psql -U postgres

# You'll be prompted for password, then see postgres=# prompt
# Then run:
```

```sql
CREATE DATABASE handyman;
\l
\q
```

---

## Alternative: Use pgAdmin (GUI Tool)

If you prefer a graphical interface:

1. Look for "pgAdmin 4" in Start Menu
2. Open it (you'll need the password you set during installation)
3. Right-click "Databases" → "Create" → "Database"
4. Name: `handyman`
5. Click "Save"

Then you can use pgAdmin for database management instead of command line.

---

## Still Having Issues?

1. **Check if PostgreSQL service is running:**
   ```powershell
   Get-Service postgresql*
   ```

2. **Start PostgreSQL service if stopped:**
   ```powershell
   Start-Service postgresql-x64-14
   ```
   (Replace `14` with your version)

3. **Check installation directory:**
   ```powershell
   Get-ChildItem "C:\Program Files" -Filter "PostgreSQL*" -Directory
   ```

4. **Try using SQL Shell (psql) from Start Menu:**
   - Search for "SQL Shell (psql)" in Start Menu
   - Press Enter 4 times for defaults
   - Enter your password


