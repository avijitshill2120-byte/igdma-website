import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ALL_TABLES,
  getActiveDbProvider,
  isSqlDbProvider,
  isValidRecordId,
  resolveAllowedTable,
} from '../index.ts';
import {
  __buildPostgresUpsertQueryForTest,
  parsePostgresConfig,
  sanitizePostgresError,
  splitSqlStatements,
} from '../postgresAdapter.ts';
import {
  buildPostgresDumpSql,
  POSTGRES_SCHEMA_SQL,
} from '../../../src/lib/postgresExport.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Database provider selection', () => {
  it('resolves postgres aliases cleanly', () => {
    assert.equal(getActiveDbProvider({ DB_PROVIDER: 'postgres' }), 'postgres');
    assert.equal(getActiveDbProvider({ DB_PROVIDER: 'POSTGRESQL' }), 'postgres');
    assert.equal(getActiveDbProvider({ DB_PROVIDER: ' pg ' }), 'postgres');
    assert.equal(isSqlDbProvider('postgres'), true);
  });

  it('preserves mysql and firebase defaults', () => {
    assert.equal(getActiveDbProvider({ DB_PROVIDER: 'mysql' }), 'mysql');
    assert.equal(getActiveDbProvider({ DB_PROVIDER: 'mariadb' }), 'mysql');
    assert.equal(getActiveDbProvider({ DB_PROVIDER: 'firebase' }), 'firebase');
    assert.equal(getActiveDbProvider({}), 'firebase');
    assert.equal(getActiveDbProvider({ DB_PROVIDER: 'unknown' }), 'firebase');
    assert.equal(isSqlDbProvider('mysql'), true);
    assert.equal(isSqlDbProvider('firebase'), false);
  });
});

describe('PostgreSQL connection config parsing', () => {
  it('parses individual DB_* variables with default port 5432 and SSL off', () => {
    const cfg = parsePostgresConfig({
      DB_HOST: 'localhost',
      DB_NAME: 'igdma_pg',
      DB_USER: 'igdma_user',
      DB_PASS: 's3cr3t',
    });
    assert.equal(cfg.configured, true);
    assert.equal(cfg.source, 'fields');
    assert.equal(cfg.host, 'localhost');
    assert.equal(cfg.port, 5432);
    assert.equal(cfg.database, 'igdma_pg');
    assert.equal(cfg.user, 'igdma_user');
    assert.equal(cfg.sslEnabled, false);
    assert.equal(cfg.ssl, false);
  });

  it('prioritizes DATABASE_URL and respects DB_SSL and rejectUnauthorized', () => {
    const cfg = parsePostgresConfig({
      DATABASE_URL: 'postgresql://appuser:p%40ss@db.example.com:5433/prod_db',
      DB_HOST: 'ignored-host',
      DB_SSL: 'true',
      DB_SSL_REJECT_UNAUTHORIZED: 'false',
    });
    assert.equal(cfg.configured, true);
    assert.equal(cfg.source, 'url');
    assert.equal(cfg.host, 'db.example.com');
    assert.equal(cfg.port, 5433);
    assert.equal(cfg.database, 'prod_db');
    assert.equal(cfg.user, 'appuser');
    assert.equal(cfg.password, 'p@ss');
    assert.equal(cfg.sslEnabled, true);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
  });

  it('scrubs credentials from error messages', () => {
    const scrubbed = sanitizePostgresError(
      new Error('Failed connecting to postgresql://admin:topsecret@host:5432/db password=topsecret')
    );
    assert.ok(!scrubbed.includes('topsecret'));
    assert.ok(scrubbed.includes('postgresql://***:***@'));
    assert.ok(scrubbed.includes('password=***'));
  });

  it('reports unconfigured when required fields are missing', () => {
    const cfg = parsePostgresConfig({ DB_HOST: 'localhost' });
    assert.equal(cfg.configured, false);
    assert.equal(cfg.source, 'none');
  });
});

