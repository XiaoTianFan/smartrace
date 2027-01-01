import type { TrackDefinition } from '../model';

import calendar from '../data/grand-prix-calendar.json';

/** Round order by venue. 2027 is the published schedule only. Choosing a
 * season here never changes the vehicle generation or reference data. */
export type SeasonFilter='all'|'2025'|'2026'|'2027';
export const seasons:SeasonFilter[]=['all','2026','2025','2027'];
const rounds=new Map(seasons.slice(1).map(year=>[year,
  new Map(calendar[year as keyof typeof calendar].map((id,index)=>[id,index+1]))]));
export const roundNumber=(season:SeasonFilter,id:string)=>rounds.get(season)?.get(id);

export function seasonLayouts(tracks:TrackDefinition[],season:SeasonFilter){
  const order=rounds.get(season);
  return order?tracks.filter(t=>order.has(t.id)).sort((a,b)=>order.get(a.id)!-order.get(b.id)!):tracks;
}

/** Keep the extra line controls for the unnumbered kinks in Budapest
 * and Madrid out of the published turn counts. */
export function turnCount(track:TrackDefinition){
  return track.id==='hungaroring-gp'||track.id==='madrid-gp'?
    track.corners.filter(t=>/^T\d+$/.test(t.id)).length:track.corners.length;
}

const normalize=(value:string)=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/(202[567])年?/g,' $1 ').replace(/大奖赛|大獎賽|\b(?:f1|gp)\b/gu,' $& ')
  .replace(/(\d)(km|公里)/gu,'$1 $2').replace(/[^\p{L}\p{N}.]+/gu,' ').trim();

/** Venue aliases apply to every supported layout at that venue. */
const venueAliases:Record<string,string>={
  'albert-park-':'Australian Melbourne Albert Park F1 澳大利亚 澳洲 墨尔本 阿尔伯特公园 阿爾伯特公園 墨爾本',
  'shanghai-':'Chinese Jiading Shanghai International Circuit SIC F1 中国 中國 上海国际赛车场 上赛 上賽 上海國際賽車場',
  'suzuka-':'Japanese Mie 鈴鹿 铃鹿赛道 鈴鹿賽道 日本 F1',
  'bahrain-':'Bahrain Sakhir BIC 巴林 萨基尔 薩基爾 F1',
  'jeddah-':'Saudi Arabian Corniche Red Sea Saudi Arabia 吉达 吉達 沙特阿拉伯 沙烏地阿拉伯 F1',
  'miami-':'Miami International Autodrome Florida USA US Grand Prix 迈阿密 邁阿密 佛罗里达 美国 美國 F1',
  'imola-':'Imola Gran Premio dell Emilia Romagna Italy Italian San Marino 伊莫拉 艾米利亚 罗马涅 意大利 義大利 F1',
  'monaco-':'Monte Carlo Monaco Montecarlo 摩纳哥 摩納哥 蒙特卡洛 蒙地卡羅 F1',
  'barcelona-':'Catalan Gran Premio de Barcelona-Catalunya Spanish Montmeló Barcelona Spain 巴塞罗那 巴塞隆納 加泰罗尼亚 西班牙 F1',
  'montreal-':'Montréal Grand Prix du Canada Canadian Gilles Villeneuve Notre Dame Québec 蒙特利尔 蒙特婁 加拿大 吉勒 维伦纽夫 F1',
  'hungaroring-':'Budapest Hungarian Mogyoród Hungary 亨格罗林 亨格羅寧 布达佩斯 匈牙利 F1',
  'zandvoort-':'Dutch Holland Netherlands Zandvoort 赞德福特 贊德沃特 荷兰 荷蘭 F1',
  'monza-':'Italian Gran Premio d’Italia Milan Monza Brianza Italy 蒙扎 蒙札 米兰 意大利 義大利 F1',
  'madrid-':'IFEMA Spanish Madrid MADRING Valdebebas Spain 马德里 馬德里 西班牙 F1',
  'baku-':'Baku European Azerbaijan Old City 巴库 巴庫 阿塞拜疆 亞塞拜然 F1',
  'singapore-':'Singapore Marina Bay 4.940 4940m 新加坡 濱海灣 滨海湾 F1',
  'mexico-city-':'México City Gran Premio de la Ciudad de México Mexican Hermanos Rodriguez CDMX 墨西哥城 罗德里格斯兄弟 F1',
  'interlagos-':'Grande Prêmio de São Paulo Brazilian Brazil Interlagos 英特拉格斯 因特拉格斯 圣保罗 聖保羅 巴西 F1',
  'las-vegas-':'Las Vegas Nevada Strip USA US Grand Prix 拉斯维加斯 拉斯維加斯 美国 美國 F1',
  'lusail-':'Losail Lusail Doha Qatar Qatari 卢赛尔 洛赛尔 多哈 卡塔尔 卡達 F1',
  'portimao-':'Portimão Portimao Autódromo Internacional do Algarve Algarve AIA Portugal Portuguese GP F1 阿尔加维 阿爾加維 波尔蒂芒 波爾蒂芒 葡萄牙',
  'cota-':'COTA Austin Texas United States USA US Grand Prix F1 美洲 美洲赛道 美洲賽道 奥斯汀 奧斯汀 美国 美國',
  'brands-hatch-':'Brands Hatch Kent England United Kingdom UK Great Britain British GP historic F1 布兰兹哈奇 布蘭茲哈奇 布兰茨 英国 英國',
  'hockenheim-':'Hockenheim Hockenheimring Baden Württemberg Baden Wurttemberg Germany German GP F1 霍根海姆 霍根海姆赛道 霍肯海姆 德国 德國',
  'indy-':'Indy IMS Indianapolis Motor Speedway Indiana United States USA 印第安纳波利斯 印第安納波利斯 印地 印地安纳波利斯 美国 美國',
  'istanbul-':'Istanbul İstanbul Intercity TOSFED Turkey Türkiye Turkiye Turkish GP F1 伊斯坦布尔 伊斯坦堡 伊斯坦布爾 土耳其',
  'jarama-':'Jarama Circuito del Jarama RACE Madrid Spain Spanish GP historic F1 哈拉马 哈拉馬 加拉马 马德里 馬德里 西班牙',
  'mont-tremblant-':'Mont Tremblant MontTremblant St Jovite Saint Jovite Québec Quebec Canada Canadian GP historic F1 蒙特朗布朗 蒙特朗布兰 加拿大 魁北克',
  'red-bull-ring-':'Red Bull Ring Spielberg A1 Ring Austria Austrian GP Österreichring Osterreichring F1 红牛环 紅牛環 斯皮尔伯格 施皮尔贝格 奥地利 奧地利',
  'sepang-':'Sepang International Circuit SIC Malaysia Malaysian GP Kuala Lumpur F1 雪邦 雪邦国际赛车场 雪邦國際賽車場 马来西亚 馬來西亞 吉隆坡',
  'spa-francorchamps-':'Spa Francorchamps Belgium Belgian GP Ardennes F1 斯帕 斯帕弗朗科尔尚 斯帕-弗朗科尔尚 比利时 比利時 阿登',
  'yas-marina-':'Yas Marina Abu Dhabi UAE United Arab Emirates F1 亚斯码头 亞斯碼頭 亚斯湾 雅斯码头 阿布扎比 阿联酋 阿聯酋',
  'silverstone-':'Silverstone Northamptonshire England United Kingdom UK Great Britain British GP F1 银石 銀石 英国 英國',
};

