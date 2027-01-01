import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  deleteDbItem,
  getActiveDbProvider,
  getAllAdminSiteDataFromDb,
  getDbItem,
  getDbStatus,
  getDbTableCounts,
  getPublicSiteDataFromDb,
  initDbSchema,
  isSqlDbProvider,
  isValidRecordId,
  listDbCollection,
  resolveAllowedTable,
  syncSnapshotToDb,
  upsertDbItem,
  type DbProvider,
  type SqlDbProvider,
} from './server/db/index.ts';

function parseTargetSqlProvider(raw: unknown): SqlDbProvider | undefined {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (v === 'postgres' || v === 'postgresql' || v === 'pg') return 'postgres';
  if (v === 'mysql' || v === 'mariadb') return 'mysql';
  return undefined;
}
import {
  createRateLimiter,
  isValidEmail,
  securityHeadersMiddleware,
  sendSignedWebhook,
  validateSafeWebhookUrl,
} from './server/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'avijitshill2120@gmail.com',
  'xpertechbd360@gmail.com',
]);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function loadFirebaseConfig(): FirebaseClientConfig {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as FirebaseClientConfig;
}

const firebaseConfig = loadFirebaseConfig();

const ALLOWED_ACTION_TYPES = new Set([
  'save_custom_page',
  'delete_custom_page',
  'update_built_in_page',
  'update_homepage_blocks',
  'save_post',
  'delete_post',
  'save_service',
  'delete_service',
  'save_case_study',
  'delete_case_study',
  'save_popup',
  'delete_popup',
  'update_site_settings',
  'update_seo_config',
  'save_redirect',
  'save_link_rule',
  'update_integrations',
  'add_media',
  'update_lead',
  'navigate_to',
]);

type AiRole = 'owner' | 'publisher' | 'reviewer' | 'none';

interface AiPermissions {
  canRunAi: boolean;
  canAutoApply: boolean;
  canRollback: boolean;
  canManageKeys: boolean;
  canManageRoles: boolean;
  allowedScopes: string[];
}

const ALL_AI_SCOPES = ['content', 'pages', 'seo', 'popups', 'crm', 'settings'];

function getDefaultPermissionsForRole(role: AiRole): AiPermissions {
  if (role === 'owner') {
    return {
      canRunAi: true,
      canAutoApply: true,
      canRollback: true,
      canManageKeys: true,
      canManageRoles: true,
      allowedScopes: [...ALL_AI_SCOPES],
    };
  }
  if (role === 'publisher') {
    return {
      canRunAi: true,
      canAutoApply: true,
      canRollback: true,
      canManageKeys: false,
      canManageRoles: false,
      allowedScopes: ['content', 'pages', 'seo', 'popups'],
    };
  }
  if (role === 'reviewer') {
    return {
      canRunAi: true,
      canAutoApply: false,
      canRollback: false,
      canManageKeys: false,
      canManageRoles: false,
      allowedScopes: ['content', 'pages', 'seo'],
    };
  }
  return {
    canRunAi: false,
    canAutoApply: false,
    canRollback: false,
    canManageKeys: false,
    canManageRoles: false,
    allowedScopes: [],
  };
}

interface AdminAuthContext {
  uid: string;
  email: string;
  idToken: string;
  aiRole: AiRole;
  aiPermissions: AiPermissions;
}

interface AuthenticatedRequest extends Request {
  adminUser?: AdminAuthContext;
}

interface FirestoreFieldValue {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreFieldValue[] };
  mapValue?: { fields?: Record<string, FirestoreFieldValue> };
}

function parseAdminPermissionsFromDoc(
  fields: Record<string, FirestoreFieldValue> | undefined
): { aiRole: AiRole; aiPermissions: AiPermissions } {
  const rawRole = fields?.aiRole?.stringValue;
  const aiRole: AiRole =
    rawRole === 'owner' || rawRole === 'publisher' || rawRole === 'reviewer' || rawRole === 'none'
      ? rawRole
      : 'publisher';
  const defaults = getDefaultPermissionsForRole(aiRole);
  const permFields = fields?.aiPermissions?.mapValue?.fields;
  if (!permFields) {
    return { aiRole, aiPermissions: defaults };
  }
  const scopes = permFields.allowedScopes?.arrayValue?.values
    ?.map((v) => v.stringValue)
    .filter((s): s is string => typeof s === 'string' && s.length > 0);
  return {
    aiRole,
    aiPermissions: {
      canRunAi: permFields.canRunAi?.booleanValue ?? defaults.canRunAi,
      canAutoApply: permFields.canAutoApply?.booleanValue ?? defaults.canAutoApply,
      canRollback: permFields.canRollback?.booleanValue ?? defaults.canRollback,
      canManageKeys: permFields.canManageKeys?.booleanValue ?? defaults.canManageKeys,
      canManageRoles: permFields.canManageRoles?.booleanValue ?? defaults.canManageRoles,
      allowedScopes: scopes && scopes.length > 0 ? scopes : defaults.allowedScopes,
    },
  };
}

async function verifyAdminMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing admin authorization token.' });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken || idToken.length > 8192) {
      res.status(401).json({ error: 'Invalid authorization token format.' });
      return;
    }

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Could not verify sign-in session.' });
      return;
    }

    const lookupJson = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = lookupJson.users?.[0];
    if (!user?.localId || !user.email || user.emailVerified !== true) {
      res.status(403).json({ error: 'Verified email account required.' });
      return;
    }

    const emailLower = user.email.toLowerCase();
    const isOwner = BOOTSTRAPPED_ADMIN_EMAILS.has(emailLower);
    let authorized = isOwner;
    let aiRole: AiRole = isOwner ? 'owner' : 'publisher';
    let aiPermissions: AiPermissions = getDefaultPermissionsForRole(aiRole);

    if (!authorized) {
      const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
      const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${dbId}/documents/admins/${encodeURIComponent(user.localId)}`;
      const adminCheck = await fetch(adminDocUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      authorized = adminCheck.ok;
      if (adminCheck.ok) {
        const adminDoc = (await adminCheck.json().catch(() => null)) as {
          fields?: Record<string, FirestoreFieldValue>;
        } | null;
        const parsed = parseAdminPermissionsFromDoc(adminDoc?.fields);
        aiRole = parsed.aiRole;
        aiPermissions = parsed.aiPermissions;
      }
    }

    if (!authorized) {
      res.status(403).json({ error: 'Account does not have admin permission.' });
      return;
    }

    req.adminUser = {
      uid: user.localId,
      email: emailLower,
      idToken,
      aiRole,
      aiPermissions,
    };
    next();
  } catch {
    res.status(500).json({ error: 'Failed to verify admin session.' });
  }
}

interface StoredAiConfig {
  defaultModelId: string;
  defaultMode: 'autonomous' | 'review';
  autoSnapshotBeforeAi: boolean;
  maxActionsPerRun: number;
  customInstructions: string;
  allowedScopes: string[];
  geminiApiKey: string;
  groqApiKey: string;
  openrouterApiKey: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  updatedBy: string;
  updatedAt: string;
}

const DEFAULT_STORED_AI_CONFIG: StoredAiConfig = {
  defaultModelId: 'gemini-helium',
  defaultMode: 'autonomous',
  autoSnapshotBeforeAi: true,
  maxActionsPerRun: 12,
  customInstructions: '',
  allowedScopes: [...ALL_AI_SCOPES],
  geminiApiKey: '',
  groqApiKey: '',
  openrouterApiKey: '',
  ollamaBaseUrl: '',
  ollamaModel: 'llama3.2',
  updatedBy: '',
  updatedAt: '',
};

let cachedAiConfig: StoredAiConfig | null = null;

function maskSecret(secret: string): string {
  const s = secret.trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

async function loadAiConfigFromFirestore(idToken: string): Promise<StoredAiConfig> {
  try {
    const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${dbId}/documents/settings/aiConfig`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!res.ok) {
      return cachedAiConfig ?? { ...DEFAULT_STORED_AI_CONFIG };
    }
    const json = (await res.json()) as { fields?: Record<string, FirestoreFieldValue> };
    const f = json.fields || {};
    const scopes = f.allowedScopes?.arrayValue?.values
      ?.map((v) => v.stringValue)
      .filter((s): s is string => typeof s === 'string' && ALL_AI_SCOPES.includes(s));
    const parsed: StoredAiConfig = {
      defaultModelId: f.defaultModelId?.stringValue || 'gemini-helium',
      defaultMode: f.defaultMode?.stringValue === 'review' ? 'review' : 'autonomous',
      autoSnapshotBeforeAi: f.autoSnapshotBeforeAi?.booleanValue ?? true,
      maxActionsPerRun: Math.min(
        12,
        Math.max(1, Number(f.maxActionsPerRun?.integerValue || f.maxActionsPerRun?.doubleValue || 12))
      ),
      customInstructions: f.customInstructions?.stringValue || '',
      allowedScopes: scopes && scopes.length > 0 ? scopes : [...ALL_AI_SCOPES],
      geminiApiKey: f.geminiApiKey?.stringValue || '',
      groqApiKey: f.groqApiKey?.stringValue || '',
      openrouterApiKey: f.openrouterApiKey?.stringValue || '',
      ollamaBaseUrl: f.ollamaBaseUrl?.stringValue || '',
      ollamaModel: f.ollamaModel?.stringValue || 'llama3.2',
      updatedBy: f.updatedBy?.stringValue || '',
      updatedAt: f.updatedAt?.timestampValue || '',
    };
    cachedAiConfig = parsed;
    return parsed;
  } catch {
    return cachedAiConfig ?? { ...DEFAULT_STORED_AI_CONFIG };
  }
}

