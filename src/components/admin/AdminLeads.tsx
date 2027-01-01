import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Kanban,
  Link2,
  List,
  Mail,
  MessageCircle,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CrmLead, LeadStatus, useCms } from '../../lib/cmsStore';
import { FIREBASE_CLIENT_CONFIG, FIREBASE_DATABASE_ID, FIREBASE_PROJECT_ID } from '../../lib/firebase';
import {
  buildCanonicalCrmServices,
  buildCrmPortalUrl,
  buildCrmSyncPrompt,
  CRM_REPO_URL,
  DEFAULT_CRM_PORTAL_URL,
  DETECTED_CRM_DATABASE_ID,
  DETECTED_CRM_FIREBASE_PROJECT_ID,
  getCrmServiceMeta,
} from '../../lib/crmBridge';

const LEAD_STATUSES: LeadStatus[] = ['New', 'Contacted', 'Proposal', 'Won', 'Closed'];

const STAGE_COLOR: Record<LeadStatus, string> = {
  New: '#1A73E8',
  Contacted: '#B06000',
  Proposal: '#8430CE',
  Won: '#1E8E3E',
  Closed: '#5F6368',
};

interface AdminLeadsProps {
  initialLeadId?: string | null;
  onClearInitialLead?: () => void;
  onNotify: (message: string) => void;
}

