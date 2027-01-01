import type { MysqlBackupSnapshot } from './mysqlExport';

function escapePgString(raw: string): string {
  return raw.replace(/\u0000/g, '').replace(/'/g, "''");
}

function pgVal(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return `'${escapePgString(String(val))}'`;
}

function str(record: Record<string, unknown>, key: string, maxLen = 200): string {
  const v = record[key];
  return typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, maxLen) : '';
}

function boolVal(record: Record<string, unknown>, key: string, fallback = false): boolean {
  const v = record[key];
  return typeof v === 'boolean' ? v : fallback;
}

function intNum(record: Record<string, unknown>, key: string, fallback = 0): number {
  const v = record[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
}

export const POSTGRES_SCHEMA_SQL = `-- IGDMA cPanel PostgreSQL Schema (Safe & Idempotent)
-- Compatible with PostgreSQL 11+ (cPanel PostgreSQL Databases / phpPgAdmin)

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
`;

export function buildPostgresDumpSql(snapshot: MysqlBackupSnapshot): string {
  const lines: string[] = [
    `-- IGDMA Full cPanel PostgreSQL / phpPgAdmin Export`,
    `-- Generated: ${new Date().toISOString()}`,
    `-- Safe to re-import: uses CREATE TABLE IF NOT EXISTS and ON CONFLICT ("id") DO UPDATE`,
    '',
    'BEGIN;',
    '',
    POSTGRES_SCHEMA_SQL,
    '',
  ];

  const emitUpsert = (
    table: string,
    cols: string[],
    values: unknown[],
    updateCols: string[],
    touchUpdatedAt = true
  ) => {
    const colList = cols.map((c) => `"${c}"`).join(', ');
    const valList = values.map((v) => pgVal(v)).join(', ');
    const updParts = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`);
    if (touchUpdatedAt) {
      updParts.push('"updated_at" = CURRENT_TIMESTAMP');
    }
    lines.push(
      `INSERT INTO "${table}" (${colList}) VALUES (${valList}) ON CONFLICT ("id") DO UPDATE SET ${updParts.join(', ')};`
    );
  };

  snapshot.posts.forEach((p) => {
    const id = str(p, 'id', 128);
    if (!id) return;
    emitUpsert(
      'posts',
      ['id', 'category', 'title', 'status', 'published_date', 'payload_json'],
      [id, str(p, 'category', 64), str(p, 'title', 200), str(p, 'status', 24) || 'published', str(p, 'publishedDate', 40), JSON.stringify(p)],
      ['category', 'title', 'status', 'published_date', 'payload_json']
    );
  });

  snapshot.services.forEach((s) => {
    const id = str(s, 'id', 128);
    if (!id) return;
    emitUpsert(
      'services',
      ['id', 'category', 'title', 'enabled', 'payload_json'],
      [id, str(s, 'category', 64), str(s, 'title', 160), boolVal(s, 'enabled', true), JSON.stringify(s)],
      ['category', 'title', 'enabled', 'payload_json']
    );
  });

  snapshot.caseStudies.forEach((c) => {
    const id = str(c, 'id', 128);
    if (!id) return;
    emitUpsert(
      'case_studies',
      ['id', 'category', 'client', 'featured', 'enabled', 'payload_json'],
      [id, str(c, 'category', 64), str(c, 'client', 160), boolVal(c, 'featured', false), boolVal(c, 'enabled', true), JSON.stringify(c)],
      ['category', 'client', 'featured', 'enabled', 'payload_json']
    );
  });

  snapshot.pages.forEach((p) => {
    const id = str(p, 'id', 128);
    if (!id) return;
    emitUpsert(
      'pages',
      ['id', 'title', 'status', 'payload_json'],
      [id, str(p, 'title', 200), str(p, 'status', 24) || 'draft', JSON.stringify(p)],
      ['title', 'status', 'payload_json']
    );
  });

  snapshot.popups.forEach((p) => {
    const id = str(p, 'id', 128);
    if (!id) return;
    emitUpsert(
      'popups',
      ['id', 'name', 'enabled', 'priority', 'payload_json'],
      [id, str(p, 'name', 160), boolVal(p, 'enabled', false), intNum(p, 'priority', 0), JSON.stringify(p)],
      ['name', 'enabled', 'priority', 'payload_json']
    );
  });

  snapshot.leads.forEach((l) => {
    const id = str(l, 'id', 128);
    if (!id) return;
    emitUpsert(
      'leads',
      ['id', 'email', 'name', 'status', 'source', 'payload_json'],
      [id, str(l, 'email', 200), str(l, 'name', 160), str(l, 'status', 40) || 'new', str(l, 'source', 64) || 'website', JSON.stringify(l)],
      ['email', 'name', 'status', 'source', 'payload_json']
    );
  });

  snapshot.subscribers.forEach((s) => {
    const id = str(s, 'id', 128);
    if (!id) return;
    emitUpsert(
      'subscribers',
      ['id', 'email', 'payload_json'],
      [id, str(s, 'email', 200), JSON.stringify(s)],
      ['email', 'payload_json'],
      false
    );
  });

  snapshot.media.forEach((m) => {
    const id = str(m, 'id', 128);
    if (!id) return;
    emitUpsert(
      'media',
      ['id', 'label', 'url', 'category', 'alt_text', 'file_name', 'payload_json'],
      [id, str(m, 'label', 160), str(m, 'url', 2048), str(m, 'category', 64) || 'Uploads', str(m, 'altText', 200), str(m, 'fileName', 160), JSON.stringify(m)],
      ['label', 'url', 'category', 'alt_text', 'file_name', 'payload_json']
    );
  });

  const settingDocs: Array<[string, Record<string, unknown> | undefined]> = [
    ['site', snapshot.settings],
    ['seo', snapshot.seoConfig],
    ['integrations', snapshot.integrations],
    ['pages', snapshot.pageControl],
  ];
  settingDocs.forEach(([id, doc]) => {
    if (!doc) return;
    emitUpsert('settings', ['id', 'payload_json'], [id, JSON.stringify(doc)], ['payload_json']);
  });

  snapshot.redirects.forEach((r) => {
    const id = str(r, 'id', 128);
    if (!id) return;
    emitUpsert(
      'redirects',
      ['id', 'from_path', 'to_path', 'enabled', 'payload_json'],
      [id, str(r, 'fromPath', 512), str(r, 'toPath', 1024), boolVal(r, 'enabled', true), JSON.stringify(r)],
      ['from_path', 'to_path', 'enabled', 'payload_json']
    );
  });

  snapshot.linkRules.forEach((r) => {
    const id = str(r, 'id', 128);
    if (!id) return;
    emitUpsert(
      'link_rules',
      ['id', 'keyword', 'enabled', 'payload_json'],
      [id, str(r, 'keyword', 200), boolVal(r, 'enabled', true), JSON.stringify(r)],
      ['keyword', 'enabled', 'payload_json']
    );
  });

  (snapshot.admins ?? []).forEach((a) => {
    const id = str(a, 'uid', 128) || str(a, 'id', 128);
    if (!id) return;
    emitUpsert(
      'admins',
      ['id', 'email', 'ai_role', 'payload_json'],
      [id, str(a, 'email', 200), str(a, 'aiRole', 40) || 'publisher', JSON.stringify(a)],
      ['email', 'ai_role', 'payload_json']
    );
  });

  lines.push('');
  lines.push('COMMIT;');
  lines.push('');
  return lines.join('\n');
}
