import { auth } from './firebase';

export interface ProductionDiagnostics {
  ok: boolean;
  nodeVersion: string;
  environment: string;
  appUrlConfigured: boolean;
  db: {
    activeProvider: 'firebase' | 'mysql';
    configured: boolean;
    connected: boolean;
    host?: string;
    database?: string;
    port?: number;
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
    'Could not load MySQL table counts'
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