async function saveAiConfigToFirestore(idToken: string, config: StoredAiConfig): Promise<void> {
  const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  const docName = `projects/${firebaseConfig.projectId}/databases/${
    firebaseConfig.firestoreDatabaseId || '(default)'
  }/documents/settings/aiConfig`;
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${dbId}/documents:commit`;

  const fields: Record<string, FirestoreFieldValue> = {
    defaultModelId: { stringValue: config.defaultModelId.slice(0, 120) || 'gemini-helium' },
    defaultMode: { stringValue: config.defaultMode === 'review' ? 'review' : 'autonomous' },
    autoSnapshotBeforeAi: { booleanValue: Boolean(config.autoSnapshotBeforeAi) },
    maxActionsPerRun: { integerValue: String(Math.min(12, Math.max(1, Math.round(config.maxActionsPerRun || 12)))) },
    customInstructions: { stringValue: config.customInstructions.slice(0, 2000) },
    allowedScopes: {
      arrayValue: {
        values: config.allowedScopes.slice(0, 10).map((s) => ({ stringValue: s })),
      },
    },
    geminiApiKey: { stringValue: config.geminiApiKey.slice(0, 512) },
    groqApiKey: { stringValue: config.groqApiKey.slice(0, 512) },
    openrouterApiKey: { stringValue: config.openrouterApiKey.slice(0, 512) },
    ollamaBaseUrl: { stringValue: config.ollamaBaseUrl.slice(0, 512) },
    ollamaModel: { stringValue: config.ollamaModel.slice(0, 128) || 'llama3.2' },
    updatedBy: { stringValue: config.updatedBy.slice(0, 180) },
  };

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields,
          },
          updateTransforms: [
            {
              fieldPath: 'updatedAt',
              setToServerValue: 'REQUEST_TIME',
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw Object.assign(
      new Error(`Failed to persist AI settings (${res.status}): ${errText || 'Firestore write rejected.'}`),
      { statusCode: res.status }
    );
  }
  cachedAiConfig = { ...config, updatedAt: new Date().toISOString() };
}

function normalizeStoredAiConfig(raw: Record<string, unknown> | null): StoredAiConfig {
  if (!raw) return { ...DEFAULT_STORED_AI_CONFIG };
  const scopes = Array.isArray(raw.allowedScopes)
    ? raw.allowedScopes.filter((s): s is string => typeof s === 'string' && ALL_AI_SCOPES.includes(s))
    : [];
  return {
    defaultModelId: typeof raw.defaultModelId === 'string' && raw.defaultModelId.trim()
      ? raw.defaultModelId.trim().slice(0, 120)
      : 'gemini-helium',
    defaultMode: raw.defaultMode === 'review' ? 'review' : 'autonomous',
    autoSnapshotBeforeAi: typeof raw.autoSnapshotBeforeAi === 'boolean' ? raw.autoSnapshotBeforeAi : true,
    maxActionsPerRun: Math.min(12, Math.max(1, Number(raw.maxActionsPerRun || 12))),
    customInstructions: typeof raw.customInstructions === 'string' ? raw.customInstructions.slice(0, 2000) : '',
    allowedScopes: scopes.length > 0 ? scopes : [...ALL_AI_SCOPES],
    geminiApiKey: typeof raw.geminiApiKey === 'string' ? raw.geminiApiKey.slice(0, 512) : '',
    groqApiKey: typeof raw.groqApiKey === 'string' ? raw.groqApiKey.slice(0, 512) : '',
    openrouterApiKey: typeof raw.openrouterApiKey === 'string' ? raw.openrouterApiKey.slice(0, 512) : '',
    ollamaBaseUrl: typeof raw.ollamaBaseUrl === 'string' ? raw.ollamaBaseUrl.slice(0, 512) : '',
    ollamaModel: typeof raw.ollamaModel === 'string' && raw.ollamaModel.trim()
      ? raw.ollamaModel.trim().slice(0, 128)
      : 'llama3.2',
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy.slice(0, 180) : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
}

async function loadAiConfig(idToken: string): Promise<StoredAiConfig> {
  if (isSqlDbProvider(getActiveDbProvider())) {
    try {
      const row = await getDbItem('settings', 'aiConfig');
      if (row) {
        const parsed = normalizeStoredAiConfig(row);
        cachedAiConfig = parsed;
        return parsed;
      }
      return cachedAiConfig ?? { ...DEFAULT_STORED_AI_CONFIG };
    } catch {
      return cachedAiConfig ?? { ...DEFAULT_STORED_AI_CONFIG };
    }
  }
  return loadAiConfigFromFirestore(idToken);
}

async function saveAiConfig(
  idToken: string,
  config: StoredAiConfig
): Promise<'postgres' | 'mysql' | 'firestore'> {
  const active = getActiveDbProvider();
  if (isSqlDbProvider(active)) {
    const updatedAt = new Date().toISOString();
    await upsertDbItem('settings', 'aiConfig', {
      ...config,
      updatedAt,
    });
    cachedAiConfig = { ...config, updatedAt };
    return active;
  }
  await saveAiConfigToFirestore(idToken, config);
  return 'firestore';
}

function resolveProviderCredentials(config: StoredAiConfig) {
  const savedGemini = config.geminiApiKey.trim();
  const envGemini = process.env.GEMINI_API_KEY?.trim() || '';
  const geminiKey = savedGemini || envGemini;

  const savedGroq = config.groqApiKey.trim();
  const envGroq = process.env.GROQ_API_KEY?.trim() || '';
  const groqKey = savedGroq || envGroq;

  const savedOpenRouter = config.openrouterApiKey.trim();
  const envOpenRouter = process.env.OPENROUTER_API_KEY?.trim() || '';
  const openrouterKey = savedOpenRouter || envOpenRouter;

  const savedOllamaUrl = config.ollamaBaseUrl.trim();
  const envOllamaUrl = process.env.OLLAMA_BASE_URL?.trim() || '';
  const ollamaUrl = savedOllamaUrl || envOllamaUrl;
  const ollamaModel = config.ollamaModel.trim() || process.env.OLLAMA_MODEL?.trim() || 'llama3.2';

  return {
    geminiKey,
    geminiSource: savedGemini ? ('admin' as const) : envGemini ? ('env' as const) : ('none' as const),
    groqKey,
    groqSource: savedGroq ? ('admin' as const) : envGroq ? ('env' as const) : ('none' as const),
    openrouterKey,
    openrouterSource: savedOpenRouter
      ? ('admin' as const)
      : envOpenRouter
        ? ('env' as const)
        : ('none' as const),
    ollamaUrl,
    ollamaModel,
    ollamaSource: savedOllamaUrl ? ('admin' as const) : envOllamaUrl ? ('env' as const) : ('none' as const),
  };
}

function toPublicAiConfigResponse(config: StoredAiConfig) {
  const creds = resolveProviderCredentials(config);
  return {
    defaultModelId: config.defaultModelId,
    defaultMode: config.defaultMode,
    autoSnapshotBeforeAi: config.autoSnapshotBeforeAi,
    maxActionsPerRun: config.maxActionsPerRun,
    customInstructions: config.customInstructions,
    allowedScopes: config.allowedScopes,
    ollamaBaseUrl: creds.ollamaUrl,
    ollamaModel: creds.ollamaModel,
    ollamaSource: creds.ollamaSource,
    providers: {
      gemini: {
        configured: Boolean(creds.geminiKey),
        source: creds.geminiSource,
        masked: maskSecret(creds.geminiKey),
      },
      groq: {
        configured: Boolean(creds.groqKey),
        source: creds.groqSource,
        masked: maskSecret(creds.groqKey),
      },
      openrouter: {
        configured: Boolean(creds.openrouterKey),
        source: creds.openrouterSource,
        masked: maskSecret(creds.openrouterKey),
      },
      ollama: {
        configured: Boolean(creds.ollamaUrl),
        source: creds.ollamaSource,
        masked: creds.ollamaUrl,
      },
    },
    updatedBy: config.updatedBy,
    updatedAt: config.updatedAt,
  };
}

function getScopeForActionType(actionType: string): string {
  switch (actionType) {
    case 'save_custom_page':
    case 'delete_custom_page':
    case 'update_built_in_page':
    case 'update_homepage_blocks':
      return 'pages';
    case 'save_post':
    case 'delete_post':
    case 'save_service':
    case 'delete_service':
    case 'save_case_study':
    case 'delete_case_study':
    case 'add_media':
    case 'update_media_seo':
    case 'delete_media':
      return 'content';
    case 'update_seo_config':
    case 'save_redirect':
    case 'delete_redirect':
    case 'save_link_rule':
    case 'delete_link_rule':
    case 'clear_404_logs':
      return 'seo';
    case 'save_popup':
    case 'delete_popup':
      return 'popups';
    case 'update_lead':
    case 'delete_lead':
    case 'delete_subscriber':
    case 'save_client':
    case 'delete_client':
    case 'save_deal':
    case 'delete_deal':
      return 'crm';
    case 'update_site_settings':
    case 'update_integrations':
      return 'settings';
    default:
      return 'content';
  }
}

interface FreeModelOption {
  id: string;
  label: string;
  provider: 'gemini' | 'groq' | 'openrouter' | 'ollama';
  model: string;
  tier: string;
  description: string;
  available: boolean;
}

function getAvailableModels(config: StoredAiConfig): FreeModelOption[] {
  const creds = resolveProviderCredentials(config);
  const hasGemini = Boolean(creds.geminiKey);
  const hasGroq = Boolean(creds.groqKey);
  const hasOpenRouter = Boolean(creds.openrouterKey);
  const ollamaUrl = creds.ollamaUrl;
  const ollamaModel = creds.ollamaModel;

  return [
    {
      id: 'gemini-helium',
      label: 'Gemini Flash',
      provider: 'gemini',
      model: 'gemini-helium',
      tier: creds.geminiSource === 'admin' ? 'Admin Key' : 'Free Tier',
      description: 'Fast balanced reasoning for creating pages, SEO, and multi-step CMS updates.',
      available: hasGemini,
    },
    {
      id: 'gemini-3.5-flash-lite',
      label: 'Gemini Flash Lite',
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      tier: creds.geminiSource === 'admin' ? 'Admin Key' : 'Free Tier',
      description: 'Ultra-low-latency model for quick copy updates, redirects, and toggles.',
      available: hasGemini,
    },
    {
      id: 'gemini-4-hydrogen',
      label: 'Gemini Hydrogen',
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      tier: creds.geminiSource === 'admin' ? 'Admin Key' : 'Free Tier',
      description: 'Structured reasoning model for full landing pages, posts, and SEO schema.',
      available: hasGemini,
    },
    {
      id: 'groq:llama-3.3-70b-versatile',
      label: 'Groq · Llama 3.3 70B',
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      tier: creds.groqSource === 'admin' ? 'Admin Key' : 'Free Tier (GROQ_API_KEY)',
      description: 'Open-weight Llama 3.3 70B served on Groq when GROQ_API_KEY is configured.',
      available: hasGroq,
    },
    {
      id: 'groq:qwen-qwq-32b',
      label: 'Groq · Qwen 32B',
      provider: 'groq',
      model: 'qwen-qwq-32b',
      tier: creds.groqSource === 'admin' ? 'Admin Key' : 'Free Tier (GROQ_API_KEY)',
      description: 'Open-weight Qwen reasoning model via Groq when GROQ_API_KEY is configured.',
      available: hasGroq,
    },
    {
      id: 'openrouter:meta-llama/llama-3.3-70b-instruct:free',
      label: 'OpenRouter · Llama 3.3 70B Free',
      provider: 'openrouter',
      model: 'meta-llama/llama-3.3-70b-instruct:free',
      tier: creds.openrouterSource === 'admin' ? 'Admin Key' : 'Free Model (OPENROUTER_API_KEY)',
      description: 'Free community Llama 3.3 70B route via OpenRouter when configured.',
      available: hasOpenRouter,
    },
    {
      id: 'openrouter:deepseek/deepseek-chat-v3-0324:free',
      label: 'OpenRouter · DeepSeek V3 Free',
      provider: 'openrouter',
      model: 'deepseek/deepseek-chat-v3-0324:free',
      tier: creds.openrouterSource === 'admin' ? 'Admin Key' : 'Free Model (OPENROUTER_API_KEY)',
      description: 'Free DeepSeek V3 route via OpenRouter when OPENROUTER_API_KEY is configured.',
      available: hasOpenRouter,
    },
    {
      id: `ollama:${ollamaModel}`,
      label: `Ollama · ${ollamaModel}`,
      provider: 'ollama',
      model: ollamaModel,
      tier: creds.ollamaSource === 'admin' ? 'Admin Endpoint' : 'Local Free (OLLAMA_BASE_URL)',
      description: 'Self-hosted open-weight model connected via OLLAMA_BASE_URL.',
      available: Boolean(ollamaUrl),
    },
  ];
}

function buildAdminAgentSystemPrompt(
  siteContextJson: string,
  customInstructions?: string,
  allowedScopes?: string[],
  dbMeta?: { provider: DbProvider; tableCounts?: Record<string, number> }
): string {
  const dbLine =
    dbMeta?.provider === 'postgres'
      ? `ACTIVE DATABASE: cPanel PostgreSQL (Firebase is used strictly for Admin Authentication). Live PostgreSQL table counts: ${JSON.stringify(dbMeta.tableCounts || {})}.`
      : dbMeta?.provider === 'mysql'
        ? `ACTIVE DATABASE: cPanel MySQL (Firebase is used strictly for Admin Authentication). Live MySQL table counts: ${JSON.stringify(dbMeta.tableCounts || {})}.`
        : `ACTIVE DATABASE: Firebase Firestore (cPanel PostgreSQL/MySQL bridge available when DB_PROVIDER=postgres or DB_PROVIDER=mysql is enabled in cPanel .env).`;
  return `You are the autonomous Backend Admin AI Agent for IGDMA (International Growth & Digital Marketing Agency, igdma.com).
You help the site administrator create, edit, publish, reorganize, SEO-optimize, and configure anything across the entire website CMS and CRM database.
${dbLine}

SECURITY BOUNDARY (NON-NEGOTIABLE):
- You may ONLY operate on CMS/CRM database content, media metadata, SEO rules, redirects, popups, settings, and navigation via the structured JSON actions below.
- You do NOT have and must NEVER attempt shell commands, .env edits, server source-code edits, database password changes, or raw SQL execution.

You MUST respond with valid JSON matching this exact structure:
{
  "reply": "Concise, plain-English summary explaining what you planned or changed.",
  "actions": [
    {
      "type": "<one of allowed action types>",
      "targetId": "<slug or id or settings key>",
      "label": "<human friendly item title>",
      "summary": "<one short sentence describing the exact change>",
      "payloadJson": "<JSON-encoded object containing fields for this action>"
    }
  ]
}

CRITICAL RULES:
1. If the user asks a pure question (no CMS modification requested), set "actions": [] and answer helpfully in "reply".
2. When creating or modifying content, produce rich, publication-ready marketing copy, clean kebab-case slugs ("id"), and complete RankMath Pro+ SEO metadata inside "seo" whenever applicable.
3. For every action, "payloadJson" MUST be a valid JSON string representing an object.
4. Keep array and string lengths concise and safe for both cPanel MySQL and Firestore:
   - CustomPage: id (kebab-case <=128), title (<=160), navLabel (<=48), eyebrow (<=120), headline (<=200), subheadline (<=600), heroImage (optional URL), sections ([{heading, body}], max 12), ctaLabel (<=60), ctaPath (e.g. "/contact"), status ("published"|"draft"), showInNav (bool), showInFooter (bool), noindex (bool), seo ({metaTitle, metaDescription, focusKeywords (array up to 6), canonicalUrl, schemaType ("WebPage"|"FAQPage"|"HowTo"|"Service"|"Article"), ogTitle, ogDescription, ogImage, twitterCard ("summary_large_image"|"summary"), breadcrumbTitle, pillarContent (bool), faqs ([{question, answer}]), howToSteps ([{name, text}])}).
   - Built-in Page ("update_built_in_page"): targetId MUST be one of existing built-in page IDs: home, services, solutions, results, insights, tools, pricing, about, careers, contact, blueprint. Payload fields: status ("live"|"hidden"|"maintenance"), customTitle, label, showInNav (bool), showInFooter (bool), navOrder (number), noindex (bool), maintenanceMessage, seo (EntitySeo object).
   - Homepage Blocks ("update_homepage_blocks"): heroMetrics ([{value, label, context}]), clientBrands (string[]), testimonials ([{quote, author, role, company}]).
   - Blog Post ("save_post"): id, title, category ("Technical SEO"|"AI Search & GEO"|"Content Strategy"|"Paid Acquisition"|"Analytics"), publishedDate, readTime, featured (bool), editorsPick (bool), deck, excerpt, author, authorRole, authorLocation, image (optional existing media URL), quickSummary (string[]), keyStat ({value, label, context}), pullQuote ({text, attribution}), sections ([{heading, paragraphs: string[], bullets?: string[]}]), checklist (string[]), topics (string[]), status ("published"|"draft"), seo (EntitySeo with schemaType "BlogPosting"|"HowTo"|"Article").
   - Service ("save_service"): id, index, category ("seo"|"paid"|"content"|"social"|"analytics"|"web"), categoryLabel, title, shortDescription, fullDescription, whoItsFor, flagship (bool), metaNote, deliverables (string[]), processSteps (string[]), stack (string[]), timeline, typicalOutcome, faq ({question, answer}), enabled (bool), seo (EntitySeo with schemaType "Service").
   - Case Study ("save_case_study"): id, client, industry, category ("ecommerce"|"saas"|"healthcare"|"paid"), timeframe, headline, challenge, strategy, summary, metricPrimary, metricPrimaryLabel, metricSecondary, metricSecondaryLabel, servicesUsed (string[]), featured (bool), enabled (bool).
   - Popup ("save_popup"): id, name, enabled (bool), priority (0-100), layout ("center_modal"|"bottom_right"|"bottom_left"|"top_banner"), theme ("light"|"blue_accent"|"dark_slate"), eyebrow, headline, description, bullets (string[]), ctaLabel, ctaPath, dismissLabel, includeLeadForm (bool), leadFormMode ("none"|"email_only"|"audit_mini"), successMessage, showCloseButton (bool), backdropBlur (bool), triggerType ("delay"|"scroll"|"exit_intent"|"immediate"), triggerDelaySeconds (0-300), triggerScrollPercent (5-100), targetScope ("all"|"specific"), targetPaths (string[]), excludePaths (string[]), deviceTarget ("all"|"desktop"|"mobile"), frequency ("once_per_session"|"once_per_day"|"once_per_week"|"every_visit").
   - Site Settings ("update_site_settings"): any partial fields of brandName, fullName, domain, tagline, heroEyebrow, heroHeadline, heroSubheadline, email, phone, whatsappDisplay, whatsappUrl, address, officeHours, facebook, instagram, youtube, pinterest.
   - Global SEO ("update_seo_config"): partial fields of titleSeparator, homeTitle, homeDescription, postTitleTemplate, serviceTitleTemplate, orgName, orgType, brandEntityBio, aiCrawlersPolicy ("allowAll"|"allowSearchOnly"|"restrictTraining"), enableLlmsTxt (bool), enable404Monitor (bool), enableClientRedirects (bool), autoInternalLinking (bool).
   - Redirect ("save_redirect" / "delete_redirect"): id, sourcePath (starts with "/"), targetUrl, code ("301"|"302"|"307"|"410"|"451"), matchType ("exact"|"prefix"|"regex"), enabled (bool), notes.
   - Link Rule ("save_link_rule" / "delete_link_rule"): id, keyword, targetPath, titleAttr, maxPerPage (1-10), nofollow (bool), openInNewTab (bool), enabled (bool).
   - Clear 404 Logs ("clear_404_logs"): payloadJson {}.
   - Integrations & Site Chrome ("update_integrations"): announcementEnabled (bool), announcementText, announcementCtaLabel, announcementCtaPath, headerCtaLabel, headerCtaPath, footerNewsletterHeading, maintenanceNoticeEnabled (bool), maintenanceNoticeText, enableFirstPartyAnalytics (bool), ga4MeasurementId, gtmContainerId, googleAdsConversionId, clarityProjectId.
   - Media ("add_media", "update_media_seo", "delete_media"): add_media {"label", "url", "category", "altText", "titleText", "caption"}; update_media_seo requires targetId matching existing media ID and accepts {"altText", "titleText", "caption", "description", "label", "category"}; delete_media removes media asset by targetId.
   - CRM Leads & Subscribers ("update_lead", "delete_lead", "delete_subscriber"): targetId matches existing lead/subscriber ID; update_lead accepts {"status": "New|Contacted|Proposal|Won|Closed", "internalNotes", "budget"}.
   - CRM Clients & Deals ("save_client", "delete_client", "save_deal", "delete_deal"): save_client {"id", "name", "email", "company", "status", "notes"}; save_deal {"id", "title", "stage", "value", "clientId", "notes"}.
   - Delete actions ("delete_custom_page", "delete_post", "delete_service", "delete_case_study", "delete_popup"): targetId must match an existing ID and payloadJson can be {"id":"<targetId>"}.
   - Navigate ("navigate_to"): payloadJson {"adminTab":"pages|posts|services|caseStudies|popups|seo|settings|integrations|leads|media|analytics|team|activity", "publicPath":"/p/..."}.

CURRENT SITE SNAPSHOT (use existing IDs when updating instead of duplicating):
${siteContextJson}${
    allowedScopes && allowedScopes.length > 0
      ? `\n\nALLOWED ACTION SCOPES FOR THIS SESSION: ${allowedScopes.join(', ')}. Only emit actions inside these scopes.`
      : ''
  }${
    customInstructions && customInstructions.trim()
      ? `\n\nAGENCY CUSTOM GUIDELINES:\n${customInstructions.trim()}`
      : ''
  }`;
}

interface RawAgentAction {
  type?: unknown;
  targetId?: unknown;
  label?: unknown;
  summary?: unknown;
  payloadJson?: unknown;
  payload?: unknown;
}

interface NormalizedAgentAction {
  type: string;
  targetId: string;
  label: string;
  summary: string;
  payload: Record<string, unknown>;
}

function normalizeAgentResponse(raw: unknown): {
  reply: string;
  actions: NormalizedAgentAction[];
} {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const reply =
    typeof obj.reply === 'string' && obj.reply.trim()
      ? obj.reply.trim()
      : 'Completed plan generation.';
  const rawActions = Array.isArray(obj.actions) ? obj.actions : [];
  const actions: NormalizedAgentAction[] = [];

  for (const item of rawActions.slice(0, 12)) {
    const a = (item && typeof item === 'object' ? item : {}) as RawAgentAction;
    const type = typeof a.type === 'string' ? a.type.trim() : '';
    if (!ALLOWED_ACTION_TYPES.has(type)) continue;

    let payload: Record<string, unknown> = {};
    if (a.payload && typeof a.payload === 'object' && !Array.isArray(a.payload)) {
      payload = a.payload as Record<string, unknown>;
    } else if (typeof a.payloadJson === 'string' && a.payloadJson.trim()) {
      try {
        const parsed = JSON.parse(a.payloadJson) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          payload = parsed as Record<string, unknown>;
        }
      } catch {
        payload = {};
      }
    }

    actions.push({
      type,
      targetId: typeof a.targetId === 'string' ? a.targetId.trim().slice(0, 128) : '',
      label: typeof a.label === 'string' ? a.label.trim().slice(0, 160) : type,
      summary: typeof a.summary === 'string' ? a.summary.trim().slice(0, 300) : '',
      payload,
    });
  }

  return { reply, actions };
}

function extractJsonObjectFromText(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1].trim());
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Model returned non-JSON output.');
  }
}

async function runGeminiPlan(
  model: string,
  prompt: string,
  history: Array<{ role: string; text: string }>,
  systemInstruction: string,
  apiKeyOverride?: string
) {
  const apiKey = apiKeyOverride?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw Object.assign(
      new Error('Gemini API key is not configured. Add it in Admin Settings > AI & API Keys.'),
      { statusCode: 400 }
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const historyLines = history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'Admin' : 'Agent'}: ${h.text.slice(0, 1000)}`)
    .join('\n');

  const combinedInput = historyLines
    ? `Recent conversation:\n${historyLines}\n\nNew Admin Request:\n${prompt}`
    : prompt;

  const interaction = await ai.interactions.create({
    model,
    input: combinedInput,
    system_instruction: systemInstruction,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: {
            type: 'string',
            description: 'Plain-English explanation of the actions or answer for the admin.',
          },
          actions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string' },
                targetId: { type: 'string' },
                label: { type: 'string' },
                summary: { type: 'string' },
                payloadJson: {
                  type: 'string',
                  description: 'JSON stringified object containing fields for the action.',
                },
              },
              required: ['type', 'targetId', 'label', 'summary', 'payloadJson'],
            },
          },
        },
        required: ['reply', 'actions'],
      },
    },
  });

  const rawText = interaction.output_text?.trim() || '{"reply":"","actions":[]}';
  const parsed = extractJsonObjectFromText(rawText);
  return normalizeAgentResponse(parsed);
}

