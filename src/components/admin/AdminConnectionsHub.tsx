import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Database,
  HardDrive,
  Mail,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
} from 'lucide-react';
import { useCms } from '../../lib/cmsStore';
import { formatBytes } from '../../lib/imageSeo';
import {
  deleteMysqlCollectionRow,
  fetchMysqlCollectionRows,
  fetchMysqlTableCounts,
  fetchProductionDiagnostics,
  ProductionDiagnostics,
  triggerWebhookTest,
} from '../../lib/mysqlClient';

interface AdminConnectionsHubProps {
  onNotify: (message: string) => void;
}

const TABLE_LABELS: Array<{ table: string; label: string }> = [
  { table: 'posts', label: 'Posts' },
  { table: 'services', label: 'Services' },
  { table: 'case_studies', label: 'Case Studies' },
  { table: 'pages', label: 'Pages' },
  { table: 'popups', label: 'Popups' },
  { table: 'leads', label: 'Leads' },
  { table: 'subscribers', label: 'Subscribers' },
  { table: 'media', label: 'Media' },
  { table: 'settings', label: 'Settings' },
  { table: 'redirects', label: 'Redirects' },
  { table: 'link_rules', label: 'Link Rules' },
  { table: 'not_found_logs', label: '404 Logs' },
  { table: 'page_events', label: 'Page Events' },
  { table: 'activity_logs', label: 'Activity Logs' },
  { table: 'admins', label: 'Admins' },
  { table: 'ai_agent_runs', label: 'AI Runs' },
  { table: 'ai_versions', label: 'AI Versions' },
  { table: 'clients', label: 'CRM Clients' },
  { table: 'deals', label: 'CRM Deals' },
];

const DB_ENV_TEMPLATE = [
  'DB_PROVIDER=postgres',
  'DB_HOST=localhost',
  'DB_PORT=5432',
  'DB_NAME=your_cpanel_pg_db_name',
  'DB_USER=your_cpanel_pg_user',
  'DB_PASS=your_cpanel_pg_password',
  'DB_SSL=false',
].join('\n');

const SMTP_ENV_TEMPLATE = [
  'SMTP_HOST=mail.igdma.com',
  'SMTP_PORT=465',
  'SMTP_USER=noreply@igdma.com',
  'SMTP_PASS=your_email_password',
  'SMTP_FROM="IGDMA <noreply@igdma.com>"',
  'NOTIFY_EMAIL=contact@igdma.com',
].join('\n');