// Compact labels keep the finder independent of the locale bundle and the
// per-layout data pages. The tests compare every label with the displayed name.
const namesZh:Record<string,string>={
  'indy-sport-historic':'印第安纳波利斯赛车场 — 历史跑车 / 摩托车公路赛道（2008–2013）',
  'indy-gp-historic':'印第安纳波利斯赛车场 — 大奖赛公路赛道（2008–2013）',
  'indy-scca-runoffs':'印第安纳波利斯赛车场 — SCCA Runoffs 公路赛道',
  'brands-hatch-gp':'布兰兹哈奇 — 大奖赛赛道',
  'cota-gp':'美洲赛道 — 大奖赛布局',
  'hockenheim-gp':'巴登－符腾堡霍根海姆赛道 — 大奖赛布局',
  'indy-f1-2000':'印第安纳波利斯赛车场 — F1 大奖赛赛道（2000–2007）',
  'istanbul-gp':'伊斯坦布尔公园 — 大奖赛赛道',
  'jarama-gp':'马德里哈拉马 RACE 赛道 — 完整大奖赛布局（1990 至今）',
  'mont-tremblant-gp':'蒙特朗布朗赛道 — 完整大奖赛布局',
  'portimao-gp':'阿尔加维国际赛道 — F1 大奖赛布局（2020–2021）',
  'red-bull-ring-gp':'红牛环 — 大奖赛赛道',
  'sepang-gp':'雪邦国际赛道 — 大奖赛布局',
  'silverstone-gp':'银石赛道 — 大奖赛布局',
  'spa-francorchamps-gp':'斯帕－弗朗科尔尚赛道 — 大奖赛布局',
  'yas-marina-gp':'亚斯码头赛道 — 大奖赛布局（2021 至今）',
  'yas-marina-gp-2009':'亚斯码头赛道 — 历史大奖赛布局（2009–2020，GRID 时代）',
  'albert-park-gp':'阿尔伯特公园大奖赛赛道',
  'shanghai-gp':'上海国际赛车场',
  'suzuka-gp':'铃鹿赛道',
  'bahrain-gp':'巴林国际赛车场',
  'jeddah-gp':'吉达滨海赛道',
  'miami-gp':'迈阿密国际赛车场',
  'imola-gp':'恩佐与迪诺·法拉利国际赛车场',
  'monaco-gp':'摩纳哥赛道',
  'barcelona-gp':'巴塞罗那-加泰罗尼亚赛道',
  'montreal-gp':'吉勒·维伦纽夫赛道',
  'hungaroring-gp':'亨格罗林',
  'zandvoort-gp':'赞德福特赛道',
  'monza-gp':'蒙扎国家赛车场',
  'madrid-gp':'马德里赛道',
  'baku-gp':'巴库城市赛道',
  'singapore-gp':'滨海湾街道赛道',
  'mexico-city-gp':'罗德里格斯兄弟赛道',
  'interlagos-gp':'若泽·卡洛斯·帕切赛道',
  'las-vegas-gp':'拉斯维加斯大道赛道',
  'lusail-gp':'卢赛尔国际赛车场',
};

