import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import type { Pool, PoolConnection } from 'mysql2/promise';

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

let cachedPool: Pool | null = null;
let cachedPoolKey = '';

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
      connectionLimit: 5,
      connectTimeout: 8000,
      charset: 'utf8mb4',
      multipleStatements: false,
    });
    cachedPoolKey = key;
  }
  return cachedPool;
}

export async function getMysqlStatus(): Promise<MysqlEnvStatus> {
  const activeProvider =
    (process.env.DB_PROVIDER || 'firebase').trim().toLowerCase() === 'mysql'
      ? 'mysql'
      : 'firebase';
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

export async function initMysqlSchema(): Promise<{ tablesEnsured: number }> {
  const schemaPath = path.resolve(__dirname, 'schema.sql');
  const rawSql = await fs.promises.readFile(schemaPath, 'utf-8');
  // Strip SQL line comments, then execute each CREATE/SET statement individually (multipleStatements stays false).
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
