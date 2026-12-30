import type {LapFrame,LapResult,TrackDefinition,VehicleProfile} from '../model';
import type {DrivingCamera} from '../components/ViewModeControls';
import type {Mix} from './mix';
import {Contact,Surface,unit} from './surface';
import {RevCounter} from './powertrain';

export interface ListeningAngle {azimuth:number;elevation:number;zoom:number}
export interface ReplayInput {
  track:TrackDefinition;
  vehicle:VehicleProfile;
  lap:LapResult;
  frame:LapFrame;
  baseline:LapFrame;
  showBaseline:boolean;
  view:DrivingCamera|'map';
  rate:number;
  orbit?:ListeningAngle;
}

export interface SoundFrame {
  profile:number;gear:number;rpm:number;speed:number;gas:number;brake:number;
  scrub:number;weight:number;spin:number;
  paintL:number;paintR:number;kerbL:number;kerbR:number;looseL:number;looseR:number;
  rubberL:number;rubberR:number;frontJoint:number;rearJoint:number;
  crowdL:number;crowdR:number;wallL:number;wallR:number;bounceL:number;bounceR:number;
  rivalLevel:number;rivalRpm:number;rivalPan:number;rivalLoad:number;
  cabin:number;wind:number;exhaust:number;distance:number;orientation:number;across:number;
  snap:boolean;
  mix:Mix;
}

export function smooth(lo:number,hi:number,x:number){
  const t=unit((x-lo)/(hi-lo));
  return t*t*(3-2*t);
}

/** A live instrument for the current car. Reuse all telemetry objects on
 * the UI side. The worklet receives only the scalars it can actually play. */
export class Microphones {
  private readonly motor:RevCounter;
  private readonly other:RevCounter;
  private readonly left=new Contact();
  private readonly right=new Contact();
  private readonly packet={} as SoundFrame;
  private previous?:LapResult;
  private time=0;
  constructor(vehicle:VehicleProfile) {
    this.motor=new RevCounter(vehicle);
    this.other=new RevCounter(vehicle);
  }
  sample(input:ReplayInput,settings:Mix,surface?:Surface,force=false):SoundFrame {
    const {frame:f,lap,baseline:b,orbit,view}=input;
    const out=this.packet;
    const delta=f.playbackTimeS-this.time;
    const elapsed=delta<-.5*lap.lapTimeS?delta+lap.lapTimeS:delta;
    out.snap=force||lap!==this.previous||elapsed<-.001||elapsed>.33*input.rate+.03;
    this.previous=lap;this.time=f.playbackTimeS;
    out.mix=settings;
    const {gear,rpm,box}=this.motor.sample(f);
    out.profile=box.index;out.gear=gear;out.rpm=rpm;
    out.speed=f.speedMps;out.gas=unit(f.throttlePct*.01);out.brake=unit(f.brakePct*.01);
    const a=f.friction;
    // Lateral and longitudinal demand are normalized by the actual
    // friction circle. They are not the percentages on the two pedals.
    const lateral=a?.total.lateral??f.lateralAccelMps2/13.5;
    const loaded=a?.utilization??Math.hypot(lateral,out.brake);
    const outside=unit(Math.abs(lateral));
    out.weight=Math.min(1,Math.max(-1,lateral)); // Left turn loads the right.
    out.scrub=(.14*outside+.86*smooth(.72,1,loaded)*smooth(.41,1.01,outside))*smooth(3,12,out.speed);
    const axle=input.vehicle.drivetrain==='FWD'?a?.front:a?.rear;
    out.spin=out.gas*smooth(.885,1.02,axle?.utilization??loaded)*smooth(.24,.84,axle?.longitudinal??0);
    const l=this.left,r=this.right;
    if(surface)surface.sample(f,box,lap.direction,l,r);
    else{l.clear();r.clear()}
    // A few centimetres of white paint, rough aggregate off the rubbered
    // groove, and a true rib strike have different signatures.
    out.paintL=l.paint+.18*unit(1.5-l.margin);
    out.paintR=r.paint+.18*unit(1.5-r.margin);
    out.kerbL=l.rib;out.kerbR=r.rib;
    out.looseL=l.loose+.62*l.gravel;out.looseR=r.loose+.62*r.gravel;
    out.rubberL=l.rubber;out.rubberR=r.rubber;
    // Indianapolis has a seven-course brick strip at s = 0. At racing
    // speed a front tyre can cross it entirely between two video frames.
    // Schedule each axle on the audio clock, including across the lap seam.
    out.frontJoint=out.rearJoint=1;
    if(input.track.id.startsWith('indy-')&&out.speed>3&&input.rate>0){
      const n=input.track.lengthM;
      const along=f.canonicalSM>n*.5?f.canonicalSM-n:f.canonicalSM;
      const distance=lap.direction==='reverse'?along-7*.1306:-along;
      if(Math.abs(distance)<55){
        const v=out.speed*input.rate;
        out.frontJoint=(distance-box.halfBase)/v;
        out.rearJoint=(distance+box.halfBase)/v;
      }
    }
    out.crowdL=l.audience;out.crowdR=r.audience;
    out.wallL=l.distance;out.wallR=r.distance;
    out.bounceL=l.reflection;out.bounceR=r.reflection;

    const open=box.index===0,driver=view==='driver',mount=view==='onboard',map=view==='map';
    const around=view==='orbit'&&orbit;
    const heading=around?around.azimuth:0;
    const direction=Math.cos(heading);
    out.orientation=direction;
    out.across=Math.sin(heading);
    // Listener inside a saloon, in an open cockpit, or outside at a
    // moving camera. A front orbit hears more induction than exhaust.
    out.cabin=driver?(open?.3:1):mount?(open?.08:.78):map?.14:0;
    out.wind=driver?(open?.82:.24):mount?(open?1:.36):map?.33:.61;
    out.exhaust=driver?.36:mount?.54:around?.55+.37*direction:map?.61:1;
    out.distance=driver||mount?1:around?.69+.06*unit(around.zoom-1)-.06*Math.sin(around.elevation):map?.7:.88;

    // The baseline is a second physical source only while separated.
    // Use relative radial velocity for Doppler, including an opposing
    // leg of a hairpin, and distance in three dimensions at crossovers.
    out.rivalLevel=out.rivalRpm=out.rivalLoad=out.rivalPan=0;
    if(input.showBaseline&&settings.opponent>0&&b!==f){
      const x=b.x-f.x,y=b.y-f.y,z=b.elevationM-f.elevationM;
      const d2=x*x+y*y+z*z;
      if(d2>5.76&&d2<22500){
        const d=Math.sqrt(d2),c=Math.cos(f.headingRad),s=Math.sin(f.headingRad);
        const forward=(x*c+y*s)/d,right=(x*s-y*c)/d;
        const other=(x*Math.cos(b.headingRad)+y*Math.sin(b.headingRad))/d;
        const closing=f.speedMps*forward-b.speedMps*other;
        const doppler=343/(343-Math.max(-95,Math.min(95,closing)));
        out.rivalLevel=smooth(2.4,5.7,d)*(1-smooth(95,150,d))*Math.min(1,6/d)*(.98-.25*out.cabin);
        out.rivalRpm=this.other.sample(b).rpm*doppler;
        out.rivalLoad=unit(b.throttlePct*.01);
        out.rivalPan=Math.max(-1,Math.min(1,(right*direction+forward*out.across)*1.48));
      }
    }
    return out;
  }
}
