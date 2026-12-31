import { useCallback, useEffect, useState } from 'react';

export type RouteMatch =
  | { page: 'home' }
  | { page: 'services' }
  | { page: 'service-detail'; slug: string }
  | { page: 'solutions' }
  | { page: 'results' }
  | { page: 'result-detail'; id: string }
  | { page: 'tools' }
  | { page: 'insights' }
  | { page: 'insight-detail'; id: string }
  | { page: 'pricing' }
  | { page: 'about' }
  | { page: 'careers' }
  | { page: 'contact' }
  | { page: 'blueprint' }
  | { page: 'custom-page'; id: string }
  | { page: 'admin' };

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
  if (clean.startsWith('/services/')) {
    return { page: 'service-detail', slug: clean.slice('/services/'.length) };
  }
  if (clean === '/solutions') return { page: 'solutions' };
  if (clean === '/results' || clean === '/case-studies') return { page: 'results' };
  if (clean.startsWith('/results/')) {
    return { page: 'result-detail', id: clean.slice('/results/'.length) };
  }
  if (clean.startsWith('/case-studies/')) {
    return { page: 'result-detail', id: clean.slice('/case-studies/'.length) };
  }
  if (clean === '/tools') return { page: 'tools' };
  if (clean === '/insights') return { page: 'insights' };
  if (clean.startsWith('/insights/')) {
    return { page: 'insight-detail', id: clean.slice('/insights/'.length) };
  }
  if (clean === '/pricing') return { page: 'pricing' };
  if (clean === '/about') return { page: 'about' };
  if (clean === '/careers') return { page: 'careers' };
  if (clean === '/contact') return { page: 'contact' };
  if (clean === '/blueprint') return { page: 'blueprint' };
  if (clean === '/admin' || clean.startsWith('/admin/')) return { page: 'admin' };
  if (clean.startsWith('/p/')) {
    return { page: 'custom-page', id: clean.slice('/p/'.length) };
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

export function useHashRoute() {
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
