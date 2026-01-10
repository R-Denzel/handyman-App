-- PostgreSQL Setup Script for Handy Man Application
-- Run this script to create the database
-- Usage: psql -U postgres -f setup_database.sql

-- Create the handyman database
CREATE DATABASE handyman;

-- Connect to the new database (optional - you can do this manually)
-- \c handyman

-- Note: Tables will be created automatically by Prisma migrations
-- Run: npm run prisma:migrate (after setting up .env file)

-- Verify the database was created
\l

-- Exit
-- \q


