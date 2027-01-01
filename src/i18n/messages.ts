import seasonZh from './season26.zh.json';
import { commonZh } from './common.zh';
import { contentZh } from './content.zh';
import { dialogZh } from './dialogs.zh';
import { viewZh } from './views.zh';
import { guideZh } from './guides.zh';
import { noteZh } from './notes.zh';
import { sourceZh } from './sources.zh';

export const chineseMessages: Readonly<Record<string, string>> = { ...seasonZh, ...commonZh, ...contentZh, ...guideZh, ...noteZh, ...sourceZh, ...dialogZh, ...viewZh };
// Only course-specific prose can move to the selected track. Keep all
// controls, templates, short labels and terms used by other panels global.
const controls = {...commonZh,...contentZh,...dialogZh,...viewZh};
export const courseKeys = new Set(Object.keys({...seasonZh,...guideZh,...noteZh,...sourceZh})
  .filter(k=>k.length>=25&&!k.includes('{')&&!Object.hasOwn(controls,k)));
