import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {searchTracks} from '../src/lib/trackSearch';
import type {TrackDefinition} from '../src/model';

test('circuit search matches full names, familiar aliases and multiple keywords',()=>{
  const indianapolis=tracks.filter(t=>t.id.startsWith('indy-'));
  assert.ok(indianapolis.length>=3);
  assert.deepEqual(new Set(searchTracks(tracks,' Indianapolis Motor Speedway ').map(t=>t.id)),new Set(indianapolis.map(t=>t.id)));
  assert.deepEqual(searchTracks(tracks,'indy scca').map(t=>t.id),['indy-scca-runoffs']);
  assert.deepEqual(searchTracks(tracks,'GRAND PRIX 2008').map(t=>t.id),['indy-gp-historic']);
  assert.deepEqual(searchTracks(tracks,'motorcycle').map(t=>t.id),['indy-sport-historic']);
  assert.deepEqual(searchTracks(tracks,'  '),tracks);
  assert.deepEqual(searchTracks(tracks,'unknown circuit'),[]);
});

// Keep discovery coverage independent of the generated track catalog and its import order.
const venueFixtures:TrackDefinition[]=[
  ['portimao-gp','Autódromo Internacional do Algarve — Grand Prix Circuit','Portugal'],
  ['cota-gp','Circuit of the Americas — Grand Prix Circuit','United States'],
  ['brands-hatch-gp','Brands Hatch — Grand Prix Circuit','United Kingdom'],
  ['hockenheim-gp','Hockenheimring Baden-Württemberg — Grand Prix Circuit','Germany'],
  ['indy-f1-2000','Indianapolis Motor Speedway — Formula One Grand Prix Circuit','United States'],
  ['istanbul-gp','Istanbul Park — Grand Prix Circuit','Türkiye'],
  ['jarama-gp','Circuito del Jarama — Grand Prix Circuit','Spain'],
  ['mont-tremblant-gp','Circuit Mont-Tremblant — Grand Prix Circuit','Canada'],
  ['red-bull-ring-gp','Red Bull Ring — Grand Prix Circuit','Austria'],
  ['sepang-gp','Sepang International Circuit — Grand Prix Circuit','Malaysia'],
  ['spa-francorchamps-gp','Circuit de Spa-Francorchamps — Grand Prix Circuit','Belgium'],
  ['yas-marina-gp','Yas Marina Circuit — Grand Prix Circuit','United Arab Emirates'],
  ['yas-marina-gp-2009','Yas Marina Circuit — Original Grand Prix Circuit','United Arab Emirates'],
  ['silverstone-gp','Silverstone Circuit — Grand Prix Circuit','United Kingdom'],
].map(([id,name,country])=>({...tracks[0],id,name,shortName:name,country}));

test('venue abbreviations and local names find every expanded Grand Prix venue',()=>{
  const cases:Record<string,string>={
    'AIA':'portimao-gp','COTA':'cota-gp','Brands Kent':'brands-hatch-gp',
    'Hockenheim German':'hockenheim-gp','IMS 2000':'indy-f1-2000',
    'Intercity Turkey':'istanbul-gp','Jarama RACE':'jarama-gp',
    'St Jovite':'mont-tremblant-gp','Spielberg':'red-bull-ring-gp',
    'SIC Malaysia':'sepang-gp','Spa Ardennes':'spa-francorchamps-gp',
    'Abu Dhabi revised':'yas-marina-gp','Abu Dhabi original':'yas-marina-gp-2009',
    'Silverstone British':'silverstone-gp',
  };
  for(const [query,id] of Object.entries(cases))assert.deepEqual(searchTracks(venueFixtures,query).map(t=>t.id),[id],query);
});

test('accents, punctuation and layout variants remain searchable',()=>{
  assert.deepEqual(searchTracks(venueFixtures,'PORTIMÃO').map(t=>t.id),['portimao-gp']);
  assert.deepEqual(searchTracks(venueFixtures,'Autodromo Algarve').map(t=>t.id),['portimao-gp']);
  assert.deepEqual(searchTracks(venueFixtures,'İstanbul Türkiye').map(t=>t.id),['istanbul-gp']);
  assert.deepEqual(searchTracks(venueFixtures,'Baden-Wurttemberg').map(t=>t.id),['hockenheim-gp']);
  assert.deepEqual(searchTracks(venueFixtures,'Mont-Tremblant Québec').map(t=>t.id),['mont-tremblant-gp']);
  assert.deepEqual(searchTracks(venueFixtures,'Österreichring').map(t=>t.id),['red-bull-ring-gp']);
  assert.deepEqual(searchTracks(venueFixtures,'Yas UAE').map(t=>t.id),['yas-marina-gp','yas-marina-gp-2009']);
  assert.deepEqual(searchTracks(venueFixtures,'Yas 2009').map(t=>t.id),['yas-marina-gp-2009']);
  assert.deepEqual(searchTracks(venueFixtures,'Spa Malaysia'),[]);
  assert.equal(searchTracks(venueFixtures,'Spa')[0].id,'spa-francorchamps-gp','The venue must rank before a country substring such as Spain.');
});

test('Chinese venue names, countries and dated variants are searchable in either language',()=>{
  const cases:Record<string,string>={
    '2026年F1中国大奖赛':'shanghai-gp','中國F1大獎賽':'shanghai-gp','上海GP':'shanghai-gp',
    '波尔蒂芒':'portimao-gp','美洲赛道':'cota-gp','布兰兹哈奇':'brands-hatch-gp','霍根海姆':'hockenheim-gp',
    '印第安纳波利斯 F1 2000':'indy-f1-2000','伊斯坦布尔':'istanbul-gp','哈拉马':'jarama-gp',
    '蒙特朗布朗':'mont-tremblant-gp','红牛环':'red-bull-ring-gp','雪邦':'sepang-gp','斯帕':'spa-francorchamps-gp',
    '亚斯码头 2021':'yas-marina-gp','亚斯码头 历史':'yas-marina-gp-2009','银石':'silverstone-gp',
    '阿布扎比 GRID':'yas-marina-gp-2009','紅牛環':'red-bull-ring-gp','印地 摩托车':'indy-sport-historic',
  };
  for(const [query,id] of Object.entries(cases))assert.deepEqual(searchTracks(tracks,query).map(t=>t.id),[id],query);
  assert.equal(searchTracks(tracks,'斯帕')[0].id,'spa-francorchamps-gp');
  assert.equal(searchTracks(tracks,'大奖赛').length,tracks.length);
});