describe('Table allowlist & ID validation', () => {
  it('resolves valid camelCase and snake_case collections and blocks injection', () => {
    assert.equal(resolveAllowedTable('caseStudies'), 'case_studies');
    assert.equal(resolveAllowedTable('linkRules'), 'link_rules');
    assert.equal(resolveAllowedTable('posts'), 'posts');
    assert.equal(resolveAllowedTable('posts; DROP TABLE users;--'), null);
    assert.equal(resolveAllowedTable('__proto__'), null);
  });

  it('validates record IDs strictly', () => {
    assert.equal(isValidRecordId('technical-seo'), true);
    assert.equal(isValidRecordId('lead_2027.01-abc'), true);
    assert.equal(isValidRecordId('../etc/passwd'), false);
    assert.equal(isValidRecordId("id' OR '1'='1"), false);
    assert.equal(isValidRecordId(''), false);
  });
});

describe('PostgreSQL schema compatibility', () => {
  const schemaPath = path.resolve(__dirname, '../schema.postgres.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');

  it('contains all 19 tables and zero MySQL-specific syntax', () => {
    for (const table of ALL_TABLES) {
      assert.match(schemaSql, new RegExp(`CREATE TABLE IF NOT EXISTS "${table}"`));
    }
    assert.ok(!schemaSql.includes('`'), 'Must not contain MySQL backticks');
    assert.ok(!/\bLONGTEXT\b/i.test(schemaSql));
    assert.ok(!/\bTINYINT\b/i.test(schemaSql));
    assert.ok(!/ENGINE\s*=\s*InnoDB/i.test(schemaSql));
    assert.ok(!/ON UPDATE CURRENT_TIMESTAMP/i.test(schemaSql));
    assert.ok(!/SET NAMES utf8mb4/i.test(schemaSql));
  });

  it('splits into clean executable DDL statements', () => {
    const stmts = splitSqlStatements(schemaSql);
    const createTableCount = stmts.filter((s) => /^CREATE\s+TABLE/i.test(s)).length;
    assert.equal(createTableCount, ALL_TABLES.length);
  });

  it('keeps frontend POSTGRES_SCHEMA_SQL aligned with all 19 tables', () => {
    for (const table of ALL_TABLES) {
      assert.match(POSTGRES_SCHEMA_SQL, new RegExp(`CREATE TABLE IF NOT EXISTS "${table}"`));
    }
  });
});

describe('PostgreSQL parameterized queries & dump export', () => {
  it('generates parameterized $1..$n ON CONFLICT upserts with booleans', () => {
    const q = __buildPostgresUpsertQueryForTest('services', 'technical-seo', {
      category: 'seo',
      title: "O'Reilly Technical SEO",
      enabled: false,
    });
    assert.ok(q.sql.includes('ON CONFLICT ("id") DO UPDATE SET'));
    assert.ok(q.sql.includes('$1, $2, $3, $4, $5'));
    assert.ok(!q.sql.includes('?'));
    assert.ok(!q.sql.includes('`'));
    assert.equal(q.params[0], 'technical-seo');
    assert.equal(q.params[3], false);
    assert.equal(typeof q.params[4], 'string');
  });

  it('exports valid PostgreSQL SQL dump with single-quote doubling and TRUE/FALSE booleans', () => {
    const dump = buildPostgresDumpSql({
      posts: [
        {
          id: 'post-1',
          category: 'Technical SEO',
          title: "Owner's Guide",
          status: 'published',
          publishedDate: '2027-01-01',
        },
      ],
      services: [
        {
          id: 'svc-1',
          category: 'seo',
          title: 'Audit\u0000Service',
          enabled: true,
        },
      ],
      caseStudies: [],
      pages: [],
      popups: [],
      leads: [],
      subscribers: [],
      media: [],
      settings: { brandName: 'IGDMA' },
      redirects: [],
      linkRules: [],
    });
    assert.ok(dump.includes('BEGIN;'));
    assert.ok(dump.includes('COMMIT;'));
    assert.ok(dump.includes("Owner''s Guide"));
    assert.ok(dump.includes('ON CONFLICT ("id") DO UPDATE SET'));
    assert.ok(dump.includes('TRUE'));
    assert.ok(!dump.includes('\u0000'));
    assert.ok(!dump.includes('`'));
    assert.ok(!dump.includes('ON DUPLICATE KEY UPDATE'));
  });
});
