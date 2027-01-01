import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface MysqlEnvStatus {
  activeProvider: 'firebase' | 'mysql';
  configured: boolean;
  connected: boolean;
  host?: string;
  database?: string;
  port?: number;
  error?: string;
}

export const ALLOWED_COLLECTION_MAP = {
  posts: 'posts',
  services: 'services',
  caseStudies: 'case_studies',
  case_studies: 'case_studies',
  pages: 'pages',
  popups: 'popups',
  leads: 'leads',
  subscribers: 'subscribers',
  media: 'media',
  settings: 'settings',
  redirects: 'redirects',
  linkRules: 'link_rules',
  link_rules: 'link_rules',
  notFoundLogs: 'not_found_logs',
  not_found_logs: 'not_found_logs',
  pageEvents: 'page_events',
  page_events: 'page_events',
  activityLogs: 'activity_logs',
  activity_logs: 'activity_logs',
  admins: 'admins',
  aiAgentRuns: 'ai_agent_runs',
  ai_agent_runs: 'ai_agent_runs',
  aiVersions: 'ai_versions',
  ai_versions: 'ai_versions',
  clients: 'clients',
  deals: 'deals',
} as const;

export type MysqlTableName = (typeof ALLOWED_COLLECTION_MAP)[keyof typeof ALLOWED_COLLECTION_MAP];
export type SqlTableName = MysqlTableName;

export const ALL_TABLES: MysqlTableName[] = [
  'posts',
  'services',
  'case_studies',
  'pages',
  'popups',
  'leads',
  'subscribers',
  'media',
  'settings',
  'redirects',
  'link_rules',
  'not_found_logs',
  'page_events',
  'activity_logs',
  'admins',
  'ai_agent_runs',
  'ai_versions',
  'clients',
  'deals',
];

const SAFE_ID_RE = /^[a-zA-Z0-9_.-]{1,128}$/;

let cachedPool: Pool | null = null;
let cachedPoolKey = '';

export function getActiveDbProvider(): 'firebase' | 'mysql' {
  return (process.env.DB_PROVIDER || 'firebase').trim().toLowerCase() === 'mysql'
    ? 'mysql'
    : 'firebase';
}

export function resolveAllowedTable(collectionKey: string): MysqlTableName | null {
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_COLLECTION_MAP, collectionKey)) {
    return null;
  }
  return ALLOWED_COLLECTION_MAP[collectionKey as keyof typeof ALLOWED_COLLECTION_MAP];
}

export function isValidRecordId(id: string): boolean {
  return SAFE_ID_RE.test(id);
}

function getMysqlConfig() {
  const host = (process.env.DB_HOST || '').trim();
  const port = Number(process.env.DB_PORT || 3306);
  const database = (process.env.DB_NAME || '').trim();
  const user = (process.env.DB_USER || '').trim();
  const password = process.env.DB_PASS || '';
  const configured = Boolean(host && database && user);
  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 3306,
    database,
    user,
    password,
    configured,
  };
}

function getPool(): Pool {
  const cfg = getMysqlConfig();
  if (!cfg.configured) {
    throw new Error(
      'cPanel MySQL is not configured yet. Set DB_HOST, DB_NAME, DB_USER, and DB_PASS in your server .env file.'
    );
  }
  const key = `${cfg.host}:${cfg.port}:${cfg.database}:${cfg.user}`;
  if (!cachedPool || cachedPoolKey !== key) {
    if (cachedPool) {
      void cachedPool.end().catch(() => undefined);
    }
    cachedPool = mysql.createPool({
      host: cfg.host,
      port: cfg.port,
      database: cfg.database,
      user: cfg.user,
      password: cfg.password,
      waitForConnections: true,
      connectionLimit: 8,
      connectTimeout: 8000,
      charset: 'utf8mb4',
      multipleStatements: false,
    });
    cachedPoolKey = key;
  }
  return cachedPool;
}

