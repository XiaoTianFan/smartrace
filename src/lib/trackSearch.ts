import type { TrackDefinition } from '../model';

const normalize=(value:string)=>value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}.]+/gu,' ').trim();

/** Venue aliases apply to every supported layout at that venue. */
const venueAliases:Record<string,string>={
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

function aliasesFor(track:TrackDefinition):string{
  const venue=Object.entries(venueAliases).find(([prefix])=>track.id.startsWith(prefix))?.[1]||'';
  const layout=track.id==='indy-f1-2000'?'F1 USGP United States Grand Prix 2000 2007 原始 历史 歷史':track.id==='yas-marina-gp-2009'?'original historic 2009 2020 原始 历史 歷史 GRID 年代':track.id==='yas-marina-gp'?'revised 2021 现代 現代 新版':track.id==='indy-sport-historic'?'运动 運動 摩托车 摩托車 历史 歷史':track.id==='indy-scca-runoffs'?'全国总决赛 全國總決賽':track.id==='indy-gp-historic'?'2008 2013 历史 歷史':'';
  return `${venue} ${layout} 大奖赛 大獎賽 赛道 賽道 赛车 賽車 GP`;
}

/** All query words may match the full name, venue aliases or layout identifier. */
export function searchTracks(tracks:TrackDefinition[],query:string):TrackDefinition[]{
  const normalizedQuery=normalize(query);
  const terms=normalizedQuery.split(/\s+/).filter(Boolean);
  if(!terms.length)return tracks;
  const rank=(track:TrackDefinition)=>Number(normalize(track.name).startsWith(normalizedQuery))*4
    +Number(normalize(track.shortName).startsWith(normalizedQuery))*2+Number(normalize(track.id).startsWith(normalizedQuery));
  return tracks.filter(track=>{
    const index=normalize(`${track.name} ${track.shortName} ${track.id} ${track.country} ${aliasesFor(track)} ${(track.lengthM/1000).toFixed(2)} km`);
    return terms.every(term=>index.includes(term));
  }).sort((a,b)=>rank(b)-rank(a));
}
