import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useCms } from '../../lib/cmsStore';
import {
  buildMysqlDumpSql,
  downloadSqlFile,
  MYSQL_SCHEMA_SQL,
} from '../../lib/mysqlExport';
import {
  buildPostgresDumpSql,
  POSTGRES_SCHEMA_SQL,
} from '../../lib/postgresExport';
import type { DbProvider } from '../../lib/mysqlClient';

interface DbStatusResponse {
  activeProvider: DbProvider;
  engine?: 'firestore' | 'mysql' | 'postgres';
  configured: boolean;
  connected: boolean;
  host?: string;
  database?: string;
  port?: number;
  ssl?: boolean;
  error?: string;
}

interface AdminCpanelDbCardProps {
  onNotify: (message: string) => void;
}

export function AdminCpanelDbCard({ onNotify }: AdminCpanelDbCardProps) {
  const {
    posts,
    services,
    caseStudies,
    customPages,
    popups,
    leads,
    subscribers,
    media,
    settings,
    seoConfig,
    integrations,
    pageControl,
    redirects,
    linkRules,
    admins,
  } = useCms();

  const [targetEngine, setTargetEngine] = useState<'postgres' | 'mysql'>('postgres');
  const [status, setStatus] = useState<DbStatusResponse | null>(null);
  const [checking, setChecking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const engineLabel = targetEngine === 'postgres' ? 'PostgreSQL' : 'MySQL';
  const defaultPort = targetEngine === 'postgres' ? 5432 : 3306;

  const buildSnapshot = useCallback(
    () => ({
      posts: posts as unknown as Array<Record<string, unknown>>,
      services: services as unknown as Array<Record<string, unknown>>,
      caseStudies: caseStudies as unknown as Array<Record<string, unknown>>,
      pages: customPages as unknown as Array<Record<string, unknown>>,
      popups: popups as unknown as Array<Record<string, unknown>>,
      leads: leads as unknown as Array<Record<string, unknown>>,
      subscribers: subscribers as unknown as Array<Record<string, unknown>>,
      media: media as unknown as Array<Record<string, unknown>>,
      settings: settings as unknown as Record<string, unknown>,
      seoConfig: seoConfig as unknown as Record<string, unknown>,
      integrations: integrations as unknown as Record<string, unknown>,
      pageControl: pageControl as unknown as Record<string, unknown>,
      redirects: redirects as unknown as Array<Record<string, unknown>>,
      linkRules: linkRules as unknown as Array<Record<string, unknown>>,
      admins: admins as unknown as Array<Record<string, unknown>>,
    }),
    [
      posts,
      services,
      caseStudies,
      customPages,
      popups,
      leads,
      subscribers,
      media,
      settings,
      seoConfig,
      integrations,
      pageControl,
      redirects,
      linkRules,
      admins,
    ]
  );

  const getToken = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in as admin first.');
    return user.getIdToken();
  };

  const checkStatus = useCallback(
    async (showToast = false, engineOverride?: 'postgres' | 'mysql') => {
      const selected = engineOverride ?? targetEngine;
      setChecking(true);
      setFeedback(null);
      try {
        const token = await getToken();
        const res = await fetch(`/api/admin/db/status?provider=${selected}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = (await res.json().catch(() => ({}))) as DbStatusResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || `Could not check database status (HTTP ${res.status}).`);
        }
        setStatus(data);
        if (showToast) {
          const label = selected === 'postgres' ? 'PostgreSQL' : 'MySQL';
          onNotify(
            data.connected
              ? `Connected to cPanel ${label} (${data.database}).`
              : data.configured
                ? `${label} configured but unreachable.`
                : `cPanel ${label} env vars are not set yet.`
          );
        }
      } catch (err) {
        setStatus(null);
        setFeedback({
          ok: false,
          text: err instanceof Error ? err.message : 'Status check failed.',
        });
      } finally {
        setChecking(false);
      }
    },
    [onNotify, targetEngine]
  );

  useEffect(() => {
    void checkStatus(false, targetEngine);
  }, [checkStatus, targetEngine]);

  const ENV_TEMPLATE =
    targetEngine === 'postgres'
      ? [
          'DB_PROVIDER=postgres',
          'DB_HOST=localhost',
          'DB_PORT=5432',
          'DB_NAME=your_cpanel_pg_db_name',
          'DB_USER=your_cpanel_pg_user',
          'DB_PASS=your_cpanel_pg_password',
          'DB_SSL=false',
        ].join('\n')
      : [
          'DB_PROVIDER=mysql',
          'DB_HOST=localhost',
          'DB_PORT=3306',
          'DB_NAME=your_cpanel_db_name',
          'DB_USER=your_cpanel_db_user',
          'DB_PASS=your_cpanel_db_password',
        ].join('\n');

  const handleInitSchema = async () => {
    if (!status?.connected) {
      setFeedback({
        ok: false,
        text: status?.configured
          ? `Cannot initialize tables because ${engineLabel} is unreachable (${status.error || 'check credentials and host'}).`
          : `cPanel ${engineLabel} is not connected yet. Add the .env variables below, restart the Node app, then click Test connection. You can also download the ${engineLabel} SQL dump right now.`,
      });
      onNotify(`Connect cPanel ${engineLabel} in .env first (or download the SQL dump).`);
      return;
    }
    setInitializing(true);
    setFeedback(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/admin/db/init-schema?provider=${targetEngine}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as { tablesEnsured?: number; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Schema initialization failed (HTTP ${res.status}).`);
      }
      setFeedback({
        ok: true,
        text: `Verified ${data.tablesEnsured ?? 19} ${engineLabel} tables safely (CREATE TABLE IF NOT EXISTS).`,
      });
      onNotify(`cPanel ${engineLabel} tables initialized.`);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not initialize schema.',
      });
    } finally {
      setInitializing(false);
    }
  };

  const handleMirrorToSql = async () => {
    if (!status?.connected) {
      setFeedback({
        ok: false,
        text: status?.configured
          ? `Cannot mirror data because ${engineLabel} is unreachable (${status.error || 'check credentials and host'}).`
          : `cPanel ${engineLabel} is not connected yet. Configure .env and restart your Node app—or download the SQL dump to import directly via ${targetEngine === 'postgres' ? 'phpPgAdmin / psql' : 'phpMyAdmin'}.`,
      });
      onNotify(`Connect cPanel ${engineLabel} in .env first (or download the SQL dump).`);
      return;
    }
    setSyncing(true);
    setFeedback(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/admin/db/sync?provider=${targetEngine}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(buildSnapshot()),
      });
      const data = (await res.json().catch(() => ({}))) as { totalRows?: number; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Mirror sync failed (HTTP ${res.status}).`);
      }
      setFeedback({
        ok: true,
        text: `Mirrored ${data.totalRows ?? 0} live records to cPanel ${engineLabel} without deleting existing rows.`,
      });
      onNotify(`Synced ${data.totalRows ?? 0} rows to cPanel ${engineLabel}.`);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : `Could not sync data to ${engineLabel}.`,
      });
    } finally {
      setSyncing(false);
    }
  };

  const activeProviderLabel =
    status?.activeProvider === 'postgres'
      ? 'cPanel PostgreSQL'
      : status?.activeProvider === 'mysql'
        ? 'cPanel MySQL'
        : 'Firebase Firestore';

  return (
    <div className="bg-white border border-[#DADCE0] rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#1A73E8]" />
            <h2 className="text-[15px] font-semibold text-[#202124]">
              cPanel PostgreSQL &amp; MySQL backup / migration bridge
            </h2>
          </div>
          <p className="text-[13.5px] text-[#5F6368] leading-relaxed max-w-2xl">
            <strong className="font-medium text-[#202124]">Firebase Authentication</strong> stays
            active for admin login across all modes. Use these non-destructive tools to initialize
            tables, test your connection, or export idempotent SQL dumps without overwriting live data.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-[#DADCE0] bg-[#F8F9FA] p-0.5 text-[12px] font-medium">
            <button
              type="button"
              onClick={() => setTargetEngine('postgres')}
              className={`h-8 px-3 rounded-full cursor-pointer transition-colors ${
                targetEngine === 'postgres'
                  ? 'bg-[#1A73E8] text-white'
                  : 'text-[#5F6368] hover:text-[#202124]'
              }`}
            >
              PostgreSQL
            </button>
            <button
              type="button"
              onClick={() => setTargetEngine('mysql')}
              className={`h-8 px-3 rounded-full cursor-pointer transition-colors ${
                targetEngine === 'mysql'
                  ? 'bg-[#1A73E8] text-white'
                  : 'text-[#5F6368] hover:text-[#202124]'
              }`}
            >
              MySQL
            </button>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={() => void checkStatus(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            Test connection
          </button>
        </div>
      </div>

      {/* Status Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
        <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/70 p-3.5 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[#137333] shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold text-[#137333]">Active Provider: {activeProviderLabel}</div>
            <div className="text-[12px] text-[#3C4043] mt-0.5">
              Firebase Auth protects all admin routes. Switch via <code className="font-mono">DB_PROVIDER</code> in cPanel <code className="font-mono">.env</code>.
            </div>
          </div>
        </div>

        <div
          className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${
            status?.connected
              ? 'border-[#CEEAD6] bg-[#E6F4EA]/70'
              : 'border-[#E8EAED] bg-[#F8F9FA]'
          }`}
        >
          {status?.connected ? (
            <CheckCircle2 className="w-4 h-4 text-[#137333] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[#5F6368] shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-semibold text-[#202124]">
              {status?.connected
                ? `cPanel ${engineLabel} Connected (${status.database})`
                : status?.configured
                  ? `cPanel ${engineLabel} Unreachable`
                  : `cPanel ${engineLabel} Not Configured Yet`}
            </div>
            <div className="text-[12px] text-[#5F6368] mt-0.5">
              {status?.connected
                ? `Ready at ${status.host}:${status.port ?? defaultPort}${status.ssl ? ' (SSL)' : ''}.`
                : status?.configured
                  ? status.error || 'Check DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASS in server .env.'
                  : 'Set credentials in cPanel .env or use the SQL download below.'}
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            const sql =
              targetEngine === 'postgres'
                ? buildPostgresDumpSql(buildSnapshot())
                : buildMysqlDumpSql(buildSnapshot());
            const dateStr = new Date().toISOString().slice(0, 10);
            downloadSqlFile(`igdma-cpanel-${targetEngine}-backup-${dateStr}.sql`, sql);
            onNotify(
              `Downloaded full ${engineLabel} SQL backup (${targetEngine === 'postgres' ? 'phpPgAdmin/psql' : 'phpMyAdmin'}).`
            );
          }}
          className="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download {engineLabel} SQL dump
        </button>

        <button
          type="button"
          onClick={() => {
            downloadSqlFile(
              `igdma-cpanel-${targetEngine}-schema.sql`,
              targetEngine === 'postgres' ? POSTGRES_SCHEMA_SQL : MYSQL_SCHEMA_SQL
            );
            onNotify(`Downloaded ${engineLabel} schema file (.sql).`);
          }}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {engineLabel} schema only (.sql)
        </button>

        <button
          type="button"
          disabled={initializing}
          onClick={() => void handleInitSchema()}
          className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-full border text-[13px] font-medium cursor-pointer disabled:opacity-60 ${
            status?.connected
              ? 'border-[#1A73E8] bg-white text-[#1A73E8] hover:bg-[#E8F0FE]/60'
              : 'border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] hover:bg-[#F1F3F4]'
          }`}
        >
          {initializing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Initialize {engineLabel} tables
        </button>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void handleMirrorToSql()}
          className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-full border text-[13px] font-medium cursor-pointer disabled:opacity-60 ${
            status?.connected
              ? 'border-[#137333] bg-white text-[#137333] hover:bg-[#E6F4EA]'
              : 'border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368] hover:bg-[#F1F3F4]'
          }`}
        >
          {syncing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Mirror live data to {engineLabel}
        </button>
      </div>

      {!status?.connected && (
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12px]">
          <div className="space-y-1 text-[#5F6368]">
            <div className="font-medium text-[#202124]">
              To connect cPanel {engineLabel}, add these to your cPanel <code className="font-mono">.env</code>:
            </div>
            <pre className="font-mono text-[11.5px] text-[#3C4043] whitespace-pre-wrap">{ENV_TEMPLATE}</pre>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(ENV_TEMPLATE).catch(() => undefined);
              onNotify(`Copied cPanel ${engineLabel} .env template.`);
            }}
            className="h-8 px-3.5 rounded-full border border-[#DADCE0] bg-white text-[12px] font-medium text-[#1A73E8] hover:bg-[#E8F0FE]/60 shrink-0 cursor-pointer"
          >
            Copy .env template
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-[12.5px] ${
            feedback.ok
              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
              : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
