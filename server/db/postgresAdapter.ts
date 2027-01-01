import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import type { Pool as PgPool, PoolClient, PoolConfig } from 'pg';
import {
  ALL_TABLES,
  isValidRecordId,
  type SqlTableName,
} from './mysqlAdapter.ts';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface PostgresParsedConfig {
  configured: boolean;
  connectionString?: string;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: boolean | { rejectUnauthorized: boolean };
  sslEnabled: boolean;
  source: 'url' | 'fields' | 'none';
}

export interface PostgresEnvStatus {
  configured: boolean;
  connected: boolean;
  host?: string;
  database?: string;
  port?: number;
  ssl?: boolean;
  error?: string;
}

let cachedPool: PgPool | null = null;
let cachedPoolKey = '';

function parseBoolEnv(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined;
  const v = raw.trim().toLowerCase();
  if (!v) return undefined;
  if (['1', 'true', 'yes', 'on', 'require', 'verify-full', 'verify-ca'].includes(v)) return true;
  if (['0', 'false', 'no', 'off', 'disable'].includes(v)) return false;
  return undefined;
}

function isLocalHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  return !h || h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.startsWith('/');
}

/**
 * Scrubs PostgreSQL URLs or credentials from error strings before sending to clients/logs.
 */
export function sanitizePostgresError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Could not connect to PostgreSQL.');
  return raw
    .replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, 'postgresql://***:***@')
    .replace(/password\s*=\s*['"]?[^\s'"]+/gi, 'password=***')
    .slice(0, 300);
}

/**
 * Parses PostgreSQL connection configuration from environment variables.
 * Priority: DATABASE_URL > DB_HOST / DB_PORT / DB_NAME / DB_USER / DB_PASS (with PG* fallback).
 */
export function parsePostgresConfig(env: NodeJS.ProcessEnv = process.env): PostgresParsedConfig {
  const urlRaw = (env.DATABASE_URL || '').trim();
  const explicitSsl =
    parseBoolEnv(env.DB_SSL) ??
    (env.PGSSLMODE ? parseBoolEnv(env.PGSSLMODE) : undefined);
  const rejectUnauthorized = parseBoolEnv(env.DB_SSL_REJECT_UNAUTHORIZED) ?? true;

  if (urlRaw && /^postgres(?:ql)?:\/\//i.test(urlRaw)) {
    try {
      const parsed = new URL(urlRaw);
      const host = parsed.hostname || 'localhost';
      const port = Number(parsed.port || 5432);
      const database = parsed.pathname.replace(/^\/+/, '');
      const user = decodeURIComponent(parsed.username || '');
      const password = decodeURIComponent(parsed.password || '');
      const urlSslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
      const sslEnabled =
        explicitSsl !== undefined
          ? explicitSsl
          : urlSslMode
            ? urlSslMode !== 'disable'
            : !isLocalHost(host);

      return {
        configured: Boolean(host && database && user),
        connectionString: urlRaw,
        host,
        port: Number.isFinite(port) && port > 0 ? port : 5432,
        database,
        user,
        password,
        ssl: sslEnabled ? { rejectUnauthorized } : false,
        sslEnabled,
        source: 'url',
      };
    } catch {
      return {
        configured: false,
        host: '',
        port: 5432,
        database: '',
        user: '',
        password: '',
        ssl: false,
        sslEnabled: false,
        source: 'none',
      };
    }
  }

  const host = (env.DB_HOST || env.PGHOST || '').trim();
  const rawPort = (env.DB_PORT || env.PGPORT || '').trim();
  const parsedPort = rawPort ? Number(rawPort) : 5432;
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 5432;
  const database = (env.DB_NAME || env.PGDATABASE || '').trim();
  const user = (env.DB_USER || env.PGUSER || '').trim();
  const password = env.DB_PASS ?? env.PGPASSWORD ?? '';
  const configured = Boolean(host && database && user);

  const sslEnabled = explicitSsl !== undefined ? explicitSsl : false;

  return {
    configured,
    host,
    port,
    database,
    user,
    password,
    ssl: sslEnabled ? { rejectUnauthorized } : false,
    sslEnabled,
    source: configured ? 'fields' : 'none',
  };
}

function getPool(): PgPool {
  const cfg = parsePostgresConfig();
  if (!cfg.configured) {
    throw new Error(
      'cPanel PostgreSQL is not configured yet. Set DATABASE_URL or DB_HOST, DB_PORT=5432, DB_NAME, DB_USER, and DB_PASS in your server .env file.'
    );
  }
  const key = `${cfg.source}:${cfg.host}:${cfg.port}:${cfg.database}:${cfg.user}:${cfg.sslEnabled}`;
  if (!cachedPool || cachedPoolKey !== key) {
    if (cachedPool) {
      void cachedPool.end().catch(() => undefined);
    }
    const poolConfig: PoolConfig = cfg.connectionString
      ? {
          connectionString: cfg.connectionString,
          ssl: cfg.ssl,
          max: 8,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 8_000,
        }
      : {
          host: cfg.host,
          port: cfg.port,
          database: cfg.database,
          user: cfg.user,
          password: cfg.password,
          ssl: cfg.ssl,
          max: 8,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 8_000,
        };
    cachedPool = new Pool(poolConfig);
    cachedPool.on('error', () => {
      // Prevent idle client errors from crashing the Node/Passenger process
    });
    cachedPoolKey = key;
  }
  return cachedPool;
}

export async function getPostgresStatus(): Promise<PostgresEnvStatus> {
  const cfg = parsePostgresConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      connected: false,
      ssl: cfg.sslEnabled,
    };
  }

  try {
    const pool = getPool();
    await pool.query('SELECT 1 AS ok');
    return {
      configured: true,
      connected: true,
      host: cfg.host,
      database: cfg.database,
      port: cfg.port,
      ssl: cfg.sslEnabled,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      host: cfg.host,
      database: cfg.database,
      port: cfg.port,
      ssl: cfg.sslEnabled,
      error: sanitizePostgresError(err),
    };
  }
}