export function AdminLeads({ initialLeadId, onClearInitialLead, onNotify }: AdminLeadsProps) {
  const {
    leads,
    addLead,
    updateLead,
    deleteLead,
    exportLeadsCsv,
    subscribers,
    deleteSubscriber,
    exportSubscribersCsv,
    activeServices,
    integrations,
    updateIntegrations,
  } = useCms();

  const [crmSection, setCrmSection] = useState<'leads' | 'subscribers' | 'connection'>('leads');
  const [crmUrlDraft, setCrmUrlDraft] = useState(
    integrations.crmAppUrl || DEFAULT_CRM_PORTAL_URL
  );
  const [savingCrmUrl, setSavingCrmUrl] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'config' | 'prompt' | 'db' | 'services' | null>(null);
  const [subSearch, setSubSearch] = useState('');
  const [confirmDeleteSubId, setConfirmDeleteSubId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [statusFilter, setStatusFilter] = useState<'All' | LeadStatus>('All');
  const [search, setSearch] = useState('');
  const [activeLead, setActiveLead] = useState<CrmLead | null>(null);

  useEffect(() => {
    setCrmUrlDraft(integrations.crmAppUrl || DEFAULT_CRM_PORTAL_URL);
  }, [integrations.crmAppUrl]);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [websiteDraft, setWebsiteDraft] = useState('');
  const [budgetDraft, setBudgetDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newBudget, setNewBudget] = useState('$10k–$25k / month');
  const [newMessage, setNewMessage] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const openLead = (lead: CrmLead) => {
    setActiveLead(lead);
    setPhoneDraft(lead.phone);
    setWebsiteDraft(lead.website);
    setBudgetDraft(lead.budget);
    setNotesDraft(lead.internalNotes);
    setConfirmDelete(false);
  };

  useEffect(() => {
    if (initialLeadId) {
      const target = leads.find((l) => l.id === initialLeadId);
      if (target) openLead(target);
      onClearInitialLead?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLeadId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (statusFilter !== 'All' && lead.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${lead.name} ${lead.email} ${lead.website} ${lead.services.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, statusFilter, search]);

  const handleAddManual = async (event: FormEvent) => {
    event.preventDefault();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!newName.trim() || !emailRegex.test(newEmail.trim())) {
      setAddError('Please enter a name and valid email address.');
      return;
    }
    try {
      const created = await addLead({
        name: newName,
        email: newEmail,
        phone: newPhone,
        website: newWebsite || 'N/A',
        services: ['Technical & Enterprise SEO'],
        budget: newBudget,
        message: newMessage || 'Added manually from CRM console.',
        source: 'Manual Entry',
        status: 'New',
      });
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewWebsite('');
      setNewMessage('');
      setAddError(null);
      setShowAddModal(false);
      openLead(created);
      onNotify(`Added lead "${created.name}".`);
    } catch {
      setAddError('Could not save lead to Firestore. Please try again.');
    }
  };

  const handleSaveDetails = async () => {
    if (!activeLead) return;
    try {
      const patch = {
        phone: phoneDraft.trim(),
        website: websiteDraft.trim(),
        budget: budgetDraft,
        internalNotes: notesDraft,
      };
      await updateLead(activeLead.id, patch);
      setActiveLead((prev) => (prev ? { ...prev, ...patch } : prev));
      onNotify('Saved lead details and notes.');
    } catch {
      onNotify('Failed to save lead updates.');
    }
  };

  const whatsappLink = (phone: string) => {
    const digits = phone.replace(/[^\d]/g, '');
    return digits ? `https://wa.me/${digits}` : null;
  };

  const filteredSubscribers = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter((sub) =>
      `${sub.email} ${sub.source} ${sub.pagePath}`.toLowerCase().includes(q)
    );
  }, [subscribers, subSearch]);

  const safeCrmHref = (() => {
    const raw = (integrations.crmAppUrl || '').trim();
    if (!raw) return null;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  })();

  const firebaseConfigJson = JSON.stringify(FIREBASE_CLIENT_CONFIG, null, 2);

  const canonicalServicesJson = useMemo(
    () => JSON.stringify(buildCanonicalCrmServices(activeServices), null, 2),
    [activeServices]
  );

  const crmIntegrationPrompt = useMemo(
    () =>
      buildCrmSyncPrompt({
        firebaseConfigJson,
        databaseId: FIREBASE_DATABASE_ID,
        services: activeServices,
        crmUrl: integrations.crmAppUrl || DEFAULT_CRM_PORTAL_URL,
      }),
    [firebaseConfigJson, activeServices, integrations.crmAppUrl]
  );

  const copyText = (
    kind: 'config' | 'prompt' | 'db' | 'services',
    value: string,
    label: string
  ) => {
    navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopiedKey(kind);
    onNotify(`Copied ${label}.`);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSaveCrmUrl = async () => {
    const trimmed = crmUrlDraft.trim();
    if (trimmed) {
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          onNotify('CRM URL must start with https:// or http://');
          return;
        }
      } catch {
        onNotify('Enter a valid CRM URL (for example https://crm.igdma.com).');
        return;
      }
    }
    setSavingCrmUrl(true);
    try {
      await updateIntegrations({ crmAppUrl: trimmed });
      onNotify('Saved CRM app connection URL.');
    } catch {
      onNotify('Could not save CRM URL. Check your permissions.');
    } finally {
      setSavingCrmUrl(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#202124]">
            CRM Leads &amp; Subscribers
          </h1>
          <p className="text-[13px] text-[#5F6368] mt-0.5">
            {leads.length} inquiries ({leads.filter((l) => l.status === 'New').length} new) ·{' '}
            {subscribers.length} newsletter subscribers · Real-time Firestore sync active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg text-[12.5px]">
            <button
              type="button"
              onClick={() => setCrmSection('leads')}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                crmSection === 'leads' ? 'bg-white text-[#202124] shadow-sm' : 'text-[#5F6368]'
              }`}
            >
              Leads ({leads.length})
            </button>
            <button
              type="button"
              onClick={() => setCrmSection('subscribers')}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                crmSection === 'subscribers'
                  ? 'bg-white text-[#202124] shadow-sm'
                  : 'text-[#5F6368]'
              }`}
            >
              Subscribers ({subscribers.length})
            </button>
            <button
              type="button"
              onClick={() => setCrmSection('connection')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md font-medium cursor-pointer ${
                crmSection === 'connection'
                  ? 'bg-white text-[#202124] shadow-sm'
                  : 'text-[#5F6368]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              CRM Connection
            </button>
          </div>

          {crmSection === 'leads' ? (
            <>
              <div className="flex items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12.5px] font-medium cursor-pointer ${
                    viewMode === 'table' ? 'bg-white text-[#202124] shadow-sm' : 'text-[#5F6368]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('board')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[12.5px] font-medium cursor-pointer ${
                    viewMode === 'board' ? 'bg-white text-[#202124] shadow-sm' : 'text-[#5F6368]'
                  }`}
                >
                  <Kanban className="w-3.5 h-3.5" />
                  Pipeline
                </button>
              </div>

              <button
                type="button"
                disabled={leads.length === 0}
                onClick={() => {
                  exportLeadsCsv();
                  onNotify('Exported CRM leads to CSV.');
                }}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>

              {safeCrmHref && (
                <a
                  href={safeCrmHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#1A73E8] hover:bg-[#F8F9FA] whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open CRM
                </a>
              )}

              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Add lead
              </button>
            </>
          ) : crmSection === 'subscribers' ? (
            <button
              type="button"
              disabled={subscribers.length === 0}
              onClick={() => {
                exportSubscribersCsv();
                onNotify('Exported subscribers to CSV.');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-[#DADCE0] bg-white text-[13px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          ) : (
            safeCrmHref && (
              <a
                href={safeCrmHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open CRM App
              </a>
            )
          )}
        </div>
      </div>

      {crmSection === 'connection' ? (
        <div className="space-y-5 max-w-5xl">
          {/* Live CRM URL & Firebase Target */}
          <div className="bg-white border border-[#DADCE0] rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <Database className="w-5 h-5 text-[#1A73E8] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-[15.5px] font-semibold text-[#202124]">
                    Shared Firebase CRM Connection
                  </h2>
                  <p className="text-[13px] text-[#5F6368] mt-0.5 leading-relaxed">
                    Leads and subscribers on this website sync in real time with your CRM subdomain
                    through the same Firestore database.
                  </p>
                </div>
              </div>
              <a
                href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#DADCE0] bg-white text-[12.5px] font-medium text-[#1A73E8] hover:bg-[#F8F9FA] whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Authorized domains
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px]">
              <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-2.5">
                <div className="text-[11.5px] text-[#5F6368]">Firebase Project ID</div>
                <div className="font-mono text-[#202124] mt-0.5">{FIREBASE_PROJECT_ID}</div>
              </div>
              <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11.5px] text-[#5F6368]">Named Firestore Database ID</div>
                  <div className="font-mono text-[#202124] text-[12px] truncate mt-0.5">
                    {FIREBASE_DATABASE_ID}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('db', FIREBASE_DATABASE_ID, 'database ID')}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[#DADCE0] bg-white text-[11.5px] font-medium text-[#3C4043] hover:bg-[#F1F3F4] cursor-pointer shrink-0"
                >
                  {copiedKey === 'db' ? (
                    <Check className="w-3 h-3 text-[#1E8E3E]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  Copy
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E8EAED]">
              <label
                htmlFor="crm-app-url"
                className="block text-[12.5px] font-medium text-[#3C4043] mb-1.5"
              >
                CRM App URL (subdomain or AI Studio link)
              </label>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  id="crm-app-url"
                  type="url"
                  value={crmUrlDraft}
                  onChange={(e) => setCrmUrlDraft(e.target.value)}
                  placeholder="https://crm.igdma.com"
                  className="flex-1 min-w-[240px] h-10 px-3 rounded-lg border border-[#DADCE0] bg-white text-[13.5px] text-[#202124] focus:outline-none focus:border-[#1A73E8]"
                />
                <button
                  type="button"
                  disabled={savingCrmUrl}
                  onClick={() => void handleSaveCrmUrl()}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingCrmUrl ? 'Saving…' : 'Save URL'}
                </button>
              </div>
            </div>
          </div>

          {/* Firebase Project Mismatch Notice */}
          <div className="rounded-xl border border-[#F9AB00]/45 bg-[#FEF7E0] p-4 flex flex-col gap-1.5 text-[13px] text-[#7A4F01]">
            <div className="font-semibold text-[#5C3A00]">
              Action needed in IGDMA-CRM-APP: unify Firebase projects for single login &amp; live sync
            </div>
            <p className="leading-relaxed">
              Your main website uses <code className="font-mono font-semibold">{FIREBASE_PROJECT_ID}</code>{' '}
              (DB <code className="font-mono">{FIREBASE_DATABASE_ID}</code>), while{' '}
              <a
                href={CRM_REPO_URL}
                target="_blank"
                rel="noreferrer"
                className="underline font-medium"
              >
                IGDMA-CRM-APP
              </a>{' '}
              currently uses <code className="font-mono font-semibold">{DETECTED_CRM_FIREBASE_PROJECT_ID}</code>{' '}
              (DB <code className="font-mono">{DETECTED_CRM_DATABASE_ID}</code>). Paste the sync prompt below
              into your CRM project so both sites share the exact same users, Client Portal login, and{' '}
              {activeServices.length} matched services.
            </p>
          </div>

          {/* Copyable Config + AI Studio Prompt */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-[#DADCE0] rounded-xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14.5px] font-semibold text-[#202124]">
                    Firebase Client Config
                  </h3>
                  <p className="text-[12px] text-[#5F6368]">
                    Use this exact JSON inside your CRM app&apos;s firebase-applet-config.json.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('config', firebaseConfigJson, 'Firebase config JSON')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#DADCE0] bg-white text-[12px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer shrink-0"
                >
                  {copiedKey === 'config' ? (
                    <Check className="w-3.5 h-3.5 text-[#1E8E3E]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'config' ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 text-[11.5px] font-mono text-[#202124] overflow-x-auto leading-relaxed">
                {firebaseConfigJson}
              </pre>
            </div>

            <div className="bg-white border border-[#DADCE0] rounded-xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14.5px] font-semibold text-[#202124]">
                    One-Paste IGDMA-CRM-APP Sync Prompt
                  </h3>
                  <p className="text-[12px] text-[#5F6368]">
                    Unifies Firebase auth, Client Portal handoff, and all {activeServices.length} services.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('prompt', crmIntegrationPrompt, 'CRM sync prompt')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#1A73E8] text-white text-[12px] font-medium hover:bg-[#1765CC] cursor-pointer shrink-0"
                >
                  {copiedKey === 'prompt' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'prompt' ? 'Copied' : 'Copy Prompt'}
                </button>
              </div>
              <pre className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 text-[11.5px] font-mono text-[#202124] overflow-auto max-h-[210px] whitespace-pre-wrap leading-relaxed">
                {crmIntegrationPrompt}
              </pre>
            </div>
          </div>

          {/* Matched Services Parity Table */}
          <div className="bg-white border border-[#DADCE0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E8EAED] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[14.5px] font-semibold text-[#202124]">
                  Website ↔ CRM Services Parity ({activeServices.length} Services)
                </h3>
                <p className="text-[12px] text-[#5F6368]">
                  Every igdma.com service maps 1-to-1 to a canonical crm_services record on crm.igdma.com.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyText('services', canonicalServicesJson, 'canonical CRM services JSON')}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#DADCE0] bg-white text-[12px] font-medium text-[#3C4043] hover:bg-[#F8F9FA] cursor-pointer shrink-0"
              >
                {copiedKey === 'services' ? (
                  <Check className="w-3.5 h-3.5 text-[#1E8E3E]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === 'services' ? 'Copied' : 'Copy Services JSON'}
              </button>
            </div>
            <div className="overflow-x-auto max-h-[360px]">
              <table className="w-full text-left text-[12.5px] border-collapse">
                <thead className="sticky top-0 bg-[#F8F9FA] border-b border-[#E8EAED] text-[#5F6368] font-medium">
                  <tr>
                    <th className="py-2.5 px-5">Service</th>
                    <th className="py-2.5 px-3">CRM ID</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Rate</th>
                    <th className="py-2.5 px-4 text-right">Portal Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAED]">
                  {activeServices.map((svc) => {
                    const meta = getCrmServiceMeta(svc.id);
                    return (
                      <tr key={svc.id} className="hover:bg-[#F8F9FA]">
                        <td className="py-2.5 px-5 font-medium text-[#202124]">{svc.title}</td>
                        <td className="py-2.5 px-3 font-mono text-[11.5px] text-[#3C4043]">
                          {meta.crmId}
                        </td>
                        <td className="py-2.5 px-3 text-[#5F6368]">{meta.crmCategory}</td>
                        <td className="py-2.5 px-3 font-mono text-[#202124] whitespace-nowrap">
                          ${meta.defaultRateUsd}/{meta.billingCycle === 'one-time' ? 'once' : 'mo'}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <a
                            href={buildCrmPortalUrl(integrations.crmAppUrl, {
                              auth: 'signin',
                              tab: 'services',
                              websiteServiceSlug: svc.id,
                            })}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#1A73E8] font-medium hover:underline whitespace-nowrap"
                          >
                            Open
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Shared Firestore Schema Table */}
          <div className="bg-white border border-[#DADCE0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E8EAED] flex items-center justify-between">
              <h3 className="text-[14.5px] font-semibold text-[#202124]">
                Shared Firestore Collections &amp; Permissions
              </h3>
              <span className="text-[12px] text-[#5F6368]">Enforced by firestore.rules</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-[#E8EAED] bg-[#F8F9FA] text-[#5F6368] font-medium">
                    <th className="py-2.5 px-5">Collection</th>
                    <th className="py-2.5 px-4">Purpose</th>
                    <th className="py-2.5 px-4">Website (igdma.com)</th>
                    <th className="py-2.5 px-5">CRM Subdomain</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAED]">
                  <tr>
                    <td className="py-3 px-5 font-mono text-[12px] text-[#202124]">/leads</td>
                    <td className="py-3 px-4 text-[#5F6368]">Audit forms &amp; popup inquiries</td>
                    <td className="py-3 px-4 text-[#3C4043]">Public create · Live admin sync</td>
                    <td className="py-3 px-5 text-[#3C4043]">Admin read, stage &amp; notes</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-mono text-[12px] text-[#202124]">/subscribers</td>
                    <td className="py-3 px-4 text-[#5F6368]">Newsletter signups</td>
                    <td className="py-3 px-4 text-[#3C4043]">Public create · Live admin sync</td>
                    <td className="py-3 px-5 text-[#3C4043]">Admin read &amp; CSV export</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-mono text-[12px] text-[#202124]">/crm_services</td>
                    <td className="py-3 px-4 text-[#5F6368]">Matched service catalog (18 items)</td>
                    <td className="py-3 px-4 text-[#3C4043]">Maps IDs &amp; portal links</td>
                    <td className="py-3 px-5 text-[#3C4043]">Order &amp; kickoff catalog</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-mono text-[12px] text-[#202124]">/admins</td>
                    <td className="py-3 px-4 text-[#5F6368]">Shared RBAC admin accounts</td>
                    <td className="py-3 px-4 text-[#3C4043]">Manage team &amp; AI roles</td>
                    <td className="py-3 px-5 text-[#3C4043]">Verify same admin logins</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-mono text-[12px] text-[#202124]">/clients</td>
                    <td className="py-3 px-4 text-[#5F6368]">Active &amp; onboarding accounts</td>
                    <td className="py-3 px-4 text-[#5F6368]">Reserved (admin-only)</td>
                    <td className="py-3 px-5 text-[#3C4043]">Full admin CRUD</td>
                  </tr>
                  <tr>
                    <td className="py-3 px-5 font-mono text-[12px] text-[#202124]">/deals</td>
                    <td className="py-3 px-4 text-[#5F6368]">Proposals &amp; deal pipeline</td>
                    <td className="py-3 px-4 text-[#5F6368]">Reserved (admin-only)</td>
                    <td className="py-3 px-5 text-[#3C4043]">Full admin CRUD</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : crmSection === 'subscribers' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <div className="relative">
              <Search className="w-4 h-4 text-[#5F6368] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                placeholder="Search subscribers…"
                className="h-9 pl-9 pr-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] w-64"
              />
            </div>
          </div>

          <div className="bg-white border border-[#DADCE0] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px] border-collapse">
                <thead>
                  <tr className="border-b border-[#E8EAED] bg-[#F8F9FA] text-[#5F6368] font-medium">
                    <th className="py-2.5 px-5">Email address</th>
                    <th className="py-2.5 px-3">Capture source</th>
                    <th className="py-2.5 px-3">Page path</th>
                    <th className="py-2.5 px-3">Subscribed</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAED]">
                  {filteredSubscribers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-[#5F6368]">
                        {subscribers.length === 0
                          ? 'No newsletter subscribers captured yet. Footer and Popup signups automatically save to Firestore here.'
                          : 'No subscribers match your search.'}
                      </td>
                    </tr>
                  ) : (
                    filteredSubscribers.map((sub) => (
                      <tr key={sub.id} className="hover:bg-[#F8F9FA]">
                        <td className="py-3 px-5 font-medium text-[#202124]">{sub.email}</td>
                        <td className="py-3 px-3 text-[#5F6368]">{sub.source}</td>
                        <td className="py-3 px-3 font-mono text-[12px] text-[#5F6368]">
                          {sub.pagePath || '/'}
                        </td>
                        <td className="py-3 px-3 text-[#5F6368] whitespace-nowrap tabular-nums">
                          {new Date(sub.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {confirmDeleteSubId === sub.id ? (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteSubscriber(sub.id)
                                    .then(() => {
                                      setConfirmDeleteSubId(null);
                                      onNotify(`Removed subscriber "${sub.email}".`);
                                    })
                                    .catch(() => onNotify('Could not delete subscriber.'));
                                }}
                                className="text-[12px] font-semibold text-[#D93025] cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteSubId(null)}
                                className="text-[12px] text-[#5F6368] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSubId(sub.id)}
                              className="p-1.5 rounded text-[#5F6368] hover:text-[#D93025] hover:bg-[#FCE8E6] cursor-pointer"
                              title="Remove subscriber"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#F1F3F4] rounded-lg text-[12.5px] overflow-x-auto no-scrollbar max-w-full">
              {(['All', ...LEAD_STATUSES] as const).map((status) => {
                const count =
                  status === 'All'
                    ? leads.length
                    : leads.filter((item) => item.status === status).length;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      statusFilter === status
                        ? 'bg-white text-[#202124] shadow-sm'
                        : 'text-[#5F6368] hover:text-[#202124]'
                    }`}
                  >
                    {status} ({count})
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#5F6368] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search leads…"
                className="h-9 pl-9 pr-3 rounded-lg border border-[#DADCE0] bg-white text-[13px] w-52"
              />
            </div>
          </div>

      {viewMode === 'table' ? (
        <div className="bg-white border border-[#DADCE0] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="border-b border-[#E8EAED] bg-[#F8F9FA] text-[#5F6368] font-medium">
                  <th className="py-2.5 px-5">Contact</th>
                  <th className="py-2.5 px-3">Website</th>
                  <th className="py-2.5 px-3">Budget</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3">Source</th>
                  <th className="py-2.5 px-4 text-right">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED]">
                {filtered.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => openLead(lead)}
                    className="hover:bg-[#F8F9FA] cursor-pointer"
                  >
                    <td className="py-3 px-5">
                      <div className="font-medium text-[#202124]">{lead.name}</div>
                      <div className="text-[12px] text-[#5F6368]">{lead.email}</div>
                    </td>
                    <td className="py-3 px-3 text-[#3C4043] whitespace-nowrap">{lead.website}</td>
                    <td className="py-3 px-3 text-[#5F6368] whitespace-nowrap">{lead.budget}</td>
                    <td
                      className="py-3 px-3 whitespace-nowrap font-medium"
                      style={{ color: STAGE_COLOR[lead.status] }}
                    >
                      {lead.status}
                    </td>
                    <td className="py-3 px-3 text-[#5F6368] whitespace-nowrap">{lead.source}</td>
                    <td className="py-3 px-4 text-[#5F6368] whitespace-nowrap text-right tabular-nums">
                      {new Date(lead.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </td>
                  </tr>
                ))}

                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#5F6368]">
                      {leads.length === 0
                        ? 'No inquiries yet. Submissions from your Free Audit form automatically appear here, or click "Add lead".'
                        : 'No leads match your current filter.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
          {LEAD_STATUSES.map((stage) => {
            const stageLeads = leads.filter((l) => l.status === stage);
            return (
              <div
                key={stage}
                className="bg-white border border-[#DADCE0] rounded-xl overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#E8EAED] flex items-center justify-between bg-[#F8F9FA]">
                  <span
                    className="text-[13px] font-semibold"
                    style={{ color: STAGE_COLOR[stage] }}
                  >
                    {stage}
                  </span>
                  <span className="text-[12px] font-mono text-[#5F6368] tabular-nums">
                    {stageLeads.length}
                  </span>
                </div>
                <div className="p-3 space-y-2.5 min-h-[160px]">
                  {stageLeads.map((lead) => (
                    <div
                      key={lead.id}
                      className="rounded-lg border border-[#E8EAED] p-3 space-y-2 hover:border-[#1A73E8]/60 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => openLead(lead)}
                        className="text-left w-full cursor-pointer"
                      >
                        <div className="text-[13px] font-semibold text-[#202124] truncate">
                          {lead.name}
                        </div>
                        <div className="text-[12px] text-[#5F6368] truncate">{lead.website}</div>
                        <div className="text-[11.5px] text-[#70757A] mt-1">{lead.budget}</div>
                      </button>
                      <select
                        value={lead.status}
                        aria-label={`Change stage for ${lead.name}`}
                        onChange={(e) => {
                          const nextStatus = e.target.value as LeadStatus;
                          void updateLead(lead.id, { status: nextStatus })
                            .then(() => onNotify(`Moved ${lead.name} to ${nextStatus}.`))
                            .catch(() => onNotify('Could not move lead.'));
                        }}
                        className="w-full h-8 px-2 rounded-md border border-[#DADCE0] bg-[#F8F9FA] text-[12px]"
                      >
                        {LEAD_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  {stageLeads.length === 0 && (
                    <p className="text-[12px] text-[#80868B] text-center py-6">Empty</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Slide-over Lead Detail Drawer */}
      {activeLead && (
        <div
          className="fixed inset-0 z-50 bg-[#202124]/45 flex justify-end"
          onClick={() => setActiveLead(null)}
        >
          <div
            className="w-full max-w-md bg-white h-full border-l border-[#DADCE0] shadow-xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E8EAED] flex items-center justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-[17px] font-semibold text-[#202124] truncate">
                  {activeLead.name}
                </h2>
                <p className="text-[12.5px] text-[#5F6368] truncate">{activeLead.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLead(null)}
                className="p-1.5 rounded-full hover:bg-[#F1F3F4] text-[#5F6368] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[13px]">
              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
                  Pipeline stage
                </label>
                <select
                  value={activeLead.status}
                  onChange={(e) => {
                    const status = e.target.value as LeadStatus;
                    void updateLead(activeLead.id, { status })
                      .then(() => {
                        setActiveLead((prev) => (prev ? { ...prev, status } : prev));
                        onNotify(`Updated ${activeLead.name} to ${status}.`);
                      })
                      .catch(() => onNotify('Failed to update status.'));
                  }}
                  className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] bg-white font-medium"
                >
                  {LEAD_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
                    Website
                  </label>
                  <input
                    type="text"
                    value={websiteDraft}
                    onChange={(e) => setWebsiteDraft(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DADCE0]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
                    Phone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={phoneDraft}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DADCE0]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#5F6368] mb-1">
                    Budget tier
                  </label>
                  <input
                    type="text"
                    value={budgetDraft}
                    onChange={(e) => setBudgetDraft(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#DADCE0]"
                  />
                </div>
              </div>

              {activeLead.services.length > 0 && (
                <div>
                  <div className="text-[12px] font-medium text-[#5F6368] mb-1.5">
                    Requested services
                  </div>
                  <div className="text-[13px] text-[#202124] leading-relaxed">
                    {activeLead.services.join(' · ')}
                  </div>
                </div>
              )}

              <div>
                <div className="text-[12px] font-medium text-[#5F6368] mb-1.5">
                  Inquiry message
                </div>
                <p className="rounded-lg bg-[#F8F9FA] border border-[#E8EAED] p-3 text-[#3C4043] leading-relaxed">
                  {activeLead.message || 'No message provided.'}
                </p>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[#5F6368] mb-1.5">
                  Internal follow-up notes
                </label>
                <textarea
                  rows={4}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Call summary, proposal URL, next follow-up…"
                  className="w-full px-3 py-2 rounded-lg border border-[#DADCE0]"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveDetails()}
                  className="mt-2.5 h-9 px-5 rounded-full bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] cursor-pointer"
                >
                  Save changes
                </button>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-[#E8EAED] flex items-center justify-between bg-[#F8F9FA]">
              <div className="flex items-center gap-4 text-[13px]">
                <a
                  href={`mailto:${activeLead.email}`}
                  className="inline-flex items-center gap-1 font-medium text-[#1A73E8] hover:underline"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email
                </a>
                {whatsappLink(phoneDraft) && (
                  <a
                    href={whatsappLink(phoneDraft) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#1E8E3E] hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                )}
              </div>

              {confirmDelete ? (
                <span className="inline-flex items-center gap-2 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      void deleteLead(activeLead.id)
                        .then(() => {
                          setActiveLead(null);
                          setConfirmDelete(false);
                          onNotify(`Deleted lead "${activeLead.name}".`);
                        })
                        .catch(() => onNotify('Failed to delete lead.'));
                    }}
                    className="font-semibold text-[#D93025] cursor-pointer"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-[#5F6368] cursor-pointer"
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 text-[13px] text-[#D93025] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-[#202124]/45 flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={(e) => void handleAddManual(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-[#DADCE0] rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E8EAED] flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#202124]">
                Add CRM lead
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-full hover:bg-[#F1F3F4] text-[#5F6368] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-[13px]">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Contact name *"
                className="w-full h-10 px-3 rounded-lg border border-[#DADCE0]"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email address *"
                className="w-full h-10 px-3 rounded-lg border border-[#DADCE0]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Phone / WhatsApp"
                  className="h-10 px-3 rounded-lg border border-[#DADCE0]"
                />
                <input
                  type="text"
                  value={newWebsite}
                  onChange={(e) => setNewWebsite(e.target.value)}
                  placeholder="company.com"
                  className="h-10 px-3 rounded-lg border border-[#DADCE0]"
                />
              </div>
              <select
                value={newBudget}
                onChange={(e) => setNewBudget(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#DADCE0] bg-white"
              >
                <option value="One-time audit or project">One-time audit or project</option>
                <option value="$5k–$10k / month">$5k–$10k / month</option>
                <option value="$10k–$25k / month">$10k–$25k / month</option>
                <option value="$25k–$50k / month">$25k–$50k / month</option>
              </select>
              <textarea
                rows={3}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Inquiry details…"
                className="w-full px-3 py-2 rounded-lg border border-[#DADCE0]"
              />
              {addError && <p className="text-[12.5px] text-[#D93025]">{addError}</p>}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-9 px-4 rounded-full border border-[#DADCE0] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#1A73E8] text-white font-medium hover:bg-[#1765CC] cursor-pointer"
                >
                  Save lead
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
