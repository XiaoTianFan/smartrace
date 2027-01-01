import {LinkArrow} from './Icons';
import {useI18n} from '../i18n';
import {vehicleProfiles} from '../model/vehicles';
import sources from '../data/spec-sources.json';

type Evidence={mass:string;power:string;study:string;cost:string;links:[keyof typeof sources,string][]};

const evidence:Record<string,Evidence>={
  aeroFormula:{
    mass:'The 2023–25 reference cars and weight rules span 798–800 kg with the driver. The default adds 5 kg of fuel to the 2025 minimum.',
    power:'Across 22 qualifying laps from 2025, fitting full-throttle acceleration with an open wing gives about 627 kW at the wheels. The default uses 630 kW. The 2026 power split and active wings are different.',
    study:'On five 2025 circuits the default averaged 0.83 s of lap error. Fitting nine settings without each test circuit raised that to 1.08 s. The 2026 comparison uses the same car.',
    cost:'Red Bull estimates at least €15 million for a current car. These cars are team builds. The annual team cost cap covers much more than a car.',
    links:[['f1Build','Red Bull'],['weight25','FIA 2025'],['W15','Mercedes W15'],['engine','Formula 1']],
  },
  touringRWD:{
    mass:'Across 15 events the median minimum mass before driver was 1,352 kg in IMSA and 1,320 kg in SRO. For the AMG alone the medians were 1,352 and 1,350 kg. This car allows about 80 kg for driver and fuel.',
    power:'Published GT3 engine ratings span 404–430 kW across three makes. Applying a 0.87 net factor to the 416 kW median gives 362 kW at the wheels. Restrictions vary by event.',
    study:'In nine layouts the default averaged 0.94 s from the fastest laps. The 348 kW field fit averaged 1.06 s. On five layouts with speed readings, it reduced the average error from 7.45 to 5.10 km/h.',
    cost:'Customer car examples before tax include the 2022 Porsche GT3 R at €511,000 and the 2025 BMW M4 GT3 Evo at €578,000. Options and running costs vary.',
    links:[['pricePorsche','Porsche'],['bmwM4','BMW M'],['imsa','IMSA · VIR'],['sroSep25','SRO · Sepang'],['sroCota','SRO · COTA'],['AMG','AMG GT3']],
  },
  momentumFWD:{
    mass:'The Clio Cup V minimum with a driver rose from 1,110 kg in 2024 to 1,130 kg in 2025–26. The reference width includes the mirrors.',
    power:'The 2025 and 2026 guides list 200+ bhp. At 200 bhp, assuming 15% driveline losses gives about 127 kW at the front wheels.',
    study:'Across seven layouts, the 125 kW field fit reduced the average gap to the median from 0.92 to 0.71 s. The gap to the fastest laps grew from 0.51 to 0.56 s.',
    cost:'Cup GB listed €48,000 plus VAT for 2025. The 2026 order brochure lists €48,990 for the assembled car at the factory.',
    links:[['cupOrder26','Clio 2026'],['cupGBSpecs','Cup GB'],['cup','Clio Cup V'],['cup25','FFSA 2025'],['cup26','Clio Cup 2026']],
  },
};

export function VehicleEvidence({id}:{id:string}){
  const {t}=useI18n();
  const info=evidence[id],stock=vehicleProfiles.find(v=>v.id===id);
  if(!stock||!info)return null;
  return <details className="pace-explore vehicle-evidence">
    <summary className="pace-toggle">{t('How the default car was selected')}</summary>
    <p className="reference-title">{t(stock.name)} · {stock.massKg} kg · {stock.wheelPowerKw} kW</p>
    <p>{t(info.mass)}</p><p>{t(info.power)}</p>
    <p>{t('Tyre grip, aerodynamic loads and brake limits are model estimates.')}</p>
    <p>{t(info.study)}</p>
    <p>{t(info.cost)}</p>
    <div className="reference-links">
      <a href="/optimization/SmartRace-Physics-and-Racing-Lines.pdf" target="_blank" rel="noreferrer">{t('Physics and racing lines · PDF')} <LinkArrow/></a>
      {info.links.map(([key,name])=>
      <a key={key} href={sources[key]} target="_blank" rel="noreferrer">{name} <LinkArrow/></a>)}
      <a href="https://github.com/XiaoTianFan/smartrace/blob/master/docs/pace/README.md#choosing-representative-cars" target="_blank" rel="noreferrer">{t('Calibration study')} <LinkArrow/></a>
    </div>
  </details>;
}
