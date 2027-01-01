import {
  ALLOWED_COLLECTION_MAP,
  ALL_TABLES,
  deleteMysqlItem,
  getAllAdminSiteDataFromMysql,
  getMysqlItem,
  getMysqlStatus,
  getMysqlTableCounts,
  getPublicSiteDataFromMysql,
  initMysqlSchema,
  isValidRecordId,
  listMysqlCollection,
  resolveAllowedTable,
  syncSnapshotToMysql,
  type MysqlTableName,
  upsertMysqlItem,
} from './mysqlAdapter.ts';
import {
  deletePostgresItem,
  getAllAdminSiteDataFromPostgres,
  getPostgresItem,
  getPostgresStatus,
  getPostgresTableCounts,
  getPublicSiteDataFromPostgres,
  initPostgresSchema,
  listPostgresCollection,
  parsePostgresConfig,
  syncSnapshotToPostgres,
  upsertPostgresItem,
} from './postgresAdapter.ts';

export type DbProvider = 'firebase' | 'mysql' | 'postgres';
export type SqlDbProvider = 'mysql' | 'postgres';

export interface DbEnvStatus {
  activeProvider: DbProvider;
  engine: 'firestore' | 'mysql' | 'postgres';
  configured: boolean;
  connected: boolean;
  host?: string;
  database?: string;
  port?: number;
  ssl?: boolean;
  error?: string;
}

export function getActiveDbProvider(env: NodeJS.ProcessEnv = process.env): DbProvider {
  const raw = (env.DB_PROVIDER || 'firebase').trim().toLowerCase();
  if (raw === 'postgres' || raw === 'postgresql' || raw === 'pg') {
    return 'postgres';
  }
  if (raw === 'mysql' || raw === 'mariadb') {
    return 'mysql';
  }
  return 'firebase';
}

export function isSqlDbProvider(provider: DbProvider): provider is SqlDbProvider {
  return provider === 'mysql' || provider === 'postgres';
}

/**
 * Determines which SQL engine to target for admin staging/diagnostics when DB_PROVIDER=firebase.
 */
function resolveSqlTarget(target?: SqlDbProvider): SqlDbProvider {
  if (target === 'postgres' || target === 'mysql') return target;
  const active = getActiveDbProvider();
  if (isSqlDbProvider(active)) return active;

  // Auto-detect PostgreSQL if DATABASE_URL or port 5432 is explicitly configured while DB_PROVIDER=firebase
  const pgUrl = (process.env.DATABASE_URL || '').trim();
  if (/^postgres(?:ql)?:\/\//i.test(pgUrl) || String(process.env.DB_PORT || '').trim() === '5432') {
    return 'postgres';
  }
  if (parsePostgresConfig().configured && (process.env.PGHOST || process.env.DB_SSL !== undefined)) {
    return 'postgres';
  }
  return 'mysql';
}

export async function getDbStatus(target?: SqlDbProvider): Promise<DbEnvStatus> {
  const activeProvider = getActiveDbProvider();
  const effectiveSql = resolveSqlTarget(target);

  if (effectiveSql === 'postgres') {
    const pgStatus = await getPostgresStatus();
    return {
      activeProvider,
      engine: activeProvider === 'firebase' && !target ? 'firestore' : 'postgres',
      configured: pgStatus.configured,
      connected: pgStatus.connected,
      host: pgStatus.host,
      database: pgStatus.database,
      port: pgStatus.port,
      ssl: pgStatus.ssl,
      ...(pgStatus.error ? { error: pgStatus.error } : {}),
    };
  }

  const myStatus = await getMysqlStatus();
  return {
    activeProvider,
    engine: activeProvider === 'firebase' && !target ? 'firestore' : 'mysql',
    configured: myStatus.configured,
    connected: myStatus.connected,
    host: myStatus.host,
    database: myStatus.database,
    port: myStatus.port,
    ...(myStatus.error ? { error: myStatus.error } : {}),
  };
}

export async function getDbTableCounts(target?: SqlDbProvider): Promise<Record<string, number>> {
  return resolveSqlTarget(target) === 'postgres'
    ? getPostgresTableCounts()
    : getMysqlTableCounts();
}

export async function initDbSchema(
  target?: SqlDbProvider
): Promise<{ tablesEnsured: number; engine: SqlDbProvider }> {
  const engine = resolveSqlTarget(target);
  const res = engine === 'postgres' ? await initPostgresSchema() : await initMysqlSchema();
  return { ...res, engine };
}

export async function listDbCollection(
  table: MysqlTableName,
  limitRows = 200,
  target?: SqlDbProvider
): Promise<Array<Record<string, unknown>>> {
  return resolveSqlTarget(target) === 'postgres'
    ? listPostgresCollection(table, limitRows)
    : listMysqlCollection(table, limitRows);
}

export async function getDbItem(
  table: MysqlTableName,
  id: string,
  target?: SqlDbProvider
): Promise<Record<string, unknown> | null> {
  return resolveSqlTarget(target) === 'postgres'
    ? getPostgresItem(table, id)
    : getMysqlItem(table, id);
}

export async function upsertDbItem(
  table: MysqlTableName,
  id: string,
  payload: Record<string, unknown>,
  target?: SqlDbProvider
): Promise<void> {
  if (resolveSqlTarget(target) === 'postgres') {
    await upsertPostgresItem(table, id, payload);
    return;
  }
  await upsertMysqlItem(table, id, payload);
}

export async function deleteDbItem(
  table: MysqlTableName,
  id: string,
  target?: SqlDbProvider
): Promise<boolean> {
  return resolveSqlTarget(target) === 'postgres'
    ? deletePostgresItem(table, id)
    : deleteMysqlItem(table, id);
}

export async function getPublicSiteDataFromDb() {
  const active = getActiveDbProvider();
  if (active === 'postgres') return getPublicSiteDataFromPostgres();
  return getPublicSiteDataFromMysql();
}

export async function getAllAdminSiteDataFromDb() {
  const active = getActiveDbProvider();
  if (active === 'postgres') return getAllAdminSiteDataFromPostgres();
  return getAllAdminSiteDataFromMysql();
}

export async function syncSnapshotToDb(
  snapshot: Record<string, unknown>,
  target?: SqlDbProvider
): Promise<{ syncedTables: Record<string, number>; totalRows: number; engine: SqlDbProvider }> {
  const engine = resolveSqlTarget(target);
  const res =
    engine === 'postgres'
      ? await syncSnapshotToPostgres(snapshot)
      : await syncSnapshotToMysql(snapshot);
  return { ...res, engine };
}

export {
  ALLOWED_COLLECTION_MAP,
  ALL_TABLES,
  isValidRecordId,
  resolveAllowedTable,
  type MysqlTableName,
};
