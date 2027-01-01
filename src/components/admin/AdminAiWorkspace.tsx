import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArchiveRestore,
  ArrowUpRight,
  BookmarkPlus,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  History,
  KeyRound,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { auth, BOOTSTRAPPED_ADMIN_EMAILS } from '../../lib/firebase';
import {
  AdminRecord,
  AiPermissions,
  AiRole,
  AiScope,
  ALL_AI_SCOPES,
  getDefaultAiPermissions,
  useCms,
} from '../../lib/cmsStore';
import {
  AdminTargetTab,
  AgentActionItem,
  AgentNavigationTarget,
  buildCompactSiteContext,
  executeAgentAction,
  FreeModelOption,
  undoAgentAction,
  UndoSnapshot,
} from '../../lib/adminAgentExecutor';
import { AdminAiSettingsPanel } from './AdminAiSettingsPanel';

type ExecutionMode = 'autonomous' | 'review';
type WorkspaceTab = 'copilot' | 'history' | 'roles' | 'settings';

interface TrackedAction extends AgentActionItem {
  status: 'planned' | 'applied' | 'failed' | 'skipped' | 'undone';
  resultMessage?: string;
  targetTab?: AdminTargetTab;
  entityId?: string;
  publicPath?: string;
  undoSnapshot: UndoSnapshot;
}

interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  modelLabel?: string;
  timestamp: string;
  actions?: TrackedAction[];
  snapshotVersionId?: string;
  error?: string;
}

interface AdminAiWorkspaceProps {
  onNavigateTarget: (target: AgentNavigationTarget) => void;
  onNotify: (message: string) => void;
}

const QUICK_PROMPTS = [
  {
    title: 'Create WordPress-style landing page',
    prompt:
      'Create and publish a new custom landing page at /p/b2b-saas-seo for B2B SaaS SEO & AI Search Services with 4 detailed sections, FAQ schema, full RankMath SEO metadata, and add it to the top navigation menu.',
  },
  {
    title: 'Write & publish SEO blog guide',
    prompt:
      'Write and publish a new editorial blog article on "How Generative Engine Optimization (GEO) Drives Pipeline in 2027" with sections, key stat, checklist, and complete BlogPosting SEO meta.',
  },
  {
    title: 'Launch exit-intent audit popup',
    prompt:
      'Create and enable an exit-intent popup campaign offering a free 90-day SEO & AI Search Audit with an email capture form.',
  },
  {
    title: 'Navigation, hero & 301 redirect update',
    prompt:
      'Make Pricing visible in the top navigation bar, enable the top announcement banner with a Free SEO Audit CTA, and add an active 301 redirect from /old-seo to /services/technical-seo.',
  },
];

const ROLE_INFO: Record<AiRole, { label: string; badge: string; desc: string }> = {
  owner: {
    label: 'AI Owner',
    badge: 'bg-[#E8F0FE] text-[#174EA6]',
    desc: 'Full AI Copilot access, autonomous writes, rollback release, API keys & role admin.',
  },
  publisher: {
    label: 'AI Publisher',
    badge: 'bg-[#E6F4EA] text-[#137333]',
    desc: 'Can run Copilot, auto-apply changes & release old versions; cannot edit API keys or roles.',
  },
  reviewer: {
    label: 'AI Reviewer',
    badge: 'bg-[#FEF7E0] text-[#8C5B00]',
    desc: 'Review-first mode only: can generate plans & inspect changes, no auto-apply or rollback.',
  },
  none: {
    label: 'No AI Access',
    badge: 'bg-[#FCE8E6] text-[#A50E0E]',
    desc: 'AI Copilot, rollback, keys & role controls are locked for this team member.',
  },
};