const layoutAliases:Record<string,string>={
  'indy-f1-2000':'F1 USGP United States Grand Prix 2000 2007 原始 历史 歷史',
  'yas-marina-gp-2009':'original historic 2009 2020 原始 历史 歷史 GRID 年代',
  'yas-marina-gp':'revised 2021 现代 現代 新版',
  'indy-sport-historic':'运动 運動 摩托车 摩托車 历史 歷史',
  'indy-scca-runoffs':'全国总决赛 全國總決賽',
  'indy-gp-historic':'2008 2013 历史 歷史',
};

function aliasesFor(track:TrackDefinition):string{
  const venue=Object.entries(venueAliases).find(([prefix])=>track.id.startsWith(prefix))?.[1]||'';
  const years=seasons.filter(y=>roundNumber(y,track.id)).join(' ');
  return `${venue} ${layoutAliases[track.id]??''} ${years?'F1 Formula 1 Grand Prix '+years:''} 大奖赛 大獎賽 赛道 賽道 赛车 賽車 GP`;
}

function indexTrack(track:TrackDefinition){
  const names=[track.name,track.shortName,track.id,namesZh[track.id]??''].map(normalize);
  const km=track.lengthM/1000;
  const text=normalize([
    ...names,track.country,aliasesFor(track),km.toFixed(3),km.toFixed(2),'km 公里',
    ...(track.corners??[]).map(c=>c.label),
  ].join(' '));
  return {names,text};
}

// Build searchable text once per summary, only after the first keystroke.
const directory=new WeakMap<TrackDefinition,ReturnType<typeof indexTrack>>();

// Several countries have more than one venue. Keep the actual race first
// when a search by event name also matches another circuit's country or alias.
function raceHost(event:string,year:SeasonFilter){
  switch(event){
    case 'spanish':case 'spain':case 'espana':case 'gran premio de espana':case '西班牙':
      return year==='2025'?'barcelona-gp':'madrid-gp';
    case 'italian':case 'italy':case 'italia':case 'gran premio d italia':case '意大利':case '義大利':
      return 'monza-gp';
    case 'canadian':case 'canada':case '加拿大':return 'montreal-gp';
    case 'british':case 'great britain':case '英国':case '英國':return 'silverstone-gp';
    case 'united states':case 'usa':case 'us':case '美国':case '美國':return 'cota-gp';
  }
}

/** Search the visible directory without reading centreline or replay data. */
export function searchTracks(tracks:TrackDefinition[],query:string,season:SeasonFilter='all'):TrackDefinition[]{
  const normalized=normalize(query);
  if(!normalized)return tracks;
  const terms=normalized.split(' ');
  const year=seasons.find(y=>y!=='all'&&terms.includes(y))??season;
  const event=normalized.replace(/\b(?:202[567]|formula 1|f1|grand prix|gp)\b|大奖赛|大獎賽/gu,' ').replace(/\s+/g,' ').trim();
  // Typing a year on its own should yield the same order as the calendar tab.
  if(!event&&year!=='all')return seasonLayouts(tracks,year);
  const preferred=raceHost(event,year),spanishHost=raceHost('spain',year);
  // The 2026 Bahrain Grand Prix took place at Sepang. A plain Bahrain
  // search still finds Sakhir, as do the 2025 and 2027 calendar searches.
  const malaysia=year==='2026'||(year==='all'&&/malaysia|马来西亚|馬來西亞/u.test(normalized));
  const hits:{track:TrackDefinition;score:number}[]=[];
  for(const track of tracks){
    let entry=directory.get(track);
    if(!entry){entry=indexTrack(track);directory.set(track,entry);}
    const {names,text}=entry;
    let index=text;
    if(track.id==='sepang-gp'&&malaysia)index+=' gulf air bahrain in malaysia 巴林';
    if(track.id===spanishHost)index+=' gran premio de espana';
    if(!terms.every(term=>index.includes(term)))continue;
    const score=Number(names.includes(normalized))*16+Number(track.id===preferred)*8
      +Number(names.includes(event))*4+Number(names.some(name=>name.startsWith(event)))*2
      +Number(rounds.get(year==='all'?'2026':year)?.has(track.id));
    hits.push({track,score});
  }
  return hits.sort((a,b)=>b.score-a.score).map(result=>result.track);
}