const WEBHOOK_ENV_TEMPLATE = [
  'CRM_WEBHOOK_URL=https://your-crm-endpoint.example/webhook',
  'CRM_WEBHOOK_SECRET=replace_with_long_random_secret',
].join('\n');

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium border ${
        ok
          ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
          : 'border-[#E8EAED] bg-[#F1F3F4] text-[#5F6368]'
      }`}
    >
      {ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
      {label}
    </span>
  );
}

function summarizeRow(row: Record<string, unknown>): { id: string; title: string; meta: string } {
  const rawId = row.id ?? row.slug ?? row.email ?? row.path ?? row.key ?? '';
  const id = String(rawId || 'row');
  const titleCandidate =
    row.title ??
    row.name ??
    row.label ??
    row.fullName ??
    row.email ??
    row.fromPath ??
    row.slug ??
    row.key ??
    id;
  const metaCandidate =
    row.status ?? row.updatedAt ?? row.createdAt ?? row.category ?? row.role ?? row.url ?? '';
  return {
    id,
    title: String(titleCandidate).slice(0, 90),
    meta: String(metaCandidate).slice(0, 90),
  };
}

export function AdminConnectionsHub({ onNotify }: AdminConnectionsHubProps) {
  const { projectId } = useCms();

  const [diagnostics, setDiagnostics] = useState<ProductionDiagnostics | null>(null);
  const [tableCounts, setTableCounts] = useState<Record<string, number>>({});
  const [selectedTable, setSelectedTable] = useState<string>('posts');
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [rowSearch, setRowSearch] = useState('');
  const [loadingDiag, setLoadingDiag] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [diagError, setDiagError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [webhookFeedback, setWebhookFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadDiagnostics = useCallback(async (showToast = false) => {
    setLoadingDiag(true);
    setDiagError(null);
    try {
      const data = await fetchProductionDiagnostics();
      setDiagnostics(data);
      if (data.db.connected) {
        try {
          const counts = await fetchMysqlTableCounts();
          setTableCounts(counts);
        } catch {
          setTableCounts({});
        }
      } else {
        setTableCounts({});
      }
      if (showToast) {
        onNotify('Production connection diagnostics refreshed.');
      }
    } catch (err) {
      setDiagError(err instanceof Error ? err.message : 'Could not load server diagnostics.');
    } finally {
      setLoadingDiag(false);
    }
  }, [onNotify]);

  const loadRows = useCallback(async (tableName: string) => {
    setLoadingRows(true);
    setRowError(null);
    setConfirmDeleteId(null);
    try {
      const items = await fetchMysqlCollectionRows(tableName);
      setRows(items);
    } catch (err) {
      setRows([]);
      setRowError(err instanceof Error ? err.message : `Could not load ${tableName} rows.`);
    } finally {
      setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    void loadDiagnostics(false);
  }, [loadDiagnostics]);

  useEffect(() => {
    if (diagnostics?.db.connected) {
      void loadRows(selectedTable);
    }
  }, [diagnostics?.db.connected, selectedTable, loadRows]);

  const filteredRows = useMemo(() => {
    const q = rowSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(q));
  }, [rows, rowSearch]);

  const handleDeleteRow = async (id: string) => {
    setDeletingId(id);
    setRowError(null);
    try {
      await deleteMysqlCollectionRow(selectedTable, id);
      setRows((prev) => prev.filter((r) => String(r.id ?? '') !== id));
      setTableCounts((prev) => ({
        ...prev,
        [selectedTable]: Math.max(0, (prev[selectedTable] ?? 1) - 1),
      }));
      setConfirmDeleteId(null);
      onNotify(`Deleted record ${id} from ${selectedTable}.`);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : `Failed to delete ${id}.`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleTestWebhook = async () => {
    setTestingWebhook(true);
    setWebhookFeedback(null);
    try {
      const res = await triggerWebhookTest();
      setWebhookFeedback({
        ok: res.ok,
        text: res.message || (res.ok ? 'Webhook delivered successfully.' : 'Webhook test failed.'),
      });
      onNotify(res.ok ? 'Test webhook ping succeeded.' : 'Test webhook returned an error.');
    } catch (err) {
      setWebhookFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Webhook test failed.',
      });
    } finally {
      setTestingWebhook(false);
    }
  };

  const copyEnv = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    onNotify(`Copied ${label} .env block.`);
  };

  return (
    <div className="space-y-5">
      {/* Header & Refresh */}
      <div className="bg-white border border-[#DADCE0] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#202124]">
              Production health &amp; connections hub
            </h2>
            <p className="text-[13px] text-[#5F6368] mt-1 max-w-2xl leading-relaxed">
              Live status for your cPanel server, PostgreSQL/MySQL database, local image storage, email alerts,
              CRM webhook, and Firebase Authentication. All secrets stay server-side in cPanel{' '}
              <code className="font-mono text-[#202124]">.env</code>.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingDiag}
            onClick={() => void loadDiagnostics(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingDiag ? 'animate-spin' : ''}`} />
            Refresh status
          </button>
        </div>

        {diagError && (
          <div className="flex items-start gap-2 rounded-lg border border-[#FAD2CF] bg-[#FCE8E6] px-3.5 py-2.5 text-[12.5px] text-[#C5221F]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{diagError}</span>
          </div>
        )}

        {diagnostics && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[12.5px]">
            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 space-y-1">
              <div className="text-[#5F6368]">Runtime &amp; mode</div>
              <div className="font-semibold text-[#202124] font-mono">
                {diagnostics.nodeVersion} · {diagnostics.environment}
              </div>
              <StatusBadge ok={diagnostics.build.distPresent} label={diagnostics.build.distPresent ? 'Build ready' : 'Build missing'} />
            </div>

            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 space-y-1">
              <div className="text-[#5F6368]">Active DB provider</div>
              <div className="font-semibold text-[#202124] uppercase">
                {diagnostics.db.activeProvider}
              </div>
              <StatusBadge
                ok={diagnostics.db.activeProvider === 'firebase' || diagnostics.db.connected}
                label={
                  diagnostics.db.activeProvider === 'postgres'
                    ? diagnostics.db.connected
                      ? 'PostgreSQL live'
                      : 'PostgreSQL unreachable'
                    : diagnostics.db.activeProvider === 'mysql'
                      ? diagnostics.db.connected
                        ? 'MySQL live'
                        : 'MySQL unreachable'
                      : 'Firebase fallback live'
                }
              />
            </div>

            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 space-y-1">
              <div className="text-[#5F6368]">Security protections</div>
              <div className="font-semibold text-[#202124]">
                {diagnostics.security.headersActive && diagnostics.security.rateLimitingActive
                  ? 'Active'
                  : 'Partial'}
              </div>
              <StatusBadge
                ok={diagnostics.security.firebaseAuthEnforced}
                label={diagnostics.security.firebaseAuthEnforced ? 'Admin auth enforced' : 'Auth check off'}
              />
            </div>

            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 space-y-1">
              <div className="text-[#5F6368]">Site URL config</div>
              <div className="font-semibold text-[#202124]">
                {diagnostics.appUrlConfigured ? 'Configured' : 'Default domain'}
              </div>
              <StatusBadge
                ok={diagnostics.appUrlConfigured}
                label={diagnostics.appUrlConfigured ? 'APP_URL set' : 'Set APP_URL in .env'}
              />
            </div>
          </div>
        )}
      </div>

      {/* cPanel MySQL Database & Interactive Table Browser */}
      <div className="bg-white border border-[#DADCE0] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#1A73E8]" />
            <h3 className="text-[15px] font-semibold text-[#202124]">
              cPanel SQL database &amp; table browser
              {diagnostics?.db.engine ? ` (${diagnostics.db.engine})` : ''}
            </h3>
          </div>
          {diagnostics && (
            <StatusBadge
              ok={diagnostics.db.connected}
              label={
                diagnostics.db.connected
                  ? `Connected · ${diagnostics.db.database}`
                  : diagnostics.db.configured
                    ? 'Configured, unreachable'
                    : 'Not configured'
              }
            />
          )}
        </div>

        <p className="text-[13px] text-[#5F6368] leading-relaxed">
          All 19 CMS and CRM tables are served through authenticated API routes when{' '}
          <code className="font-mono text-[#202124]">DB_PROVIDER=postgres</code> or{' '}
          <code className="font-mono text-[#202124]">DB_PROVIDER=mysql</code> is set on cPanel.
          Firebase remains available as your authentication provider and safe fallback.
        </p>

        {/* Table Selector Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
          {TABLE_LABELS.map(({ table, label }) => {
            const count = tableCounts[table];
            const isSelected = selectedTable === table;
            return (
              <button
                key={table}
                type="button"
                onClick={() => setSelectedTable(table)}
                className={`text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#1A73E8] bg-[#E8F0FE]/70'
                    : 'border-[#E8EAED] bg-[#F8F9FA] hover:border-[#1A73E8]/40'
                }`}
              >
                <div className="text-[11.5px] font-medium text-[#3C4043] truncate">{label}</div>
                <div className="font-display text-[16px] font-semibold text-[#202124] tabular-nums">
                  {typeof count === 'number' ? count : '—'}
                </div>
              </button>
            );
          })}
        </div>

        {diagnostics?.db.connected ? (
          <div className="space-y-3 pt-2 border-t border-[#E8EAED]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#5F6368] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rowSearch}
                  onChange={(e) => setRowSearch(e.target.value)}
                  placeholder={`Search ${selectedTable} rows…`}
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#DADCE0] text-[13px]"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadRows(selectedTable)}
                disabled={loadingRows}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#DADCE0] text-[12.5px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingRows ? 'animate-spin' : ''}`} />
                Reload {selectedTable}
              </button>
            </div>

            {rowError && (
              <div className="text-[12.5px] text-[#C5221F] bg-[#FCE8E6] border border-[#FAD2CF] rounded-lg px-3 py-2">
                {rowError}
              </div>
            )}

            <div className="border border-[#E8EAED] rounded-lg overflow-hidden">
              <div className="max-h-72 overflow-y-auto divide-y divide-[#E8EAED]">
                {loadingRows ? (
                  <div className="px-4 py-6 text-center text-[13px] text-[#5F6368]">
                    Loading rows from {selectedTable}…
                  </div>
                ) : filteredRows.length === 0 ? (
                  <div className="px-4 py-6 text-center text-[13px] text-[#5F6368]">
                    No rows found in <code className="font-mono">{selectedTable}</code>.
                  </div>
                ) : (
                  filteredRows.slice(0, 50).map((row) => {
                    const summary = summarizeRow(row);
                    const isConfirming = confirmDeleteId === summary.id;
                    return (
                      <div
                        key={summary.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px] hover:bg-[#F8F9FA]"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#202124] truncate">{summary.title}</div>
                          <div className="text-[11.5px] text-[#5F6368] font-mono truncate">
                            {summary.id}
                            {summary.meta ? ` · ${summary.meta}` : ''}
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-1.5">
                          {isConfirming ? (
                            <>
                              <button
                                type="button"
                                disabled={deletingId === summary.id}
                                onClick={() => void handleDeleteRow(summary.id)}
                                className="h-7 px-2.5 rounded-full bg-[#D93025] text-white text-[11.5px] font-medium cursor-pointer disabled:opacity-60"
                              >
                                {deletingId === summary.id ? 'Deleting…' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-7 px-2.5 rounded-full border border-[#DADCE0] text-[11.5px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(summary.id)}
                              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-[#DADCE0] text-[#5F6368] hover:text-[#D93025] hover:border-[#FAD2CF] text-[11.5px] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              {filteredRows.length > 50 && (
                <div className="px-4 py-2 bg-[#F8F9FA] border-t border-[#E8EAED] text-[11.5px] text-[#5F6368]">
                  Showing first 50 of {filteredRows.length} matching rows. Use search to narrow results.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px]">
            <div className="space-y-1 text-[#5F6368]">
              <div className="font-medium text-[#202124]">
                To enable cPanel PostgreSQL as your primary database, add these lines in cPanel{' '}
                <code className="font-mono">.env</code> and restart Node (or set{' '}
                <code className="font-mono">DB_PROVIDER=mysql</code> with port{' '}
                <code className="font-mono">3306</code> for MySQL):
              </div>
              <pre className="font-mono text-[11.5px] text-[#3C4043] whitespace-pre-wrap">
                {DB_ENV_TEMPLATE}
              </pre>
            </div>
            <button
              type="button"
              onClick={() => copyEnv(DB_ENV_TEMPLATE, 'PostgreSQL')}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-[#DADCE0] bg-white text-[12px] font-medium text-[#1A73E8] hover:bg-[#E8F0FE]/60 shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy .env
            </button>
          </div>
        )}
      </div>

      {/* Media Storage, SMTP & Webhook Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* cPanel Media Storage */}
        <div className="bg-white border border-[#DADCE0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#1A73E8]" />
              <h3 className="text-[14.5px] font-semibold text-[#202124]">
                cPanel media storage (/uploads/)
              </h3>
            </div>
            {diagnostics && (
              <StatusBadge
                ok={diagnostics.media.uploadsDirReady}
                label={diagnostics.media.uploadsDirReady ? 'Writable' : 'Check permissions'}
              />
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 text-[12.5px]">
            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2">
              <div className="text-[#5F6368]">Stored files</div>
              <div className="font-display text-[18px] font-semibold text-[#202124] tabular-nums">
                {diagnostics?.media.fileCount ?? '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2">
              <div className="text-[#5F6368]">Disk usage</div>
              <div className="font-display text-[18px] font-semibold text-[#202124] tabular-nums">
                {diagnostics ? formatBytes(diagnostics.media.totalBytes) : '—'}
              </div>
            </div>
          </div>
          <p className="text-[12px] text-[#5F6368] leading-relaxed">
            Uploads are validated server-side for image file type and capped at 8 MB per file.
          </p>
        </div>

        {/* CRM Webhook */}
        <div className="bg-white border border-[#DADCE0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Webhook className="w-4 h-4 text-[#1A73E8]" />
              <h3 className="text-[14.5px] font-semibold text-[#202124]">
                External CRM webhook
              </h3>
            </div>
            {diagnostics && (
              <StatusBadge
                ok={diagnostics.webhook.configured}
                label={diagnostics.webhook.configured ? 'Configured' : 'Optional'}
              />
            )}
          </div>
          {diagnostics?.webhook.configured ? (
            <div className="text-[12.5px] text-[#3C4043] space-y-1">
              <div>
                Target host:{' '}
                <code className="font-mono text-[#202124]">{diagnostics.webhook.host}</code>
              </div>
              <div>
                Signed payloads:{' '}
                <span className="font-medium">
                  {diagnostics.webhook.hasSecret ? 'Enabled (HMAC secret set)' : 'Disabled (set CRM_WEBHOOK_SECRET)'}
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-2.5 flex items-center justify-between gap-2 text-[11.5px]">
              <pre className="font-mono text-[#3C4043] whitespace-pre-wrap">{WEBHOOK_ENV_TEMPLATE}</pre>
              <button
                type="button"
                onClick={() => copyEnv(WEBHOOK_ENV_TEMPLATE, 'Webhook')}
                className="h-7 px-3 rounded-full border border-[#DADCE0] bg-white text-[#1A73E8] font-medium shrink-0 cursor-pointer"
              >
                Copy
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testingWebhook || !diagnostics?.webhook.configured}
              onClick={() => void handleTestWebhook()}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-[#1A73E8] text-[12px] font-medium text-[#1A73E8] hover:bg-[#E8F0FE]/60 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {testingWebhook ? 'Sending…' : 'Test webhook'}
            </button>
          </div>
          {webhookFeedback && (
            <div
              className={`text-[12px] rounded-lg px-3 py-2 border ${
                webhookFeedback.ok
                  ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
                  : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
              }`}
            >
              {webhookFeedback.text}
            </div>
          )}
        </div>
      </div>

      {/* SMTP Email Notifications */}
      <div className="bg-white border border-[#DADCE0] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#1A73E8]" />
            <h3 className="text-[14.5px] font-semibold text-[#202124]">
              cPanel SMTP email notifications
            </h3>
          </div>
          {diagnostics && (
            <StatusBadge
              ok={diagnostics.smtp.configured}
              label={diagnostics.smtp.configured ? 'Configured' : 'Not configured'}
            />
          )}
        </div>

        {diagnostics?.smtp.configured ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12.5px]">
            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2">
              <div className="text-[#5F6368]">SMTP host</div>
              <div className="font-mono text-[#202124] mt-0.5">
                {diagnostics.smtp.host}:{diagnostics.smtp.port ?? 465}
              </div>
            </div>
            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2">
              <div className="text-[#5F6368]">Sender address</div>
              <div className="font-mono text-[#202124] mt-0.5 truncate">
                {diagnostics.smtp.from || '—'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2">
              <div className="text-[#5F6368]">Alert inbox</div>
              <div className="font-mono text-[#202124] mt-0.5 truncate">
                {diagnostics.smtp.notifyEmail || '—'}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px]">
            <pre className="font-mono text-[11.5px] text-[#3C4043] whitespace-pre-wrap">
              {SMTP_ENV_TEMPLATE}
            </pre>
            <button
              type="button"
              onClick={() => copyEnv(SMTP_ENV_TEMPLATE, 'SMTP')}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-[#DADCE0] bg-white text-[12px] font-medium text-[#1A73E8] hover:bg-[#E8F0FE]/60 shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy .env
            </button>
          </div>
        )}
      </div>

      {/* Firebase Auth & AI Provider Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#DADCE0] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#137333]" />
              <h3 className="text-[14.5px] font-semibold text-[#202124]">
                Firebase Authentication
              </h3>
            </div>
            <StatusBadge ok label="Active" />
          </div>
          <p className="text-[12.5px] text-[#5F6368] leading-relaxed">
            Admin sign-in is verified with Firebase project{' '}
            <code className="font-mono text-[#202124]">{projectId}</code>. Every protected server
            route checks the signed-in admin token before reading or writing data.
          </p>
        </div>

        <div className="bg-white border border-[#DADCE0] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#1A73E8]" />
            <h3 className="text-[14.5px] font-semibold text-[#202124]">
              AI provider readiness
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <StatusBadge ok={Boolean(diagnostics?.ai.geminiConfigured)} label="Gemini" />
            <StatusBadge ok={Boolean(diagnostics?.ai.groqConfigured)} label="Groq" />
            <StatusBadge ok={Boolean(diagnostics?.ai.openrouterConfigured)} label="OpenRouter" />
            <StatusBadge ok={Boolean(diagnostics?.ai.ollamaConfigured)} label="Ollama" />
          </div>
          <p className="text-[12px] text-[#5F6368]">
            Manage provider keys inside the <strong>AI &amp; API keys</strong> tab (server env keys
            always take priority in production).
          </p>
        </div>
      </div>
    </div>
  );
}
