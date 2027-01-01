export const SITE_IMAGES = {
  aboutTeam: '/src/assets/images/about_team_collaboration_1798669342299.jpg',
  contactLounge: '/src/assets/images/contact_office_lounge_1798669342105.jpg',
} as const;

export interface PagePlanItem {
  route: string;
  pageName: string;
  intent: string;
  primaryCta: string;
  sections: { name: string; draftCopy: string }[];
}

export const WEBSITE_PAGES: PagePlanItem[] = [
  {
    route: '/',
    pageName: 'Home',
    intent: 'Brand & full-service digital marketing agency overview',
    primaryCta: 'Get Free Growth Audit',
    sections: [
      { name: 'Hero Split & Proof Bar', draftCopy: 'Lead with search-first full-funnel positioning, 4 verified KPIs, and client roster.' },
      { name: 'Services Architecture Overview', draftCopy: 'Showcase flagship Technical SEO plus 6 channel category cards linking directly into dedicated pages.' },
      { name: 'Interactive SEO & AI Search Lab', draftCopy: '5-pillar live diagnostic covering SERP Schema, AI Overviews (GEO), Core Web Vitals, Crawl Hygiene, and Attribution.' },
      { name: 'Featured Case Studies', draftCopy: 'Surface 2 lead client outcomes with adjacent quote linking out to /results.' },
      { name: '4-Phase Process & Insights', draftCopy: 'Show quarterly execution reel, 3 pillar playbooks, and closing audit invitation.' },
    ],
  },
  {
    route: '/services',
    pageName: 'Services Directory',
    intent: 'Commercial catalog for SEO, AI search, paid media, content, social, email, web & CRO',
    primaryCta: 'View Full Service Page',
    sections: [
      { name: 'Directory Header & Search', draftCopy: 'Live keyword search and 7 category tabs covering all 18 core marketing disciplines.' },
      { name: '18 Service Cards Grid', draftCopy: 'Asymmetric flagship card plus crisp unboxed cards routing to individual /services/:slug pages.' },
      { name: '4 Specialized Channels Strip', draftCopy: 'Quick-add buttons for Amazon Ads, ASO, ABM, and Reputation Management.' },
      { name: 'Engagement Model Matrix', draftCopy: 'Compare single-channel sprint, integrated retainer, and full-funnel partner scopes.' },
    ],
  },
  {
    route: '/services/:slug',
    pageName: 'Service Detail Pages (x18)',
    intent: 'High-intent commercial landing pages per discipline (SEO silos)',
    primaryCta: 'Include Service in Audit',
    sections: [
      { name: 'Service Hero & Fit', draftCopy: 'Breadcrumb, headline, business outcome, ideal buyer profile, and matched studio photography.' },
      { name: 'Deliverables & 3-Step Roadmap', draftCopy: 'Concrete outputs paired with Days 1–14, Days 15–60, and ongoing scale cadence.' },
      { name: 'Tooling, FAQ & Adjacent Proof', draftCopy: 'Actual platform stack, buyer objection answer, and matching client case study.' },
      { name: 'Prev / Next Service Navigation', draftCopy: 'Internal cross-links passing authority cleanly across related services.' },
    ],
  },
  {
    route: '/results',
    pageName: 'Case Studies & Industries',
    intent: 'Proof & vertical validation queries',
    primaryCta: 'Read Full Case Study',
    sections: [
      { name: 'Aggregate Proof Header', draftCopy: '$64.8M attributed revenue, +214% median lift, 98/100 CWV pass rate, 140+ migrations.' },
      { name: 'Filterable Case Studies Grid', draftCopy: 'Filter by E-commerce, B2B SaaS, Healthcare, or Paid & Email with full Challenge/Strategy summaries.' },
      { name: 'Executive Testimonials', draftCopy: 'Attributable quotes from VP Growth, CMO, and Head of E-commerce.' },
      { name: '6 Industry Playbooks', draftCopy: 'Tailored channel mixes and vertical benchmarks for SaaS, DTC, Health, Fintech, Travel, and EdTech.' },
    ],
  },
  {
    route: '/results/:id',
    pageName: 'Case Study Detail Pages (x4)',
    intent: 'Deep-dive conversion validation for bottom-funnel buyers',
    primaryCta: 'Request Similar Roadmap',
    sections: [
      { name: 'Photographic Hero & Metrics', draftCopy: 'Industry, timeframe, primary/secondary verified lift stats, and services deployed.' },
      { name: 'Challenge & Execution Breakdown', draftCopy: 'Before-state diagnosis, exact engineering/creative interventions, and attribution model.' },
      { name: 'Next Case Study & CTA', draftCopy: 'Seamless browsing across proof pages with direct audit pre-fill.' },
    ],
  },
  {
    route: '/insights',
    pageName: 'Insights & Playbooks Hub',
    intent: 'Topical authority, editorial guides & AI search citations',
    primaryCta: 'Read Full Guide',
    sections: [
      { name: 'Editorial Header & Topic Filter', draftCopy: 'Open practitioner methodology—no email gates required.' },
      { name: 'Featured Guide + Archive Grid', draftCopy: '4 pillar articles covering Technical SEO, GEO/AI Overviews, Paid+Organic Synergy, and Server-Side GA4.' },
      { name: 'Site Architecture Banner', draftCopy: 'Direct link to /blueprint showcasing this website’s full sitemap and design specs.' },
    ],
  },
  {
    route: '/insights/:id',
    pageName: 'Article / Guide Pages (x4)',
    intent: 'Long-form organic acquisition & E-E-A-T authority',
    primaryCta: 'Audit These Items on My Site',
    sections: [
      { name: 'Article Header & Author', draftCopy: 'Category, updated year, read time, and named senior practitioner attribution.' },
      { name: 'Key Takeaways Summary', draftCopy: 'Concise 3-point answer-first summary structured for readers and AI citation engines.' },
      { name: 'Structured Prose & Checklist', draftCopy: 'Readable 65ch column width with practical implementation checklist and related guides.' },
    ],
  },
  {
    route: '/pricing',
    pageName: 'Pricing & Growth Estimator',
    intent: 'Retainer transparency & budget qualification queries',
    primaryCta: 'Use This Plan in Free Audit',
    sections: [
      { name: '3 Engagement Tiers', draftCopy: 'Audit & Foundation Sprint, Growth Retainer, and Full-Funnel Partner with clear deliverables.' },
      { name: 'Interactive Channel-Mix Estimator', draftCopy: 'Pick industry, focus, and monthly budget to model channel split and 12-month revenue ranges.' },
      { name: 'Buyer FAQ Accordion', draftCopy: 'Direct answers on contracts, ownership, timelines, AI search, and dev collaboration.' },
    ],
  },
  {
    route: '/about',
    pageName: 'About & Leadership',
    intent: 'Agency trust, team E-E-A-T & global office discovery',
    primaryCta: 'Meet With Our Team',
    sections: [
      { name: 'Studio Hero & Story', draftCopy: 'Two friends, Avijit Shill and Hridoy Hossain, building IGDMA to simplify digital growth.' },
      { name: '4 Operating Principles', draftCopy: 'Code-level execution, CRM-reconciled proof, zero lock-ins, and 100% client account ownership.' },
      { name: 'Founders & Leadership', draftCopy: 'Real IGDMA founders and senior specialists matched directly to published guides and client delivery.' },
      { name: 'Office & Coverage', draftCopy: 'Gazipur, Bangladesh HQ serving international clients across global time zones.' },
    ],
  },
  {
    route: '/contact',
    pageName: 'Free Audit & Contact',
    intent: 'High-intent proposal submission & consultation booking',
    primaryCta: 'Request Free Audit',
    sections: [
      { name: 'Audit Expectations & Office Photo', draftCopy: 'Three-step breakdown of what ships before call #1, plus sunlit lounge photography.' },
      { name: 'Pre-filled Multi-Service Form', draftCopy: 'Supports all 22 services, budget tier selector, inline validation, and confirmation receipt.' },
      { name: 'Direct Contact Directory', draftCopy: 'Direct email, response time guarantee, and global office addresses.' },
    ],
  },
  {
    route: '/solutions',
    pageName: 'Solutions by Business Stage',
    intent: 'Enterprise, SMB, Franchise & Scale-up tailored agency programs',
    primaryCta: 'Scope This Program',
    sections: [
      { name: '4 Operating Models', draftCopy: 'Dedicated programs for Enterprise Omnichannel, SMB Growth, Franchise/Multi-Location, and Startup Scale-ups.' },
      { name: 'Technology Ecosystem', draftCopy: 'Search, Paid Media, Analytics/Cloud, and Web/CRM platform integration matrix.' },
      { name: 'Industries We Serve', draftCopy: 'Vertical playbooks across SaaS, E-commerce, Healthcare, Fintech, Travel, and EdTech.' },
    ],
  },
  {
    route: '/tools',
    pageName: 'Free Interactive Marketing Tools',
    intent: 'Lead-magnet utilities modeled on top SEO agency software ecosystems',
    primaryCta: 'Have Our Team Audit These Gaps',
    sections: [
      { name: 'SERP Snippet Previewer', draftCopy: 'Live Google desktop/mobile title & description preview with character counters and HTML export.' },
      { name: 'SEO & AI Readiness Check', draftCopy: '10-point interactive Technical SEO, GEO, Paid Sync, and Attribution self-assessment.' },
      { name: 'Channel-Mix Planner', draftCopy: 'Budget and industry allocation model feeding straight into /contact.' },
    ],
  },
  {
    route: '/careers',
    pageName: 'Careers & Open Roles',
    intent: 'Employer branding & senior talent recruitment across global studios',
    primaryCta: 'Apply Now',
    sections: [
      { name: 'Culture & Benefits', draftCopy: 'Senior-first pods, hybrid/remote flexibility, learning stipends, and health coverage.' },
      { name: 'Department-Filtered Roles', draftCopy: '6 open positions across Search & AI, Paid Media, Content & PR, and Engineering & Data.' },
      { name: 'Validated Application Modal', draftCopy: 'Direct role submission with link validation and instant confirmation receipt.' },
    ],
  },
  {
    route: '/blueprint',
    pageName: 'Website Plan & Design System',
    intent: 'Transparent sitemap, section drafts & engineering specification',
    primaryCta: 'Request Custom Site Architecture',
    sections: [
      { name: 'Full 14-Route Page Plan & Drafts', draftCopy: 'Interactive table documenting every page route, intent, section draft, and CTA.' },
      { name: 'Interactive Engineering Blueprint', draftCopy: 'Color tokens, typography scale, live cubic-bezier motion demo, Schema JSON-LD, and media specs.' },
    ],
  },
];

