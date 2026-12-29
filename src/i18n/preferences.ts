import { readPreference } from '../lib/interchange';
export type Language = 'en' | 'zh-CN';
export const LANGUAGE_STORAGE_KEY = 'smartrace.language.v1';

export function resolveLanguage(saved: string | null | undefined, preferredLanguages: readonly string[] = []): Language {
  if (saved === 'en' || saved === 'zh-CN') return saved;
  return preferredLanguages[0]?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export function readLanguagePreference(): Language {
  let saved: string | null = null;
  try { saved = readPreference(LANGUAGE_STORAGE_KEY); } catch { /* Language selection also works without storage. */ }
  return resolveLanguage(saved, typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]);
}
