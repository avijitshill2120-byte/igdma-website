import type { ServiceItem } from '../data/agencyData';

export const DEFAULT_CRM_PORTAL_URL = 'https://crm.igdma.com';
export const CRM_REPO_URL = 'https://github.com/infoigdma-boop/IGDMA-CRM-APP.git';
export const DETECTED_CRM_FIREBASE_PROJECT_ID = 'striped-hybrid-1bcxw';
export const DETECTED_CRM_DATABASE_ID = 'ai-studio-985a9bea-8d32-484a-8a9b-e779417c371b';

export type CrmBillingCycle = 'one-time' | 'monthly' | 'quarterly';

export interface CanonicalCrmServiceMeta {
  crmId: string;
  crmCategory: string;
  defaultRateUsd: number;
  billingCycle: CrmBillingCycle;
  legacyCrmIds?: string[];
  featured?: boolean;
}

/**
 * 1-to-1 mapping from every IGDMA website service ID (src/data/agencyData.ts)
 * to its canonical CRM service document ID inside `crm_services`.
 * Keeping these IDs identical ensures orders, proposals, and client portal
 * links stay synchronized between igdma.com and crm.igdma.com.
 */
export const WEBSITE_TO_CRM_SERVICE_MAP: Record<string, CanonicalCrmServiceMeta> = {
  'technical-seo': {
    crmId: 'svc_technical_seo',
    crmCategory: 'SEO',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_tech_seo', 'insp_technical_seo'],
    featured: true,
  },
  'ai-search-geo': {
    crmId: 'svc_ai_search_geo',
    crmCategory: 'SEO',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    featured: true,
  },
  'ecommerce-seo': {
    crmId: 'svc_ecommerce_seo',
    crmCategory: 'E-commerce',
    defaultRateUsd: 500,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_onpage_seo', 'svc_shopify_opt'],
    featured: true,
  },
  'local-seo': {
    crmId: 'svc_local_seo',
    crmCategory: 'SEO',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_local_seo'],
  },
  'international-seo': {
    crmId: 'svc_international_seo',
    crmCategory: 'SEO',
    defaultRateUsd: 650,
    billingCycle: 'monthly',
  },
  'paid-search-shopping': {
    crmId: 'svc_paid_search_shopping',
    crmCategory: 'Paid Ads',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_google_ads', 'insp_google_ads'],
    featured: true,
  },
  'paid-social': {
    crmId: 'svc_paid_social',
    crmCategory: 'Paid Ads',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_meta_ads', 'svc_linkedin_b2b', 'svc_tiktok_ads'],
  },
  'programmatic-display': {
    crmId: 'svc_programmatic_display',
    crmCategory: 'Paid Ads',
    defaultRateUsd: 500,
    billingCycle: 'monthly',
  },
  'content-marketing': {
    crmId: 'svc_content_marketing',
    crmCategory: 'Content',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_content_marketing'],
  },
  'digital-pr-links': {
    crmId: 'svc_digital_pr_links',
    crmCategory: 'SEO',
    defaultRateUsd: 450,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_link_building'],
  },
  'video-youtube-seo': {
    crmId: 'svc_video_youtube_seo',
    crmCategory: 'Social Media',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_video_reels'],
  },
  'organic-social-media': {
    crmId: 'svc_organic_social_media',
    crmCategory: 'Social Media',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_smm_organic', 'insp_social_engine'],
  },
  'email-crm-automation': {
    crmId: 'svc_email_crm_automation',
    crmCategory: 'Email',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_klaviyo', 'insp_email_flows'],
  },
  'influencer-affiliate': {
    crmId: 'svc_influencer_affiliate',
    crmCategory: 'Social Media',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
  },
  'cro-experimentation': {
    crmId: 'svc_cro_experimentation',
    crmCategory: 'E-commerce',
    defaultRateUsd: 450,
    billingCycle: 'monthly',
    legacyCrmIds: ['svc_cro', 'insp_shopify_cro'],
  },
  'web-design-landing-pages': {
    crmId: 'svc_web_design_landing_pages',
    crmCategory: 'Web & Dev',
    defaultRateUsd: 500,
    billingCycle: 'one-time',
    legacyCrmIds: ['svc_web_dev', 'svc_landing_page', 'insp_landing_page'],
  },
  'analytics-attribution': {
    crmId: 'svc_analytics_attribution',
    crmCategory: 'Analytics',
    defaultRateUsd: 250,
    billingCycle: 'one-time',
    legacyCrmIds: ['svc_ga4_gtm', 'insp_ga4_tracking'],
  },
  'web-performance': {
    crmId: 'svc_web_performance',
    crmCategory: 'Web & Dev',
    defaultRateUsd: 250,
    billingCycle: 'one-time',
  },
};

export interface CanonicalCrmServicePayload {
  id: string;
  websiteSlug: string;
  name: string;
  category: string;
  defaultRateUsd: number;
  billingCycle: CrmBillingCycle;
  tagline: string;
  description: string;
  deliverables: string[];
  tags: string[];
  featured: boolean;
  active: boolean;
}

export function getCrmServiceMeta(websiteServiceId: string): CanonicalCrmServiceMeta {
  const existing = WEBSITE_TO_CRM_SERVICE_MAP[websiteServiceId];
  if (existing) return existing;
  const safeSlug = websiteServiceId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return {
    crmId: `svc_${safeSlug || 'custom'}`,
    crmCategory: 'SEO',
    defaultRateUsd: 400,
    billingCycle: 'monthly',
  };
}

