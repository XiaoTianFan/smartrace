/** A slower integration audit for the full reference collection. Run after
 * regenerating qualifying tables, changing channels or rebaking laps. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {gunzipSync} from 'node:zlib';
import {act,createElement} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {QualifyingProfile,type ProfileProps} from '../../src/components/QualifyingProfile';
import {ReplayReference,traceStation,traceReading,type ReplayTrace} from '../../src/components/ReplayReference';
import {tracks} from '../../src/data';
import qualifying from '../../src/data/qualifying.json';
import {driverChoices} from '../../src/lib/driverSections';
import {optimizationRecordFor} from '../../src/lib/optimizedDefaults';
import {qualifyingYears} from '../../src/lib/qualifyingYears';
import {replayPath,unpackReplay} from '../../src/lib/replayFile';
import {studyData} from '../../src/lib/studyData';
import {vehicleProfiles} from '../../src/model/vehicles';

test('every published qualifying channel retains its source, station and displayed values in 3D',async()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  const fields:Record<string,{year:string;curveYears?:string}>=qualifying;
  const total={tables:0,sources:0,channels:0,stations:0,bins:0,gaps:0};
  const unused=()=>assert.fail('Inspecting a channel must not change the lap');
  for(const [name,curve] of Object.entries(studyData.curves)){
    const next=name.endsWith('-2026'),id=name.replace(/-2026$/,'');
    const track=tracks.find(t=>t.id===id)!;
    const record=optimizationRecordFor(track,car,'forward')!;
    const bytes=gunzipSync(readFileSync('public'+replayPath(record)));
    const {lap}=unpackReplay(Uint8Array.from(bytes).buffer,track,car,record);
    const field=fields[id+'/'+car.id];
    let chart:ReactTestRenderer|undefined,hud:ReactTestRenderer|undefined;
    let pinned:{trace:ReplayTrace;bin:number}|undefined;
    const takePin=()=>{
      assert.ok(pinned,'Follow this channel in 3D did not supply a reading');
      const selection=pinned;
      pinned=undefined;
      return selection;
    };
    const props:ProfileProps={lap,stock:record.setup,length:track.lengthM,vehicle:car,
      year:next?'2026':field.curveYears??field.year,eraChanged:next,progress:0,paceSection:'',
      seasons:await qualifyingYears(id),onSeek:unused,onApplyDriver:unused,
      onWatch:(trace,p)=>{pinned={trace,bin:traceStation(p,trace.model.length)};}};
    const options=(label:string)=>chart!.root.findAllByProps({'aria-label':label})
      .flatMap(s=>s.findAllByType('option').map(o=>String(o.props.value)));
    const select=(label:string,value:string|number)=>act(async()=>{
      chart!.root.findByProps({'aria-label':label}).props.onChange({target:{value:String(value)}});
    });
    const value=(cls:string)=>hud!.root.findByProps({className:cls}).findByType('b').children.join('');
    try{
      await act(async()=>{chart=create(createElement(QualifyingProfile,props));});
      const years=options('Qualifying lap');
      const inputs=['0',...(next?[]:Object.keys(props.seasons??{}).map(y=>'field-'+y)),
        ...driverChoices(lap,next).map(d=>String(d.year))];
      assert.deepEqual(years.length?years:['0'],inputs,name);
      for(const year of inputs){
        if(years.length)await select('Qualifying lap',year);
        const channels=options('Telemetry channel');
        assert.ok(channels.includes('speed')&&channels.includes('braking')&&channels.includes('throttle'));
        for(const channel of channels){
          // A visible wheel option selects its own driver, so exercise it once, under that year.
          if(channel.startsWith('wheel-')&&channel!=='wheel-'+year)continue;
          const key=channel.startsWith('wheel-')?'wheel':channel;
          await select('Telemetry channel',channel);
          for(const fraction of [0,.45,.98]){
            const index=Math.round(fraction*curve.speed[1].length);
            await select('Comparison distance',index);
            const readings=chart!.root.findAllByProps({className:'pace-readings'})[0]
              .findAllByType('strong').map(t=>t.children.join('').replaceAll(' ','').replace('≈',''));
            await act(async()=>{chart!.root.findByProps({className:'pace-jump pace-watch'}).props.onClick();});
            const {trace,bin}=takePin();
            assert.equal(trace.channel,key);
            assert.equal(trace.lap,lap);
            assert.equal(bin,index);
            if(year.startsWith('field-'))assert.equal(trace.source,'Q3 '+year.slice(6));
            else if(Number(year))assert.ok(trace.source.endsWith(year));
            await act(async()=>{
              const nextFrame=createElement(ReplayReference,{trace,bin,remove:unused,inspect:unused});
              if(hud)hud.update(nextFrame);else hud=create(nextFrame);
            });
            assert.equal(value('trace-simulated')+trace.units,readings[0]);
            assert.equal(value('trace-source')+(trace.observed[index]==null?'':trace.units),readings[1]);
            total.stations++;
            if(fraction===0){
              assert.equal(trace.observed.length,trace.model.length);
              assert.equal(trace.model.length,curve.speed[1].length);
              assert.ok(trace.model.every(Number.isFinite));
              for(const values of [trace.model,trace.observed])for(const v of values){
                const display=traceReading(trace.channel,v);
                if(display==='—'){assert.equal(v,null);total.gaps++;}
                else assert.ok(Number.isFinite(v)&&!Object.is(Number(display),-0));
              }
              total.bins+=trace.model.length;
              total.channels++;
            }
          }
        }
        total.sources++;
      }
      total.tables++;
    }finally{
      await act(async()=>{chart?.unmount();hud?.unmount();});
    }
  }
  console.log('Chart and cockpit',JSON.stringify(total));
});
