import {indicatorMaterial,mountLCD} from './instrument';
import * as T from 'three';
import type {LapFrame,VehicleProfile} from '../model';
import {RevCounter} from '../audio/powertrain';

/** Pedals and steering use the solver. The shift strip and selected gear
 * use the same speed-based estimate as the replay microphones. */
export function mountDisplay(lcd:T.Object3D,steering:T.Object3D,dash:T.Object3D|undefined,
    vehicle:Pick<VehicleProfile,'id'|'maxSpeedKph'>){
  const panel=dash?.userData.panel as [number,number]|undefined;
  const diameter=panel ? .0098 : .012;
  const leds=new T.InstancedMesh(new T.PlaneGeometry(diameter,diameter),indicatorMaterial(),15);
  leds.name='pedal-feedback';
  const m=new T.Matrix4();
  for(let i=0;i<15;i++){
    const u=(i-7)/7;
    if(panel)m.makeTranslation(panel[0]*.816*u,panel[1]+.010-.006*u*u,.0141);
    else m.makeTranslation((i-7)*.0091,.066,.030);
    leds.setMatrixAt(i,m);
  }
  (panel&&dash?dash:steering).add(leds);
  const second=dash?new T.InstancedMesh(panel?indicatorPair(panel[0]+.012):new T.PlaneGeometry(.016,.012),leds.material,15):undefined;
  if(second&&dash){
    second.name='console-feedback';
    for(let i=0;i<15;i++){
      if(panel)m.makeTranslation(0,(i-7)*(panel[1]-.005)/7,.0141);
      else m.makeTranslation((i-7)*.016,0,.0021);
      second.setMatrixAt(i,m);
    }
    dash.add(second);
  }
  const display=mountLCD(lcd);
  const counter=new RevCounter(vehicle);
  const color=new T.Color();
  let lastSpeed=-1,lastSteer=NaN,lastBrake=-1,lastGas=-1;
  return (f:LapFrame,opening=0)=>{
    const speed=Math.round(f.speedKph),angle=Math.round(f.steeringWheelDeg);
    const gas=Math.round(f.throttlePct),brake=Math.round(f.brakePct);
    if(display){
      const {gear,rpm,box}=counter.sample(f);
      display.shift.set(gear,rpm/box.redline,opening);
    }
    if(speed===lastSpeed&&angle===lastSteer&&brake===lastBrake&&gas===lastGas)return;
    if(brake!==lastBrake||gas!==lastGas){
      const count=Math.round((brake>0?brake:gas)*.15);
      for(let i=0;i<15;i++){
        color.set(i>=count?0x203136:brake?0xff5022:i>11?0xebff91:0x56ffb9);
        leds.setColorAt(i,color);
      }
      leds.instanceColor!.needsUpdate=true;
      // Both bars share the instance attribute and use the same upload.
      if(second)second.instanceColor=leds.instanceColor;
    }
    lastSpeed=speed;lastSteer=angle;lastGas=gas;lastBrake=brake;
    display?.values.set(speed,angle,brake,gas);
  };
}

// A pair of lamps per instance mirrors the bar on both sides of the LCD.
// All three strips share one material, one colour update and two draws.
function indicatorPair(x:number) {
  const d=.0034;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(
    [-x,x].flatMap(u=>[u-d,-d,0,u+d,-d,0,u-d,d,0,u+d,d,0]),3));
  g.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,1,1,0,0,1,0,0,1,1,1],2));
  g.setIndex([0,1,2,1,3,2,4,5,6,5,7,6]);
  return g;
}
