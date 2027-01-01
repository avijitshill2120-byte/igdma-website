import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AiScope, ALL_AI_SCOPES, useCms } from '../../lib/cmsStore';
import { auth } from '../../lib/firebase';
import { FreeModelOption } from '../../lib/adminAgentExecutor';

interface ProviderPublicStatus {
  configured: boolean;
  source: 'admin' | 'env' | 'none';
  masked: string;
}

interface PublicAiConfig {
  defaultModelId: string;
  defaultMode: 'autonomous' | 'review';
  autoSnapshotBeforeAi: boolean;
  maxActionsPerRun: number;
  customInstructions: string;
  allowedScopes: string[];
  ollamaBaseUrl: string;
  ollamaModel: string;
  ollamaSource: 'admin' | 'env' | 'none';
  providers: {
    gemini: ProviderPublicStatus;
    groq: ProviderPublicStatus;
    openrouter: ProviderPublicStatus;
    ollama: ProviderPublicStatus;
  };
  updatedBy: string;
  updatedAt: string;
}

export interface AdminAiSettingsPanelProps {
  onNotify: (message: string) => void;
  onConfigSaved?: (info: {
    models: FreeModelOption[];
    defaultModelId: string;
    defaultMode: 'autonomous' | 'review';
    autoSnapshotBeforeAi: boolean;
  }) => void;
}

const SCOPE_LABELS: Record<AiScope, { title: string; desc: string }> = {
  content: {
    title: 'Content & Case Studies',
    desc: 'Create, edit, publish, or delete blog posts, services, and case studies',
  },
  pages: {
    title: 'Pages & Navigation',
    desc: 'Build /p/* custom landing pages and toggle top-bar / footer page controls',
  },
  seo: {
    title: 'RankMath SEO & Redirects',
    desc: 'Edit global SEO, schema rules, 301/302 redirects, and auto-link rules',
  },
  popups: {
    title: 'Popups & Media',
    desc: 'Create conversion popups, announcement banners, and media assets',
  },
  crm: {
    title: 'CRM Leads & Pipeline',
    desc: 'Update lead stages, notes, and prospect details',
  },
  settings: {
    title: 'Brand, Chrome & Integrations',
    desc: 'Change site branding, hero copy, GA4/GTM tags, and header CTA',
  },
};

