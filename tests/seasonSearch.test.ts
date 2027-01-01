import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {translate} from '../src/i18n/translate';
import {searchTracks,seasonLayouts,type SeasonFilter} from '../src/lib/trackSearch';

const find=(query:string,season:SeasonFilter='all')=>
  searchTracks(seasonLayouts(tracks,season),query,season).map(t=>t.id);

test('each displayed layout name and three-decimal distance finds the circuit',()=>{
  for(const track of tracks){
    for(const name of [track.name,translate('zh-CN',track.name)]){
      assert.equal(find(name)[0],track.id,name);
    }
    // Some circuits have identical lengths.
    const distance=(track.lengthM/1000).toFixed(3);
    for(const unit of [' km','km',' 公里','公里']){
      assert.ok(find(distance+unit).includes(track.id),track.id+' '+distance+unit);
    }
  }
  assert.deepEqual(find('Suzuka 5.807 km'),['suzuka-gp']);
  assert.deepEqual(find('5.412km').sort(),['bahrain-gp','miami-gp']);
  assert.deepEqual(find('Suzuka 5.81'),['suzuka-gp']);
});

test('race titles work across local spellings, Chinese suffixes and shared host countries',()=>{
  const events:Record<string,string>={
    'Japanese Grand Prix':'suzuka-gp','São Paulo Grand Prix':'interlagos-gp',
    '日本大奖赛':'suzuka-gp','2026年日本大奖赛':'suzuka-gp','美国大奖赛':'cota-gp',
    '聖保羅大獎賽':'interlagos-gp','马德里':'madrid-gp','Italian Grand Prix':'monza-gp',
    '2025 Spanish Grand Prix':'barcelona-gp','Spanish Grand Prix':'madrid-gp',
    '2026 Spanish GP':'madrid-gp','2026 西班牙':'madrid-gp','2026 Catalunya':'barcelona-gp',
    'United States Grand Prix':'cota-gp','Canadian Grand Prix':'montreal-gp',
    'British Grand Prix':'silverstone-gp','Emilia-Romagna Grand Prix':'imola-gp',
    'Grand Prix du Canada':'montreal-gp','Gran Premio d’Italia 2025':'monza-gp',
    'Gran Premio de España 2025':'barcelona-gp','Gran Premio de España 2026':'madrid-gp',
    'Gran Premio de Barcelona-Catalunya':'barcelona-gp',
    'Gran Premio de la Ciudad de México':'mexico-city-gp','Grande Prêmio de São Paulo':'interlagos-gp',
  };
  for(const [query,id] of Object.entries(events))assert.equal(find(query)[0],id,query);
  assert.equal(find('西班牙大奖赛','2025')[0],'barcelona-gp');
  assert.equal(find('西班牙大奖赛','2026')[0],'madrid-gp');
  assert.equal(find('Spanish Grand Prix','2027')[0],'madrid-gp');
});

test('a typed season preserves round order',()=>{
  for(const year of ['2025','2026','2027'] as const){
    assert.deepEqual(find(year),find('',year));
    assert.deepEqual(find('F1 '+year),find('',year));
    assert.deepEqual(find(year+'年大奖赛'),find('',year));
  }
});

test('the 2026 Bahrain Grand Prix in Malaysia can be found by event or venue',()=>{
  for(const query of ['2026 Bahrain Grand Prix','2026 巴林大奖赛','2026年巴林','2026 Malaysia',
    'Bahrain Grand Prix in Malaysia','Formula 1 Gulf Air Bahrain Grand Prix in Malaysia 2026']){
    assert.deepEqual(find(query),['sepang-gp'],query);
  }
  for(const query of ['Bahrain','Bahrain Grand Prix','巴林大奖赛']){
    assert.deepEqual(find(query,'2026'),['sepang-gp'],query);
    for(const year of ['2025','2027','all'] as const)assert.deepEqual(find(query,year),['bahrain-gp'],year);
  }
  assert.deepEqual(find('Sakhir','2026'),[]);
});

test('opening and searching a season needs no detailed road or elevation pages',()=>{
  const directory=tracks.map(t=>new Proxy(t,{
    get(target,key){
      assert.ok(key!=='centerline'&&key!=='elevationProfile','Unexpected road load');
      return Reflect.get(target,key);
    },
  }));
  const options=seasonLayouts(directory,'2026');
  assert.deepEqual(searchTracks(options,'','2026').map(t=>t.id),options.map(t=>t.id));
  assert.equal(searchTracks(options,'巴林','2026')[0].id,'sepang-gp');
});
