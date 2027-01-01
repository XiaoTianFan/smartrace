import * as T from 'three';

/** Physical screen dimensions relative to the LCD anchor, in metres. */
export const panel={width:.14,height:.085,z:.0013} as const;

// One immutable glyph sheet per cockpit. The LCD takes seven scalars per
// update, including arbitrary jumps while seeking. LEDs are independent.
export function mountLCD(lcd:T.Object3D){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.fillStyle='#000';ctx.fillRect(0,0,1024,256);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';
  ctx.font='bold 112px monospace';
  for(let i=0;i<=10;i++)ctx.fillText(i===10?'°':String(i),44+88*i,64);
  ctx.font='bold 42px monospace';
  ['KM/H','LEFT','RIGHT','CTR','BRK','THR','DRS'].forEach((s,i)=>ctx.fillText(s,73+146*i,194));
  const sheet=new T.CanvasTexture(canvas);
  sheet.name='instrument glyphs';
  sheet.colorSpace=T.NoColorSpace;
  const display=new T.Vector4();
  const shift=new T.Vector3(1,0,0);
  const mat=new T.MeshBasicMaterial({map:sheet,toneMapped:false});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.display={value:display};
    shader.uniforms.shiftReading={value:shift};
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_pars_fragment>','#include <map_pars_fragment>\n'+lcdSource)
      .replace('#include <map_fragment>',lcdFragment);
  };
  const screen=new T.Mesh(new T.PlaneGeometry(panel.width,panel.height),mat);
  screen.userData.values=display;
  screen.userData.shift=shift;
  screen.name='lap-display';screen.position.z=panel.z;
  lcd.add(screen);
  return {values:display,shift};
}

// Coordinates are in panel units with the origin at the top left. Explicit
// derivatives avoid smearing adjacent glyphs when the wheel rotates.
const lcdSource=`
  uniform vec4 display;
  uniform vec3 shiftReading;
  vec2 ddx,ddy;
  float coverage(vec2 at,vec2 scale){
    vec2 unit=vec2(1./1024.,-1./256.);
    return textureGrad(map,vec2(0.,1.)+at*unit,ddx*scale*unit,ddy*scale*unit).r;
  }
  float labelAt(vec2 p,float id,float height){
    vec2 size=vec2(42./height);
    vec2 q=p*size;
    if(abs(q.x)>70.||abs(q.y)>40.)return 0.;
    return coverage(vec2(73.+146.*id,194.)+q,size);
  }
  float digitsAt(vec2 p,float n,float width,float height,float suffix){
    float count=n>=1000.?4.:n>=100.?3.:n>=10.?2.:1.;
    float col=p.x/width+(count+suffix)*.5;
    if(col<0.||col>=count+suffix||abs(p.y)>height*.55)return 0.;
    float place=count-1.-floor(col);
    float div=place>2.5?1000.:place>1.5?100.:place>.5?10.:1.;
    float digit=place<0.?10.:mod(floor(n/div),10.);
    vec2 size=vec2(67./width,112./height);
    return coverage(vec2(44.+88.*digit,64.)+vec2((fract(col)-.5)*67.,p.y*size.y),size);
  }
`;
const lcdFragment=`
  vec2 p=vec2(vMapUv.x,1.-vMapUv.y)*vec2(320.,194.);
  ddx=dFdx(p);ddy=dFdy(p);
  vec3 ice=vec3(.37,.62,.68),paper=vec3(.92,.99,.92);
  vec3 face=vec3(.002,.006,.009);
  if(p.y<14.){
    float cell=(p.x-4.)/20.8;
    float level=clamp((shiftReading.y-.68)*3.17,0.,1.);
    vec3 light=cell<6.?vec3(.05,1.,.31):cell<11.?vec3(1.,.105,.03):vec3(.15,.46,1.);
    if(cell>=0.&&cell<15.&&fract(cell)<.87&&p.y>3.)
      face+=floor(cell)+.5<15.*level?light:vec3(.016,.028,.035);
  }else if(p.y<124.){
    if(p.x<211.){
      face+=paper*digitsAt(p-vec2(105.,56.),display.x,display.x>=1000.?48.:60.,92.,0.);
      float steer=display.y;
      if(p.y>94.){
        face+=ice*labelAt(p-vec2(33.,109.),0.,20.);
        face+=ice*labelAt(p-vec2(103.,109.),steer>0.?1.:steer<0.?2.:3.,18.);
        face+=paper*digitsAt(p-vec2(171.,109.),abs(steer),13.,23.,1.);
      }
    }else if(p.x<316.&&p.y>19.&&p.y<120.){
      bool wing=shiftReading.z>.5;
      if(wing&&p.y>=91.){
        face+=vec3(.08,.87,1.)*(1.-labelAt(p-vec2(264.,106.),6.,27.));
      }else if(!wing||p.y<88.){
        float gear=digitsAt(p-vec2(264.,wing?54.:69.),shiftReading.x,wing?54.:65.,wing?84.:110.,0.);
        vec3 tint=mix(vec3(.72,.96,.16),vec3(1.,.43,.085),smoothstep(.958,.996,shiftReading.y));
        face+=tint*(1.-gear);
      }
    }
  }else{
    bool first=p.y<158.;
    float value=first?display.z:display.w;
    float h=p.y-(first?142.:173.);
    vec3 color=first?vec3(1.,.155,.067):vec3(.105,1.,.48);
    face+=color*labelAt(vec2(p.x-31.,h),first?4.:5.,23.);
    face+=color*digitsAt(vec2(p.x-281.,h),value,14.,24.,0.);
    float u=(p.x-63.)/177.;
    if(abs(h)<8.3&&u>=0.&&u<=1.){
      face+=u<value*.01?color:vec3(.015,.032,.042);
      face*=.84+.16*smoothstep(0.,.08,fract(10.*u));
    }
  }
  // Faint reflection along the upper edge of the antiglare cover.
  face+=vec3(.021,.027,.034)*pow(1.-vMapUv.x*.38,2.)*pow(vMapUv.y,4.);
  diffuseColor=vec4(face,1.);
`;

export function indicatorMaterial(){
  const mat=new T.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 lensUv;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        lensUv = uv*2.0-1.0;`);
    shader.fragmentShader='varying vec2 lensUv;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float d = length(lensUv);
        float activeLamp = step(.22,max(diffuseColor.r,diffuseColor.g));
        float disk=1.-smoothstep(.49,.625,d);
        float core=1.-smoothstep(.12,.54,d);
        diffuseColor.rgb *= .76 + .36*core;
        diffuseColor.rgb += activeLamp*(core*.20+vec3(.037,.032,.021));
        diffuseColor.a = max(disk,activeLamp*.5*(1.-smoothstep(.35,1.,d)));
      `);
  };
  return mat;
}