export function AdminAiSettingsPanel({ onNotify, onConfigSaved }: AdminAiSettingsPanelProps) {
  const { currentAiPermissions, currentAiRole } = useCms();
  const canManage = currentAiPermissions.canManageKeys;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [config, setConfig] = useState<PublicAiConfig | null>(null);
  const [models, setModels] = useState<FreeModelOption[]>([]);

  // Form fields
  const [geminiInput, setGeminiInput] = useState('');
  const [groqInput, setGroqInput] = useState('');
  const [openrouterInput, setOpenrouterInput] = useState('');
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState('');
  const [ollamaModel, setOllamaModel] = useState('llama3.2');

  const [showKey, setShowKey] = useState<Record<'gemini' | 'groq' | 'openrouter', boolean>>({
    gemini: false,
    groq: false,
    openrouter: false,
  });

  const [defaultModelId, setDefaultModelId] = useState('gemini-helium');
  const [defaultMode, setDefaultMode] = useState<'autonomous' | 'review'>('autonomous');
  const [autoSnapshotBeforeAi, setAutoSnapshotBeforeAi] = useState(true);
  const [maxActionsPerRun, setMaxActionsPerRun] = useState(12);
  const [allowedScopes, setAllowedScopes] = useState<string[]>([...ALL_AI_SCOPES]);
  const [customInstructions, setCustomInstructions] = useState('');

  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string } | undefined>
  >({});

  const fetchConfigAndModels = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    try {
      const idToken = await user.getIdToken();
      const [cfgRes, modRes] = await Promise.all([
        fetch('/api/admin-agent/config', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
        fetch('/api/admin-agent/models', {
          headers: { Authorization: `Bearer ${idToken}` },
        }),
      ]);
      const cfgJson = (await cfgRes.json()) as { config?: PublicAiConfig; error?: string };
      const modJson = (await modRes.json()) as { models?: FreeModelOption[]; error?: string };
      if (!cfgRes.ok || !cfgJson.config) {
        throw new Error(cfgJson.error || `Failed to load AI settings (${cfgRes.status}).`);
      }
      const c = cfgJson.config;
      setConfig(c);
      setDefaultModelId(c.defaultModelId || 'gemini-helium');
      setDefaultMode(c.defaultMode === 'review' ? 'review' : 'autonomous');
      setAutoSnapshotBeforeAi(Boolean(c.autoSnapshotBeforeAi));
      setMaxActionsPerRun(c.maxActionsPerRun || 12);
      setAllowedScopes(Array.isArray(c.allowedScopes) ? c.allowedScopes : [...ALL_AI_SCOPES]);
      setCustomInstructions(c.customInstructions || '');
      setOllamaBaseUrl(c.ollamaBaseUrl || '');
      setOllamaModel(c.ollamaModel || 'llama3.2');
      setModels(Array.isArray(modJson.models) ? modJson.models : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load AI configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchConfigAndModels();
  }, [fetchConfigAndModels]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!canManage) return;
    const user = auth.currentUser;
    if (!user) return;
    setSaving(true);
    try {
      const idToken = await user.getIdToken();
      const payload: Record<string, unknown> = {
        defaultModelId,
        defaultMode,
        autoSnapshotBeforeAi,
        maxActionsPerRun,
        allowedScopes: allowedScopes.length > 0 ? allowedScopes : [...ALL_AI_SCOPES],
        customInstructions,
        ollamaBaseUrl: ollamaBaseUrl.trim(),
        ollamaModel: ollamaModel.trim() || 'llama3.2',
      };
      if (geminiInput.trim()) payload.geminiApiKey = geminiInput.trim();
      if (groqInput.trim()) payload.groqApiKey = groqInput.trim();
      if (openrouterInput.trim()) payload.openrouterApiKey = openrouterInput.trim();

      const res = await fetch('/api/admin-agent/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        config?: PublicAiConfig;
        models?: FreeModelOption[];
        aiConfigStorage?: 'postgres' | 'mysql' | 'firestore';
        error?: string;
      };
      if (!res.ok || !data.config) {
        throw new Error(data.error || `Failed to save AI settings (${res.status}).`);
      }

      setConfig(data.config);
      if (Array.isArray(data.models)) {
        setModels(data.models);
        onConfigSaved?.({
          models: data.models,
          defaultModelId: data.config.defaultModelId,
          defaultMode: data.config.defaultMode,
          autoSnapshotBeforeAi: data.config.autoSnapshotBeforeAi,
        });
      }
      setGeminiInput('');
      setGroqInput('');
      setOpenrouterInput('');
      onNotify(
        data.aiConfigStorage === 'postgres'
          ? 'Saved AI provider keys & settings to cPanel PostgreSQL.'
          : data.aiConfigStorage === 'mysql'
            ? 'Saved AI provider keys & settings to cPanel MySQL.'
            : 'Saved AI provider keys & settings to Firestore.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save AI settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async (provider: 'gemini' | 'groq' | 'openrouter') => {
    if (!canManage) return;
    const user = auth.currentUser;
    if (!user) return;
    setSaving(true);
    try {
      const idToken = await user.getIdToken();
      const body: Record<string, unknown> =
        provider === 'gemini'
          ? { clearGeminiKey: true }
          : provider === 'groq'
            ? { clearGroqKey: true }
            : { clearOpenrouterKey: true };
      const res = await fetch('/api/admin-agent/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        config?: PublicAiConfig;
        models?: FreeModelOption[];
        error?: string;
      };
      if (!res.ok || !data.config) {
        throw new Error(data.error || 'Could not remove saved key.');
      }
      setConfig(data.config);
      if (Array.isArray(data.models)) {
        setModels(data.models);
        onConfigSaved?.({
          models: data.models,
          defaultModelId: data.config.defaultModelId,
          defaultMode: data.config.defaultMode,
          autoSnapshotBeforeAi: data.config.autoSnapshotBeforeAi,
        });
      }
      onNotify(`Removed saved ${provider.toUpperCase()} API key.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove API key.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestProvider = async (provider: 'gemini' | 'groq' | 'openrouter' | 'ollama') => {
    const user = auth.currentUser;
    if (!user) return;
    setTestingProvider(provider);
    try {
      const idToken = await user.getIdToken();
      const body: Record<string, unknown> = { provider };
      if (provider === 'gemini' && geminiInput.trim()) body.apiKey = geminiInput.trim();
      if (provider === 'groq' && groqInput.trim()) body.apiKey = groqInput.trim();
      if (provider === 'openrouter' && openrouterInput.trim()) body.apiKey = openrouterInput.trim();
      if (provider === 'ollama') {
        body.ollamaBaseUrl = ollamaBaseUrl.trim();
        body.ollamaModel = ollamaModel.trim() || 'llama3.2';
      }

      const res = await fetch('/api/admin-agent/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      setTestResults((prev) => ({
        ...prev,
        [provider]: {
          ok: Boolean(res.ok && data.ok),
          message:
            (res.ok && data.ok ? data.message : data.error) ||
            (res.ok ? 'Connected' : 'Connection test failed.'),
        },
      }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [provider]: {
          ok: false,
          message: err instanceof Error ? err.message : 'Connection failed.',
        },
      }));
    } finally {
      setTestingProvider(null);
    }
  };

  const toggleScope = (scope: AiScope) => {
    setAllowedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#DADCE0] rounded-xl p-8 text-center text-[13px] text-[#5F6368] flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[#1A73E8]" />
        <span>Loading AI provider keys &amp; guardrails…</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white border border-[#D93025]/40 rounded-xl p-6 flex items-center justify-between gap-4">
        <div className="text-[13.5px] text-[#A50E0E]">{loadError}</div>
        <button
          type="button"
          onClick={() => void fetchConfigAndModels()}
          className="h-9 px-4 rounded-lg border border-[#DADCE0] bg-white text-[13px] font-medium text-[#202124] hover:bg-[#F8F9FA] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const renderSourceBadge = (status?: ProviderPublicStatus) => {
    if (!status || !status.configured) {
      return (
        <span className="text-[11.5px] font-medium px-2 py-0.5 rounded bg-[#F1F3F4] text-[#5F6368]">
          Not configured
        </span>
      );
    }
    if (status.source === 'admin') {
      return (
        <span className="text-[11.5px] font-medium px-2 py-0.5 rounded bg-[#E6F4EA] text-[#137333]">
          Admin key saved ({status.masked})
        </span>
      );
    }
    return (
      <span className="text-[11.5px] font-medium px-2 py-0.5 rounded bg-[#E8F0FE] text-[#174EA6]">
        Server secret ({status.masked})
      </span>
    );
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
      {!canManage && (
        <div className="rounded-xl border border-[#F9AB00]/50 bg-[#FEF7E0] px-4 py-3 text-[13px] text-[#8C5B00] flex items-center gap-2.5">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Your AI role (<strong className="capitalize">{currentAiRole}</strong>) has read-only access
            to AI keys and global settings. Ask an AI Owner to grant key-management access.
          </span>
        </div>
      )}

      {/* Provider API Keys */}
      <div className="bg-white border border-[#DADCE0] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[15.5px] font-semibold text-[#202124] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#1A73E8]" />
              AI Provider API Keys
            </h2>
            <p className="text-[13px] text-[#5F6368] mt-1">
              Keys are stored strictly in admin-only Firestore config and masked in the browser.
              Saving an admin key overrides server environment defaults immediately.
            </p>
          </div>
          {config?.updatedBy && (
            <div className="text-[11.5px] text-[#5F6368]">
              Last updated by <span className="font-medium text-[#202124]">{config.updatedBy}</span>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {/* Gemini */}
          {(
            [
              {
                id: 'gemini' as const,
                title: 'Google Gemini API Key',
                subtitle: 'Powers Gemini Flash models (recommended default).',
                placeholder: config?.providers.gemini.configured
                  ? 'Enter new key to replace existing Gemini key'
                  : 'AIza...',
                value: geminiInput,
                setValue: setGeminiInput,
                status: config?.providers.gemini,
              },
              {
                id: 'groq' as const,
                title: 'Groq API Key',
                subtitle: 'Free-tier ultra-fast Llama 3.3 70B & Mixtral inference.',
                placeholder: config?.providers.groq.configured
                  ? 'Enter new key to replace existing Groq key'
                  : 'gsk_...',
                value: groqInput,
                setValue: setGroqInput,
                status: config?.providers.groq,
              },
              {
                id: 'openrouter' as const,
                title: 'OpenRouter API Key',
                subtitle: 'Access Llama 3.3 70B Free & Qwen 2.5 72B Free routes.',
                placeholder: config?.providers.openrouter.configured
                  ? 'Enter new key to replace existing OpenRouter key'
                  : 'sk-or-v1-...',
                value: openrouterInput,
                setValue: setOpenrouterInput,
                status: config?.providers.openrouter,
              },
            ] as const
          ).map((prov) => {
            const tr = testResults[prov.id];
            return (
              <div
                key={prov.id}
                className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13.5px] font-semibold text-[#202124]">{prov.title}</div>
                    <div className="text-[12px] text-[#5F6368]">{prov.subtitle}</div>
                  </div>
                  {renderSourceBadge(prov.status)}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[220px]">
                    <input
                      type={showKey[prov.id] ? 'text' : 'password'}
                      disabled={!canManage || saving}
                      value={prov.value}
                      onChange={(e) => prov.setValue(e.target.value)}
                      placeholder={prov.placeholder}
                      autoComplete="off"
                      className="w-full h-9 pl-3 pr-9 rounded-lg border border-[#DADCE0] bg-white font-mono text-[12.5px] text-[#202124] disabled:bg-[#F1F3F4]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowKey((prev) => ({ ...prev, [prov.id]: !prev[prov.id] }))
                      }
                      aria-label={showKey[prov.id] ? 'Hide key' : 'Show key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5F6368] hover:text-[#202124] cursor-pointer"
                    >
                      {showKey[prov.id] ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={testingProvider === prov.id}
                    onClick={() => void handleTestProvider(prov.id)}
                    className="h-9 px-3 rounded-lg border border-[#DADCE0] bg-white text-[12.5px] font-medium text-[#3C4043] hover:bg-[#F1F3F4] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <PlugZap className="w-3.5 h-3.5 text-[#1A73E8]" />
                    {testingProvider === prov.id ? 'Testing…' : 'Test'}
                  </button>

                  {canManage && prov.status?.source === 'admin' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleClearKey(prov.id)}
                      className="h-9 px-3 rounded-lg border border-[#D93025]/35 bg-white text-[12.5px] font-medium text-[#D93025] hover:bg-[#FCE8E6]/60 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  )}
                </div>

                {tr && (
                  <div
                    className={`text-[12px] flex items-center gap-1.5 ${
                      tr.ok ? 'text-[#137333]' : 'text-[#D93025]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{tr.message}</span>
                  </div>
                )}
              </div>
            );
          })}

          {/* Ollama Self-hosted */}
          <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[13.5px] font-semibold text-[#202124]">
                  Ollama Self-Hosted Endpoint
                </div>
                <div className="text-[12px] text-[#5F6368]">
                  Connect your own private OpenAI-compatible Ollama endpoint.
                </div>
              </div>
              {renderSourceBadge(config?.providers.ollama)}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-6">
                <input
                  type="url"
                  disabled={!canManage || saving}
                  value={ollamaBaseUrl}
                  onChange={(e) => setOllamaBaseUrl(e.target.value)}
                  placeholder="https://your-ollama-host.example.com"
                  className="w-full h-9 px-3 rounded-lg border border-[#DADCE0] bg-white font-mono text-[12.5px] text-[#202124] disabled:bg-[#F1F3F4]"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  disabled={!canManage || saving}
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  placeholder="llama3.2"
                  className="w-full h-9 px-3 rounded-lg border border-[#DADCE0] bg-white font-mono text-[12.5px] text-[#202124] disabled:bg-[#F1F3F4]"
                />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="button"
                  disabled={testingProvider === 'ollama'}
                  onClick={() => void handleTestProvider('ollama')}
                  className="w-full h-9 px-3 rounded-lg border border-[#DADCE0] bg-white text-[12.5px] font-medium text-[#3C4043] hover:bg-[#F1F3F4] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <PlugZap className="w-3.5 h-3.5 text-[#1A73E8]" />
                  {testingProvider === 'ollama' ? 'Testing…' : 'Test'}
                </button>
              </div>
            </div>

            {testResults.ollama && (
              <div
                className={`text-[12px] flex items-center gap-1.5 ${
                  testResults.ollama.ok ? 'text-[#137333]' : 'text-[#D93025]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{testResults.ollama.message}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Model Defaults, Snapshots & Guardrails */}
      <div className="bg-white border border-[#DADCE0] rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#1A73E8]" />
          <h2 className="text-[15.5px] font-semibold text-[#202124]">
            Model Defaults, Rollback Protection &amp; Scopes
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
              Default AI Model
            </label>
            <select
              disabled={!canManage || saving}
              value={defaultModelId}
              onChange={(e) => setDefaultModelId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] text-[#202124] disabled:bg-[#F1F3F4]"
            >
              {models.length === 0 ? (
                <option value="gemini-helium">Gemini 3 Flash · Free Tier</option>
              ) : (
                models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.available ? m.tier : 'Key needed'})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
              Default Execution Mode
            </label>
            <select
              disabled={!canManage || saving}
              value={defaultMode}
              onChange={(e) =>
                setDefaultMode(e.target.value === 'review' ? 'review' : 'autonomous')
              }
              className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] text-[#202124] disabled:bg-[#F1F3F4]"
            >
              <option value="autonomous">Autonomous (auto-apply changes)</option>
              <option value="review">Review first (stage actions)</option>
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
              Max Actions per AI Run
            </label>
            <input
              type="number"
              min={1}
              max={12}
              disabled={!canManage || saving}
              value={maxActionsPerRun}
              onChange={(e) =>
                setMaxActionsPerRun(
                  Math.min(12, Math.max(1, Number(e.target.value) || 1))
                )
              }
              className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] text-[#202124] tabular-nums disabled:bg-[#F1F3F4]"
            />
          </div>
        </div>

        {/* Auto-Snapshot toggle */}
        <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] cursor-pointer">
          <input
            type="checkbox"
            disabled={!canManage || saving}
            checked={autoSnapshotBeforeAi}
            onChange={(e) => setAutoSnapshotBeforeAi(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#1A73E8]"
          />
          <div>
            <div className="text-[13.5px] font-semibold text-[#202124]">
              Auto-save release version snapshot before every AI run
            </div>
            <div className="text-[12px] text-[#5F6368] mt-0.5">
              Captures posts, services, case studies, pages, popups, redirects, and site settings
              into History &amp; Versions so you can release an old version with one click if
              anything breaks.
            </div>
          </div>
        </label>

        {/* Allowed Scopes */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#202124]">
            <ShieldCheck className="w-4 h-4 text-[#1A73E8]" />
            <span>Global AI Write Scopes</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {ALL_AI_SCOPES.map((scope) => {
              const checked = allowedScopes.includes(scope);
              const meta = SCOPE_LABELS[scope];
              return (
                <label
                  key={scope}
                  className={`flex items-start gap-2.5 p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#1A73E8]/50 bg-[#E8F0FE]/35'
                      : 'border-[#E8EAED] bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!canManage || saving}
                    checked={checked}
                    onChange={() => toggleScope(scope)}
                    className="mt-0.5 h-4 w-4 accent-[#1A73E8]"
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#202124]">{meta.title}</div>
                    <div className="text-[11.5px] text-[#5F6368] leading-snug">{meta.desc}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Custom System Instructions */}
        <div>
          <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
            Custom Agency Instructions (injected into all AI Copilot runs)
          </label>
          <textarea
            rows={3}
            maxLength={2000}
            disabled={!canManage || saving}
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            placeholder="e.g., Always write in crisp editorial B2B voice, include FAQ schema on new pages, and keep titles under 60 characters."
            className="w-full px-3 py-2 rounded-lg border border-[#DADCE0] bg-white text-[13px] text-[#202124] disabled:bg-[#F1F3F4]"
          />
          <div className="text-[11.5px] text-[#5F6368] text-right mt-1 tabular-nums">
            {customInstructions.length} / 2000
          </div>
        </div>
      </div>

      {canManage && (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-6 rounded-full bg-[#1A73E8] text-white text-[13.5px] font-medium hover:bg-[#1765CC] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving AI settings…' : 'Save AI keys & settings'}
          </button>
        </div>
      )}
    </form>
  );
}
