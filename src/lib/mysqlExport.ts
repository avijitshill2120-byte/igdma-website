export interface MysqlBackupSnapshot {
  posts: Array<Record<string, unknown>>;
  services: Array<Record<string, unknown>>;
  caseStudies: Array<Record<string, unknown>>;
  pages: Array<Record<string, unknown>>;
  popups: Array<Record<string, unknown>>;
  leads: Array<Record<string, unknown>>;
  subscribers: Array<Record<string, unknown>>;
  media: Array<Record<string, unknown>>;
  settings: Record<string, unknown>;
  seoConfig?: Record<string, unknown>;
  integrations?: Record<string, unknown>;
  pageControl?: Record<string, unknown>;
  redirects: Array<Record<string, unknown>>;
  linkRules: Array<Record<string, unknown>>;
  notFoundLogs?: Array<Record<string, unknown>>;
  pageEvents?: Array<Record<string, unknown>>;
  activityLogs?: Array<Record<string, unknown>>;
  admins?: Array<Record<string, unknown>>;
}

function escapeSqlString(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\u0000/g, '\\0')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/'/g, "\\'")
    .replace(/"/g, '\\"')
    .replace(/\u001a/g, '\\Z');
}

function sqlVal(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return `'${escapeSqlString(String(val))}'`;
}

function str(record: Record<string, unknown>, key: string, maxLen = 200): string {
  const v = record[key];
  return typeof v === 'string' ? v.slice(0, maxLen) : '';
}

function boolNum(record: Record<string, unknown>, key: string, fallback = 0): number {
  const v = record[key];
  if (typeof v === 'boolean') return v ? 1 : 0;
  return fallback;
}

function intNum(record: Record<string, unknown>, key: string, fallback = 0): number {
  const v = record[key];
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
}

