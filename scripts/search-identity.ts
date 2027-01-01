/** In an authoring checkout, changes to solver settings, field observations
 * or scoring invalidate just the relevant cached searches. A deployment can
 * verify the signed-off data without shipping Python or the research files. */
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const path=(name:string)=>fileURLToPath(new URL('../'+name,import.meta.url));
const read=(name:string)=>readFileSync(path(name),'utf8').replace(/\r\n/g,'\n');
const hasSources=existsSync(path('tools/pace/solve.py'))&&existsSync(path('docs/pace/lanes.json'));
const schedule:Record<string,unknown>=hasSources?JSON.parse(read('docs/pace/lanes.json')):{};
const common=hasSources?createHash('sha256')
  .update(read('tools/pace/solve.py')).update(read('scripts/pace-search.ts')).update(read('scripts/pace-input.ts'))
  .update(read('docs/pace/priors.json')).update(read('docs/pace/wheel-prior.json')):null;
if(common) {
  // A new physics or validation rule also invalidates old TypeScript
  // scores. Python independently reuses only matching spatial proposals.
  for(const file of ['conditions','engine','trajectoryGeometry','racingSpline','pedalEnvelope','brakeRamp',
      'straightMode','crossfall','vehicleDynamics','optimizationValidation','optimizer','periodicCurve','elevation'])
    common.update(read('src/model/'+file+'.ts'));
}

export function searchIdentity(track:string,direction:string):string|undefined {
  if(!common)return;
  const key=track+'/'+direction;
  const selected=schedule[key];
  if(!selected)throw new Error('Missing track guidance for '+key+'. Regenerate the schedules in tools/pace first.');
  return common.copy().update(JSON.stringify([key,selected])).digest('hex');
}