export async function getMysqlStatus(): Promise<MysqlEnvStatus> {
  const activeProvider = getActiveDbProvider();
  const cfg = getMysqlConfig();

  if (!cfg.configured) {
    return {
      activeProvider,
      configured: false,
      connected: false,
    };
  }

  try {
    const pool = getPool();
    await pool.query('SELECT 1 AS ok');
    return {
      activeProvider,
      configured: true,
      connected: true,
      host: cfg.host,
      database: cfg.database,
      port: cfg.port,
    };
  } catch (err) {
    return {
      activeProvider,
      configured: true,
      connected: false,
      host: cfg.host,
      database: cfg.database,
      port: cfg.port,
      error: err instanceof Error ? err.message : 'Could not connect to MySQL.',
    };
  }
}

export async function getMysqlTableCounts(): Promise<Record<string, number>> {
  const pool = getPool();
  const counts: Record<string, number> = {};
  for (const table of ALL_TABLES) {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS cnt FROM \`${table}\``);
      counts[table] = Number(rows[0]?.cnt ?? 0);
    } catch {
      counts[table] = -1;
    }
  }
  return counts;
}

export async function initMysqlSchema(): Promise<{ tablesEnsured: number }> {
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const rawSql = await fs.promises.readFile(schemaPath, 'utf-8');
  const statements = rawSql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    let tablesEnsured = 0;
    for (const stmt of statements) {
      await conn.query(stmt);
      if (/^CREATE\s+TABLE/i.test(stmt)) {
        tablesEnsured += 1;
      }
    }
    return { tablesEnsured };
  } finally {
    conn.release();
  }
}

function asStr(record: Record<string, unknown>, key: string, maxLen = 200): string {
  const v = record[key];
  return typeof v === 'string' ? v.slice(0, maxLen) : '';
}

function asBool(record: Record<string, unknown>, key: string, fallback = 0): number {
  const v = record[key];
  return typeof v === 'boolean' ? (v ? 1 : 0) : fallback;
}

function asInt(record: Record<string, unknown>, key: string, fallback = 0): number {
  const v = record[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
}

function asList(val: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(val)) return [];
  return val.filter((item): item is Record<string, unknown> =>
    Boolean(item && typeof item === 'object' && !Array.isArray(item))
  );
}

function parseJsonRow(row: RowDataPacket): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(row.payload_json || '{}')) as Record<string, unknown>;
    if (!parsed.id && row.id) parsed.id = String(row.id);
    return parsed;
  } catch {
    return { id: String(row.id || '') };
  }
}

export async function listMysqlCollection(
  table: MysqlTableName,
  limitRows = 200
): Promise<Array<Record<string, unknown>>> {
  const safeLimit = Math.min(Math.max(1, Math.round(limitRows)), 500);
  const pool = getPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT \`id\`, \`payload_json\` FROM \`${table}\` LIMIT ?`,
    [safeLimit]
  );
  return rows.map(parseJsonRow);
}

export async function getMysqlItem(
  table: MysqlTableName,
  id: string
): Promise<Record<string, unknown> | null> {
  if (!isValidRecordId(id)) {
    throw new Error('Invalid record ID format.');
  }
  const pool = getPool();
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT \`id\`, \`payload_json\` FROM \`${table}\` WHERE \`id\` = ? LIMIT 1`,
    [id]
  );
  if (!rows.length) return null;
  return parseJsonRow(rows[0]);
}

