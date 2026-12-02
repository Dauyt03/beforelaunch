import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'scenarios' }
  | { name: 'setup'; params: URLSearchParams }
  | { name: 'game'; id: string }
  | { name: 'compare'; id: string }
  | { name: 'report'; id: string }
  | { name: 'careers' }
  | { name: 'cases' }
  | { name: 'passport' }
  | { name: 'settings' }
  | { name: 'notfound'; path: string };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(query);
  if (parts.length === 0) return { name: 'home' };
  const [a, b, c] = parts;
  if (a === 'scenarios') return { name: 'scenarios' };
  if (a === 'setup') return { name: 'setup', params };
  if (a === 'careers') return { name: 'careers' };
  if (a === 'cases') return { name: 'cases' };
  if (a === 'passport') return { name: 'passport' };
  if (a === 'settings') return { name: 'settings' };
  if (a === 'game' && b) {
    if (c === 'compare') return { name: 'compare', id: b };
    if (c === 'report') return { name: 'report', id: b };
    if (!c) return { name: 'game', id: b };
  }
  return { name: 'notfound', path };
}

export function navigate(to: string) {
  if (window.location.hash !== `#${to}`) window.location.hash = to;
  window.scrollTo({ top: 0 });
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