export const MYSQL_SCHEMA_SQL = `-- IGDMA cPanel MySQL / MariaDB Schema (Safe & Idempotent)
SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS \`posts\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`category\` VARCHAR(64) NOT NULL DEFAULT '',
  \`title\` VARCHAR(200) NOT NULL DEFAULT '',
  \`status\` VARCHAR(24) NOT NULL DEFAULT 'draft',
  \`published_date\` VARCHAR(40) NOT NULL DEFAULT '',
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_posts_status\` (\`status\`),
  KEY \`idx_posts_category\` (\`category\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`services\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`category\` VARCHAR(64) NOT NULL DEFAULT '',
  \`title\` VARCHAR(160) NOT NULL DEFAULT '',
  \`enabled\` TINYINT(1) NOT NULL DEFAULT 1,
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_services_enabled\` (\`enabled\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`case_studies\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`category\` VARCHAR(64) NOT NULL DEFAULT '',
  \`client\` VARCHAR(160) NOT NULL DEFAULT '',
  \`featured\` TINYINT(1) NOT NULL DEFAULT 0,
  \`enabled\` TINYINT(1) NOT NULL DEFAULT 1,
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_case_studies_enabled\` (\`enabled\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`pages\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`title\` VARCHAR(200) NOT NULL DEFAULT '',
  \`status\` VARCHAR(24) NOT NULL DEFAULT 'draft',
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_pages_status\` (\`status\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`popups\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`name\` VARCHAR(160) NOT NULL DEFAULT '',
  \`enabled\` TINYINT(1) NOT NULL DEFAULT 0,
  \`priority\` INT NOT NULL DEFAULT 0,
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`leads\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`email\` VARCHAR(200) NOT NULL DEFAULT '',
  \`name\` VARCHAR(160) NOT NULL DEFAULT '',
  \`status\` VARCHAR(40) NOT NULL DEFAULT 'new',
  \`source\` VARCHAR(64) NOT NULL DEFAULT 'website',
  \`payload_json\` LONGTEXT NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_leads_email\` (\`email\`),
  KEY \`idx_leads_status\` (\`status\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`subscribers\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`email\` VARCHAR(200) NOT NULL DEFAULT '',
  \`payload_json\` LONGTEXT NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_subscribers_email\` (\`email\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`media\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`label\` VARCHAR(160) NOT NULL DEFAULT '',
  \`url\` VARCHAR(2048) NOT NULL DEFAULT '',
  \`category\` VARCHAR(64) NOT NULL DEFAULT 'Uploads',
  \`alt_text\` VARCHAR(200) NOT NULL DEFAULT '',
  \`file_name\` VARCHAR(160) NOT NULL DEFAULT '',
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_media_category\` (\`category\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`settings\` (
  \`id\` VARCHAR(64) NOT NULL,
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`redirects\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`from_path\` VARCHAR(512) NOT NULL DEFAULT '',
  \`to_path\` VARCHAR(1024) NOT NULL DEFAULT '',
  \`enabled\` TINYINT(1) NOT NULL DEFAULT 1,
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`link_rules\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`keyword\` VARCHAR(200) NOT NULL DEFAULT '',
  \`enabled\` TINYINT(1) NOT NULL DEFAULT 1,
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`not_found_logs\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`path\` VARCHAR(512) NOT NULL DEFAULT '',
  \`hits\` INT NOT NULL DEFAULT 1,
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`page_events\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`path\` VARCHAR(512) NOT NULL DEFAULT '',
  \`event_type\` VARCHAR(40) NOT NULL DEFAULT 'pageview',
  \`payload_json\` LONGTEXT NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_page_events_type\` (\`event_type\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`activity_logs\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`action\` VARCHAR(80) NOT NULL DEFAULT '',
  \`payload_json\` LONGTEXT NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`admins\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`email\` VARCHAR(200) NOT NULL DEFAULT '',
  \`ai_role\` VARCHAR(40) NOT NULL DEFAULT 'publisher',
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_admins_email\` (\`email\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`ai_agent_runs\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`payload_json\` LONGTEXT NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`ai_versions\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`payload_json\` LONGTEXT NOT NULL,
  \`created_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`clients\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`name\` VARCHAR(200) NOT NULL DEFAULT '',
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`deals\` (
  \`id\` VARCHAR(128) NOT NULL,
  \`title\` VARCHAR(200) NOT NULL DEFAULT '',
  \`stage\` VARCHAR(64) NOT NULL DEFAULT 'lead',
  \`payload_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

export function buildMysqlDumpSql(snapshot: MysqlBackupSnapshot): string {
  const lines: string[] = [
    `-- IGDMA Full cPanel MySQL / phpMyAdmin Export`,
    `-- Generated: ${new Date().toISOString()}`,
    `-- Safe to re-import: uses CREATE TABLE IF NOT EXISTS and ON DUPLICATE KEY UPDATE`,
    '',
    MYSQL_SCHEMA_SQL,
    '',
  ];

  const emitUpsert = (
    table: string,
    cols: string[],
    values: unknown[],
    updateCols: string[]
  ) => {
    const colList = cols.map((c) => `\`${c}\``).join(', ');
    const valList = values.map((v) => sqlVal(v)).join(', ');
    const updList = updateCols.map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ');
    lines.push(
      `INSERT INTO \`${table}\` (${colList}) VALUES (${valList}) ON DUPLICATE KEY UPDATE ${updList};`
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
      [id, str(s, 'category', 64), str(s, 'title', 160), boolNum(s, 'enabled', 1), JSON.stringify(s)],
      ['category', 'title', 'enabled', 'payload_json']
    );
  });

  snapshot.caseStudies.forEach((c) => {
    const id = str(c, 'id', 128);
    if (!id) return;
    emitUpsert(
      'case_studies',
      ['id', 'category', 'client', 'featured', 'enabled', 'payload_json'],
      [id, str(c, 'category', 64), str(c, 'client', 160), boolNum(c, 'featured', 0), boolNum(c, 'enabled', 1), JSON.stringify(c)],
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
      [id, str(p, 'name', 160), boolNum(p, 'enabled', 0), intNum(p, 'priority', 0), JSON.stringify(p)],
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
      ['email', 'payload_json']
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
      [id, str(r, 'fromPath', 512), str(r, 'toPath', 1024), boolNum(r, 'enabled', 1), JSON.stringify(r)],
      ['from_path', 'to_path', 'enabled', 'payload_json']
    );
  });

  snapshot.linkRules.forEach((r) => {
    const id = str(r, 'id', 128);
    if (!id) return;
    emitUpsert(
      'link_rules',
      ['id', 'keyword', 'enabled', 'payload_json'],
      [id, str(r, 'keyword', 200), boolNum(r, 'enabled', 1), JSON.stringify(r)],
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
  return lines.join('\n');
}

export function downloadSqlFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/sql;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
