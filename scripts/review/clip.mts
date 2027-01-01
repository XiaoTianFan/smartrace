/** Optional review export. Each captured image is a new draw of the
 * production 3D scene. Only these telemetry captions are drawn in 2D. */
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCanvas,GlobalFonts} from '@napi-rs/canvas';
import {RevCounter} from '../../src/audio/powertrain';
import {paceProfile,type QualifyingBand} from '../../src/lib/paceProfile';
import type {LapResult,LapFrame,VehicleProfile,TrackDefinition} from '../../src/model';

export function captureClip(base:string,frames:number,spec:string,track:TrackDefinition,
                            car:VehicleProfile,lap:LapResult,w:number,h:number) {
  if(!base||!spec||!Number.isInteger(frames)||frames<=0||frames%2||w*9!==h*16||w%2||h%2)
    throw new Error('Supply one landscape 16:9 view with even dimensions and an even frame count.');
  if(car.id!=='aeroFormula'||lap.direction!=='forward')
    throw new Error('The Q3 overlay only applies to forward Formula laps.');
  const field:Record<string,QualifyingBand>=JSON.parse(readFileSync('src/data/qualifying-curves.json','utf8'));
  const reference=field[track.id]??field[track.id+'-2026'];
  if(!reference)throw new Error('No qualifying band for '+track.id);
  const q3=reference.speed[1],n=q3.length;
  const sim=paceProfile(lap,car,track.lengthM,'speed',n);
  const view=spec.split('_')[1]||'driver';
  if(!['driver','onboard','chase'].includes(view))throw new Error('Unknown review view '+view);
  const counter=new RevCounter(car);
  const gallery=Object.keys(JSON.parse(readFileSync('tools/season26/gallery.json','utf8')));
  const slot=gallery.indexOf(track.id)+1;
  const lime='#e1fa5f',blue='#87d6ff',white='#fbfdfc',panel='rgba(6,13,19,.89)';
  for(const [name,size,face] of [['barlow-condensed','700','SRtitle'],['ibm-plex-mono','600','SRmono']]){
    if(!GlobalFonts.registerFromPath('node_modules/@fontsource/'+name+'/files/'+name+'-latin-'+size+'-normal.woff',face))
      throw new Error('Install the web fonts before exporting');
  }
  const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
  const pixels=ctx.createImageData(w,h),rgb=new Uint8Array(w*h*4);
  ctx.scale(w/1280,h/720);
  const text=(msg:string,x:number,y:number,px:number,color=white,face='SRtitle',end=false)=>{
    ctx.font=px+'px '+face;ctx.textAlign=end?'right':'left';ctx.fillStyle=color;
    ctx.fillText(msg,x,y);
  };
  const rect=(x:number,y:number,width:number,height:number,color:string)=>{
    ctx.fillStyle=color;ctx.fillRect(x,y,width,height);
  };
  const circle=(x:number,y:number,r:number,color:string)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  };
  const points=lap.samples.filter((_,i)=>i%6===0);
  const span=(a:number[])=>[Math.min(...a),Math.max(...a)];
  const [x0,x1]=span(points.map(p=>p.x)),[y0,y1]=span(points.map(p=>p.y));
  const z=Math.min(158/(x1-x0),100/(y1-y0));
  const mx=(x:number)=>1157+(x-.5*(x0+x1))*z,my=(y:number)=>94-(y-.5*(y0+y1))*z;
  function hud(f:LapFrame){
    const {gear}=counter.sample(f);
    const pad=(n:number)=>String(n).padStart(2,'0');
    rect(28,28,302,87,panel);
    rect(28,28,96,25,lime);
    text('SmartRace',37,47,19,'#101619');
    text('FORMULA  /  '+view.toUpperCase(),138,47,14,white,'SRmono');
    ctx.font='39px SRtitle';
    const titleSize=Math.min(39,Math.floor(39*(slot?194:275)/ctx.measureText(track.shortName).width));
    text(track.shortName,39,98,titleSize);
    if(slot)text(pad(slot)+' / '+gallery.length,314,95,16,lime,'SRmono',true);
    rect(1062,28,190,132,'rgba(6,13,19,.76)');
    ctx.beginPath();
    for(const p of points)ctx.lineTo(mx(p.x),my(p.y));
    ctx.closePath();ctx.lineWidth=2.6;ctx.lineJoin='round';ctx.strokeStyle=white;ctx.stroke();
    circle(mx(f.x),my(f.y),8,'#091219');circle(mx(f.x),my(f.y),5.8,lime);
    rect(28,588,224,104,panel);
    for(const [i,pct] of [f.brakePct,f.throttlePct].entries()){
      const y=613+i*44;
      text(i?'THROTTLE':'BRAKE',42,y,19);
      text(Math.round(pct)+'%',238,y,16,white,'SRmono',true);
      rect(42,y+9,196,8,'#424a51');
      rect(42,y+9,1.96*pct,8,i?'#65e4ae':'#ff7453');
    }
    rect(832,588,420,104,panel);
    rect(1091,600,1,80,'#47525e');
    const u=f.progress*n, x=963;
    const at=(a:number[],s:number)=>{
      const k=Math.floor(s),i=(k+n)%n;
      return a[i]+(a[(i+1)%n]-a[i])*(s-k);
    };
    const y=(v:number)=>658-v*.152;
    rect(x-1,599,2,56,'#8996a5');
    for(const [values,colour] of [[q3,blue],[sim,lime]] as const){
      ctx.beginPath();
      for(let j=-118;j<=118;j+=2)ctx.lineTo(x+j,y(at(values,u+j/11.8)));
      ctx.lineWidth=2;ctx.strokeStyle=colour;ctx.stroke();
      circle(x,y(at(values,u)),3.8,colour);
    }
    text('SIM',845,680,17,lime);
    const label=field[track.id]?'Q3 MEDIAN':'2026 Q3 MEDIAN';
    text(label+'  '+Math.round(at(q3,u)),1079,680,16,blue,'SRmono',true);
    text(String(Math.round(f.speedKph)),1110,652,57);
    text('km/h',1114,678,17,white,'SRmono');
    rect(1198,604,39,52,lime);
    text(String(gear),1207,645,43,'#091219');
    text('GEAR',1238,678,15,white,'SRmono',true);
  }

  const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba',
    '-s',w+'x'+h,'-framerate','30','-i','pipe:0','-an',
    '-vf','scale=1280:720:flags=lanczos:out_color_matrix=bt709','-colorspace','bt709','-color_primaries','bt709',
    '-color_trc','bt709','-pix_fmt','yuv420p','-c:v','libx264',
    '-threads','1','-preset','fast','-crf','18','-movflags','+faststart',base+'.mp4'],{stdio:['pipe','inherit','inherit']});
  const closed=once(proc,'close');
  let first=NaN,count=0;
  return {
    async add(gl:WebGLRenderingContext,f:LapFrame){
      if(!count)first=f.timeS;
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgb);
      if(gl.getError())throw new Error('Readback failed');
      for(let i=0;i<h;i++)pixels.data.set(rgb.subarray(4*w*(h-i-1),4*w*(h-i)),i*4*w);
      ctx.putImageData(pixels,0,0);hud(f);
      if(!proc.stdin.write(Buffer.from(canvas.data())))await once(proc.stdin,'drain');
      count++;
    },
    async finish(){
      proc.stdin.end();
      const [code]=await closed;
      if(code!==0||count!==frames||!Number.isFinite(first))throw new Error('Incomplete clip');
      const meta={track:track.id,car:car.id,view,spec,first,count,w,h,lapS:lap.lapTimeS,n:reference.count};
      writeFileSync(base+'.json',JSON.stringify(meta)+'\n');
      console.log('Recorded',meta);
    },
  };
}
