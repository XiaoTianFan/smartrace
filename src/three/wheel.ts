import {indicatorMaterial,mountLCD} from './instrument';
import * as T from 'three';
import type {LapFrame} from '../model';

/** Live pedal lights on the wheel and the optional fixed dashboard. Values
 * come from the lap sampler. There is no inferred gear or engine-speed channel. */
export function mountDisplay(lcd:T.Object3D,steering:T.Object3D,dash?:T.Object3D){
  const leds=new T.InstancedMesh(new T.PlaneGeometry(.012,.012),indicatorMaterial(),15);
  leds.name='pedal-feedback';
  const m=new T.Matrix4();
  for(let i=0;i<15;i++)leds.setMatrixAt(i,m.makeTranslation((i-7)*.0091,.066,.030));
  steering.add(leds);
  const second=dash?new T.InstancedMesh(new T.PlaneGeometry(.016,.012),leds.material,15):undefined;
  if(second&&dash){
    second.name='console-feedback';
    for(let i=0;i<15;i++)second.setMatrixAt(i,m.makeTranslation((i-7)*.016,0,.0021));
    dash.add(second);
  }
  const display=mountLCD(lcd);
  const color=new T.Color();
  let lastSpeed=-1,lastSteer=NaN,lastBrake=-1,lastGas=-1;
  return (f:LapFrame)=>{
    const speed=Math.round(f.speedKph),angle=Math.round(f.steeringWheelDeg);
    const gas=Math.round(f.throttlePct),brake=Math.round(f.brakePct);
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
    display?.set(speed,angle,brake,gas);
  };
}
