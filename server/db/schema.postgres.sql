-- IGDMA cPanel PostgreSQL Schema (Safe & Idempotent)
-- Compatible with PostgreSQL 11+ (cPanel PostgreSQL Databases / phpPgAdmin)
-- Safe to re-run: uses CREATE TABLE IF NOT EXISTS and CREATE INDEX IF NOT EXISTS.
-- Uses TEXT for JSON payloads for maximum compatibility with restricted cPanel roles
-- and existing JSON record contracts (no PL/pgSQL triggers required).

CREATE TABLE IF NOT EXISTS "posts" (
  "id" VARCHAR(128) NOT NULL,
  "category" VARCHAR(64) NOT NULL DEFAULT '',
  "title" VARCHAR(200) NOT NULL DEFAULT '',
  "status" VARCHAR(24) NOT NULL DEFAULT 'draft',
  "published_date" VARCHAR(40) NOT NULL DEFAULT '',
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_posts_status" ON "posts" ("status");
CREATE INDEX IF NOT EXISTS "idx_posts_category" ON "posts" ("category");

CREATE TABLE IF NOT EXISTS "services" (
  "id" VARCHAR(128) NOT NULL,
  "category" VARCHAR(64) NOT NULL DEFAULT '',
  "title" VARCHAR(160) NOT NULL DEFAULT '',
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_services_enabled" ON "services" ("enabled");

CREATE TABLE IF NOT EXISTS "case_studies" (
  "id" VARCHAR(128) NOT NULL,
  "category" VARCHAR(64) NOT NULL DEFAULT '',
  "client" VARCHAR(160) NOT NULL DEFAULT '',
  "featured" BOOLEAN NOT NULL DEFAULT FALSE,
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_case_studies_enabled" ON "case_studies" ("enabled");

CREATE TABLE IF NOT EXISTS "pages" (
  "id" VARCHAR(128) NOT NULL,
  "title" VARCHAR(200) NOT NULL DEFAULT '',
  "status" VARCHAR(24) NOT NULL DEFAULT 'draft',
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_pages_status" ON "pages" ("status");

CREATE TABLE IF NOT EXISTS "popups" (
  "id" VARCHAR(128) NOT NULL,
  "name" VARCHAR(160) NOT NULL DEFAULT '',
  "enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "leads" (
  "id" VARCHAR(128) NOT NULL,
  "email" VARCHAR(200) NOT NULL DEFAULT '',
  "name" VARCHAR(160) NOT NULL DEFAULT '',
  "status" VARCHAR(40) NOT NULL DEFAULT 'new',
  "source" VARCHAR(64) NOT NULL DEFAULT 'website',
  "payload_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_leads_email" ON "leads" ("email");
CREATE INDEX IF NOT EXISTS "idx_leads_status" ON "leads" ("status");

CREATE TABLE IF NOT EXISTS "subscribers" (
  "id" VARCHAR(128) NOT NULL,
  "email" VARCHAR(200) NOT NULL DEFAULT '',
  "payload_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_subscribers_email" ON "subscribers" ("email");

CREATE TABLE IF NOT EXISTS "media" (
  "id" VARCHAR(128) NOT NULL,
  "label" VARCHAR(160) NOT NULL DEFAULT '',
  "url" VARCHAR(2048) NOT NULL DEFAULT '',
  "category" VARCHAR(64) NOT NULL DEFAULT 'Uploads',
  "alt_text" VARCHAR(200) NOT NULL DEFAULT '',
  "file_name" VARCHAR(160) NOT NULL DEFAULT '',
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_media_category" ON "media" ("category");

CREATE TABLE IF NOT EXISTS "settings" (
  "id" VARCHAR(64) NOT NULL,
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "redirects" (
  "id" VARCHAR(128) NOT NULL,
  "from_path" VARCHAR(512) NOT NULL DEFAULT '',
  "to_path" VARCHAR(1024) NOT NULL DEFAULT '',
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "link_rules" (
  "id" VARCHAR(128) NOT NULL,
  "keyword" VARCHAR(200) NOT NULL DEFAULT '',
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "not_found_logs" (
  "id" VARCHAR(128) NOT NULL,
  "path" VARCHAR(512) NOT NULL DEFAULT '',
  "hits" INTEGER NOT NULL DEFAULT 1,
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "page_events" (
  "id" VARCHAR(128) NOT NULL,
  "path" VARCHAR(512) NOT NULL DEFAULT '',
  "event_type" VARCHAR(40) NOT NULL DEFAULT 'pageview',
  "payload_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_page_events_type" ON "page_events" ("event_type");

CREATE TABLE IF NOT EXISTS "activity_logs" (
  "id" VARCHAR(128) NOT NULL,
  "action" VARCHAR(80) NOT NULL DEFAULT '',
  "payload_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "admins" (
  "id" VARCHAR(128) NOT NULL,
  "email" VARCHAR(200) NOT NULL DEFAULT '',
  "ai_role" VARCHAR(40) NOT NULL DEFAULT 'publisher',
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_admins_email" ON "admins" ("email");

CREATE TABLE IF NOT EXISTS "ai_agent_runs" (
  "id" VARCHAR(128) NOT NULL,
  "payload_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ai_versions" (
  "id" VARCHAR(128) NOT NULL,
  "payload_json" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "clients" (
  "id" VARCHAR(128) NOT NULL,
  "name" VARCHAR(200) NOT NULL DEFAULT '',
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "deals" (
  "id" VARCHAR(128) NOT NULL,
  "title" VARCHAR(200) NOT NULL DEFAULT '',
  "stage" VARCHAR(64) NOT NULL DEFAULT 'lead',
  "payload_json" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("id")
);