function formatActionType(type: string): string {
  return type
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function AdminRoleEditorRow({
  admin,
  canEdit,
  onSave,
  onNotify,
}: {
  admin: AdminRecord;
  canEdit: boolean;
  onSave: (uid: string, role: AiRole, perms: AiPermissions) => Promise<void>;
  onNotify: (msg: string) => void;
}) {
  const [role, setRole] = useState<AiRole>(admin.aiRole);
  const [perms, setPerms] = useState<AiPermissions>(admin.aiPermissions);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRole(admin.aiRole);
    setPerms(admin.aiPermissions);
  }, [admin.aiRole, admin.aiPermissions]);

  const dirty =
    role !== admin.aiRole ||
    perms.canRunAi !== admin.aiPermissions.canRunAi ||
    perms.canAutoApply !== admin.aiPermissions.canAutoApply ||
    perms.canRollback !== admin.aiPermissions.canRollback ||
    perms.canManageKeys !== admin.aiPermissions.canManageKeys ||
    perms.canManageRoles !== admin.aiPermissions.canManageRoles ||
    perms.allowedScopes.slice().sort().join(',') !==
      admin.aiPermissions.allowedScopes.slice().sort().join(',');

  const handleRolePresetChange = (nextRole: AiRole) => {
    setRole(nextRole);
    setPerms(getDefaultAiPermissions(nextRole));
  };

  const toggleScope = (scope: AiScope) => {
    setPerms((prev) => ({
      ...prev,
      allowedScopes: prev.allowedScopes.includes(scope)
        ? prev.allowedScopes.filter((s) => s !== scope)
        : [...prev.allowedScopes, scope],
    }));
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      await onSave(admin.uid, role, perms);
      onNotify(`Updated AI permissions for ${admin.email}.`);
    } catch {
      onNotify(`Failed to update AI permissions for ${admin.email}.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#DADCE0] bg-white p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[14px] font-semibold text-[#202124] truncate">{admin.email}</div>
          <div className="text-[12px] font-mono text-[#5F6368] truncate">UID: {admin.uid}</div>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            disabled={!canEdit || saving}
            value={role}
            onChange={(e) => handleRolePresetChange(e.target.value as AiRole)}
            className="h-9 px-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] font-medium text-[#202124] disabled:bg-[#F1F3F4]"
          >
            <option value="owner">AI Owner</option>
            <option value="publisher">AI Publisher</option>
            <option value="reviewer">AI Reviewer</option>
            <option value="none">No AI Access</option>
          </select>

          {canEdit && (
            <button
              type="button"
              disabled={!dirty || saving}
              onClick={() => void handleSubmit()}
              className="h-9 px-4 rounded-lg bg-[#1A73E8] text-white text-[12.5px] font-medium hover:bg-[#1765CC] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving…' : dirty ? 'Save access' : 'Saved'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 pt-2 border-t border-[#F1F3F4] text-[12px]">
        {(
          [
            { key: 'canRunAi', label: 'Run AI Copilot' },
            { key: 'canAutoApply', label: 'Auto-apply changes' },
            { key: 'canRollback', label: 'Release old versions' },
            { key: 'canManageKeys', label: 'Manage API keys' },
            { key: 'canManageRoles', label: 'Manage AI roles' },
          ] as const
        ).map((cap) => (
          <label key={cap.key} className="inline-flex items-center gap-2 text-[#3C4043] cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit || saving}
              checked={perms[cap.key]}
              onChange={(e) =>
                setPerms((prev) => ({ ...prev, [cap.key]: e.target.checked }))
              }
              className="h-3.5 w-3.5 accent-[#1A73E8]"
            />
            <span>{cap.label}</span>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F1F3F4]">
        <span className="text-[11.5px] font-medium text-[#5F6368] mr-1">Allowed scopes:</span>
        {ALL_AI_SCOPES.map((scope) => {
          const active = perms.allowedScopes.includes(scope);
          return (
            <label
              key={scope}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] cursor-pointer ${
                active
                  ? 'border-[#1A73E8]/50 bg-[#E8F0FE]/60 text-[#174EA6] font-medium'
                  : 'border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368]'
              }`}
            >
              <input
                type="checkbox"
                disabled={!canEdit || saving}
                checked={active}
                onChange={() => toggleScope(scope)}
                className="h-3 w-3 accent-[#1A73E8]"
              />
              <span className="capitalize">{scope}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export function AdminAiWorkspace({ onNavigateTarget, onNotify }: AdminAiWorkspaceProps) {
  const cms = useCms();

  const [tab, setTab] = useState<WorkspaceTab>('copilot');
  const [mode, setMode] = useState<ExecutionMode>('autonomous');
  const [autoSnapshotEnabled, setAutoSnapshotEnabled] = useState(true);
  const [models, setModels] = useState<FreeModelOption[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('gemini-helium');
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [promptInput, setPromptInput] = useState('');
  const [running, setRunning] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);

  // Version checkpoint & rollback states
  const [checkpointLabel, setCheckpointLabel] = useState('');
  const [checkpointNote, setCheckpointNote] = useState('');
  const [creatingCheckpoint, setCreatingCheckpoint] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  const [confirmDeleteVersionId, setConfirmDeleteVersionId] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const canRunAi = cms.currentAiPermissions.canRunAi;
  const canAutoApply = cms.currentAiPermissions.canAutoApply;
  const canRollback = cms.currentAiPermissions.canRollback;
  const canManageRoles = cms.currentAiPermissions.canManageRoles;

  useEffect(() => {
    if (!canAutoApply && mode === 'autonomous') {
      setMode('review');
    }
  }, [canAutoApply, mode]);

  const loadModels = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    setModelsLoading(true);
    setModelsError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin-agent/models', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json()) as {
        models?: FreeModelOption[];
        defaultModelId?: string;
        defaultMode?: 'autonomous' | 'review';
        autoSnapshotBeforeAi?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Failed to load AI models (${res.status}).`);
      }
      const list = Array.isArray(data.models) ? data.models : [];
      setModels(list);
      const firstAvailable = list.find((m) => m.available);
      if (data.defaultModelId && list.some((m) => m.id === data.defaultModelId && m.available)) {
        setSelectedModelId(data.defaultModelId);
      } else if (firstAvailable) {
        setSelectedModelId(firstAvailable.id);
      }
      if (data.defaultMode === 'review') {
        setMode('review');
      } else if (data.defaultMode === 'autonomous' && cms.currentAiPermissions.canAutoApply) {
        setMode('autonomous');
      }
      if (typeof data.autoSnapshotBeforeAi === 'boolean') {
        setAutoSnapshotEnabled(data.autoSnapshotBeforeAi);
      }
    } catch (err) {
      setModelsError(err instanceof Error ? err.message : 'Unable to reach AI agent backend.');
    } finally {
      setModelsLoading(false);
    }
  }, [cms.currentAiPermissions.canAutoApply]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, running]);

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModelId),
    [models, selectedModelId]
  );

  const updateActionInMessages = (
    messageId: string,
    actionId: string,
    updater: (act: TrackedAction) => TrackedAction
  ) => {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId && msg.actions
          ? {
              ...msg,
              actions: msg.actions.map((act) => (act.id === actionId ? updater(act) : act)),
            }
          : msg
      )
    );
  };

  const ensureMessageSnapshot = async (messageId: string, fallbackTitle: string) => {
    const existingMsg = messages.find((m) => m.id === messageId);
    if (existingMsg?.snapshotVersionId || !autoSnapshotEnabled) {
      return existingMsg?.snapshotVersionId;
    }
    const snap = await cms.createAiVersionSnapshot({
      label: `Before AI apply: ${fallbackTitle.slice(0, 72)}`,
      note: 'Automatic checkpoint prior to applying reviewed AI changes',
      source: 'ai_auto',
      modelId: selectedModelId,
    });
    if (snap?.id) {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, snapshotVersionId: snap.id } : m))
      );
      return snap.id;
    }
    return undefined;
  };

  const handleApplyAction = async (messageId: string, action: TrackedAction) => {
    setBusyActionId(action.id);
    await ensureMessageSnapshot(messageId, action.label);
    const result = await executeAgentAction(action, cms, onNavigateTarget);
    updateActionInMessages(messageId, action.id, (prev) => ({
      ...prev,
      status: result.status,
      resultMessage: result.message,
      targetTab: result.targetTab,
      entityId: result.entityId,
      publicPath: result.publicPath,
      undoSnapshot: result.undoSnapshot,
    }));
    setBusyActionId(null);
    onNotify(result.message);
  };

  const handleSkipAction = (messageId: string, actionId: string) => {
    updateActionInMessages(messageId, actionId, (prev) => ({
      ...prev,
      status: 'skipped',
      resultMessage: 'Skipped by admin.',
    }));
  };

  const handleUndoAction = async (messageId: string, action: TrackedAction) => {
    if (action.undoSnapshot.kind === 'none') return;
    setBusyActionId(action.id);
    try {
      const msg = await undoAgentAction(action.undoSnapshot, cms);
      updateActionInMessages(messageId, action.id, (prev) => ({
        ...prev,
        status: 'undone',
        resultMessage: msg,
        undoSnapshot: { kind: 'none' },
      }));
      onNotify(msg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Undo failed.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleApplyAll = async (messageId: string, actions: TrackedAction[]) => {
    const planned = actions.filter((a) => a.status === 'planned');
    if (planned.length === 0) return;
    await ensureMessageSnapshot(messageId, planned[0].label);
    for (const action of planned) {
      await handleApplyAction(messageId, action);
    }
  };

  const handleSubmitPrompt = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? promptInput).trim();
    if (!prompt || running) return;
    if (!canRunAi) {
      onNotify('Your AI role does not allow running AI Copilot.');
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      onNotify('Sign in as admin before using the AI Copilot.');
      return;
    }

    setTab('copilot');
    if (!overridePrompt) setPromptInput('');

    const userMsg: ConversationMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: prompt,
      timestamp: new Date().toISOString(),
    };

    const historyPayload = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setRunning(true);

    try {
      const idToken = await user.getIdToken();
      const siteContext = buildCompactSiteContext(cms);

      const res = await fetch('/api/admin-agent/plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          prompt,
          modelId: selectedModelId,
          history: historyPayload,
          siteContext,
        }),
      });

      const data = (await res.json()) as {
        modelId?: string;
        modelLabel?: string;
        reply?: string;
        actions?: Array<{
          type: string;
          targetId: string;
          label: string;
          summary: string;
          payload: Record<string, unknown>;
        }>;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || `AI request failed (${res.status}).`);
      }

      const rawActions = Array.isArray(data.actions) ? data.actions : [];
      const assistantMsgId = `a-${Date.now()}`;
      const trackedActions: TrackedAction[] = rawActions.map((act, idx) => ({
        id: `${assistantMsgId}-act-${idx}`,
        type: act.type,
        targetId: act.targetId,
        label: act.label,
        summary: act.summary,
        payload: act.payload || {},
        status: 'planned',
        undoSnapshot: { kind: 'none' },
      }));

      let createdVersionId: string | undefined;
      if (mode === 'autonomous' && canAutoApply && trackedActions.length > 0) {
        if (autoSnapshotEnabled) {
          const snap = await cms.createAiVersionSnapshot({
            label: `Before AI: ${prompt.slice(0, 72)}`,
            note: `Auto checkpoint before ${trackedActions.length} AI action(s)`,
            source: 'ai_auto',
            modelId: data.modelId || selectedModelId,
          });
          createdVersionId = snap?.id;
        }

        for (let i = 0; i < trackedActions.length; i++) {
          const item = trackedActions[i];
          const resExec = await executeAgentAction(item, cms, onNavigateTarget);
          trackedActions[i] = {
            ...item,
            status: resExec.status,
            resultMessage: resExec.message,
            targetTab: resExec.targetTab,
            entityId: resExec.entityId,
            publicPath: resExec.publicPath,
            undoSnapshot: resExec.undoSnapshot,
          };
        }
      }

      const assistantMsg: ConversationMessage = {
        id: assistantMsgId,
        role: 'assistant',
        text: data.reply || 'Plan ready.',
        modelLabel: data.modelLabel || activeModel?.label || selectedModelId,
        timestamp: new Date().toISOString(),
        actions: trackedActions,
        snapshotVersionId: createdVersionId,
      };

      setMessages((prev) => [...prev, assistantMsg]);

      const appliedCount = trackedActions.filter((a) => a.status === 'applied').length;
      if (appliedCount > 0) {
        onNotify(
          `AI Copilot applied ${appliedCount} ${appliedCount === 1 ? 'change' : 'changes'}${
            createdVersionId ? ' (release checkpoint saved)' : ''
          }.`
        );
      }

      void cms.saveAiAgentRun({
        modelId: data.modelId || selectedModelId,
        prompt,
        reply: assistantMsg.text,
        versionId: createdVersionId,
        actionsSummary: trackedActions.map((a) => ({
          type: a.type,
          targetId: a.targetId,
          label: a.label,
          status: a.status,
        })),
      });
    } catch (err) {
      const errorText = err instanceof Error ? err.message : 'Failed to run AI Copilot.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'Could not complete that request.',
          error: errorText,
          modelLabel: activeModel?.label || selectedModelId,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setRunning(false);
    }
  };

  const handleSaveManualCheckpoint = async (e: FormEvent) => {
    e.preventDefault();
    const label = checkpointLabel.trim() || `Manual release · ${new Date().toLocaleDateString()}`;
    setCreatingCheckpoint(true);
    try {
      const created = await cms.createAiVersionSnapshot({
        label,
        note: checkpointNote.trim(),
        source: 'manual',
      });
      if (created) {
        setCheckpointLabel('');
        setCheckpointNote('');
        onNotify(`Saved release version "${created.label}".`);
      } else {
        onNotify('Could not save checkpoint (snapshot size limit or permission issue).');
      }
    } finally {
      setCreatingCheckpoint(false);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    setRestoringVersionId(versionId);
    const res = await cms.restoreAiVersion(versionId);
    setRestoringVersionId(null);
    setConfirmRestoreId(null);
    if (res.ok) {
      onNotify('Released selected version and backed up current state.');
    } else {
      onNotify(res.error || 'Could not release selected version.');
    }
  };

  const roleBadge = ROLE_INFO[cms.currentAiRole];

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Workspace Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#202124]">
              AI Copilot &amp; Release Control
            </h1>
            <span
              className={`text-[11.5px] font-semibold px-2.5 py-0.5 rounded-md ${roleBadge.badge}`}
            >
              {roleBadge.label}
            </span>
            <span
              className={`text-[11.5px] font-medium px-2.5 py-0.5 rounded-md border ${
                cms.dbProvider === 'postgres' || cms.dbProvider === 'mysql'
                  ? cms.dbConnected
                    ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#137333]'
                    : 'border-[#FAD2CF] bg-[#FCE8E6] text-[#C5221F]'
                  : 'border-[#DADCE0] bg-[#F8F9FA] text-[#5F6368]'
              }`}
            >
              {cms.dbProvider === 'postgres'
                ? cms.dbConnected
                  ? 'cPanel PostgreSQL Live'
                  : 'PostgreSQL Unreachable'
                : cms.dbProvider === 'mysql'
                  ? cms.dbConnected
                    ? 'cPanel MySQL Live'
                    : 'MySQL Unreachable'
                  : 'Firebase Fallback'}
            </span>
          </div>
          <p className="text-[13.5px] text-[#5F6368] mt-1">
            Generate or update CMS content via AI across{' '}
            {cms.dbProvider === 'postgres'
              ? 'your live cPanel PostgreSQL database'
              : cms.dbProvider === 'mysql'
                ? 'your live cPanel MySQL database'
                : 'Firestore'},
            configure provider keys, manage team AI roles, and release previous versions anytime.
          </p>
        </div>

        {/* Sub-tab Switcher */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg text-[13px]">
          {(
            [
              { id: 'copilot' as const, label: 'Copilot', icon: Sparkles },
              {
                id: 'history' as const,
                label: 'History & Versions',
                icon: History,
                count: cms.aiVersions.length,
              },
              { id: 'roles' as const, label: 'Roles & Access', icon: ShieldCheck },
              { id: 'settings' as const, label: 'AI Settings & Keys', icon: KeyRound },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-1.5 rounded-md font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#202124] shadow-sm'
                    : 'text-[#5F6368] hover:text-[#202124]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
                {'count' in item && item.count > 0 && (
                  <span className="text-[11px] font-semibold px-1.5 py-0.2 rounded bg-[#E8F0FE] text-[#174EA6] tabular-nums">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: COPILOT */}
      {tab === 'copilot' && (
        <div className="bg-white border border-[#DADCE0] rounded-2xl overflow-hidden flex flex-col min-h-[640px] max-h-[calc(100vh-220px)]">
          {/* Model & Execution Strip */}
          <div className="px-5 py-3 border-b border-[#E8EAED] bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0 flex-1 max-w-md">
              <Cpu className="w-4 h-4 text-[#5F6368] shrink-0" />
              <select
                aria-label="Select AI model"
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                disabled={modelsLoading || running}
                className="h-9 flex-1 bg-white border border-[#DADCE0] rounded-lg px-2.5 text-[13px] font-medium text-[#202124] focus:outline-none focus:border-[#1A73E8]"
              >
                {models.length === 0 ? (
                  <option value="gemini-helium">Gemini 3 Flash · Free Tier</option>
                ) : (
                  models.map((m) => (
                    <option key={m.id} value={m.id} disabled={!m.available}>
                      {m.label} · {m.available ? m.tier : 'Add key in AI Settings'}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={() => void loadModels()}
                title="Refresh available models"
                className="p-2 rounded-lg border border-[#DADCE0] bg-white text-[#5F6368] hover:text-[#202124] cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${modelsLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="h-8 px-3 rounded-lg border border-[#DADCE0] bg-white text-[12px] font-medium text-[#3C4043] hover:bg-[#F1F3F4] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#1A73E8]" />
                API Keys
              </button>

              <div
                className="inline-flex rounded-lg border border-[#DADCE0] bg-white p-0.5 shrink-0"
                role="group"
                aria-label="Execution mode"
              >
                <button
                  type="button"
                  disabled={!canAutoApply}
                  onClick={() => setMode('autonomous')}
                  title={
                    canAutoApply
                      ? 'Automatically apply changes with checkpoint backup'
                      : 'Your AI role requires review-first mode'
                  }
                  className={`h-7 px-3 rounded-md text-[12px] font-medium cursor-pointer whitespace-nowrap transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                    mode === 'autonomous'
                      ? 'bg-[#1A73E8] text-white'
                      : 'text-[#5F6368] hover:text-[#202124]'
                  }`}
                >
                  Autonomous
                </button>
                <button
                  type="button"
                  onClick={() => setMode('review')}
                  className={`h-7 px-3 rounded-md text-[12px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    mode === 'review'
                      ? 'bg-[#1A73E8] text-white'
                      : 'text-[#5F6368] hover:text-[#202124]'
                  }`}
                >
                  Review first
                </button>
              </div>
            </div>
          </div>

          {!canRunAi && (
            <div className="mx-5 mt-4 rounded-xl border border-[#D93025]/35 bg-[#FCE8E6] px-4 py-3 text-[13px] text-[#A50E0E] flex items-center gap-2.5">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Your AI role is set to <strong>No AI Access</strong>. Ask an AI Owner in Roles
                &amp; Access to enable Copilot for your account.
              </span>
            </div>
          )}

          {modelsError && (
            <div className="mx-5 mt-3 rounded-lg border border-[#D93025]/30 bg-[#FCE8E6] px-3 py-2 text-[12.5px] text-[#A50E0E] flex items-center justify-between gap-2">
              <span>{modelsError}</span>
              <button
                type="button"
                onClick={() => void loadModels()}
                className="font-semibold underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Chat Feed */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-5 max-w-4xl mx-auto">
                <div className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[14px] font-semibold text-[#202124]">
                      <Bot className="w-4 h-4 text-[#1A73E8]" />
                      Full CMS Copilot with Version Rollback
                    </div>
                    <span className="text-[11.5px] font-medium text-[#137333] bg-[#E6F4EA] px-2.5 py-0.5 rounded-md">
                      {autoSnapshotEnabled
                        ? 'Auto-checkpoint before AI edits ON'
                        : 'Manual checkpoints mode'}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#5F6368] leading-relaxed">
                    Describe any change in plain English—build custom{' '}
                    <code className="font-mono text-[#202124]">/p/*</code> pages, write SEO blog
                    articles, launch popups, configure redirects, or update site branding. Before
                    autonomous edits run, a snapshot is saved in{' '}
                    <button
                      type="button"
                      onClick={() => setTab('history')}
                      className="text-[#1A73E8] font-medium hover:underline cursor-pointer"
                    >
                      History &amp; Versions
                    </button>{' '}
                    so you can restore the previous version anytime.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5F6368]">
                    Quick actions
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {QUICK_PROMPTS.map((item) => (
                      <button
                        key={item.title}
                        type="button"
                        disabled={!canRunAi}
                        onClick={() => void handleSubmitPrompt(item.prompt)}
                        className="text-left rounded-xl border border-[#DADCE0] bg-white hover:border-[#1A73E8] hover:bg-[#F8F9FA] p-3.5 transition-colors cursor-pointer space-y-1.5 disabled:opacity-50"
                      >
                        <div className="text-[13.5px] font-medium text-[#202124] flex items-center justify-between gap-2">
                          <span>{item.title}</span>
                          <Play className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                        </div>
                        <p className="text-[12px] text-[#5F6368] line-clamp-2">{item.prompt}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4 max-w-4xl mx-auto">
                {messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#1A73E8] text-white px-4 py-2.5 text-[13.5px] leading-relaxed">
                          {msg.text}
                        </div>
                      </div>
                    );
                  }

                  const plannedCount =
                    msg.actions?.filter((a) => a.status === 'planned').length ?? 0;

                  return (
                    <div key={msg.id} className="space-y-2.5">
                      <div className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#5F6368]">
                          <span className="font-medium text-[#202124] inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[#1A73E8]" />
                            {msg.modelLabel || 'AI Copilot'}
                          </span>
                          <div className="flex items-center gap-2.5">
                            {msg.snapshotVersionId && (
                              <button
                                type="button"
                                onClick={() => setTab('history')}
                                className="text-[#137333] font-medium hover:underline cursor-pointer"
                              >
                                Checkpoint saved
                              </button>
                            )}
                            <span className="tabular-nums">
                              {new Date(msg.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        {msg.error ? (
                          <div className="rounded-lg border border-[#D93025]/30 bg-[#FCE8E6] px-3 py-2 text-[12.5px] text-[#A50E0E] flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{msg.error}</span>
                          </div>
                        ) : (
                          <p className="text-[13.5px] text-[#202124] leading-relaxed">{msg.text}</p>
                        )}
                      </div>

                      {msg.actions && msg.actions.length > 0 && (
                        <div className="space-y-2">
                          {plannedCount > 1 && (
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[12px] text-[#5F6368] tabular-nums">
                                {plannedCount} planned changes ready
                              </span>
                              <button
                                type="button"
                                disabled={busyActionId !== null}
                                onClick={() => void handleApplyAll(msg.id, msg.actions!)}
                                className="h-7 px-3 rounded-lg bg-[#1A73E8] text-white text-[12px] font-medium hover:bg-[#1765CC] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                              >
                                Apply all ({plannedCount})
                              </button>
                            </div>
                          )}

                          {msg.actions.map((act) => {
                            const isBusy = busyActionId === act.id;
                            return (
                              <div
                                key={act.id}
                                className="rounded-xl border border-[#DADCE0] bg-white p-3.5 space-y-2"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="text-[11.5px] font-medium text-[#5F6368]">
                                      {formatActionType(act.type)}
                                      {act.targetId ? (
                                        <>
                                          <span aria-hidden="true"> · </span>
                                          <span className="font-mono text-[#3C4043]">
                                            {act.targetId}
                                          </span>
                                        </>
                                      ) : null}
                                    </div>
                                    <div className="text-[13.5px] font-semibold text-[#202124] truncate">
                                      {act.label}
                                    </div>
                                  </div>

                                  <span
                                    className={`text-[11.5px] font-semibold shrink-0 whitespace-nowrap ${
                                      act.status === 'applied'
                                        ? 'text-[#1E8E3E]'
                                        : act.status === 'failed'
                                          ? 'text-[#D93025]'
                                          : act.status === 'undone' || act.status === 'skipped'
                                            ? 'text-[#5F6368]'
                                            : 'text-[#B06000]'
                                    }`}
                                  >
                                    {act.status === 'applied'
                                      ? 'Applied'
                                      : act.status === 'failed'
                                        ? 'Failed'
                                        : act.status === 'undone'
                                          ? 'Undone'
                                          : act.status === 'skipped'
                                            ? 'Skipped'
                                            : 'Planned'}
                                  </span>
                                </div>

                                {(act.resultMessage || act.summary) && (
                                  <p className="text-[12.5px] text-[#5F6368] leading-relaxed">
                                    {act.resultMessage || act.summary}
                                  </p>
                                )}

                                <div className="pt-1 flex flex-wrap items-center gap-2">
                                  {act.status === 'planned' && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleApplyAction(msg.id, act)}
                                        className="h-7 px-2.5 rounded-lg bg-[#1A73E8] text-white text-[12px] font-medium hover:bg-[#1765CC] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        {isBusy ? 'Applying…' : 'Apply'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleSkipAction(msg.id, act.id)}
                                        className="h-7 px-2.5 rounded-lg border border-[#DADCE0] bg-white text-[#5F6368] text-[12px] font-medium hover:bg-[#F8F9FA] cursor-pointer whitespace-nowrap"
                                      >
                                        Skip
                                      </button>
                                    </>
                                  )}

                                  {act.status === 'applied' && act.undoSnapshot.kind !== 'none' && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleUndoAction(msg.id, act)}
                                      className="h-7 px-2.5 rounded-lg border border-[#DADCE0] bg-white text-[#3C4043] text-[12px] font-medium hover:bg-[#F8F9FA] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      {isBusy ? 'Reverting…' : 'Undo'}
                                    </button>
                                  )}

                                  {act.status === 'applied' && act.targetTab && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onNavigateTarget({
                                          adminTab: act.targetTab,
                                          entityId: act.entityId,
                                        })
                                      }
                                      className="h-7 px-2.5 rounded-lg border border-[#DADCE0] bg-white text-[#1A73E8] text-[12px] font-medium hover:bg-[#E8F0FE]/50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      <Wrench className="w-3 h-3" />
                                      Open editor
                                    </button>
                                  )}

                                  {act.status === 'applied' && act.publicPath && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onNavigateTarget({ publicPath: act.publicPath })
                                      }
                                      className="h-7 px-2.5 rounded-lg border border-[#DADCE0] bg-white text-[#1A73E8] text-[12px] font-medium hover:bg-[#E8F0FE]/50 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      Preview live
                                      <ArrowUpRight className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {running && (
                  <div className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4 flex items-center gap-2.5 text-[13px] text-[#5F6368]">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#1A73E8]" />
                    <span>
                      {mode === 'autonomous' && canAutoApply
                        ? 'Creating checkpoint, planning & applying CMS updates…'
                        : 'Drafting CMS action plan…'}
                    </span>
                  </div>
                )}
                <div ref={scrollEndRef} />
              </div>
            )}
          </div>

          {/* Bottom Prompt Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmitPrompt();
            }}
            className="px-5 py-3.5 border-t border-[#DADCE0] bg-[#F8F9FA] shrink-0"
          >
            <div className="max-w-4xl mx-auto rounded-xl border border-[#DADCE0] bg-white focus-within:border-[#1A73E8] transition-colors p-3">
              <textarea
                ref={inputRef}
                rows={2}
                disabled={!canRunAi || running}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmitPrompt();
                  }
                }}
                placeholder={
                  canRunAi
                    ? 'Tell AI Copilot what to create, update, publish, or configure…'
                    : 'Copilot disabled for your AI role'
                }
                className="w-full resize-none bg-transparent text-[13.5px] text-[#202124] placeholder:text-[#80868B] focus:outline-none leading-relaxed"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F3F4]">
                <span className="text-[11.5px] text-[#5F6368] inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1E8E3E]" />
                  {mode === 'autonomous' && canAutoApply
                    ? autoSnapshotEnabled
                      ? 'Auto-applies with full release checkpoint saved'
                      : 'Auto-applies with instant per-action Undo'
                    : 'Stages changes for your review before writing'}
                </span>
                <div className="flex items-center gap-2">
                  {messages.length > 0 && (
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => setMessages([])}
                      className="h-8 px-3 rounded-lg text-[12px] font-medium text-[#5F6368] hover:text-[#202124] hover:bg-[#F1F3F4] cursor-pointer whitespace-nowrap"
                    >
                      New chat
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!canRunAi || running || !promptInput.trim()}
                    className="h-8 px-4 rounded-full bg-[#1A73E8] text-white text-[12.5px] font-medium hover:bg-[#1765CC] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{running ? 'Running…' : 'Run'}</span>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: HISTORY & VERSIONS (ROLLBACK) */}
      {tab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Saved Versions & Manual Checkpoint */}
          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={(e) => void handleSaveManualCheckpoint(e)}
              className="bg-white border border-[#DADCE0] rounded-xl p-5 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <BookmarkPlus className="w-4 h-4 text-[#1A73E8]" />
                <h2 className="text-[15px] font-semibold text-[#202124]">
                  Save release checkpoint
                </h2>
              </div>
              <p className="text-[12.5px] text-[#5F6368]">
                Freeze a full backup of your live posts, services, case studies, pages, popups,
                SEO config, redirects, and site settings before making changes.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={checkpointLabel}
                  onChange={(e) => setCheckpointLabel(e.target.value)}
                  placeholder="Version name (e.g. Stable pre-launch v2)"
                  className="h-9 px-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] text-[#202124]"
                />
                <input
                  type="text"
                  value={checkpointNote}
                  onChange={(e) => setCheckpointNote(e.target.value)}
                  placeholder="Optional release note"
                  className="h-9 px-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] text-[#202124]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creatingCheckpoint}
                  className="h-9 px-4 rounded-full bg-[#1A73E8] text-white text-[12.5px] font-medium hover:bg-[#1765CC] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  {creatingCheckpoint ? 'Saving snapshot…' : 'Create checkpoint now'}
                </button>
              </div>
            </form>

            <div className="bg-white border border-[#DADCE0] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#E8EAED] flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#202124]">
                  Release Versions &amp; Rollback ({cms.aiVersions.length})
                </h2>
                {!canRollback && (
                  <span className="text-[11.5px] font-medium text-[#8C5B00] bg-[#FEF7E0] px-2 py-0.5 rounded">
                    View only (rollback locked)
                  </span>
                )}
              </div>

              {cms.aiVersions.length === 0 ? (
                <div className="py-12 px-5 text-center space-y-2">
                  <ArchiveRestore className="w-7 h-7 text-[#80868B] mx-auto" />
                  <p className="text-[13.5px] font-medium text-[#202124]">
                    No release checkpoints yet
                  </p>
                  <p className="text-[12.5px] text-[#5F6368] max-w-md mx-auto">
                    Create a manual checkpoint above or run AI Copilot with Auto-snapshot enabled.
                    If any new version has issues, you can release an old version right here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#E8EAED]">
                  {cms.aiVersions.map((ver) => {
                    const sourceBadge =
                      ver.source === 'ai_auto'
                        ? { text: 'Auto before AI', cls: 'bg-[#E8F0FE] text-[#174EA6]' }
                        : ver.source === 'rollback'
                          ? { text: 'Safety before rollback', cls: 'bg-[#FEF7E0] text-[#8C5B00]' }
                          : { text: 'Manual release', cls: 'bg-[#E6F4EA] text-[#137333]' };
                    const isConfirming = confirmRestoreId === ver.id;
                    const isRestoring = restoringVersionId === ver.id;

                    return (
                      <div key={ver.id} className="p-4 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded ${sourceBadge.cls}`}
                              >
                                {sourceBadge.text}
                              </span>
                              <span className="text-[11.5px] text-[#5F6368] tabular-nums">
                                {new Date(ver.createdAt).toLocaleString()}
                              </span>
                              {ver.modelId && (
                                <span className="text-[11.5px] font-mono text-[#5F6368]">
                                  · {ver.modelId}
                                </span>
                              )}
                            </div>
                            <h3 className="text-[14px] font-semibold text-[#202124] mt-1">
                              {ver.label}
                            </h3>
                            {ver.note && (
                              <p className="text-[12px] text-[#5F6368] mt-0.5">{ver.note}</p>
                            )}
                          </div>

                          {confirmDeleteVersionId === ver.id ? (
                            <div className="inline-flex items-center gap-2 text-[12px]">
                              <button
                                type="button"
                                onClick={() => {
                                  void cms.deleteAiVersion(ver.id);
                                  setConfirmDeleteVersionId(null);
                                  onNotify('Deleted saved version.');
                                }}
                                className="font-semibold text-[#D93025] hover:underline cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteVersionId(null)}
                                className="text-[#5F6368] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteVersionId(ver.id)}
                              title="Delete saved version"
                              className="p-1.5 text-[#80868B] hover:text-[#D93025] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <div className="text-[11.5px] text-[#5F6368] tabular-nums">
                            {ver.stats.posts} posts · {ver.stats.services} services ·{' '}
                            {ver.stats.customPages} pages · {ver.stats.popups} popups ·{' '}
                            {ver.stats.redirects} redirects
                          </div>

                          {canRollback && (
                            <div className="flex items-center gap-2">
                              {isConfirming ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isRestoring}
                                    onClick={() => void handleRestoreVersion(ver.id)}
                                    className="h-8 px-3.5 rounded-full bg-[#D93025] text-white text-[12px] font-medium hover:bg-[#B3261E] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <ArchiveRestore className="w-3.5 h-3.5" />
                                    {isRestoring ? 'Releasing…' : 'Confirm release'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isRestoring}
                                    onClick={() => setConfirmRestoreId(null)}
                                    className="h-8 px-3 rounded-full border border-[#DADCE0] bg-white text-[12px] text-[#3C4043] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={restoringVersionId !== null}
                                  onClick={() => setConfirmRestoreId(ver.id)}
                                  className="h-8 px-3.5 rounded-full border border-[#1A73E8] bg-white text-[#1A73E8] text-[12px] font-medium hover:bg-[#E8F0FE]/60 inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <ArchiveRestore className="w-3.5 h-3.5" />
                                  Release this version
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: AI Prompt Run Audit */}
          <div className="lg:col-span-5 bg-white border border-[#DADCE0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E8EAED] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#202124]">
                AI Prompt History ({cms.aiAgentRuns.length})
              </h2>
              {cms.aiAgentRuns.length > 0 && (
                <button
                  type="button"
                  onClick={() => void cms.clearAiAgentRuns()}
                  className="text-[12px] font-medium text-[#D93025] hover:underline cursor-pointer"
                >
                  Clear runs
                </button>
              )}
            </div>

            {cms.aiAgentRuns.length === 0 ? (
              <div className="py-12 px-5 text-center space-y-2">
                <Clock className="w-7 h-7 text-[#80868B] mx-auto" />
                <p className="text-[13px] font-medium text-[#202124]">No AI runs recorded yet</p>
                <p className="text-[12px] text-[#5F6368]">
                  Prompts you run in AI Copilot will appear here with linked pre-run versions.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E8EAED] max-h-[640px] overflow-y-auto">
                {cms.aiAgentRuns.map((run) => {
                  const linkedVersion = run.versionId
                    ? cms.aiVersions.find((v) => v.id === run.versionId)
                    : undefined;
                  return (
                    <div key={run.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11.5px] text-[#5F6368] flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[#1A73E8]">{run.modelId}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {new Date(run.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[13px] font-medium text-[#202124] mt-1">{run.prompt}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void cms.deleteAiAgentRun(run.id)}
                          aria-label="Delete run entry"
                          className="p-1 text-[#80868B] hover:text-[#D93025] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {run.reply && (
                        <p className="text-[12px] text-[#5F6368] leading-relaxed">{run.reply}</p>
                      )}

                      {run.actionsSummary.length > 0 && (
                        <div className="pt-2 border-t border-[#F1F3F4] space-y-1">
                          {run.actionsSummary.map((act, idx) => (
                            <div
                              key={`${run.id}-${idx}`}
                              className="text-[11.5px] flex items-center justify-between gap-2 text-[#3C4043]"
                            >
                              <span className="truncate">
                                {formatActionType(act.type)}: {act.label}
                              </span>
                              <span
                                className={`shrink-0 font-medium ${
                                  act.status === 'applied'
                                    ? 'text-[#1E8E3E]'
                                    : act.status === 'failed'
                                      ? 'text-[#D93025]'
                                      : 'text-[#5F6368]'
                                }`}
                              >
                                {act.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2">
                        {linkedVersion && canRollback ? (
                          confirmRestoreId === linkedVersion.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={restoringVersionId !== null}
                                onClick={() => void handleRestoreVersion(linkedVersion.id)}
                                className="h-7 px-2.5 rounded-md bg-[#D93025] text-white text-[11.5px] font-medium cursor-pointer"
                              >
                                Confirm restore
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreId(null)}
                                className="text-[11.5px] text-[#5F6368] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreId(linkedVersion.id)}
                              className="text-[11.5px] font-medium text-[#137333] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ArchiveRestore className="w-3 h-3" />
                              Restore pre-run version
                            </button>
                          )
                        ) : (
                          <span />
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setPromptInput(run.prompt);
                            setTab('copilot');
                            window.setTimeout(() => inputRef.current?.focus(), 40);
                          }}
                          className="text-[12px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
                        >
                          Load into prompt →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ROLES & ACCESS */}
      {tab === 'roles' && (
        <div className="space-y-5 max-w-5xl">
          {!canManageRoles && (
            <div className="rounded-xl border border-[#F9AB00]/50 bg-[#FEF7E0] px-4 py-3 text-[13px] text-[#8C5B00] flex items-center gap-2.5">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Your current AI role (<strong>{roleBadge.label}</strong>) is read-only for team
                permissions. Only an AI Owner can grant or change team AI roles.
              </span>
            </div>
          )}

          {/* Role Presets Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(['owner', 'publisher', 'reviewer', 'none'] as AiRole[]).map((r) => (
              <div key={r} className="bg-white border border-[#DADCE0] rounded-xl p-4 space-y-1.5">
                <span
                  className={`inline-block text-[11.5px] font-semibold px-2 py-0.5 rounded ${ROLE_INFO[r].badge}`}
                >
                  {ROLE_INFO[r].label}
                </span>
                <p className="text-[12px] text-[#5F6368] leading-relaxed">{ROLE_INFO[r].desc}</p>
              </div>
            ))}
          </div>

          {/* Primary Bootstrapped Owners */}
          <div className="bg-white border border-[#DADCE0] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#202124] flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#1A73E8]" />
                System AI Owners ({BOOTSTRAPPED_ADMIN_EMAILS.length})
              </h2>
              <span className="text-[12px] text-[#5F6368]">Always full AI &amp; key access</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BOOTSTRAPPED_ADMIN_EMAILS.map((ownerEmail) => (
                <div
                  key={ownerEmail}
                  className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-4 py-3 flex items-center justify-between gap-2"
                >
                  <span className="text-[13px] font-medium text-[#202124] truncate">
                    {ownerEmail}
                  </span>
                  <span className="text-[11.5px] font-semibold text-[#174EA6] shrink-0">
                    AI Owner
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Per-Admin Role & Scope Controls */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#202124]">
                Team Admin AI Permissions ({cms.admins.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTarget({ adminTab: 'team' })}
                className="text-[12.5px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
              >
                Add or remove admin accounts in Team &amp; access →
              </button>
            </div>

            {cms.admins.length === 0 ? (
              <div className="bg-white border border-dashed border-[#DADCE0] rounded-xl p-8 text-center space-y-2">
                <ShieldCheck className="w-7 h-7 text-[#80868B] mx-auto" />
                <p className="text-[13.5px] font-medium text-[#202124]">
                  No additional team admins added yet
                </p>
                <p className="text-[12.5px] text-[#5F6368] max-w-md mx-auto">
                  Add a teammate’s Firebase UID under Team &amp; access, then assign their AI role,
                  rollback permission, API key access, and CMS write scopes right here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {cms.admins.map((admin) => (
                  <AdminRoleEditorRow
                    key={admin.uid}
                    admin={admin}
                    canEdit={canManageRoles}
                    onSave={cms.updateAdminAiAccess}
                    onNotify={onNotify}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AI SETTINGS & API KEYS */}
      {tab === 'settings' && (
        <div className="max-w-4xl">
          <AdminAiSettingsPanel
            onNotify={onNotify}
            onConfigSaved={(info) => {
              setModels(info.models);
              if (info.defaultModelId) setSelectedModelId(info.defaultModelId);
              if (info.defaultMode === 'review') setMode('review');
              else if (info.defaultMode === 'autonomous' && canAutoApply) setMode('autonomous');
              setAutoSnapshotEnabled(info.autoSnapshotBeforeAi);
            }}
          />
        </div>
      )}
    </div>
  );
}
