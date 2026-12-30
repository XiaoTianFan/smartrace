import test from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {trackOptimizationFingerprint} from '../src/model/optimizationCatalog';
import {vehicleProfiles} from '../src/model/vehicles';
import {localBank,surfaceHeight} from '../src/model/crossfall';
import {buildTrackGeometry,defaultLineSetup,simulateLap} from '../src/model/engine';
import {auditTrajectory} from '../src/model/optimizationValidation';
import {packCatalog} from '../scripts/pack-catalog';
import {expandCatalog} from '../src/lib/trackWire';
import {surfacePoint} from '../src/three/driveMath';

const sepang=tracks.find(t=>t.id==='sepang-gp')!;
const at=5147;
const close=(a:number,b:number,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,`${a} ≠ ${b}`);

test('the post-2016 Sepang surface separates track limits from runoff',()=>{
  assert.ok(sepang.centerline.every(p=>p.widthLeftM===8 && p.widthRightM===8));
  const packed=packCatalog([sepang]);
  assert.ok(!Array.isArray(packed[0].centerline));
  const [track]=expandCatalog(packed);
  assert.deepEqual(track,sepang);
  const flatAcross={...sepang,centerline:sepang.centerline.map(p=>({...p,crossfallRate1pm:0}))};
  assert.notEqual(trackOptimizationFingerprint(flatAcross),trackOptimizationFingerprint(sepang));
  const front=buildTrackGeometry(track,'forward').samples[at];
  const back=buildTrackGeometry(track,'reverse').samples[track.lengthM-at];
  assert.ok(front.bankRad<0 && front.crossfallRate1pm!>0);
  close(surfaceHeight(front,8)-surfaceHeight(front,-8),.64,2e-6);
  close(localBank(front.bankRad,-8,front.crossfallRate1pm),0,2e-7);
  for(const d of [-8,-4,0,4,8]){
    const h=surfaceHeight(front,d);
    const slope=(surfaceHeight(front,d+.0001)-surfaceHeight(front,d-.0001))/.0002;
    close(h,surfacePoint(front,d).y);
    close(h,surfaceHeight(back,-d));
    close(-Math.atan(slope),localBank(front.bankRad,d,front.crossfallRate1pm));
    close(Math.atan(slope),localBank(back.bankRad,-d,back.crossfallRate1pm));
  }
  const off=buildTrackGeometry(track,'forward',{includeBanking:false}).samples[at];
  close(surfaceHeight(off,-7),surfaceHeight(off,7));
  close(surfaceHeight(off,-7),off.elevationM);
});

test('the bank, height, forces and steering follow the local path in either direction',()=>{
  const car=vehicleProfiles.find(v=>v.id==='aeroFormula')!;
  for(const direction of ['forward','reverse'] as const){
    const setup=defaultLineSetup(direction);
    const road=buildTrackGeometry(sepang,direction);
    const lap=simulateLap(sepang,car,setup);
    const audit=auditTrajectory(sepang,car,lap);
    assert.ok(audit.passed,JSON.stringify(audit));
    let curved=0;
    for(const [i,section] of road.samples.entries()){
      if(!section.crossfallRate1pm)continue;
      const p=lap.samples[i];
      const d=p.lineOffsetM;
      close(p.elevationM,section.elevationM-d*Math.tan(section.bankRad)+.5*d*d*section.crossfallRate1pm);
      close(Math.tan(p.bankRad),Math.tan(section.bankRad)-d*section.crossfallRate1pm);
      curved++;
    }
    assert.ok(curved>100 && curved<220);
  }
});
