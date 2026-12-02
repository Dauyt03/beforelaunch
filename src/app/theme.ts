import { useEffect, useState } from 'react';

export type ThemePref = 'dark' | 'light' | 'system';
const KEY = 'beforelaunch:theme';
const DEFAULT: ThemePref = 'dark';

export const THEME_LABELS: Record<ThemePref, string> = {
  dark: 'Тёмная',
  light: 'Светлая',
  system: 'Как в системе',
};

export function readThemePref(): ThemePref {
  try {
    const v = window.localStorage.getItem(KEY);
    if (v === 'dark' || v === 'light' || v === 'system') return v;
  } catch {
    /* хранилище недоступно — используем тему по умолчанию */
  }
  return DEFAULT;
}

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

export function resolveTheme(pref: ThemePref): 'dark' | 'light' {
  return pref === 'system' ? (systemDark() ? 'dark' : 'light') : pref;
}

export function applyTheme(pref: ThemePref) {
  const t = resolveTheme(pref);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0b1220' : '#101827');
}

let current: ThemePref = readThemePref();
const listeners = new Set<(p: ThemePref) => void>();

export function setThemePref(p: ThemePref) {
  current = p;
  try {
    window.localStorage.setItem(KEY, p);
  } catch {
    /* не сохраняется — действует до перезагрузки */
  }
  applyTheme(p);
  listeners.forEach((l) => l(p));
}

export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(current);
  useEffect(() => {
    listeners.add(setPref);
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSys = () => current === 'system' && applyTheme('system');
    mq?.addEventListener?.('change', onSys);
    return () => {
      listeners.delete(setPref);
      mq?.removeEventListener?.('change', onSys);
    };
  }, []);
  return { pref, resolved: resolveTheme(pref), setPref: setThemePref };
}

/** Переключатель по кругу: тёмная → светлая → как в системе. */
export const nextTheme = (p: ThemePref): ThemePref => (p === 'dark' ? 'light' : p === 'light' ? 'system' : 'dark');
