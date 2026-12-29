import {weave} from './detail';
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {LapFrame} from '../model';

// All measurements in metres. The steering joint rotates the complete assembly,
// including display, paddles, thumb keys and the twelve o'clock witness mark.
export function buildWheel(root:T.Group,formula:boolean,compact:boolean){
  const leather=new T.MeshStandardMaterial({color:0x25272a,roughness:.86});
  const plate=new T.MeshStandardMaterial({color:0x292f36,metalness:.52,roughness:.31});
  if(typeof document!=='undefined'){
    leather.map=weave(true);leather.bumpMap=leather.map;leather.bumpScale=.00055;
    plate.map=weave();plate.roughnessMap=plate.map;
  }
  const alloy=new T.MeshStandardMaterial({color:0xbfc8ce,metalness:.88,roughness:.24});
  const black=new T.MeshStandardMaterial({color:0x090d12,roughness:.45});
  const accent=new T.MeshStandardMaterial({color:formula?0xd9ff46:compact?0xff6927:0x57e6fc,roughness:.44});
  const red=new T.MeshStandardMaterial({color:0xed3826});
  const blue=new T.MeshStandardMaterial({color:0x249cf8});
  const yellow=new T.MeshStandardMaterial({color:0xffbb23});
  const place=(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0)=>{
    const obj=new T.Mesh(g,m);obj.position.set(x,y,z);root.add(obj);return obj
  };
  const slab=(w:number,h:number,d:number,m:T.Material,x:number,y:number,z:number,r=.005)=>
    place(new RoundedBoxGeometry(w,h,d,3,r),m,x,y,z);
  const dial=(r:number,h:number,m:T.Material,x:number,y:number,z:number,n=32)=>
    place(new T.CylinderGeometry(r,r,h,n).rotateX(Math.PI/2),m,x,y,z);
  const radius=compact?.162:.158;
  if(!formula){
    place(new T.TorusGeometry(radius,.0205,24,144),leather);
    place(new T.TorusGeometry(radius,.0212,24,10,.12),accent).rotation.z=Math.PI/2-.06;
    for(let i=0;i<108;i++){
      const a=i*Math.PI/54;
      slab(.004,.0009,.001,accent,Math.sin(a)*(radius-.012),Math.cos(a)*(radius-.012),.0168,.0004).rotation.z=-a;
    }
    for(const s of [-1,1])slab(.026,.12,.016,plate,s*.032,-.1,0).rotation.z=s*.3;
  }else{
    for(const s of [-1,1]){
      const path=new T.CatmullRomCurve3([[.083,.067],[.134,.087],[.159,.058],[.154,-.02],[.14,-.078],[.08,-.066]].map(([x,y])=>new T.Vector3(x*s,y,.006)));
      place(new T.TubeGeometry(path,72,.022,24,false),leather);
      slab(.055,.018,.026,accent,s*.113,.081,.01).rotation.z=s*.24;
    }
  }
  slab(.216,.145,.034,plate,0,0,.004,.021);
  slab(.152,.084,.016,black,0,.012,.025,.01);
  for(const s of [-1,1]){
    slab(.04,.134,.009,alloy,s*.127,.016,-.039,.004).rotation.z=-s*.14;
    slab(.074,.053,.026,plate,s*.113,0,-.003);
    for(let j=0;j<3;j++){
      const x=s*(.088+(j===1?.023:0)),y=.048-j*.03;
      dial(.014,.008,black,x,y,.023);
      dial(.010,.012,[s===1?red:blue,yellow,accent][j],x,y,.029);
    }
    for(const y of [.062,-.056]){
      dial(.004,.003,alloy,s*.066,y,.022,16);
      dial(.002,.002,black,s*.066,y,.024,6);
    }
  }
  for(let i=-1;i<=1;i++){
    const x=i*.042;
    dial(.017,.008,black,x,-.046,.023);
    dial(.014,.011,[blue,alloy,red][i+1],x,-.046,.031,16);
    slab(.006,.024,.009,black,x,-.046,.039,.002).rotation.z=.52*i;
    for(let j=0;j<12;j++){
      const a=j*Math.PI/6;
      slab(.001,.003,.001,alloy,x+.018*Math.sin(a),-.046+.018*Math.cos(a),.022,.0003).rotation.z=-a;
    }
  }
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=180;
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;map.minFilter=T.LinearFilter;
  place(new T.PlaneGeometry(.142,.067),new T.MeshBasicMaterial({map,toneMapped:false}),0,.012,.034);
  let last='';
  return (f:LapFrame)=>{
    const speed=Math.round(f.speedKph),angle=Math.round(f.steeringWheelDeg);
    const pedal=f.brakePct>0?-Math.round(f.brakePct):Math.round(f.throttlePct);
    const signature=[speed,angle,pedal].join('/');
    if(last===signature)return;
    last=signature;
    ctx.fillStyle='#060b11';ctx.fillRect(0,0,384,180);
    ctx.fillStyle='#f6fff8';ctx.textAlign='center';ctx.font='bold 100px monospace';ctx.fillText(String(speed),116,120);
    ctx.font='bold 33px monospace';ctx.fillStyle='#bde5f3';ctx.fillText(Math.abs(angle)+'°',295,85);
    ctx.font='bold 22px monospace';ctx.fillText('KM/H',116,150);ctx.fillText(angle>0?'LEFT':angle<0?'RIGHT':'CTR',295,118);
    for(let i=0;i<16;i++){
      ctx.fillStyle=i<Math.round(Math.abs(pedal)*.16)?(pedal<0?'#ff5428':'#54ffa8'):'#20303b';
      ctx.fillRect(8+i*23,8,19,19);
    }
    ctx.fillStyle=pedal<0?'#ff6535':'#78ffbd';ctx.fillText((pedal<0?'BRK ':'THR ')+Math.abs(pedal),295,152);
    map.needsUpdate=true;
  }
}
