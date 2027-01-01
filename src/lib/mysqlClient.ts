import { auth } from './firebase';

export type DbProvider = 'firebase' | 'mysql' | 'postgres';

export interface ProductionDiagnostics {
  ok: boolean;
  nodeVersion: string;
  environment: string;
  appUrlConfigured: boolean;
  db: {
    activeProvider: DbProvider;
    engine?: 'firestore' | 'mysql' | 'postgres';
    configured: boolean;
    connected: boolean;
    host?: string;
    database?: string;
    port?: number;
    ssl?: boolean;
    error?: string;
  };
  media: {
    uploadsDirReady: boolean;
    fileCount: number;
    totalBytes: number;
  };
  smtp: {
    configured: boolean;
    host?: string;
    port?: number;
    from?: string;
    notifyEmail?: string;
  };
  webhook: {
    configured: boolean;
    host?: string;
    hasSecret: boolean;
  };
  ai: {
    storage?: 'postgres' | 'mysql' | 'firestore';
    geminiConfigured: boolean;
    groqConfigured: boolean;
    openrouterConfigured: boolean;
    ollamaConfigured: boolean;
  };
  build: {
    distPresent: boolean;
  };
  security: {
    headersActive: boolean;
    rateLimitingActive: boolean;
    firebaseAuthEnforced: boolean;
  };
}

export interface RuntimeDbConfig {
  dbProvider: DbProvider;
  authProvider: 'firebase';
  dbConnected?: boolean;
  postgresConnected?: boolean;
  mysqlConnected: boolean;
}

export interface MysqlSiteBootstrapData {
  posts: Array<Record<string, unknown>>;
  services: Array<Record<string, unknown>>;
  caseStudies: Array<Record<string, unknown>>;
  pages: Array<Record<string, unknown>>;
  popups: Array<Record<string, unknown>>;
  leads?: Array<Record<string, unknown>>;
  subscribers?: Array<Record<string, unknown>>;
  media?: Array<Record<string, unknown>>;
  settings: Record<string, unknown> | null;
  seo: Record<string, unknown> | null;
  integrations: Record<string, unknown> | null;
  pageControl: Record<string, unknown> | null;
  redirects: Array<Record<string, unknown>>;
  linkRules: Array<Record<string, unknown>>;
  notFoundLogs?: Array<Record<string, unknown>>;
  pageEvents?: Array<Record<string, unknown>>;
  activityLogs?: Array<Record<string, unknown>>;
  admins?: Array<Record<string, unknown>>;
  aiAgentRuns?: Array<Record<string, unknown>>;
  aiVersions?: Array<Record<string, unknown>>;
  clients?: Array<Record<string, unknown>>;
  deals?: Array<Record<string, unknown>>;
}

async function getAuthHeaders(contentType?: string): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in as admin first.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    ...(contentType ? { 'Content-Type': contentType } : {}),
  };
}

async function readJsonOrError<T>(res: Response, fallbackMsg: string): Promise<T> {
  const text = await res.text();
  let parsed: unknown = {};
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = {};
    }
  }
  if (!res.ok) {
    const errMsg = (parsed as { error?: string })?.error;
    throw new Error(errMsg || `${fallbackMsg} (HTTP ${res.status}).`);
  }
  return parsed as T;
}

export async function fetchRuntimeConfig(): Promise<RuntimeDbConfig> {
  const res = await fetch('/api/public/runtime-config');
  return readJsonOrError<RuntimeDbConfig>(res, 'Could not load runtime configuration');
}

export async function fetchPublicSiteData(): Promise<MysqlSiteBootstrapData & { provider: DbProvider }> {
  const res = await fetch('/api/public/site-data');
  return readJsonOrError(res, 'Could not load public site data');
}

export async function fetchAdminBootstrap(): Promise<{
  provider: DbProvider;
  dbConnected?: boolean;
  postgresConnected?: boolean;
  mysqlConnected: boolean;
  data: MysqlSiteBootstrapData | null;
}> {
  const res = await fetch('/api/admin/bootstrap', {
    headers: await getAuthHeaders(),
  });
  return readJsonOrError(res, 'Could not load admin database bootstrap');
}

export async function submitPublicLead(payload: Record<string, unknown>): Promise<{ ok: boolean; id: string }> {
  const res = await fetch('/api/public/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJsonOrError(res, 'Could not submit inquiry');
}

export async function submitPublicSubscriber(email: string, source = 'footer'): Promise<{ ok: boolean; id: string }> {
  const res = await fetch('/api/public/subscribers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, source }),
  });
  return readJsonOrError(res, 'Could not save subscription');
}

export async function fetchProductionDiagnostics(): Promise<ProductionDiagnostics> {
  const res = await fetch('/api/admin/diagnostics', {
    headers: await getAuthHeaders(),
  });
  return readJsonOrError<ProductionDiagnostics>(res, 'Could not load diagnostics');
}

export async function fetchMysqlTableCounts(): Promise<Record<string, number>> {
  const res = await fetch('/api/admin/db/tables', {
    headers: await getAuthHeaders(),
  });
  const data = await readJsonOrError<{ counts: Record<string, number> }>(
    res,
    'Could not load SQL table counts'
  );
  return data.counts ?? {};
}

export async function fetchMysqlCollectionRows(
  collection: string
): Promise<Array<Record<string, unknown>>> {
  const res = await fetch(`/api/admin/data/${encodeURIComponent(collection)}`, {
    headers: await getAuthHeaders(),
  });
  const data = await readJsonOrError<{ items: Array<Record<string, unknown>> }>(
    res,
    `Could not load ${collection} rows`
  );
  return data.items ?? [];
}

export async function upsertMysqlCollectionRow(
  collection: string,
  id: string,
  payload: Record<string, unknown>
): Promise<void> {
  const res = await fetch(
    `/api/admin/data/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: await getAuthHeaders('application/json'),
      body: JSON.stringify(payload),
    }
  );
  await readJsonOrError(res, `Could not save ${collection}/${id}`);
}

export async function deleteMysqlCollectionRow(collection: string, id: string): Promise<void> {
  const res = await fetch(
    `/api/admin/data/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: await getAuthHeaders(),
    }
  );
  await readJsonOrError(res, `Could not delete ${collection}/${id}`);
}

export async function triggerWebhookTest(): Promise<{ ok: boolean; status?: number; message: string }> {
  const res = await fetch('/api/admin/webhook/test', {
    method: 'POST',
    headers: await getAuthHeaders('application/json'),
    body: JSON.stringify({ event: 'admin_test_ping' }),
  });
  return readJsonOrError(res, 'Webhook test failed');
}