export async function upsertMysqlItem(
  table: MysqlTableName,
  id: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!isValidRecordId(id)) {
    throw new Error('Invalid record ID format.');
  }
  const pool = getPool();
  const json = JSON.stringify({ ...payload, id });

  switch (table) {
    case 'posts':
      await pool.execute(
        `INSERT INTO \`posts\` (\`id\`, \`category\`, \`title\`, \`status\`, \`published_date\`, \`payload_json\`)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`category\`=VALUES(\`category\`), \`title\`=VALUES(\`title\`), \`status\`=VALUES(\`status\`), \`published_date\`=VALUES(\`published_date\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'category', 64), asStr(payload, 'title', 200), asStr(payload, 'status', 24) || 'published', asStr(payload, 'publishedDate', 40), json]
      );
      return;
    case 'services':
      await pool.execute(
        `INSERT INTO \`services\` (\`id\`, \`category\`, \`title\`, \`enabled\`, \`payload_json\`)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`category\`=VALUES(\`category\`), \`title\`=VALUES(\`title\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'category', 64), asStr(payload, 'title', 160), asBool(payload, 'enabled', 1), json]
      );
      return;
    case 'case_studies':
      await pool.execute(
        `INSERT INTO \`case_studies\` (\`id\`, \`category\`, \`client\`, \`featured\`, \`enabled\`, \`payload_json\`)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`category\`=VALUES(\`category\`), \`client\`=VALUES(\`client\`), \`featured\`=VALUES(\`featured\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'category', 64), asStr(payload, 'client', 160), asBool(payload, 'featured', 0), asBool(payload, 'enabled', 1), json]
      );
      return;
    case 'pages':
      await pool.execute(
        `INSERT INTO \`pages\` (\`id\`, \`title\`, \`status\`, \`payload_json\`)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`title\`=VALUES(\`title\`), \`status\`=VALUES(\`status\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'title', 200), asStr(payload, 'status', 24) || 'draft', json]
      );
      return;
    case 'popups':
      await pool.execute(
        `INSERT INTO \`popups\` (\`id\`, \`name\`, \`enabled\`, \`priority\`, \`payload_json\`)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`name\`=VALUES(\`name\`), \`enabled\`=VALUES(\`enabled\`), \`priority\`=VALUES(\`priority\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'name', 160), asBool(payload, 'enabled', 0), asInt(payload, 'priority', 0), json]
      );
      return;
    case 'leads':
      await pool.execute(
        `INSERT INTO \`leads\` (\`id\`, \`email\`, \`name\`, \`status\`, \`source\`, \`payload_json\`)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`email\`=VALUES(\`email\`), \`name\`=VALUES(\`name\`), \`status\`=VALUES(\`status\`), \`source\`=VALUES(\`source\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'email', 200), asStr(payload, 'name', 160), asStr(payload, 'status', 40) || 'new', asStr(payload, 'source', 64) || 'website', json]
      );
      return;
    case 'subscribers':
      await pool.execute(
        `INSERT INTO \`subscribers\` (\`id\`, \`email\`, \`payload_json\`)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE \`email\`=VALUES(\`email\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'email', 200), json]
      );
      return;
    case 'media':
      await pool.execute(
        `INSERT INTO \`media\` (\`id\`, \`label\`, \`url\`, \`category\`, \`alt_text\`, \`file_name\`, \`payload_json\`)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`label\`=VALUES(\`label\`), \`url\`=VALUES(\`url\`), \`category\`=VALUES(\`category\`), \`alt_text\`=VALUES(\`alt_text\`), \`file_name\`=VALUES(\`file_name\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'label', 160), asStr(payload, 'url', 2048), asStr(payload, 'category', 64) || 'Uploads', asStr(payload, 'altText', 200), asStr(payload, 'fileName', 160), json]
      );
      return;
    case 'redirects':
      await pool.execute(
        `INSERT INTO \`redirects\` (\`id\`, \`from_path\`, \`to_path\`, \`enabled\`, \`payload_json\`)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`from_path\`=VALUES(\`from_path\`), \`to_path\`=VALUES(\`to_path\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'fromPath', 512), asStr(payload, 'toPath', 1024), asBool(payload, 'enabled', 1), json]
      );
      return;
    case 'link_rules':
      await pool.execute(
        `INSERT INTO \`link_rules\` (\`id\`, \`keyword\`, \`enabled\`, \`payload_json\`)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`keyword\`=VALUES(\`keyword\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'keyword', 200), asBool(payload, 'enabled', 1), json]
      );
      return;
    case 'not_found_logs':
      await pool.execute(
        `INSERT INTO \`not_found_logs\` (\`id\`, \`path\`, \`hits\`, \`payload_json\`)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`path\`=VALUES(\`path\`), \`hits\`=VALUES(\`hits\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'path', 512), asInt(payload, 'hits', 1), json]
      );
      return;
    case 'page_events':
      await pool.execute(
        `INSERT INTO \`page_events\` (\`id\`, \`path\`, \`event_type\`, \`payload_json\`)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`path\`=VALUES(\`path\`), \`event_type\`=VALUES(\`event_type\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'path', 512), asStr(payload, 'eventType', 40) || 'pageview', json]
      );
      return;
    case 'activity_logs':
      await pool.execute(
        `INSERT INTO \`activity_logs\` (\`id\`, \`action\`, \`payload_json\`)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE \`action\`=VALUES(\`action\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'action', 80), json]
      );
      return;
    case 'admins':
      await pool.execute(
        `INSERT INTO \`admins\` (\`id\`, \`email\`, \`ai_role\`, \`payload_json\`)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`email\`=VALUES(\`email\`), \`ai_role\`=VALUES(\`ai_role\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'email', 200), asStr(payload, 'aiRole', 40) || 'publisher', json]
      );
      return;
    case 'clients':
      await pool.execute(
        `INSERT INTO \`clients\` (\`id\`, \`name\`, \`payload_json\`)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE \`name\`=VALUES(\`name\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'name', 200), json]
      );
      return;
    case 'deals':
      await pool.execute(
        `INSERT INTO \`deals\` (\`id\`, \`title\`, \`stage\`, \`payload_json\`)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE \`title\`=VALUES(\`title\`), \`stage\`=VALUES(\`stage\`), \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, asStr(payload, 'title', 200), asStr(payload, 'stage', 64) || 'lead', json]
      );
      return;
    case 'settings':
    case 'ai_agent_runs':
    case 'ai_versions':
      await pool.execute(
        `INSERT INTO \`${table}\` (\`id\`, \`payload_json\`)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE \`payload_json\`=VALUES(\`payload_json\`)`,
        [id, json]
      );
      return;
  }
}