export async function getPostgresTableCounts(): Promise<Record<string, number>> {
  const pool = getPool();
  const counts: Record<string, number> = {};
  for (const table of ALL_TABLES) {
    try {
      const res = await pool.query<{ cnt: number }>(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
      counts[table] = Number(res.rows[0]?.cnt ?? 0);
    } catch {
      counts[table] = -1;
    }
  }
  return counts;
}

/**
 * Splits a PostgreSQL schema file into executable statements safely (ignoring comment lines).
 */
export function splitSqlStatements(rawSql: string): string[] {
  return rawSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export async function initPostgresSchema(): Promise<{ tablesEnsured: number }> {
  const schemaPath = path.resolve(__dirname, 'schema.postgres.sql');
  const rawSql = await fs.promises.readFile(schemaPath, 'utf-8');
  const statements = splitSqlStatements(rawSql);

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let tablesEnsured = 0;
    for (const stmt of statements) {
      await client.query(stmt);
      if (/^CREATE\s+TABLE/i.test(stmt)) {
        tablesEnsured += 1;
      }
    }
    await client.query('COMMIT');
    return { tablesEnsured };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

function asStr(record: Record<string, unknown>, key: string, maxLen = 200): string {
  const v = record[key];
  return typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, maxLen) : '';
}

function asBool(record: Record<string, unknown>, key: string, fallback = false): boolean {
  const v = record[key];
  return typeof v === 'boolean' ? v : fallback;
}

function asInt(record: Record<string, unknown>, key: string, fallback = 0): number {
  const v = record[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
}

function asSafeJson(payload: Record<string, unknown>): string {
  return JSON.stringify(payload).replace(/\u0000/g, '');
}

function asList(val: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is Record<string, unknown> =>
    Boolean(item && typeof item === 'object' && !Array.isArray(item))
  );
}

function parseJsonRow(row: { id?: unknown; payload_json?: unknown }): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(row.payload_json || '{}')) as Record<string, unknown>;
    if (!parsed.id && row.id) parsed.id = String(row.id);
    return parsed;
  } catch {
    return { id: String(row.id || '') };
  }
}

