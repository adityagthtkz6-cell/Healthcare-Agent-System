-- HealthOS Database Initialization
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Create indexes for full-text search after tables are created by SQLAlchemy
-- These run after initial table creation via migrations
