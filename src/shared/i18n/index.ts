/**
 * Realm of Westeros: Catan — 5-Language Localization Entry Point
 * Locales: 'zh-TW' | 'zh-CN' | 'en' | 'ja' | 'ko'
 *
 * Designed to compile cleanly in BOTH browser (Vite / React) AND standalone
 * Node CommonJS server (`tsconfig.server.json` without DOM lib globals).
 */

import { ALL_LOCALES, Locale } from '../types';
import { en } from './en';
import { ja } from './ja';
import { ko } from './ko';
import type { SupportedLocaleMeta, TranslationBundle } from './types';
import { zhCN } from './zhCN';
import { zhTW } from './zhTW';

export * from './types';
export * from './formatter';
export { zhTW, zhCN, en, ja, ko };

export const DEFAULT_LOCALE: Locale = 'zh-TW';
export const LOCALE_STORAGE_KEY = 'westeros-catan.locale';

export const SUPPORTED_LOCALES: {
  code: Locale;
  shortLabel: string;
  nativeName: string;
  htmlLang: string;
  fontHeading: string;
  fontBody: string;
}[] = [
  {
    code: 'zh-TW',
    shortLabel: '繁中',
    nativeName: '繁體中文',
    htmlLang: 'zh-Hant',
    fontHeading: "'Cinzel', 'Noto Serif TC', 'Songti TC', 'PMingLiU', Georgia, serif",
    fontBody:
      "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang TC', 'Helvetica Neue', sans-serif",
  },
  {
    code: 'zh-CN',
    shortLabel: '简中',
    nativeName: '简体中文',
    htmlLang: 'zh-Hans',
    fontHeading: "'Cinzel', 'Noto Serif SC', 'Songti SC', 'STSong', Georgia, serif",
    fontBody:
      "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Helvetica Neue', sans-serif",
  },
  {
    code: 'en',
    shortLabel: 'EN',
    nativeName: 'English',
    htmlLang: 'en',
    fontHeading:
      "'Cinzel', 'Cormorant Garamond', 'Baskerville', 'Times New Roman', serif",
    fontBody:
      "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', sans-serif",
  },
  {
    code: 'ja',
    shortLabel: '日本語',
    nativeName: '日本語',
    htmlLang: 'ja',
    fontHeading:
      "'Cinzel', 'Shippori Mincho', 'Hiragino Mincho ProN', 'YuMincho', serif",
    fontBody:
      "-apple-system, BlinkMacSystemFont, 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Meiryo', sans-serif",
  },
  {
    code: 'ko',
    shortLabel: '한국어',
    nativeName: '한국어',
    htmlLang: 'ko',
    fontHeading: "'Cinzel', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif",
    fontBody:
      "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
  },
];

export const TRANSLATIONS_BY_LOCALE: Record<Locale, TranslationBundle> = {
  'zh-TW': zhTW,
  'zh-CN': zhCN,
  en,
  ja,
  ko,
};

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    (ALL_LOCALES as readonly string[]).includes(value)
  );
}

export function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isLocale(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase().replace(/_/g, '-');
  if (
    lower === 'zh-tw' ||
    lower === 'zh-hk' ||
    lower === 'zh-mo' ||
    lower.includes('hant')
  ) {
    return 'zh-TW';
  }
  if (
    lower === 'zh-cn' ||
    lower === 'zh-sg' ||
    lower.includes('hans') ||
    lower === 'zh'
  ) {
    return 'zh-CN';
  }
  if (lower === 'en' || lower.startsWith('en-')) {
    return 'en';
  }
  if (lower === 'ja' || lower.startsWith('ja-')) {
    return 'ja';
  }
  if (lower === 'ko' || lower.startsWith('ko-')) {
    return 'ko';
  }
  return null;
}

export function getTranslations(locale: Locale): TranslationBundle {
  return TRANSLATIONS_BY_LOCALE[locale] ?? zhTW;
}

export function getLocaleMeta(locale: Locale): SupportedLocaleMeta {
  return (
    SUPPORTED_LOCALES.find((item) => item.code === locale) ??
    SUPPORTED_LOCALES[0]
  );
}

interface SafeGlobalEnv {
  localStorage?: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
  navigator?: {
    language?: string;
    languages?: readonly string[];
  };
  document?: {
    title?: string;
    documentElement?: {
      lang?: string;
      dataset?: Record<string, string | undefined>;
      setAttribute?(name: string, value: string): void;
      style?: {
        setProperty?(prop: string, value: string): void;
      };
    };
  };
}

/**
 * Detects the initial user locale:
 * 1. Saved preference in `localStorage` ('westeros-catan.locale' or legacy 'locale')
 * 2. Browser `navigator.languages` / `navigator.language`
 * 3. Clean fallback to `'zh-TW'`
 */
export function detectDefaultLocale(): Locale {
  const g = globalThis as unknown as SafeGlobalEnv;

  try {
    if (g.localStorage) {
      const stored =
        g.localStorage.getItem(LOCALE_STORAGE_KEY) ??
        g.localStorage.getItem('westeros_catan_locale');
      const parsedStored = normalizeLocale(stored);
      if (parsedStored) return parsedStored;
    }
  } catch {
    // Ignore storage access errors in restricted WebViews / private mode
  }

  try {
    const nav = g.navigator;
    if (nav) {
      const candidates: string[] = [];
      if (Array.isArray(nav.languages)) {
        candidates.push(...nav.languages);
      }
      if (typeof nav.language === 'string') {
        candidates.push(nav.language);
      }
      for (const candidate of candidates) {
        const matched = normalizeLocale(candidate);
        if (matched) return matched;
      }
    }
  } catch {
    // Ignore navigator inspection errors
  }

  return DEFAULT_LOCALE;
}

/**
 * Persists user locale choice to `localStorage` safely.
 */
export function saveLocalePreference(locale: Locale): void {
  const g = globalThis as unknown as SafeGlobalEnv;
  try {
    g.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Applies `data-locale`, `<html lang>`, CSS font stack variables, and localized window title,
 * and saves the selection to `localStorage`.
 */
export function applyLocaleToDocument(locale: Locale): void {
  saveLocalePreference(locale);
  const g = globalThis as unknown as SafeGlobalEnv;
  const doc = g.document;
  if (!doc) return;

  const meta = getLocaleMeta(locale);
  const bundle = getTranslations(locale);
  doc.title = bundle.app.windowTitle;

  const root = doc.documentElement;
  if (root) {
    root.lang = meta.htmlLang;
    if (root.dataset) {
      root.dataset.locale = locale;
    } else if (root.setAttribute) {
      root.setAttribute('data-locale', locale);
    }
    root.style?.setProperty?.('--wc-font-serif', meta.fontHeading);
    root.style?.setProperty?.('--wc-font-sans', meta.fontBody);
  }
}
