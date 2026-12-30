import {wingOpening} from '../model/straightMode';
import {lineSamples} from '../model/lineSeries';
import {Group,Vector3,MathUtils,type Object3D} from 'three';
import type {LapFrame,LapResult,VehicleProfile} from '../model';
import type {DrivePose} from './driveMath';
import type {RoadHeight} from './roadHeight';

// Visual per-wheel rates (N/m), combined anti-roll rate (Nm/rad), and
// limits of the authored wheel openings. These are tuning assumptions.
// They never modify the solver, racing line, lap clock or grip calculation.
const tuning={
  aeroFormula: {front:620000,rear:680000,bar:760000,travel:.008},
  touringRWD:  {front:192000,rear:218000,bar:295000,travel:.015},
  momentumFWD: {front:112000,rear:102000,bar:190000,travel:.021},
};

// Conservative contact points on the 2.924 m skid block, floor shoulders
// and GT splitter. Dimensions come from the Blender assets (metres).
// The four tyre patches can straddle a crest or miss it ahead of the nose.
function paired(x:number,y:number,z:number){
  return [new Vector3(x,y,z),new Vector3(-x,y,z)];
}
const underside={
  aeroFormula:[
    ...Array.from({length:7},(_,i)=>paired(.108,.021,-1.245+.485*i)).flat(),
    ...[-.45,.0,.45,.87,1.14].flatMap(z=>paired(.794,.045,z)),
    ...paired(.337,.041,1.876),
  ],
  touringRWD:[
    ...paired(.23,.046,-2.243),...paired(.58,.047,-2.201),...paired(.82,.052,-2.105),
    ...[-.73,-.16,.85].flatMap(z=>paired(.986,.042,z)),
    ...paired(.21,.046,1.985),
  ],
  momentumFWD:[],
};

export type Mount=ReturnType<typeof suspension>;

/** Attach the shell, seats, mirrors and column to one moving frame. The
 * four steering uprights remain children of the road frame, so dive,
 * roll and anti-roll forces cannot lift a wheel through its wing. */
export function suspension(group:Object3D){
  const frame=group.getObjectByName('Frame');
  if(!frame)return;
  const rates=tuning[frame.userData.profile as keyof typeof tuning];
  if(!rates)return;
  const names=['front-left','front-right','rear-left','rear-right'];
  const axles=names.map(name=>frame.getObjectByName(name+'-steering')!);
  // Ghost clones can be made while this car is already cornering. Keep
  // the bind pose in serialisable glTF metadata for independent travel.
  const base=axles.map(o=>new Vector3().fromArray(o.userData.rest??=o.position.toArray()));
  const halfFront=base[1].x,halfRear=base[3].x;
  const wheelbase=base[2].z-base[0].z;
  const body=frame.getObjectByName('Sprung-mass')??new Group();
  if(!body.parent){
    body.name='Sprung-mass';
    const moving=frame.children.filter(o=>!axles.includes(o));
    frame.add(body);
    for(const item of moving)body.add(item);
  }
  const point=new Vector3(),vertical=new Vector3();
  const heights=new Float64Array(4);
  const rollRate=2*(rates.front*halfFront**2+rates.rear*halfRear**2)+rates.bar;
  const limit=rates.travel;
  const probes=underside[frame.userData.profile as keyof typeof underside];
  const {clamp}=MathUtils;
  return {
    body,
    update(pose:DrivePose,lap:LapResult,f:LapFrame,surface:RoadHeight,vehicle:VehicleProfile,motion:boolean){
      // Vertical ray through each nominal patch, independent of the wheel's
      // spin phase. Convert a world-up displacement into the road basis.
      vertical.set(pose.right.y,pose.up.y,-pose.forward.y);
      for(let i=0;i<4;i++){
        const p=base[i];
        point.copy(pose.position).addScaledVector(pose.forward,-p.z).addScaledVector(pose.right,p.x);
        const y=surface(point.x,point.z,point.y);
        const lift=y===undefined?0:clamp(y-point.y,-.10,.10);
        heights[i]=lift*pose.up.y;
        axles[i].position.copy(p).addScaledVector(vertical,lift);
      }
      // Fit the road plane through the axle centres and the two crossfalls.
      const front=(heights[0]+heights[1])*.5,rear=(heights[2]+heights[3])*.5;
      const roadRoll=(heights[1]-heights[0])/(4*halfFront)+(heights[3]-heights[2])/(4*halfRear);
      let frontTravel=0,rearTravel=0,roll=0;
      if(motion){
        // Short, causal response to weight transfer. Sample in lap space so
        // pause, reverse driving, seeks and playback speeds agree exactly.
        const samples=lineSamples(lap),n=samples.length;
        const step=Math.min(3,f.speedMps*.021/Math.max(.2,f.segmentLengthM));
        let along=0,across=0;
        for(let j=0;j<7;j++){
          const u=n+f.progress*n-j*step;
          const i=Math.floor(u),v=u-i;
          const a=samples[i%n],b=samples[(i+1)%n],w=(7-j)/28;
          along+=w*MathUtils.lerp(a.longitudinalAccelMps2,b.longitudinalAccelMps2,v);
          across+=w*MathUtils.lerp(a.lateralAccelMps2,b.lateralAccelMps2,v);
        }
        const lever=vehicle.massKg*(vehicle.cgHeightM??.4);
        const transfer=along*lever/wheelbase;
        const reduction=vehicle.straightDownforceReduction??0;
        const wing=reduction?wingOpening(lap.trackId,lap.direction,f.trackSM,Math.abs(samples[2].canonicalSM-samples[1].canonicalSM)*n):0;
        const aero=.5*1.225*vehicle.downforceCoefficientAreaM2*(1-reduction*wing)*f.speedMps**2;
        const share=vehicle.frontAeroFraction??.5;
        frontTravel=(transfer-aero*share)/(2*rates.front);
        rearTravel=(-transfer-aero*(1-share))/(2*rates.rear);
        roll=-across*lever/rollRate;
        const peak=Math.max(Math.abs(frontTravel)+Math.abs(roll)*halfFront,
          Math.abs(rearTravel)+Math.abs(roll)*halfRear);
        if(peak>limit){
          const k=limit/peak;
          frontTravel*=k;rearTravel*=k;roll*=k;
        }
      }
      const a=front+frontTravel,b=rear+rearTravel;
      body.position.y=(a+b)*.5;
      body.rotation.set(Math.atan((a-b)/wheelbase),0,Math.atan(roadRoll+roll));
      if(probes.length){
        let rise=0;
        for(const v of probes){
          point.copy(v).applyQuaternion(body.quaternion).add(body.position)
            .applyQuaternion(pose.quaternion).add(pose.position);
          const y=surface(point.x,point.z,point.y);
          if(y!==undefined)rise=Math.max(rise,y+.004-point.y);
        }
        if(rise>0)body.position.y+=rise/Math.max(.8,pose.up.y);
      }
    },
  };
}
