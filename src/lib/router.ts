import { useCallback, useEffect, useState } from 'react';

export type AdminRouteTab =
  | 'dashboard'
  | 'ai'
  | 'analytics'
  | 'posts'
  | 'services'
  | 'caseStudies'
  | 'pages'
  | 'popups'
  | 'leads'
  | 'media'
  | 'seo'
  | 'integrations'
  | 'activity'
  | 'team'
  | 'settings';

export type ToolRouteTab = 'serp' | 'readiness' | 'estimator';
export type ContactRouteAction = 'default' | 'audit' | 'consultation';

export type RouteMatch =
  | { page: 'home' }
  | { page: 'services'; category?: string }
  | { page: 'service-detail'; slug: string }
  | { page: 'solutions' }
  | { page: 'results'; category?: string }
  | { page: 'result-detail'; id: string }
  | { page: 'tools'; tool?: ToolRouteTab }
  | { page: 'insights'; category?: string }
  | { page: 'insight-detail'; id: string }
  | { page: 'pricing' }
  | { page: 'about' }
  | { page: 'careers' }
  | { page: 'contact'; action?: ContactRouteAction }
  | { page: 'client-portal'; mode?: 'signin' | 'signup' | 'portal' }
  | { page: 'blueprint' }
  | { page: 'custom-page'; id: string }
  | { page: 'admin'; subPath: string };

const ADMIN_TAB_TO_SEGMENT: Record<AdminRouteTab, string> = {
  dashboard: '',
  ai: 'ai',
  analytics: 'analytics',
  posts: 'posts',
  services: 'services',
  caseStudies: 'case-studies',
  pages: 'pages',
  popups: 'popups',
  leads: 'leads',
  media: 'media',
  seo: 'seo',
  integrations: 'integrations',
  activity: 'activity',
  team: 'team',
  settings: 'settings',
};

const SEGMENT_TO_ADMIN_TAB: Record<string, AdminRouteTab> = {
  '': 'dashboard',
  dashboard: 'dashboard',
  overview: 'dashboard',
  ai: 'ai',
  copilot: 'ai',
  analytics: 'analytics',
  posts: 'posts',
  services: 'services',
  'case-studies': 'caseStudies',
  casestudies: 'caseStudies',
  pages: 'pages',
  popups: 'popups',
  leads: 'leads',
  crm: 'leads',
  subscribers: 'leads',
  media: 'media',
  seo: 'seo',
  integrations: 'integrations',
  connections: 'integrations',
  activity: 'activity',
  logs: 'activity',
  team: 'team',
  settings: 'settings',
};

export function adminPathForTab(tab: AdminRouteTab): string {
  const segment = ADMIN_TAB_TO_SEGMENT[tab];
  return segment ? `/admin/${segment}` : '/admin';
}

export interface ParsedAdminRoute {
  tab: AdminRouteTab;
  action: 'list' | 'new' | 'edit' | 'view';
  id: string | null;
}

export function parseAdminPath(pathname: string): ParsedAdminRoute {
  const clean = pathname.replace(/\/+$/, '') || '/admin';
  const rest = clean === '/admin' ? '' : clean.startsWith('/admin/') ? clean.slice('/admin/'.length) : '';
  const parts = rest.split('/').filter(Boolean);
  const seg0 = (parts[0] || '').toLowerCase();
  const tab: AdminRouteTab = SEGMENT_TO_ADMIN_TAB[seg0] ?? 'dashboard';

  if (parts.length >= 2) {
    const seg1 = parts[1].toLowerCase();
    if (seg1 === 'new' || seg1 === 'create') {
      return { tab, action: 'new', id: null };
    }
    if ((seg1 === 'edit' || seg1 === 'view') && parts[2]) {
      return { tab, action: seg1 === 'edit' ? 'edit' : 'view', id: decodeURIComponent(parts[2]) };
    }
    if (tab === 'leads' && parts[1]) {
      return { tab, action: 'view', id: decodeURIComponent(parts[1]) };
    }
    if (parts[1]) {
      return { tab, action: 'edit', id: decodeURIComponent(parts[1]) };
    }
  }

  return { tab, action: 'list', id: null };
}

