-- ============================================================================
-- SCAAMS 2.0 — Initial PostgreSQL Role & Audit Protection Bootstrap (Local Dev)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'scaams_app') THEN
    CREATE ROLE scaams_app WITH LOGIN PASSWORD 'scaams_app_local_dev_only';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE scaams_dev TO scaams_app;
GRANT USAGE ON SCHEMA public TO scaams_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO scaams_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO scaams_app;