export interface LeadershipProfile {
  name: string;
  role: string;
  focus: string;
  bio: string;
  location: string;
}

export const LEADERSHIP_TEAM: LeadershipProfile[] = [
  {
    name: 'Avijit Shill',
    role: 'Co-Founder',
    focus: 'SEO Strategy · AI Search (GEO/AEO) · Content Planning',
    bio: 'Co-founded IGDMA after more than two years collaborating on client digital projects. Focuses on search intent research, AI search readiness, and helping businesses evaluate organic opportunities clearly.',
    location: 'Gazipur, Bangladesh',
  },
  {
    name: 'Hridoy Hossain',
    role: 'Co-Founder',
    focus: 'Technical SEO · Website Architecture · Analytics',
    bio: 'Oversees technical site health, indexing diagnostics, page performance, structured data, and tracking setup so SEO recommendations are implemented accurately rather than left as unused checklists.',
    location: 'Gazipur, Bangladesh',
  },
  {
    name: 'Search & Content Team',
    role: 'SEO & Editorial Specialists',
    focus: 'On-Page SEO · E-commerce SEO · Schema · Content Strategy',
    bio: 'Conducts keyword and competitor research, improves page hierarchy and metadata, and produces informative, search-aligned service and resource content.',
    location: 'Remote',
  },
  {
    name: 'Growth & Analytics Team',
    role: 'Measurement & Paid Media Specialists',
    focus: 'GA4 · Search Console · Paid Search · Conversion Review',
    bio: 'Maintains reliable analytics reporting and aligns supporting paid search, social media, and landing page improvements with core organic priorities.',
    location: 'Remote',
  },
];