function getCurrentPath(): string {
  // Automatically convert old /#/path URLs to clean /path URLs
  if (window.location.hash.startsWith('#/')) {
    const raw = window.location.hash.slice(1);
    const [rawPath, rawQuery] = raw.split('?');
    const cleanPath = rawPath.replace(/\/+$/, '') || '/';
    const targetUrl = rawQuery ? `${cleanPath}?${rawQuery}` : cleanPath;
    window.history.replaceState(null, '', targetUrl);
    return cleanPath;
  }
  return window.location.pathname.replace(/\/+$/, '') || '/';
}

export function parseRoute(pathname: string): RouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { page: 'home' };

  if (clean === '/services') return { page: 'services' };
  if (clean.startsWith('/services/category/')) {
    return {
      page: 'services',
      category: decodeURIComponent(clean.slice('/services/category/'.length)),
    };
  }
  if (clean.startsWith('/services/')) {
    return { page: 'service-detail', slug: decodeURIComponent(clean.slice('/services/'.length)) };
  }

  if (clean === '/solutions') return { page: 'solutions' };

  if (clean === '/results' || clean === '/case-studies') return { page: 'results' };
  if (clean.startsWith('/results/category/')) {
    return {
      page: 'results',
      category: decodeURIComponent(clean.slice('/results/category/'.length)),
    };
  }
  if (clean.startsWith('/results/')) {
    return { page: 'result-detail', id: decodeURIComponent(clean.slice('/results/'.length)) };
  }
  if (clean.startsWith('/case-studies/')) {
    return { page: 'result-detail', id: decodeURIComponent(clean.slice('/case-studies/'.length)) };
  }

  if (clean === '/tools' || clean === '/tools/serp-preview' || clean === '/tools/serp') {
    return { page: 'tools', tool: 'serp' };
  }
  if (clean === '/tools/readiness-check' || clean === '/tools/readiness') {
    return { page: 'tools', tool: 'readiness' };
  }
  if (clean === '/tools/estimator' || clean === '/tools/planner') {
    return { page: 'tools', tool: 'estimator' };
  }

  if (clean === '/insights') return { page: 'insights' };
  if (clean.startsWith('/insights/category/')) {
    return {
      page: 'insights',
      category: decodeURIComponent(clean.slice('/insights/category/'.length)),
    };
  }
  if (clean.startsWith('/insights/')) {
    return { page: 'insight-detail', id: decodeURIComponent(clean.slice('/insights/'.length)) };
  }

  if (clean === '/pricing') return { page: 'pricing' };
  if (clean === '/about') return { page: 'about' };
  if (clean === '/careers') return { page: 'careers' };

  if (clean === '/contact') return { page: 'contact', action: 'default' };
  if (clean === '/contact/audit') return { page: 'contact', action: 'audit' };
  if (clean === '/contact/consultation') return { page: 'contact', action: 'consultation' };

  if (clean === '/client-portal' || clean === '/portal') {
    return { page: 'client-portal', mode: 'portal' };
  }
  if (clean === '/login' || clean === '/signin') {
    return { page: 'client-portal', mode: 'signin' };
  }
  if (clean === '/signup' || clean === '/register') {
    return { page: 'client-portal', mode: 'signup' };
  }

  if (clean === '/blueprint') return { page: 'blueprint' };
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    return {
      page: 'admin',
      subPath: clean === '/admin' ? '' : clean.slice('/admin/'.length),
    };
  }
  if (clean.startsWith('/p/')) {
    return { page: 'custom-page', id: decodeURIComponent(clean.slice('/p/'.length)) };
  }
  const singleSegment = clean.slice(1);
  if (/^[a-zA-Z0-9_-]+$/.test(singleSegment)) {
    return { page: 'custom-page', id: singleSegment };
  }
  return { page: 'home' };
}

export function navigateTo(path: string) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const [rawPath, rawQuery] = normalized.split('?');
  const cleanPath = rawPath.replace(/\/+$/, '') || '/';
  const targetUrl = rawQuery ? `${cleanPath}?${rawQuery}` : cleanPath;
  const currentUrl = `${window.location.pathname.replace(/\/+$/, '') || '/'}${window.location.search}`;

  if (currentUrl !== targetUrl) {
    window.history.pushState(null, '', targetUrl);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

export function useAppRoute() {
  const [path, setPath] = useState<string>(() => getCurrentPath());

  useEffect(() => {
    const handlePopState = () => {
      setPath(getCurrentPath());
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((to: string) => {
    navigateTo(to);
  }, []);

  return { path, route: parseRoute(path), navigate };
}

/** Backwards-compatible alias for existing imports. */
export const useHashRoute = useAppRoute;
