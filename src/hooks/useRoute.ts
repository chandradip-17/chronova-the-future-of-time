import { useSyncExternalStore } from 'react';

export const ROUTES = ['/', '/world', '/plan', '/time', '/focus', '/studio', '/cinema'] as const;
export type Route = (typeof ROUTES)[number];

const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l);
  return () => window.removeEventListener('hashchange', l);
};
const read = (): Route => {
  const path = (location.hash.slice(1).split('?')[0] || '/') as Route;
  return ROUTES.includes(path) ? path : '/';
};

/** Hash routing: deep links work on any static host with no server rules. */
export const useRoute = () => useSyncExternalStore(subscribe, read);

const query = () => location.hash.split('?')[1] ?? '';
export const useRouteQuery = () => new URLSearchParams(useSyncExternalStore(subscribe, query));

export const go = (path: string) => {
  location.hash = path;
};