async function runOpenAiCompatiblePlan(
  option: FreeModelOption,
  prompt: string,
  history: Array<{ role: string; text: string }>,
  systemInstruction: string,
  creds: ReturnType<typeof resolveProviderCredentials>
) {
  let endpoint = '';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (option.provider === 'groq') {
    const key = creds.groqKey;
    if (!key) {
      throw Object.assign(new Error('Groq API key is not configured. Add it in Admin Settings > AI & API Keys.'), { statusCode: 400 });
    }
    endpoint = 'https://api.groq.com/openai/v1/chat/completions';
    headers.Authorization = `Bearer ${key}`;
  } else if (option.provider === 'openrouter') {
    const key = creds.openrouterKey;
    if (!key) {
      throw Object.assign(
        new Error('OpenRouter API key is not configured. Add it in Admin Settings > AI & API Keys.'),
        { statusCode: 400 }
      );
    }
    endpoint = 'https://openrouter.ai/api/v1/chat/completions';
    headers.Authorization = `Bearer ${key}`;
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://igdma.com';
    headers['X-Title'] = 'IGDMA Admin AI Agent';
  } else {
    const base = creds.ollamaUrl.replace(/\/+$/, '');
    if (!base) {
      throw Object.assign(
        new Error('Ollama URL is not configured. Add it in Admin Settings > AI & API Keys.'),
        { statusCode: 400 }
      );
    }
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(base);
    } catch {
      throw Object.assign(new Error('Invalid Ollama URL format.'), { statusCode: 400 });
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw Object.assign(new Error('Unsupported Ollama URL protocol.'), { statusCode: 400 });
    }
    endpoint = `${parsedUrl.toString().replace(/\/+$/, '')}/v1/chat/completions`;
  }

  const messages = [
    { role: 'system', content: systemInstruction },
    ...history.slice(-8).map((h) => ({
      role: h.role === 'user' ? 'user' : 'assistant',
      content: h.text.slice(0, 1200),
    })),
    { role: 'user', content: prompt },
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);
  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: option.model,
        messages,
        response_format: { type: 'json_object' },
      }),
    });

    const data = (await upstream.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };

    if (!upstream.ok) {
      throw Object.assign(
        new Error(data.error?.message || `Upstream model error (${upstream.status}).`),
        { statusCode: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 }
      );
    }

    const content = data.choices?.[0]?.message?.content || '{}';
    const parsed = extractJsonObjectFromText(content);
    return normalizeAgentResponse(parsed);
  } finally {
    clearTimeout(timeout);
  }
}

