import * as T from 'three';
import type {LapFrame} from '../model';

/** Live pedal lights on the wheel and the optional fixed dashboard. Values
 * come from the lap sampler. There is no inferred gear or engine-speed channel. */
export function mountDisplay(lcd:T.Object3D,steering:T.Object3D,dash?:T.Object3D){
  const leds=new T.InstancedMesh(new T.CircleGeometry(.00345,12),
    new T.MeshBasicMaterial({toneMapped:false}),15);
  leds.name='pedal-feedback';
  const m=new T.Matrix4();
  for(let i=0;i<15;i++)leds.setMatrixAt(i,m.makeTranslation((i-7)*.0091,.066,.030));
  steering.add(leds);
  const second=dash?new T.InstancedMesh(new T.BoxGeometry(.011,.007,.004),leds.material,15):undefined;
  if(second&&dash){
    second.name='console-feedback';
    for(let i=0;i<15;i++)second.setMatrixAt(i,m.makeTranslation((i-7)*.016,0,0));
    dash.add(second);
  }
  const canvas=typeof document!=='undefined'?document.createElement('canvas'):null;
  if(canvas){canvas.width=320;canvas.height=194}
  const ctx=canvas?.getContext('2d');
  const map=canvas&&ctx?new T.CanvasTexture(canvas):null;
  if(map){
    map.colorSpace=T.SRGBColorSpace;
    map.generateMipmaps=false;
    map.minFilter=T.LinearFilter;
    const screen=new T.Mesh(new T.PlaneGeometry(.14,.085),new T.MeshBasicMaterial({map,toneMapped:false}));
    screen.name='lap-display';
    screen.position.z=.0013;
    lcd.add(screen);
  }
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
    if(!ctx||!map)return;
    ctx.fillStyle='#071116';ctx.fillRect(0,0,320,194);
    ctx.textAlign='center';ctx.fillStyle='#f2fff8';ctx.font='bold 104px monospace';
    ctx.fillText(String(speed),105,92);
    ctx.fillStyle='#a4cbd3';ctx.font='bold 23px monospace';ctx.fillText('KM/H',105,118);
    ctx.fillStyle='#ecffe4';ctx.font='bold 34px monospace';ctx.fillText(Math.abs(angle)+'°',260,65);
    ctx.font='bold 22px monospace';ctx.fillStyle='#a4cbd3';ctx.fillText(angle>0?'LEFT':angle<0?'RIGHT':'CTR',260,97);
    for(let i=0;i<2;i++){
      const value=i?gas:brake,y=136+i*28;
      ctx.fillStyle=i?'#60ffb1':'#ff7851';ctx.fillText(i?'THR':'BRK',32,y+16);
      ctx.fillText(String(value),282,y+16);
      ctx.fillStyle='#21343b';ctx.fillRect(64,y,178,16);
      ctx.fillStyle=i?'#60ffb1':'#ff7851';ctx.fillRect(64,y,value*1.78,16);
    }
    map.needsUpdate=true;
  };
}