export interface OfficeLocation {
  city: string;
  region: string;
  address: string;
  hours: string;
  timezone: string;
}

export const OFFICES: OfficeLocation[] = [
  {
    city: 'Gazipur, Bangladesh',
    region: 'Office',
    address: '174/1 North Chayabithi, Gazipur 1700, Bangladesh',
    hours: 'Sun–Thu · 9:00 AM – 7:00 PM BST',
    timezone: 'UTC+6',
  },
  {
    city: 'Direct Contact',
    region: 'Phone & WhatsApp',
    address: '+880 1923-305996',
    hours: 'contact@igdma.com',
    timezone: 'Email & WhatsApp',
  },
  {
    city: 'Remote Coverage',
    region: 'International Clients',
    address: 'Working remotely with businesses across North America, Europe, the Middle East, Australia, and South Asia.',
    hours: 'Calls scheduled around your time zone',
    timezone: 'igdma.com',
  },
];

export interface PricingTier {
  id: string;
  name: string;
  badge: string;
  priceLabel: string;
  billingNote: string;
  summary: string;
  budgetValue: string;
  defaultServices: string[];
  features: string[];
  highlighted?: boolean;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'project-based',
    name: 'One-Time Project',
    badge: 'Fixed scope',
    priceLabel: 'From $50',
    billingNote: 'Scoped by complexity and deliverables',
    summary:
      'Suited for defined initiatives such as a website SEO audit, technical fixes, on-page optimization, or initial campaign setup.',
    budgetValue: 'One-time project ($50+)',
    defaultServices: [
      'Technical & Enterprise SEO',
      'Local & Multi-Location SEO',
    ],
    features: [
      'Written scope, deliverables, and pricing approved beforehand',
      'Focused audit or implementation plan tied to your priorities',
      'Milestone-based progress updates and timeline tracking',
      'Clean handover of reports, documentation, and site changes',
    ],
  },
  {
    id: 'monthly-plan',
    name: 'Monthly Plan',
    badge: 'Ongoing SEO & growth',
    priceLabel: '$400 / mo',
    billingNote: '50 dedicated hours each month',
    summary:
      'Designed for businesses seeking consistent progress across technical SEO, content strategy, AI Search Optimization (GEO/AEO), and supporting marketing channels.',
    budgetValue: 'Monthly plan ($400/mo)',
    highlighted: true,
    defaultServices: [
      'Technical & Enterprise SEO',
      'AI Search & GEO Optimization',
      'Content Strategy & Editorial SEO',
      'Analytics, GA4 & Attribution',
    ],
    features: [
      '50 hours each month allocated across agreed SEO and growth tasks',
      'Technical maintenance, on-page updates, and structured data',
      'GEO/AEO formatting and content alignment for AI discovery',
      'Transparent monthly reporting on completed work and observed trends',
      'No long-term lock-in requirement',
    ],
  },
  {
    id: 'hourly-help',
    name: 'Hourly Consulting & Support',
    badge: 'Flexible',
    priceLabel: 'From $10 / hr',
    billingNote: 'Billed only for agreed hours',
    summary:
      'Ideal for targeted consulting, second-opinion audits, technical troubleshooting, or ad-hoc SEO and website assistance.',
    budgetValue: 'Hourly help ($10+/hr)',
    defaultServices: [
      'Web Design & Landing Pages',
      'Conversion Rate Optimization (CRO)',
    ],
    features: [
      'On-demand access to SEO, technical, content, or web specialists',
      'Practical for focused reviews, schema updates, or troubleshooting',
      'No ongoing retainer commitment required',
      'Direct communication via email or WhatsApp',
    ],
  },
];

export const OPERATING_PRINCIPLES = [
  {
    index: '01',
    title: 'Clear Scope and Transparent Pricing',
    description:
      'Every engagement starts with written deliverables, realistic timelines, and agreed pricing before implementation begins.',
  },
  {
    index: '02',
    title: 'Evidence Over Guarantees',
    description:
      'No agency can guarantee rankings, traffic totals, or AI citations. We focus on technical fundamentals, search research, and honest reporting.',
  },
  {
    index: '03',
    title: 'Understandable Technical Work',
    description:
      'We explain technical SEO, structured data, and GEO/AEO in clear business terms so you always understand what is changing and why.',
  },
  {
    index: '04',
    title: 'Connected Search Strategy',
    description:
      'Site architecture, content strategy, authority signals, and analytics work together around how real customers search and evaluate providers.',
  },
];