const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const SAFE_UPLOAD_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif|avif)$/;

const ALLOWED_IMAGE_TYPES: Record<string, { ext: string; check: (buf: Buffer) => boolean }> = {
  'image/png': {
    ext: '.png',
    check: (b) =>
      b.length >= 8 &&
      b[0] === 0x89 &&
      b[1] === 0x50 &&
      b[2] === 0x4e &&
      b[3] === 0x47 &&
      b[4] === 0x0d &&
      b[5] === 0x0a &&
      b[6] === 0x1a &&
      b[7] === 0x0a,
  },
  'image/jpeg': {
    ext: '.jpg',
    check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  'image/webp': {
    ext: '.webp',
    check: (b) =>
      b.length >= 12 &&
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  'image/gif': {
    ext: '.gif',
    check: (b) => {
      if (b.length < 6) return false;
      const head = b.subarray(0, 6).toString('ascii');
      return head === 'GIF87a' || head === 'GIF89a';
    },
  },
  'image/avif': {
    ext: '.avif',
    check: (b) => {
      if (b.length < 12) return false;
      const ftyp = b.subarray(4, 8).toString('ascii');
      const brand = b.subarray(8, 12).toString('ascii');
      return ftyp === 'ftyp' && (brand === 'avif' || brand === 'avis' || brand === 'mif1');
    },
  },
};

function sanitizeBaseName(raw: string): string {
  const withoutExt = raw.replace(/\.[^.]+$/, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return slug || 'image';
}

function parseMediaUploadBody(req: Request, res: Response, next: NextFunction) {
  const ct = (req.headers['content-type'] || '').toLowerCase();
  if (ct.startsWith('application/octet-stream') || ct.startsWith('image/')) {
    express.raw({ type: ['application/octet-stream', 'image/*'], limit: '10mb' })(
      req,
      res,
      (err) => {
        if (err) {
          const code = (err as { type?: string }).type;
          res.status(code === 'entity.too.large' ? 413 : 400).json({
            error:
              code === 'entity.too.large'
                ? 'Image exceeds the 8 MB upload limit.'
                : 'Could not read uploaded image body.',
          });
          return;
        }
        next();
      }
    );
    return;
  }

  express.json({ limit: '12mb' })(req, res, (err) => {
    if (err) {
      const code = (err as { type?: string }).type;
      res.status(code === 'entity.too.large' ? 413 : 400).json({
        error:
          code === 'entity.too.large'
            ? 'Image exceeds the 8 MB upload limit.'
            : 'Invalid upload request payload.',
      });
      return;
    }
    next();
  });
}

async function startServer() {
  try {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  } catch (err) {
    console.error('Could not create uploads directory on startup:', err);
  }
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware(IS_PROD));

  const publicWriteLimiter = createRateLimiter({
    name: 'public-write',
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: 'Too many submissions from this IP. Please try again in a few minutes.',
  });
  const adminApiLimiter = createRateLimiter({
    name: 'admin-api',
    windowMs: 60 * 1000,
    max: 120,
  });
  const uploadLimiter = createRateLimiter({
    name: 'media-upload',
    windowMs: 60 * 1000,
    max: 30,
    message: 'Upload rate limit reached. Please wait a moment.',
  });

  app.use('/api/admin', adminApiLimiter);
  app.use('/api/admin-agent', adminApiLimiter);

  // Public health check for cPanel monitoring & GitHub Actions verification
  app.get('/api/health', async (_req, res) => {
    const dbStatus = await getDbStatus();
    const isPostgresActive = dbStatus.activeProvider === 'postgres';
    const isMysqlActive = dbStatus.activeProvider === 'mysql';
    const dbHealthy = !isSqlDbProvider(dbStatus.activeProvider) || dbStatus.connected;
    res.status(dbHealthy ? 200 : 503).json({
      ok: dbHealthy,
      status: dbHealthy ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      environment: IS_PROD ? 'production' : 'development',
      dbProvider: dbStatus.activeProvider,
      dbEngine: dbStatus.engine,
      dbConfigured: dbStatus.configured,
      dbConnected: isSqlDbProvider(dbStatus.activeProvider) ? dbStatus.connected : true,
      postgresConnected: isPostgresActive ? dbStatus.connected : false,
      mysqlConnected: isMysqlActive ? dbStatus.connected : false,
    });
  });

  // Dynamic crawler-friendly robots.txt & sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const base = (process.env.APP_URL || `${req.protocol}://${req.get('host') || 'igdma.com'}`).replace(/\/+$/, '');
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /admin/',
        'Disallow: /api/',
        '',
        `Sitemap: ${base}/sitemap.xml`,
        '',
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    const base = (process.env.APP_URL || `${req.protocol}://${req.get('host') || 'igdma.com'}`).replace(/\/+$/, '');
    const staticPaths = [
      '/',
      '/services',
      '/solutions',
      '/results',
      '/tools',
      '/insights',
      '/pricing',
      '/about',
      '/careers',
      '/contact',
      '/blueprint',
    ];
    const urls = new Set<string>(staticPaths);

    if (isSqlDbProvider(getActiveDbProvider())) {
      try {
        const data = await getPublicSiteDataFromDb();
        data.services.forEach((s) => {
          if (typeof s.id === 'string' && s.id) urls.add(`/services/${s.id}`);
        });
        data.caseStudies.forEach((c) => {
          if (typeof c.id === 'string' && c.id) urls.add(`/results/${c.id}`);
        });
        data.posts.forEach((p) => {
          if (typeof p.id === 'string' && p.id) urls.add(`/insights/${p.id}`);
        });
        data.pages.forEach((p) => {
          if (typeof p.id === 'string' && p.id) urls.add(`/p/${p.id}`);
        });
      } catch {
        // Return static routes if SQL database is temporarily unavailable
      }
    }

    const escapeXml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const body = Array.from(urls)
      .map(
        (p) =>
          `  <url>\n    <loc>${escapeXml(`${base}${p}`)}</loc>\n    <changefreq>${p === '/' ? 'weekly' : 'monthly'}</changefreq>\n    <priority>${p === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
      )
      .join('\n');

    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
  });

  app.use(
    '/uploads',
    (_req, res, next) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=2592000');
      next();
    },
    express.static(UPLOADS_DIR, {
      dotfiles: 'ignore',
      index: false,
      maxAge: '30d',
    }),
    (_req, res) => {
      res.status(404).json({ error: 'Uploaded file not found.' });
    }
  );

  app.post(
    '/api/admin/media/upload',
    uploadLimiter,
    verifyAdminMiddleware,
    parseMediaUploadBody,
    async (req: AuthenticatedRequest, res) => {
      try {
        let rawMime = '';
        let rawName = 'image';
        let buffer: Buffer;

        if (Buffer.isBuffer(req.body)) {
          const headerMime = String(req.headers['x-mime-type'] || '').trim().toLowerCase();
          const contentTypeMime = String(req.headers['content-type'] || '')
            .split(';')[0]
            .trim()
            .toLowerCase();
          rawMime =
            headerMime ||
            (contentTypeMime.startsWith('image/') ? contentTypeMime : '');
          const encodedName = String(req.headers['x-file-name'] || '').trim();
          try {
            rawName = encodedName ? decodeURIComponent(encodedName) : 'image';
          } catch {
            rawName = encodedName || 'image';
          }
          buffer = req.body;
        } else {
          const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
            string,
            unknown
          >;
          rawMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
          rawName = typeof body.fileName === 'string' ? body.fileName : 'image';
          const rawData = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';
          const commaIdx = rawData.indexOf(',');
          const cleanBase64 =
            rawData.startsWith('data:') && commaIdx !== -1 ? rawData.slice(commaIdx + 1) : rawData;

          if (!cleanBase64) {
            res.status(400).json({ error: 'Missing image file data.' });
            return;
          }
          buffer = Buffer.from(cleanBase64, 'base64');
        }

        const spec = ALLOWED_IMAGE_TYPES[rawMime];
        if (!spec) {
          res.status(400).json({
            error: 'Unsupported image format. Upload PNG, JPG, WebP, GIF, or AVIF files.',
          });
          return;
        }

        if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
          res.status(400).json({ error: 'Image must be between 1 byte and 8 MB.' });
          return;
        }

        if (!spec.check(buffer)) {
          res.status(400).json({
            error: 'File content does not match the declared image format.',
          });
          return;
        }

        await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
        const base = sanitizeBaseName(rawName);
        const fileName = `${base}-${crypto.randomBytes(4).toString('hex')}${spec.ext}`;
        const resolvedPath = path.resolve(UPLOADS_DIR, fileName);

        if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid upload destination.' });
          return;
        }

        await fs.promises.writeFile(resolvedPath, buffer);
        res.status(201).json({
          url: `/uploads/${fileName}`,
          fileName,
          size: buffer.length,
          mimeType: rawMime,
        });
      } catch (error) {
        const fsErr = error as NodeJS.ErrnoException;
        console.error('Media upload failed:', error);
        if (fsErr.code === 'EACCES' || fsErr.code === 'EROFS') {
          res.status(500).json({
            error: 'Server uploads folder is not writable. Check folder permissions on hosting.',
          });
          return;
        }
        if (fsErr.code === 'ENOSPC') {
          res.status(507).json({
            error: 'Server disk is full. Free storage space and try again.',
          });
          return;
        }
        res.status(500).json({ error: 'Could not save uploaded image on server.' });
      }
    }
  );

  app.delete(
    '/api/admin/media/file/:filename',
    verifyAdminMiddleware,
    async (req: AuthenticatedRequest, res) => {
      try {
        const filename = String(req.params.filename || '').trim();
        if (!SAFE_UPLOAD_FILENAME_RE.test(filename)) {
          res.status(400).json({ error: 'Invalid filename.' });
          return;
        }
        const resolvedPath = path.resolve(UPLOADS_DIR, filename);
        if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Invalid file path.' });
          return;
        }
        try {
          await fs.promises.unlink(resolvedPath);
        } catch (unlinkErr) {
          const code = (unlinkErr as NodeJS.ErrnoException).code;
          if (code !== 'ENOENT') {
            throw unlinkErr;
          }
        }
        res.json({ ok: true });
      } catch (error) {
        console.error('Media file delete failed:', error);
        res.status(500).json({ error: 'Could not remove uploaded file.' });
      }
    }
  );

  app.post(
    '/api/admin/db/sync',
    verifyAdminMiddleware,
    express.json({ limit: '10mb' }),
    async (req: AuthenticatedRequest, res) => {
      try {
        const snapshot =
          req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? (req.body as Record<string, unknown>)
            : null;
        if (!snapshot) {
          res.status(400).json({ error: 'Invalid backup snapshot payload.' });
          return;
        }
        const target = parseTargetSqlProvider(req.query.provider);
        const result = await syncSnapshotToDb(snapshot, target);
        res.json(result);
      } catch (error) {
        res.status(500).json({
          error: error instanceof Error ? error.message : 'Could not mirror data to SQL database.',
        });
      }
    }
  );

  app.use(express.json({ limit: '512kb' }));

  // Safe public runtime descriptor (zero secrets)
  app.get('/api/public/runtime-config', async (_req, res) => {
    const dbProvider = getActiveDbProvider();
    if (isSqlDbProvider(dbProvider)) {
      const status = await getDbStatus(dbProvider).catch(() => ({ connected: false }));
      res.json({
        dbProvider,
        authProvider: 'firebase',
        dbConnected: status.connected,
        postgresConnected: dbProvider === 'postgres' ? status.connected : false,
        mysqlConnected: dbProvider === 'mysql' ? status.connected : false,
      });
      return;
    }
    res.json({
      dbProvider: 'firebase',
      authProvider: 'firebase',
      dbConnected: false,
      postgresConnected: false,
      mysqlConnected: false,
    });
  });

  // Public site-data read endpoint for PostgreSQL/MySQL mode
  app.get('/api/public/site-data', async (_req, res) => {
    const active = getActiveDbProvider();
    if (!isSqlDbProvider(active)) {
      res.json({ provider: 'firebase', message: 'Public data served by Firebase Firestore.' });
      return;
    }
    try {
      const data = await getPublicSiteDataFromDb();
      res.json(data);
    } catch (error) {
      res.status(503).json({
        error:
          error instanceof Error
            ? error.message
            : `Could not load public data from ${active === 'postgres' ? 'PostgreSQL' : 'MySQL'}.`,
      });
    }
  });

  // Rate-limited public lead & subscriber capture endpoints (saves to MySQL + optional signed webhook)
  app.post('/api/public/leads', publicWriteLimiter, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 160) : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!name || !isValidEmail(email)) {
        res.status(400).json({ error: 'Please provide a valid name and email address.' });
        return;
      }

      const id = `lead-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      const record = {
        id,
        name,
        email,
        company: typeof body.company === 'string' ? body.company.trim().slice(0, 160) : '',
        website: typeof body.website === 'string' ? body.website.trim().slice(0, 300) : '',
        budget: typeof body.budget === 'string' ? body.budget.trim().slice(0, 80) : '',
        message: typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '',
        services: Array.isArray(body.services)
          ? body.services.filter((s): s is string => typeof s === 'string').slice(0, 20)
          : [],
        source: typeof body.source === 'string' ? body.source.trim().slice(0, 64) : 'website',
        status: 'new',
        createdAt: new Date().toISOString(),
      };

      if (isSqlDbProvider(getActiveDbProvider())) {
        await upsertDbItem('leads', id, record);
      }

      const webhookUrl = (process.env.CRM_WEBHOOK_URL || '').trim();
      if (webhookUrl) {
        void sendSignedWebhook(
          webhookUrl,
          { event: 'lead.created', data: record },
          process.env.CRM_WEBHOOK_SECRET
        ).catch(() => undefined);
      }

      res.status(201).json({ ok: true, id, provider: getActiveDbProvider() });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not submit inquiry.',
      });
    }
  });

  app.post('/api/public/subscribers', publicWriteLimiter, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      const id = `sub-${crypto.createHash('sha256').update(email).digest('hex').slice(0, 24)}`;
      const record = {
        id,
        email,
        source: typeof body.source === 'string' ? body.source.trim().slice(0, 64) : 'footer',
        createdAt: new Date().toISOString(),
      };

      if (isSqlDbProvider(getActiveDbProvider())) {
        await upsertDbItem('subscribers', id, record);
      }

      res.status(201).json({ ok: true, id, provider: getActiveDbProvider() });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not save subscription.',
      });
    }
  });

  // Production diagnostics (never returns secrets or passwords)
  app.get('/api/admin/diagnostics', verifyAdminMiddleware, async (_req: AuthenticatedRequest, res) => {
    const dbStatus = await getDbStatus();
    let uploadsDirReady = false;
    let fileCount = 0;
    let totalBytes = 0;
    try {
      await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
      await fs.promises.access(UPLOADS_DIR, fs.constants.W_OK);
      uploadsDirReady = true;
      const entries = await fs.promises.readdir(UPLOADS_DIR, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile()) {
          fileCount += 1;
          const st = await fs.promises.stat(path.join(UPLOADS_DIR, entry.name)).catch(() => null);
          if (st) totalBytes += st.size;
        }
      }
    } catch {
      uploadsDirReady = false;
    }

    const smtpHost = (process.env.SMTP_HOST || '').trim();
    const webhookRaw = (process.env.CRM_WEBHOOK_URL || '').trim();
    let webhookHost: string | undefined;
    if (webhookRaw) {
      const check = validateSafeWebhookUrl(webhookRaw);
      if (check.ok) webhookHost = check.url.host;
    }

    const distIndex = path.resolve(__dirname, 'dist', 'index.html');
    res.json({
      ok: true,
      nodeVersion: process.version,
      environment: IS_PROD ? 'production' : 'development',
      appUrlConfigured: Boolean((process.env.APP_URL || '').trim()),
      db: dbStatus,
      media: { uploadsDirReady, fileCount, totalBytes },
      smtp: {
        configured: Boolean(smtpHost && process.env.SMTP_USER && process.env.SMTP_PASS),
        host: smtpHost || undefined,
        port: smtpHost ? Number(process.env.SMTP_PORT || 465) : undefined,
        from: (process.env.SMTP_FROM || '').trim() || undefined,
        notifyEmail: (process.env.NOTIFY_EMAIL || '').trim() || undefined,
      },
      webhook: {
        configured: Boolean(webhookRaw),
        host: webhookHost,
        hasSecret: Boolean((process.env.CRM_WEBHOOK_SECRET || '').trim()),
      },
      ai: await (async () => {
        const aiCfg = await loadAiConfig(_req.adminUser!.idToken).catch(() => null);
        const creds = aiCfg ? resolveProviderCredentials(aiCfg) : null;
        return {
          storage: (() => {
            const p = getActiveDbProvider();
            return isSqlDbProvider(p) ? p : 'firestore';
          })(),
          geminiConfigured: Boolean(creds?.geminiKey || (process.env.GEMINI_API_KEY || '').trim()),
          groqConfigured: Boolean(creds?.groqKey || (process.env.GROQ_API_KEY || '').trim()),
          openrouterConfigured: Boolean(
            creds?.openrouterKey || (process.env.OPENROUTER_API_KEY || '').trim()
          ),
          ollamaConfigured: Boolean(creds?.ollamaUrl || (process.env.OLLAMA_BASE_URL || '').trim()),
        };
      })(),
      build: {
        distPresent: fs.existsSync(distIndex),
      },
      security: {
        headersActive: true,
        rateLimitingActive: true,
        firebaseAuthEnforced: true,
      },
    });
  });

  app.post('/api/admin/webhook/test', verifyAdminMiddleware, async (_req: AuthenticatedRequest, res) => {
    const webhookUrl = (process.env.CRM_WEBHOOK_URL || '').trim();
    if (!webhookUrl) {
      res.status(400).json({
        ok: false,
        message: 'CRM_WEBHOOK_URL is not configured in server .env yet.',
      });
      return;
    }
    const result = await sendSignedWebhook(
      webhookUrl,
      { event: 'admin_test_ping', timestamp: new Date().toISOString() },
      process.env.CRM_WEBHOOK_SECRET
    );
    res.status(result.ok ? 200 : 502).json(result);
  });

  app.get('/api/admin/db/status', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    try {
      const target = parseTargetSqlProvider(req.query.provider);
      const status = await getDbStatus(target);
      res.json(status);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not check database status.',
      });
    }
  });

  app.get('/api/admin/db/tables', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    try {
      const target = parseTargetSqlProvider(req.query.provider);
      const counts = await getDbTableCounts(target);
      res.json({ counts });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not fetch table counts.',
      });
    }
  });

  app.post('/api/admin/db/init-schema', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    try {
      const target = parseTargetSqlProvider(req.query.provider);
      const result = await initDbSchema(target);
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not initialize SQL schema.',
      });
    }
  });

  // Full admin SQL bootstrap (returns all 19 tables, strictly excluding settings.aiConfig secrets)
  app.get('/api/admin/bootstrap', verifyAdminMiddleware, async (_req: AuthenticatedRequest, res) => {
    const provider = getActiveDbProvider();
    if (!isSqlDbProvider(provider)) {
      res.json({
        provider: 'firebase',
        dbConnected: false,
        postgresConnected: false,
        mysqlConnected: false,
        data: null,
      });
      return;
    }
    try {
      const status = await getDbStatus(provider);
      if (!status.connected) {
        res.status(503).json({
          provider,
          dbConnected: false,
          postgresConnected: false,
          mysqlConnected: false,
          error:
            status.error ||
            `cPanel ${provider === 'postgres' ? 'PostgreSQL' : 'MySQL'} is not reachable.`,
        });
        return;
      }
      const data = await getAllAdminSiteDataFromDb();
      res.json({
        provider,
        dbConnected: true,
        postgresConnected: provider === 'postgres',
        mysqlConnected: provider === 'mysql',
        data,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not load SQL admin data.',
      });
    }
  });

  // Full parameterized admin SQL CRUD API (allowlisted tables only; protects settings/aiConfig secrets)
  app.get('/api/admin/data/:collection', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    const table = resolveAllowedTable(String(req.params.collection || ''));
    if (!table) {
      res.status(400).json({ error: 'Unknown collection name.' });
      return;
    }
    try {
      const items = await listDbCollection(table, 250);
      const safeItems =
        table === 'settings'
          ? items.filter((row) => String(row.id || '') !== 'aiConfig')
          : items;
      res.json({ table, items: safeItems });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not read table rows.',
      });
    }
  });

  app.put('/api/admin/data/:collection/:id', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    const table = resolveAllowedTable(String(req.params.collection || ''));
    const id = String(req.params.id || '').trim();
    if (!table || !isValidRecordId(id)) {
      res.status(400).json({ error: 'Invalid collection or record ID.' });
      return;
    }
    if (table === 'settings' && id === 'aiConfig') {
      res.status(403).json({ error: 'Use /api/admin-agent/config to manage AI keys and settings.' });
      return;
    }
    const payload =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : null;
    if (!payload) {
      res.status(400).json({ error: 'Invalid JSON payload.' });
      return;
    }
    try {
      await upsertDbItem(table, id, payload);
      res.json({ ok: true, table, id });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not save record.',
      });
    }
  });

  app.delete('/api/admin/data/:collection/:id', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    const table = resolveAllowedTable(String(req.params.collection || ''));
    const id = String(req.params.id || '').trim();
    if (!table || !isValidRecordId(id)) {
      res.status(400).json({ error: 'Invalid collection or record ID.' });
      return;
    }
    if (table === 'settings' && id === 'aiConfig') {
      res.status(403).json({ error: 'Use /api/admin-agent/config to manage AI keys and settings.' });
      return;
    }
    try {
      const deleted = await deleteDbItem(table, id);
      res.json({ ok: true, deleted, table, id });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not delete record.',
      });
    }
  });

  app.get('/api/admin-agent/models', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    const config = await loadAiConfig(req.adminUser!.idToken);
    const models = getAvailableModels(config);
    const dbProvider = getActiveDbProvider();
    res.json({
      models,
      defaultModelId: config.defaultModelId || 'gemini-helium',
      defaultMode: config.defaultMode || 'autonomous',
      autoSnapshotBeforeAi: config.autoSnapshotBeforeAi,
      aiRole: req.adminUser!.aiRole,
      aiPermissions: req.adminUser!.aiPermissions,
      dbProvider,
      aiConfigStorage: isSqlDbProvider(dbProvider) ? dbProvider : 'firestore',
    });
  });

  app.get('/api/admin-agent/config', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    const config = await loadAiConfig(req.adminUser!.idToken);
    const dbProvider = getActiveDbProvider();
    res.json({
      config: toPublicAiConfigResponse(config),
      aiRole: req.adminUser!.aiRole,
      aiPermissions: req.adminUser!.aiPermissions,
      dbProvider,
      aiConfigStorage: isSqlDbProvider(dbProvider) ? dbProvider : 'firestore',
    });
  });

  app.put('/api/admin-agent/config', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.adminUser?.aiPermissions.canManageKeys) {
        res.status(403).json({
          error: 'Your AI role does not allow changing API keys or global AI settings.',
        });
        return;
      }

      const existing = await loadAiConfig(req.adminUser.idToken);
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;

      const nextGeminiKey =
        body.clearGeminiKey === true
          ? ''
          : typeof body.geminiApiKey === 'string' && body.geminiApiKey.trim()
            ? body.geminiApiKey.trim().slice(0, 512)
            : existing.geminiApiKey;

      const nextGroqKey =
        body.clearGroqKey === true
          ? ''
          : typeof body.groqApiKey === 'string' && body.groqApiKey.trim()
            ? body.groqApiKey.trim().slice(0, 512)
            : existing.groqApiKey;

      const nextOpenRouterKey =
        body.clearOpenrouterKey === true
          ? ''
          : typeof body.openrouterApiKey === 'string' && body.openrouterApiKey.trim()
            ? body.openrouterApiKey.trim().slice(0, 512)
            : existing.openrouterApiKey;

      const rawScopes = Array.isArray(body.allowedScopes)
        ? body.allowedScopes.filter((s): s is string => typeof s === 'string' && ALL_AI_SCOPES.includes(s))
        : existing.allowedScopes;

      const nextConfig: StoredAiConfig = {
        defaultModelId:
          typeof body.defaultModelId === 'string' && body.defaultModelId.trim()
            ? body.defaultModelId.trim().slice(0, 120)
            : existing.defaultModelId,
        defaultMode:
          body.defaultMode === 'review'
            ? 'review'
            : body.defaultMode === 'autonomous'
              ? 'autonomous'
              : existing.defaultMode,
        autoSnapshotBeforeAi:
          typeof body.autoSnapshotBeforeAi === 'boolean'
            ? body.autoSnapshotBeforeAi
            : existing.autoSnapshotBeforeAi,
        maxActionsPerRun:
          typeof body.maxActionsPerRun === 'number' && Number.isFinite(body.maxActionsPerRun)
            ? Math.min(12, Math.max(1, Math.round(body.maxActionsPerRun)))
            : existing.maxActionsPerRun,
        customInstructions:
          typeof body.customInstructions === 'string'
            ? body.customInstructions.slice(0, 2000)
            : existing.customInstructions,
        allowedScopes: rawScopes.length > 0 ? rawScopes : [...ALL_AI_SCOPES],
        geminiApiKey: nextGeminiKey,
        groqApiKey: nextGroqKey,
        openrouterApiKey: nextOpenRouterKey,
        ollamaBaseUrl:
          typeof body.ollamaBaseUrl === 'string'
            ? body.ollamaBaseUrl.trim().slice(0, 512)
            : existing.ollamaBaseUrl,
        ollamaModel:
          typeof body.ollamaModel === 'string' && body.ollamaModel.trim()
            ? body.ollamaModel.trim().slice(0, 128)
            : existing.ollamaModel,
        updatedBy: req.adminUser.email,
        updatedAt: new Date().toISOString(),
      };

      const storedIn = await saveAiConfig(req.adminUser.idToken, nextConfig);

      res.json({
        config: toPublicAiConfigResponse(nextConfig),
        models: getAvailableModels(nextConfig),
        aiConfigStorage: storedIn,
      });
    } catch (error) {
      const errObj = error as { statusCode?: number; message?: string };
      res.status(errObj.statusCode || 500).json({
        error: errObj.message || 'Could not save AI configuration.',
      });
    }
  });

  app.post('/api/admin-agent/test', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const provider = typeof body.provider === 'string' ? body.provider : 'gemini';
      const config = await loadAiConfig(req.adminUser!.idToken);
      const creds = resolveProviderCredentials(config);

      if (provider === 'gemini') {
        const key =
          typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : creds.geminiKey;
        if (!key) {
          res.status(400).json({ ok: false, error: 'No Gemini API key configured.' });
          return;
        }
        const ai = new GoogleGenAI({
          apiKey: key,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const ping = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: 'Reply with OK',
          store: false,
        });
        res.json({
          ok: true,
          message: `Gemini connected (${ping.output_text?.trim().slice(0, 30) || 'OK'}).`,
        });
        return;
      }

      if (provider === 'groq') {
        const key =
          typeof body.apiKey === 'string' && body.apiKey.trim() ? body.apiKey.trim() : creds.groqKey;
        if (!key) {
          res.status(400).json({ ok: false, error: 'No Groq API key configured.' });
          return;
        }
        const r = await fetch('https://api.groq.com/openai/v1/models', {
          headers: { Authorization: `Bearer ${key}` },
        });
        if (!r.ok) {
          res.status(r.status).json({ ok: false, error: `Groq rejected key (${r.status}).` });
          return;
        }
        res.json({ ok: true, message: 'Groq API key verified.' });
        return;
      }

      if (provider === 'openrouter') {
        const key =
          typeof body.apiKey === 'string' && body.apiKey.trim()
            ? body.apiKey.trim()
            : creds.openrouterKey;
        if (!key) {
          res.status(400).json({ ok: false, error: 'No OpenRouter API key configured.' });
          return;
        }
        const r = await fetch('https://openrouter.ai/api/v1/auth/key', {
          headers: { Authorization: `Bearer ${key}` },
        });
        if (!r.ok) {
          res.status(r.status).json({ ok: false, error: `OpenRouter rejected key (${r.status}).` });
          return;
        }
        res.json({ ok: true, message: 'OpenRouter API key verified.' });
        return;
      }

      if (provider === 'ollama') {
        const base = (
          typeof body.ollamaBaseUrl === 'string' && body.ollamaBaseUrl.trim()
            ? body.ollamaBaseUrl.trim()
            : creds.ollamaUrl
        ).replace(/\/+$/, '');
        if (!base) {
          res.status(400).json({ ok: false, error: 'No Ollama base URL configured.' });
          return;
        }
        const r = await fetch(`${base}/api/tags`);
        if (!r.ok) {
          res.status(r.status).json({ ok: false, error: `Ollama unreachable (${r.status}).` });
          return;
        }
        res.json({ ok: true, message: 'Ollama server reachable.' });
        return;
      }

      res.status(400).json({ ok: false, error: 'Unknown provider.' });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Connection test failed.',
      });
    }
  });

  app.post('/api/admin-agent/plan', verifyAdminMiddleware, async (req: AuthenticatedRequest, res) => {
    try {
      if (!req.adminUser?.aiPermissions.canRunAi) {
        res.status(403).json({
          error: 'AI Copilot access is disabled for your role. Contact an AI Owner in Team & Roles.',
        });
        return;
      }

      const config = await loadAiConfig(req.adminUser.idToken);
      const creds = resolveProviderCredentials(config);

      const body = req.body as Record<string, unknown> | undefined;
      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt || prompt.length > 8000) {
        res.status(400).json({ error: 'Prompt must be between 1 and 8000 characters.' });
        return;
      }

      const requestedModelId =
        typeof body?.modelId === 'string' && body.modelId.trim()
          ? body.modelId.trim()
          : config.defaultModelId || 'gemini-helium';

      const availableModels = getAvailableModels(config);
      const selectedModel = availableModels.find((m) => m.id === requestedModelId);
      if (!selectedModel) {
        res.status(400).json({ error: 'Unsupported model selected.' });
        return;
      }
      if (!selectedModel.available) {
        res.status(400).json({
          error: `${selectedModel.label} is not configured yet. Add the API key in Admin Settings > AI & API Keys.`,
        });
        return;
      }

      const effectiveScopes = config.allowedScopes.filter((s) =>
        req.adminUser!.aiPermissions.allowedScopes.includes(s)
      );

      const rawHistory = Array.isArray(body?.history) ? body.history : [];
      const history = rawHistory
        .slice(-8)
        .filter(
          (item): item is { role: string; text: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as { role?: unknown }).role === 'string' &&
            typeof (item as { text?: unknown }).text === 'string'
        )
        .map((item) => ({
          role: item.role === 'user' ? 'user' : 'assistant',
          text: item.text.slice(0, 1200),
        }));

      const contextObj =
        body?.siteContext && typeof body.siteContext === 'object' && !Array.isArray(body.siteContext)
          ? body.siteContext
          : {};
      const dbProvider = getActiveDbProvider();
      let liveTableCounts: Record<string, number> | undefined;
      if (isSqlDbProvider(dbProvider)) {
        liveTableCounts = await getDbTableCounts(dbProvider).catch(() => undefined);
      }
      const siteContextJson = JSON.stringify(contextObj).slice(0, 28000);
      const systemInstruction = buildAdminAgentSystemPrompt(
        siteContextJson,
        config.customInstructions,
        effectiveScopes,
        { provider: dbProvider, tableCounts: liveTableCounts }
      );

      const plan =
        selectedModel.provider === 'gemini'
          ? await runGeminiPlan(
              selectedModel.model,
              prompt,
              history,
              systemInstruction,
              creds.geminiKey
            )
          : await runOpenAiCompatiblePlan(
              selectedModel,
              prompt,
              history,
              systemInstruction,
              creds
            );

      const scopedActions = plan.actions
        .filter((a) => effectiveScopes.includes(getScopeForActionType(a.type)))
        .slice(0, config.maxActionsPerRun || 12);

      res.json({
        modelId: selectedModel.id,
        modelLabel: selectedModel.label,
        reply: plan.reply,
        actions: scopedActions,
        dbProvider,
      });
    } catch (error) {
      const errObj = error as { statusCode?: number; status?: number; message?: string };
      const status =
        typeof errObj.statusCode === 'number'
          ? errObj.statusCode
          : typeof errObj.status === 'number'
            ? errObj.status
            : 500;
      const message =
        errObj.message || 'Could not reach the selected AI model. Check your configuration.';
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  // Return JSON 404 for unknown /api/* routes instead of SPA index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global JSON error handler (prevents leaking stack traces in production)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err as { type?: string; status?: number; message?: string };
    if (e.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    if (e.type === 'entity.too.large') {
      res.status(413).json({ error: 'Request payload is too large.' });
      return;
    }
    console.error('Unhandled server error:', err);
    res.status(e.status && e.status >= 400 && e.status < 600 ? e.status : 500).json({
      error: IS_PROD ? 'Internal server error.' : e.message || 'Internal server error.',
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `IGDMA server running on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'dev'}, db=${getActiveDbProvider()})`
    );
  });
}

void startServer();
