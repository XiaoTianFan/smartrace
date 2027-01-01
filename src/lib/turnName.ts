import type {Translator} from '../i18n';

/** Consecutive turns in the same complex can have the same official name. */
export function turnName(id:string,label:string,t:Translator,heading=false){
  if(/^T\d+[a-z]?$/i.test(label)){
    return heading?t('TURN {number}',{number:label.slice(1).padStart(2,'0')}):t(label);
  }
  if(/^Turn \d+[a-z]?$/i.test(label))return t(label);
  return `${id} · ${t(label)}`;
}
