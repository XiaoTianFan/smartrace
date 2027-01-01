import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {QualifyingProfile,type ProfileProps} from '../src/components/QualifyingProfile';
import {I18nContext,translate,type I18nValue} from '../src/i18n';
import {vehicleProfiles} from '../src/model/vehicles';
import type {LapResult} from '../src/model/schema';

test('named lap comparisons use percentage points only for the gap',()=>{
  const vehicle=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const samples=Array.from({length:264},(_,i)=>({progress:i/264,timeS:i*80/264,
    lineOffsetM:0,brakePct:100,throttlePct:0,speedKph:250}));
  const lap={trackId:'albert-park-gp',direction:'forward',vehicleId:vehicle.id,
    setup:{},corners:[],samples,lapTimeS:80} as unknown as LapResult;
  // NOR 2025, station 300 m. Brake occupancy was 40%, throttle was 56%.
  function display(channel:'braking'|'throttle'|'wing'|'speed',language:I18nValue['language']='en'){
    const props:ProfileProps={lap,vehicle,year:'2024–25',length:5278,progress:15/264,
      onSeek:()=>assert.fail(),paceTarget:{year:2025,channel}};
    const value:I18nValue={language,locale:language,setLanguage:()=>{},t:(k,v)=>translate(language,k,v)};
    return renderToStaticMarkup(createElement(I18nContext.Provider,{value},createElement(QualifyingProfile,props)));
  }
  assert.match(display('braking'),/Candidate<\/span><strong>100%.*NOR · 2025<\/span><strong>40%.*Difference<\/span><strong>\+60 pp</);
  assert.match(display('throttle'),/Difference<\/span><strong>-56 pp</);
  assert.match(display('wing'),/Difference<\/span><strong>[+\-]?\d+ pp</);
  assert.match(display('speed'),/Difference<\/span><strong>[+\-]?\d+ km\/h</);
  assert.match(display('braking','zh-CN'),/差值<\/span><strong>\+60 个百分点</);
});