export async function listPostgresCollection(
  table: SqlTableName,
  limitRows = 200
): Promise<Array<Record<string, unknown>>> {
  const safeLimit = Math.min(Math.max(1, Math.round(limitRows)), 500);
  const pool = getPool();
  const res = await pool.query<{ id: string; payload_json: string }>(
    `SELECT "id", "payload_json" FROM "${table}" LIMIT $1`,
    [safeLimit]
  );
  return res.rows.map(parseJsonRow);
}

export async function getPostgresItem(
  table: SqlTableName,
  id: string
): Promise<Record<string, unknown> | null> {
  if (!isValidRecordId(id)) {
    throw new Error('Invalid record ID format.');
  }
  const pool = getPool();
  const res = await pool.query<{ id: string; payload_json: string }>(
    `SELECT "id", "payload_json" FROM "${table}" WHERE "id" = $1 LIMIT 1`,
    [id]
  );
  if (!res.rows.length) return null;
  return parseJsonRow(res.rows[0]);
}

function buildUpsertQuery(
  table: SqlTableName,
  id: string,
  payload: Record<string, unknown>
): { sql: string; params: Array<string | number | boolean> } {
  const json = asSafeJson({ ...payload, id });

  switch (table) {
    case 'posts':
      return {
        sql: `INSERT INTO "posts" ("id", "category", "title", "status", "published_date", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "category" = EXCLUDED."category",
                "title" = EXCLUDED."title",
                "status" = EXCLUDED."status",
                "published_date" = EXCLUDED."published_date",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'category', 64), asStr(payload, 'title', 200), asStr(payload, 'status', 24) || 'published', asStr(payload, 'publishedDate', 40), json],
      };
    case 'services':
      return {
        sql: `INSERT INTO "services" ("id", "category", "title", "enabled", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "category" = EXCLUDED."category",
                "title" = EXCLUDED."title",
                "enabled" = EXCLUDED."enabled",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'category', 64), asStr(payload, 'title', 160), asBool(payload, 'enabled', true), json],
      };
    case 'case_studies':
      return {
        sql: `INSERT INTO "case_studies" ("id", "category", "client", "featured", "enabled", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "category" = EXCLUDED."category",
                "client" = EXCLUDED."client",
                "featured" = EXCLUDED."featured",
                "enabled" = EXCLUDED."enabled",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'category', 64), asStr(payload, 'client', 160), asBool(payload, 'featured', false), asBool(payload, 'enabled', true), json],
      };
    case 'pages':
      return {
        sql: `INSERT INTO "pages" ("id", "title", "status", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "title" = EXCLUDED."title",
                "status" = EXCLUDED."status",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'title', 200), asStr(payload, 'status', 24) || 'draft', json],
      };
    case 'popups':
      return {
        sql: `INSERT INTO "popups" ("id", "name", "enabled", "priority", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "name" = EXCLUDED."name",
                "enabled" = EXCLUDED."enabled",
                "priority" = EXCLUDED."priority",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'name', 160), asBool(payload, 'enabled', false), asInt(payload, 'priority', 0), json],
      };
    case 'leads':
      return {
        sql: `INSERT INTO "leads" ("id", "email", "name", "status", "source", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "email" = EXCLUDED."email",
                "name" = EXCLUDED."name",
                "status" = EXCLUDED."status",
                "source" = EXCLUDED."source",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'email', 200), asStr(payload, 'name', 160), asStr(payload, 'status', 40) || 'new', asStr(payload, 'source', 64) || 'website', json],
      };
    case 'subscribers':
      return {
        sql: `INSERT INTO "subscribers" ("id", "email", "payload_json")
              VALUES ($1, $2, $3)
              ON CONFLICT ("id") DO UPDATE SET
                "email" = EXCLUDED."email",
                "payload_json" = EXCLUDED."payload_json"`,
        params: [id, asStr(payload, 'email', 200), json],
      };
    case 'media':
      return {
        sql: `INSERT INTO "media" ("id", "label", "url", "category", "alt_text", "file_name", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "label" = EXCLUDED."label",
                "url" = EXCLUDED."url",
                "category" = EXCLUDED."category",
                "alt_text" = EXCLUDED."alt_text",
                "file_name" = EXCLUDED."file_name",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'label', 160), asStr(payload, 'url', 2048), asStr(payload, 'category', 64) || 'Uploads', asStr(payload, 'altText', 200), asStr(payload, 'fileName', 160), json],
      };
    case 'redirects':
      return {
        sql: `INSERT INTO "redirects" ("id", "from_path", "to_path", "enabled", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "from_path" = EXCLUDED."from_path",
                "to_path" = EXCLUDED."to_path",
                "enabled" = EXCLUDED."enabled",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'fromPath', 512), asStr(payload, 'toPath', 1024), asBool(payload, 'enabled', true), json],
      };
    case 'link_rules':
      return {
        sql: `INSERT INTO "link_rules" ("id", "keyword", "enabled", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "keyword" = EXCLUDED."keyword",
                "enabled" = EXCLUDED."enabled",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'keyword', 200), asBool(payload, 'enabled', true), json],
      };
    case 'not_found_logs':
      return {
        sql: `INSERT INTO "not_found_logs" ("id", "path", "hits", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "path" = EXCLUDED."path",
                "hits" = EXCLUDED."hits",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'path', 512), asInt(payload, 'hits', 1), json],
      };
    case 'page_events':
      return {
        sql: `INSERT INTO "page_events" ("id", "path", "event_type", "payload_json")
              VALUES ($1, $2, $3, $4)
              ON CONFLICT ("id") DO UPDATE SET
                "path" = EXCLUDED."path",
                "event_type" = EXCLUDED."event_type",
                "payload_json" = EXCLUDED."payload_json"`,
        params: [id, asStr(payload, 'path', 512), asStr(payload, 'eventType', 40) || 'pageview', json],
      };
    case 'activity_logs':
      return {
        sql: `INSERT INTO "activity_logs" ("id", "action", "payload_json")
              VALUES ($1, $2, $3)
              ON CONFLICT ("id") DO UPDATE SET
                "action" = EXCLUDED."action",
                "payload_json" = EXCLUDED."payload_json"`,
        params: [id, asStr(payload, 'action', 80), json],
      };
    case 'admins':
      return {
        sql: `INSERT INTO "admins" ("id", "email", "ai_role", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "email" = EXCLUDED."email",
                "ai_role" = EXCLUDED."ai_role",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'email', 200), asStr(payload, 'aiRole', 40) || 'publisher', json],
      };
    case 'clients':
      return {
        sql: `INSERT INTO "clients" ("id", "name", "payload_json", "updated_at")
              VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "name" = EXCLUDED."name",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'name', 200), json],
      };
    case 'deals':
      return {
        sql: `INSERT INTO "deals" ("id", "title", "stage", "payload_json", "updated_at")
              VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "title" = EXCLUDED."title",
                "stage" = EXCLUDED."stage",
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, asStr(payload, 'title', 200), asStr(payload, 'stage', 64) || 'lead', json],
      };
    case 'settings':
      return {
        sql: `INSERT INTO "settings" ("id", "payload_json", "updated_at")
              VALUES ($1, $2, CURRENT_TIMESTAMP)
              ON CONFLICT ("id") DO UPDATE SET
                "payload_json" = EXCLUDED."payload_json",
                "updated_at" = CURRENT_TIMESTAMP`,
        params: [id, json],
      };
    case 'ai_agent_runs':
    case 'ai_versions':
      return {
        sql: `INSERT INTO "${table}" ("id", "payload_json")
              VALUES ($1, $2)
              ON CONFLICT ("id") DO UPDATE SET
                "payload_json" = EXCLUDED."payload_json"`,
        params: [id, json],
      };
  }
}

export async function upsertPostgresItem(
  table: SqlTableName,
  id: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!isValidRecordId(id)) {
    throw new Error('Invalid record ID format.');
  }
  const pool = getPool();
  const { sql, params } = buildUpsertQuery(table, id, payload);
  await pool.query(sql, params);
}

export async function deletePostgresItem(table: SqlTableName, id: string): Promise<boolean> {
  if (!isValidRecordId(id)) {
    throw new Error('Invalid record ID format.');
  }
  const pool = getPool();
  const res = await pool.query(`DELETE FROM "${table}" WHERE "id" = $1`, [id]);
  return Boolean(res.rowCount && res.rowCount > 0);
}

export async function getPublicSiteDataFromPostgres() {
  const [posts, services, caseStudies, pages, popups, settingsRows, redirects, linkRules] =
    await Promise.all([
      listPostgresCollection('posts', 200),
      listPostgresCollection('services', 200),
      listPostgresCollection('case_studies', 200),
      listPostgresCollection('pages', 200),
      listPostgresCollection('popups', 100),
      listPostgresCollection('settings', 20),
      listPostgresCollection('redirects', 200),
      listPostgresCollection('link_rules', 200),
    ]);

  const settingsMap: Record<string, Record<string, unknown>> = {};
  settingsRows.forEach((doc) => {
    const id = typeof doc.id === 'string' ? doc.id : '';
    if (id && id !== 'aiConfig') settingsMap[id] = doc;
  });

  return {
    provider: 'postgres' as const,
    posts: posts.filter((p) => p.status !== 'draft'),
    services: services.filter((s) => s.enabled !== false),
    caseStudies: caseStudies.filter((c) => c.enabled !== false),
    pages: pages.filter((p) => p.status !== 'draft'),
    popups: popups.filter((p) => p.enabled === true),
    settings: settingsMap.site ?? null,
    seo: settingsMap.seo ?? null,
    integrations: settingsMap.integrations ?? null,
    pageControl: settingsMap.pages ?? null,
    redirects: redirects.filter((r) => r.enabled !== false),
    linkRules: linkRules.filter((r) => r.enabled !== false),
  };
}

export async function getAllAdminSiteDataFromPostgres() {
  const [
    posts,
    services,
    caseStudies,
    pages,
    popups,
    leads,
    subscribers,
    media,
    settingsRows,
    redirects,
    linkRules,
    notFoundLogs,
    pageEvents,
    activityLogs,
    admins,
    aiAgentRuns,
    aiVersions,
    clients,
    deals,
  ] = await Promise.all([
    listPostgresCollection('posts', 500),
    listPostgresCollection('services', 200),
    listPostgresCollection('case_studies', 200),
    listPostgresCollection('pages', 200),
    listPostgresCollection('popups', 100),
    listPostgresCollection('leads', 500),
    listPostgresCollection('subscribers', 500),
    listPostgresCollection('media', 500),
    listPostgresCollection('settings', 20),
    listPostgresCollection('redirects', 300),
    listPostgresCollection('link_rules', 300),
    listPostgresCollection('not_found_logs', 300),
    listPostgresCollection('page_events', 500),
    listPostgresCollection('activity_logs', 300),
    listPostgresCollection('admins', 100),
    listPostgresCollection('ai_agent_runs', 200),
    listPostgresCollection('ai_versions', 100),
    listPostgresCollection('clients', 300),
    listPostgresCollection('deals', 300),
  ]);

  // Never expose settings.aiConfig (contains server-side API keys) to the browser.
  const settingsMap: Record<string, Record<string, unknown>> = {};
  settingsRows.forEach((doc) => {
    const id = typeof doc.id === 'string' ? doc.id : '';
    if (id && id !== 'aiConfig') settingsMap[id] = doc;
  });

  return {
    posts,
    services,
    caseStudies,
    pages,
    popups,
    leads,
    subscribers,
    media,
    settings: settingsMap.site ?? null,
    seo: settingsMap.seo ?? null,
    integrations: settingsMap.integrations ?? null,
    pageControl: settingsMap.pages ?? null,
    redirects,
    linkRules,
    notFoundLogs,
    pageEvents,
    activityLogs,
    admins,
    aiAgentRuns,
    aiVersions,
    clients,
    deals,
  };
}

async function upsertList(
  client: PoolClient,
  table: SqlTableName,
  items: Array<Record<string, unknown>>,
  getId: (item: Record<string, unknown>) => string = (item) => asStr(item, 'id', 128)
): Promise<number> {
  let count = 0;
  for (const item of items) {
    const id = getId(item);
    if (!id || !isValidRecordId(id)) continue;
    const { sql, params } = buildUpsertQuery(table, id, item);
    await client.query(sql, params);
    count += 1;
  }
  return count;
}

/**
 * Safely mirrors a CMS/CRM snapshot into PostgreSQL using idempotent upserts.
 * Never drops tables or deletes existing rows.
 */
export async function syncSnapshotToPostgres(
  snapshot: Record<string, unknown>
): Promise<{ syncedTables: Record<string, number>; totalRows: number }> {
  await initPostgresSchema();
  const pool = getPool();
  const client = await pool.connect();
  const syncedTables: Record<string, number> = {};

  try {
    await client.query('BEGIN');

    syncedTables.posts = await upsertList(client, 'posts', asList(snapshot.posts));
    syncedTables.services = await upsertList(client, 'services', asList(snapshot.services));
    syncedTables.case_studies = await upsertList(client, 'case_studies', asList(snapshot.caseStudies));
    syncedTables.pages = await upsertList(client, 'pages', asList(snapshot.pages));
    syncedTables.popups = await upsertList(client, 'popups', asList(snapshot.popups));
    syncedTables.leads = await upsertList(client, 'leads', asList(snapshot.leads));
    syncedTables.subscribers = await upsertList(client, 'subscribers', asList(snapshot.subscribers));
    syncedTables.media = await upsertList(client, 'media', asList(snapshot.media));

    let settingsCount = 0;
    const settingsEntries: Array<[string, unknown]> = [
      ['site', snapshot.settings],
      ['seo', snapshot.seoConfig],
      ['integrations', snapshot.integrations],
      ['pages', snapshot.pageControl],
    ];
    for (const [id, doc] of settingsEntries) {
      if (doc && typeof doc === 'object' && !Array.isArray(doc)) {
        const { sql, params } = buildUpsertQuery('settings', id, doc as Record<string, unknown>);
        await client.query(sql, params);
        settingsCount += 1;
      }
    }
    syncedTables.settings = settingsCount;

    syncedTables.redirects = await upsertList(client, 'redirects', asList(snapshot.redirects));
    syncedTables.link_rules = await upsertList(client, 'link_rules', asList(snapshot.linkRules));
    syncedTables.admins = await upsertList(
      client,
      'admins',
      asList(snapshot.admins),
      (a) => asStr(a, 'uid', 128) || asStr(a, 'id', 128)
    );

    if (snapshot.clients) {
      syncedTables.clients = await upsertList(client, 'clients', asList(snapshot.clients));
    }
    if (snapshot.deals) {
      syncedTables.deals = await upsertList(client, 'deals', asList(snapshot.deals));
    }

    await client.query('COMMIT');
    const totalRows = Object.values(syncedTables).reduce((acc, n) => acc + n, 0);
    return { syncedTables, totalRows };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export { buildUpsertQuery as __buildPostgresUpsertQueryForTest };
