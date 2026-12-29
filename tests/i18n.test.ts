import test from 'node:test';
import assert from 'node:assert/strict';
import { tracks, TURN_GUIDES } from '../src/data';
import { vehicleProfiles, vehicleParameterDefinitions } from '../src/model';
import { chineseMessages, resolveLanguage, translate } from '../src/i18n/translate';

const hasChinese = (value:string) => /\p{Script=Han}/u.test(value);
const universalLabel = (value:string) => /^(?:[TBS]\d+[a-z]?|RWD|FWD|AWD|3D|GRID|F1|SCCA|km\/h|km|m|kg|kW|g|s|°|%|—)$/i.test(value);
function assertTranslated(entries:Iterable<[string,string|undefined]>) {
  const missing: string[] = [];
  for (const [location,source] of entries) {
    if (!source || universalLabel(source)) continue;
    const result=translate('zh-CN',source);
    if (!hasChinese(result)) missing.push(`${location}: ${source}`);
    assert.equal(translate('en',source),source,`English original must remain unchanged at ${location}`);
  }
  assert.deepEqual(missing,[],'Every shipped display string should have a Chinese translation');
}

test('language preference uses an explicit saved choice before browser language and handles missing values',()=>{
  assert.equal(resolveLanguage('en',['zh-CN']),'en');
  assert.equal(resolveLanguage('zh-CN',['en-US']),'zh-CN');
  assert.equal(resolveLanguage(null,['zh-Hans-CN','en']),'zh-CN');
  assert.equal(resolveLanguage(null,['zh-TW']),'zh-CN');
  assert.equal(resolveLanguage('unknown',['en-US','zh-CN']),'en');
  assert.equal(resolveLanguage(undefined,[]),'en');
});

test('Chinese circuit and elevation display coverage includes every installed layout',()=>{
  const entries:Array<[string,string|undefined]>=[];
  for (const track of tracks) {
    entries.push([`${track.id}.name`,track.name],[`${track.id}.shortName`,track.shortName],[`${track.id}.description`,track.description]);
    for (const corner of track.corners) entries.push([`${track.id}.${corner.id}.label`,corner.label]);
    for (const [i,note] of track.modelNotes.entries()) {
      if(!note.startsWith('Coordinates retain the raw source order;'))entries.push([`${track.id}.modelNotes[${i}]`,note]);
    }
    for (const sector of track.timingSectors??[]) entries.push([`${track.id}.${sector.id}.label`,sector.label],[`${track.id}.${sector.id}.note`,sector.note]);
    if (track.elevationProfile) {
      const metadata=track.elevationProfile.metadata;
      entries.push([`${track.id}.datum`,metadata.datum.name],[`${track.id}.registration`,metadata.registration.method.replaceAll('-',' ')],[`${track.id}.elevationNote`,metadata.registration.notes]);
    }
  }
  assertTranslated(entries);
});

test('Chinese provenance coverage includes all source titles, notes and support categories',()=>{
  const entries:Array<[string,string|undefined]>=[];
  for (const track of tracks) {
    for (const source of [...track.sources,...(track.elevationProfile?.sources??[])]) {
      entries.push([`${track.id}.${source.id}.title`,source.title],[`${track.id}.${source.id}.notes`,source.notes]);
      for(const support of source.supports)entries.push([`${track.id}.${source.id}.supports`,support]);
    }
  }
  assertTranslated(entries);
});

test('Chinese driver guides and stock vehicle definitions have complete display translations',()=>{
  const entries:Array<[string,string|undefined]>=[];
  for (const [trackId,directions] of Object.entries(TURN_GUIDES)) {
    for (const [direction,guides] of Object.entries(directions))for (const [corner,guide] of Object.entries(guides)) {
      for (const key of ['entry','apex','exit','gain'] as const)entries.push([`${trackId}.${direction}.${corner}.${key}`,guide[key]]);
    }
  }
  for (const vehicle of vehicleProfiles) {
    entries.push([`${vehicle.id}.name`,vehicle.name],[`${vehicle.id}.description`,vehicle.description]);
    vehicle.assumptions.forEach((text,i)=>entries.push([`${vehicle.id}.assumptions[${i}]`,text]));
  }
  for (const definition of vehicleParameterDefinitions) {
    entries.push([`${definition.key}.label`,definition.label],[`${definition.key}.description`,definition.description]);
  }
  assertTranslated(entries);
});

test('translation templates retain variable names, exact numeric values, and user-authored fallback strings',()=>{
  const placeholders=(text:string)=>[...new Set([...text.matchAll(/\{(\w+)\}/g)].map(match=>match[1]))].sort();
  for(const [source,result] of Object.entries(chineseMessages))assert.deepEqual(placeholders(result),placeholders(source),`Template mismatch: ${source}`);
  assert.equal(translate('zh-CN','Candidate speed {speed} kilometers per hour',{speed:266}),'当前方案车速 266 千米每小时');
  assert.equal(translate('en','Candidate speed {speed} kilometers per hour',{speed:266}),'Candidate speed 266 kilometers per hour');
  assert.match(translate('zh-CN','Steering {degrees} degrees {direction}',{degrees:'13',direction:translate('zh-CN','right')}),/右.*13/);
  assert.equal(translate('zh-CN','My bespoke setup 12.75'),'My bespoke setup 12.75');
  assert.equal(translate('zh-CN',undefined),'');
  assert.equal(translate('zh-CN','T13'),'T13');
});
