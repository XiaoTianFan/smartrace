import { commonZh } from './common.zh';
import { contentZh } from './content.zh';
import { dialogZh } from './dialogs.zh';
import { viewZh } from './views.zh';
import { guideZh } from './guides.zh';
import { noteZh } from './notes.zh';
import { sourceZh } from './sources.zh';

export type Language = 'en' | 'zh-CN';
export type TranslationVariables = Record<string, string | number>;
export type Translator = (source: string | null | undefined, variables?: TranslationVariables) => string;
export const LANGUAGE_STORAGE_KEY = 'smartplay.language.v1';
export const chineseMessages: Readonly<Record<string, string>> = { ...commonZh, ...contentZh, ...guideZh, ...noteZh, ...sourceZh, ...dialogZh, ...viewZh };

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const templates = Object.entries(chineseMessages).filter(([key]) => /\{\w+\}/.test(key) && key.replace(/\{\w+\}/g, '').replace(/[^\p{L}]/gu, '').length >= 3).map(([source, translation]) => {
  const names: string[] = [];
  let cursor = 0, pattern = '^';
  for (const match of source.matchAll(/\{(\w+)\}/g)) {
    pattern += escapeRegExp(source.slice(cursor, match.index)) + '(.+?)';
    names.push(match[1]); cursor = match.index! + match[0].length;
  }
  return { expression: new RegExp(pattern + escapeRegExp(source.slice(cursor)) + '$'), names, translation, specificity: source.replace(/\{\w+\}/g, '').length };
}).sort((a,b)=>b.specificity-a.specificity);

const substitute = (text: string, variables: TranslationVariables) => text.replace(/\{(\w+)\}/g, (token, name: string) => String(variables[name] ?? token));

/** Display-only translation: exported data, identities and physical fingerprints remain language independent. */
export function translate(language: Language, source: string | null | undefined, variables: TranslationVariables = {}): string {
  if (!source) return '';
  if (language === 'en') return substitute(source, variables);
  const direct = chineseMessages[source];
  if (direct !== undefined) return substitute(direct, variables);
  // Data notes and validation messages can contain runtime values. Registered English
  // templates preserve those values while translating the surrounding explanation.
  for (const template of templates) {
    const match = template.expression.exec(source);
    if (match) return substitute(template.translation, Object.fromEntries(template.names.map((name, i) => [name, chineseMessages[match[i + 1]] ?? match[i + 1]])));
  }
  if (source.startsWith('Elevation profile: ')) return `高程剖面：${translate(language, source.slice(19))}`;
  if (/^(Unexpected (token|end)|Expected (property name|double-quoted)|Unterminated string|Bad (control character|escaped character))/.test(source)) return 'JSON 格式无效，请检查文件内容。';
  return substitute(source, variables);
}

export function resolveLanguage(saved: string | null | undefined, preferredLanguages: readonly string[] = []): Language {
  if (saved === 'en' || saved === 'zh-CN') return saved;
  return preferredLanguages[0]?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
}

export function readLanguagePreference(): Language {
  let saved: string | null = null;
  try { saved = localStorage.getItem(LANGUAGE_STORAGE_KEY); } catch { /* Language selection also works without storage. */ }
  return resolveLanguage(saved, typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]);
}