export function normalizeCrmBaseUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_CRM_PORTAL_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_CRM_PORTAL_URL;
    }
    if (parsed.hostname.toLowerCase() === 'igdma-agency-crm.ai.studio') {
      return DEFAULT_CRM_PORTAL_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_CRM_PORTAL_URL;
  }
}

export interface BuildCrmPortalUrlOptions {
  auth?: 'signin' | 'signup';
  tab?: 'feed' | 'dashboard' | 'services' | 'projects' | 'orders';
  websiteServiceSlug?: string;
  crmServiceId?: string;
  email?: string | null;
  source?: string;
}

/**
 * Builds a clean, safe URL into crm.igdma.com's Client Portal.
 * Compatible with IGDMA-CRM-APP's hash query parser (`#/?auth=signin&...`).
 * Never includes passwords, API keys, or ID tokens in the URL.
 */
export function buildCrmPortalUrl(
  crmBaseUrl?: string | null,
  options: BuildCrmPortalUrlOptions = {}
): string {
  const origin = normalizeCrmBaseUrl(crmBaseUrl);
  const params = new URLSearchParams();

  if (options.auth) params.set('auth', options.auth);
  if (options.tab) params.set('tab', options.tab);

  const resolvedServiceId =
    options.crmServiceId ||
    (options.websiteServiceSlug ? getCrmServiceMeta(options.websiteServiceSlug).crmId : undefined);
  if (resolvedServiceId) params.set('service', resolvedServiceId);

  if (options.email && options.email.includes('@')) {
    params.set('email', options.email.trim().toLowerCase());
  }
  params.set('from', options.source || 'igdma.com');

  const query = params.toString();
  return query ? `${origin}/#/?${query}` : `${origin}/`;
}

export function buildCanonicalCrmServices(
  services: Array<ServiceItem & { enabled?: boolean }>
): CanonicalCrmServicePayload[] {
  return services
    .filter((s) => s.enabled !== false)
    .map((service) => {
      const meta = getCrmServiceMeta(service.id);
      return {
        id: meta.crmId,
        websiteSlug: service.id,
        name: service.title,
        category: meta.crmCategory,
        defaultRateUsd: meta.defaultRateUsd,
        billingCycle: meta.billingCycle,
        tagline: service.shortDescription,
        description: service.fullDescription,
        deliverables: service.deliverables,
        tags: service.stack.slice(0, 5),
        featured: Boolean(meta.featured || service.flagship),
        active: service.enabled !== false,
      };
    });
}

export function buildCrmSyncPrompt(params: {
  firebaseConfigJson: string;
  databaseId: string;
  services: Array<ServiceItem & { enabled?: boolean }>;
  crmUrl: string;
}): string {
  const canonicalJson = JSON.stringify(buildCanonicalCrmServices(params.services), null, 2);
  return [
    `Connect this CRM app (IGDMA-CRM-APP) to the main IGDMA website (igdma.com) so both share the same Firebase project, login, leads, and 18 services catalog:`,
    ``,
    `1. CRITICAL — Unify Firebase Config (firebase-applet-config.json):`,
    `Currently this CRM points to "${DETECTED_CRM_FIREBASE_PROJECT_ID}", while igdma.com uses "igdma-web". Replace firebase-applet-config.json with:`,
    params.firebaseConfigJson,
    `And keep named Firestore database ID: "${params.databaseId}"`,
    ``,
    `2. Add Authorized Domains in Firebase Console -> Authentication -> Settings -> Authorized domains:`,
    `- igdma.com`,
    `- crm.igdma.com`,
    `- www.igdma.com`,
    ``,
    `3. Match Services Catalog 1-to-1 with igdma.com (update STARTER_SERVICES / crm_services):`,
    canonicalJson,
    ``,
    `4. Support seamless Client Portal handoff from igdma.com and igdma.com/services/:slug:`,
    `- Read hash query params on boot via getHashQueryParam('service'), getHashQueryParam('email'), getHashQueryParam('auth'), and getHashQueryParam('from').`,
    `- When 'service' matches a crm_services ID, save it to sessionStorage under PENDING_SERVICE_STORAGE_KEY ('igdma_pending_service_id') and open the order/kickoff flow right after login.`,
    `- When 'email' is present, prefill the sign-in / sign-up email input safely (never accept passwords or tokens via URL).`,
    `- When 'tab' is 'services', 'projects', or 'dashboard', land authenticated users directly on that Client Portal section.`,
    `- Add a visible "Go to Website" button in the CRM Client Portal header/topbar and Auth screen linking back to https://igdma.com (so clients can move cleanly between crm.igdma.com and igdma.com).`,
    ``,
    `5. Shared Firestore Collections (do not remove website collections /posts, /services, /caseStudies, /pages, /popups, /settings):`,
    `- /leads: read website audit/contact submissions in real time (onSnapshot) and sync with crm_leads.`,
    `- /subscribers: read newsletter signups for email campaigns.`,
    `- /admins: verify unified admin access alongside emailVerified == true.`,
    `- /crm_services: keep the exact 18 service IDs above so links from igdma.com/services/:slug open the matching service in ${normalizeCrmBaseUrl(params.crmUrl)}.`,
  ].join('\n');
}
