import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LANGUAGE_STORAGE_KEY, readLanguagePreference, translate, type Language, type Translator } from './translate';
export { LANGUAGE_STORAGE_KEY, translate, resolveLanguage, readLanguagePreference } from './translate';
export type { Language, Translator, TranslationVariables } from './translate';

export interface I18nValue { language: Language; locale: Language; setLanguage: (language: Language) => void; t: Translator; }
export const I18nContext = createContext<I18nValue>({ language: 'en', locale: 'en', setLanguage: () => {}, t: (source, variables) => translate('en', source, variables) });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, updateLanguage] = useState<Language>(readLanguagePreference);
  const setLanguage = useCallback((next: Language) => {
    updateLanguage(next);
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, next); } catch { /* Keep the language for this visit. */ }
  }, []);
  const value = useMemo<I18nValue>(() => ({ language, locale: language, setLanguage, t: (source, variables) => translate(language, source, variables) }), [language, setLanguage]);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === 'zh-CN' ? 'SmartRace · 赛道实验室' : 'SmartRace · Circuit Lab';
    const description = document.querySelector('meta[name="description"]');
    description?.setAttribute('content', language === 'zh-CN' ? '赛道走线研究：双向驾驶、三维回放、实时遥测与整圈参数优化。' : 'Circuit study with reversible racing lines, 3D driving, synchronized telemetry and whole-lap setup optimization.');
  }, [language]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue { return useContext(I18nContext); }
