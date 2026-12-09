import { useCallback, useEffect, useState } from 'react';

export type ParsedRoute =
  | { view: 'dashboard' }
  | { view: 'competitions'; folderId: string | null }
  | { view: 'forms' }
  | { view: 'reminders' }
  | { view: 'create-id' }
  | { view: 'student-database' }
  | { view: 'new-competitions' }
  | { view: 'student-dashboard' }
  | { view: 'student-competitions' }
  | { view: 'student-available' }
  | { view: 'public-form'; slug: string }
  | { view: 'public-id-register'; token: string };

export function parsePath(rawPath: string): ParsedRoute {
  const pathOnly = rawPath.split('?')[0] || '/';
  const clean = pathOnly.replace(/\/+$/, '') || '/';
  if (clean === '/') return { view: 'dashboard' };
  if (clean === '/competitions') return { view: 'competitions', folderId: null };
  if (clean.startsWith('/competitions/')) {
    const folderId = decodeURIComponent(clean.slice('/competitions/'.length));
    return { view: 'competitions', folderId: folderId || null };
  }
  if (clean === '/forms') return { view: 'forms' };
  if (clean === '/reminders') return { view: 'reminders' };
  if (clean === '/create-id') return { view: 'create-id' };
  if (clean === '/student-database') return { view: 'student-database' };
  if (clean === '/new-competitions') return { view: 'new-competitions' };
  if (clean === '/student') return { view: 'student-dashboard' };
  if (clean === '/student/competitions') return { view: 'student-competitions' };
  if (clean === '/student/available') return { view: 'student-available' };
  if (clean.startsWith('/apply/')) {
    const slug = decodeURIComponent(clean.slice('/apply/'.length));
    return { view: 'public-form', slug };
  }
  if (clean.startsWith('/register-id/')) {
    const token = decodeURIComponent(clean.slice('/register-id/'.length));
    return { view: 'public-id-register', token };
  }
  return { view: 'dashboard' };
}

export function useRouter() {
  const [locationKey, setLocationKey] = useState<string>(
    () => `${window.location.pathname}${window.location.search}`
  );

  useEffect(() => {
    const onPopState = () =>
      setLocationKey(`${window.location.pathname}${window.location.search}`);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string) => {
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === to) return;
    window.history.pushState({}, '', to);
    setLocationKey(to);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const pathname = locationKey.split('?')[0] || '/';
  const search = locationKey.includes('?') ? `?${locationKey.split('?')[1]}` : '';

  return {
    pathname,
    search,
    route: parsePath(pathname),
    navigate,
  };
}