export async function deleteMysqlItem(table: MysqlTableName, id: string): Promise<boolean> {
  if (!isValidRecordId(id)) {
    throw new Error('Invalid record ID format.');
  }
  const pool = getPool();
  const [result] = await pool.execute<mysql.ResultSetHeader>(
    `DELETE FROM \`${table}\` WHERE \`id\` = ?`,
    [id]
  );
  return result.affectedRows > 0;
}

export async function getPublicSiteDataFromMysql() {
  const [posts, services, caseStudies, pages, popups, settingsRows, redirects, linkRules] =
    await Promise.all([
      listMysqlCollection('posts', 200),
      listMysqlCollection('services', 200),
      listMysqlCollection('case_studies', 200),
      listMysqlCollection('pages', 200),
      listMysqlCollection('popups', 100),
      listMysqlCollection('settings', 20),
      listMysqlCollection('redirects', 200),
      listMysqlCollection('link_rules', 200),
    ]);

  const settingsMap: Record<string, Record<string, unknown>> = {};
  settingsRows.forEach((doc) => {
    const id = typeof doc.id === 'string' ? doc.id : '';
    if (id && id !== 'aiConfig') settingsMap[id] = doc;
  });

  return {
    provider: 'mysql' as const,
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

export async function getAllAdminSiteDataFromMysql() {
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
    listMysqlCollection('posts', 500),
    listMysqlCollection('services', 200),
    listMysqlCollection('case_studies', 200),
    listMysqlCollection('pages', 200),
    listMysqlCollection('popups', 100),
    listMysqlCollection('leads', 500),
    listMysqlCollection('subscribers', 500),
    listMysqlCollection('media', 500),
    listMysqlCollection('settings', 20),
    listMysqlCollection('redirects', 300),
    listMysqlCollection('link_rules', 300),
    listMysqlCollection('not_found_logs', 300),
    listMysqlCollection('page_events', 500),
    listMysqlCollection('activity_logs', 300),
    listMysqlCollection('admins', 100),
    listMysqlCollection('ai_agent_runs', 200),
    listMysqlCollection('ai_versions', 100),
    listMysqlCollection('clients', 300),
    listMysqlCollection('deals', 300),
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

async function upsertSimpleList(
  conn: PoolConnection,
  sql: string,
  items: Array<Record<string, unknown>>,
  mapRow: (item: Record<string, unknown>) => Array<string | number | boolean | null> | null
): Promise<number> {
  let count = 0;
  for (const item of items) {
    const params = mapRow(item);
    if (!params) continue;
    await conn.execute(sql, params);
    count += 1;
  }
  return count;
}

export async function syncSnapshotToMysql(
  snapshot: Record<string, unknown>
): Promise<{ syncedTables: Record<string, number>; totalRows: number }> {
  await initMysqlSchema();
  const pool = getPool();
  const conn = await pool.getConnection();
  const syncedTables: Record<string, number> = {};

  try {
    await conn.beginTransaction();

    syncedTables.posts = await upsertSimpleList(
      conn,
      `INSERT INTO \`posts\` (\`id\`, \`category\`, \`title\`, \`status\`, \`published_date\`, \`payload_json\`)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`category\`=VALUES(\`category\`), \`title\`=VALUES(\`title\`), \`status\`=VALUES(\`status\`), \`published_date\`=VALUES(\`published_date\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.posts),
      (p) => {
        const id = asStr(p, 'id', 128);
        return id
          ? [id, asStr(p, 'category', 64), asStr(p, 'title', 200), asStr(p, 'status', 24) || 'published', asStr(p, 'publishedDate', 40), JSON.stringify(p)]
          : null;
      }
    );

    syncedTables.services = await upsertSimpleList(
      conn,
      `INSERT INTO \`services\` (\`id\`, \`category\`, \`title\`, \`enabled\`, \`payload_json\`)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`category\`=VALUES(\`category\`), \`title\`=VALUES(\`title\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.services),
      (s) => {
        const id = asStr(s, 'id', 128);
        return id ? [id, asStr(s, 'category', 64), asStr(s, 'title', 160), asBool(s, 'enabled', 1), JSON.stringify(s)] : null;
      }
    );

    syncedTables.case_studies = await upsertSimpleList(
      conn,
      `INSERT INTO \`case_studies\` (\`id\`, \`category\`, \`client\`, \`featured\`, \`enabled\`, \`payload_json\`)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`category\`=VALUES(\`category\`), \`client\`=VALUES(\`client\`), \`featured\`=VALUES(\`featured\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.caseStudies),
      (c) => {
        const id = asStr(c, 'id', 128);
        return id
          ? [id, asStr(c, 'category', 64), asStr(c, 'client', 160), asBool(c, 'featured', 0), asBool(c, 'enabled', 1), JSON.stringify(c)]
          : null;
      }
    );

    syncedTables.pages = await upsertSimpleList(
      conn,
      `INSERT INTO \`pages\` (\`id\`, \`title\`, \`status\`, \`payload_json\`)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`title\`=VALUES(\`title\`), \`status\`=VALUES(\`status\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.pages),
      (p) => {
        const id = asStr(p, 'id', 128);
        return id ? [id, asStr(p, 'title', 200), asStr(p, 'status', 24) || 'draft', JSON.stringify(p)] : null;
      }
    );

    syncedTables.popups = await upsertSimpleList(
      conn,
      `INSERT INTO \`popups\` (\`id\`, \`name\`, \`enabled\`, \`priority\`, \`payload_json\`)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`name\`=VALUES(\`name\`), \`enabled\`=VALUES(\`enabled\`), \`priority\`=VALUES(\`priority\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.popups),
      (p) => {
        const id = asStr(p, 'id', 128);
        return id ? [id, asStr(p, 'name', 160), asBool(p, 'enabled', 0), asInt(p, 'priority', 0), JSON.stringify(p)] : null;
      }
    );

    syncedTables.leads = await upsertSimpleList(
      conn,
      `INSERT INTO \`leads\` (\`id\`, \`email\`, \`name\`, \`status\`, \`source\`, \`payload_json\`)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`email\`=VALUES(\`email\`), \`name\`=VALUES(\`name\`), \`status\`=VALUES(\`status\`), \`source\`=VALUES(\`source\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.leads),
      (l) => {
        const id = asStr(l, 'id', 128);
        return id
          ? [id, asStr(l, 'email', 200), asStr(l, 'name', 160), asStr(l, 'status', 40) || 'new', asStr(l, 'source', 64) || 'website', JSON.stringify(l)]
          : null;
      }
    );

    syncedTables.subscribers = await upsertSimpleList(
      conn,
      `INSERT INTO \`subscribers\` (\`id\`, \`email\`, \`payload_json\`)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE \`email\`=VALUES(\`email\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.subscribers),
      (s) => {
        const id = asStr(s, 'id', 128);
        return id ? [id, asStr(s, 'email', 200), JSON.stringify(s)] : null;
      }
    );

    syncedTables.media = await upsertSimpleList(
      conn,
      `INSERT INTO \`media\` (\`id\`, \`label\`, \`url\`, \`category\`, \`alt_text\`, \`file_name\`, \`payload_json\`)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`label\`=VALUES(\`label\`), \`url\`=VALUES(\`url\`), \`category\`=VALUES(\`category\`), \`alt_text\`=VALUES(\`alt_text\`), \`file_name\`=VALUES(\`file_name\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.media),
      (m) => {
        const id = asStr(m, 'id', 128);
        return id
          ? [id, asStr(m, 'label', 160), asStr(m, 'url', 2048), asStr(m, 'category', 64) || 'Uploads', asStr(m, 'altText', 200), asStr(m, 'fileName', 160), JSON.stringify(m)]
          : null;
      }
    );

    let settingsCount = 0;
    const settingsEntries: Array<[string, unknown]> = [
      ['site', snapshot.settings],
      ['seo', snapshot.seoConfig],
      ['integrations', snapshot.integrations],
      ['pages', snapshot.pageControl],
    ];
    for (const [id, doc] of settingsEntries) {
      if (doc && typeof doc === 'object' && !Array.isArray(doc)) {
        await conn.execute(
          `INSERT INTO \`settings\` (\`id\`, \`payload_json\`) VALUES (?, ?) ON DUPLICATE KEY UPDATE \`payload_json\`=VALUES(\`payload_json\`)`,
          [id, JSON.stringify(doc)]
        );
        settingsCount += 1;
      }
    }
    syncedTables.settings = settingsCount;

    syncedTables.redirects = await upsertSimpleList(
      conn,
      `INSERT INTO \`redirects\` (\`id\`, \`from_path\`, \`to_path\`, \`enabled\`, \`payload_json\`)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`from_path\`=VALUES(\`from_path\`), \`to_path\`=VALUES(\`to_path\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.redirects),
      (r) => {
        const id = asStr(r, 'id', 128);
        return id ? [id, asStr(r, 'fromPath', 512), asStr(r, 'toPath', 1024), asBool(r, 'enabled', 1), JSON.stringify(r)] : null;
      }
    );

    syncedTables.link_rules = await upsertSimpleList(
      conn,
      `INSERT INTO \`link_rules\` (\`id\`, \`keyword\`, \`enabled\`, \`payload_json\`)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`keyword\`=VALUES(\`keyword\`), \`enabled\`=VALUES(\`enabled\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.linkRules),
      (r) => {
        const id = asStr(r, 'id', 128);
        return id ? [id, asStr(r, 'keyword', 200), asBool(r, 'enabled', 1), JSON.stringify(r)] : null;
      }
    );

    syncedTables.admins = await upsertSimpleList(
      conn,
      `INSERT INTO \`admins\` (\`id\`, \`email\`, \`ai_role\`, \`payload_json\`)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE \`email\`=VALUES(\`email\`), \`ai_role\`=VALUES(\`ai_role\`), \`payload_json\`=VALUES(\`payload_json\`)`,
      asList(snapshot.admins),
      (a) => {
        const id = asStr(a, 'uid', 128) || asStr(a, 'id', 128);
        return id ? [id, asStr(a, 'email', 200), asStr(a, 'aiRole', 40) || 'publisher', JSON.stringify(a)] : null;
      }
    );

    await conn.commit();
    const totalRows = Object.values(syncedTables).reduce((acc, n) => acc + n, 0);
    return { syncedTables, totalRows };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
