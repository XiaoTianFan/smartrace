import {addTreeLines} from './canopy';
import {installWindows,mapWindows} from './windowBay';
import {groundLight} from './groundLight';
import {attachExposure} from './roadExposure';
import {attachContact} from './roadContact';
import {circuitAir,ridgeMaterial} from './relief';
import {airAxis,lightFor} from './atmosphere';
import {lightLenses} from './floodlights';
import {driveUrl} from '../lib/driveUrl';
import * as T from 'three';
import {tracks} from '../data';
import {buildTrackGeometry,type GeometrySample,type TrackDefinition} from '../model';
import {disposeGroup,loadModel} from './assets';

export function imageMap(name:string,refresh:()=>void,linear=false){
  const file=name.includes('.')?name:name+'.webp';
  const map=typeof document==='undefined'?new T.Texture():new T.TextureLoader().load(driveUrl('/drive/'+file),refresh);
  map.name=name;map.colorSpace=linear?T.NoColorSpace:T.SRGBColorSpace;
  return map;
}

/** Optional user-supplied elevation: interpolate the vertical difference on
 * nearby centerline segments. The signed offset and banking remain intact. */
function heightCorrection(track:TrackDefinition){
  const base=tracks.find(t=>t.id===track.id);
  if(!base||base.elevationProfile===track.elevationProfile)return;
  const old=buildTrackGeometry(base,'forward').samples;
  const next=buildTrackGeometry(track,'forward').samples;
  const dz=Float32Array.from(old,(p,i)=>next[i].elevationM-p.elevationM);
  const grid=new Map<number,GeometrySample[]>();
  const crossings=new Set<number>();
  const key=(x:number,z:number)=>Math.floor(x/32)*8192+Math.floor(z/32);
  for(let i=0;i<old.length;i+=4){
    const p=old[i];
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const k=key(p.x+a*32,p.y+b*32);
      const list=grid.get(k);
      if(!list){grid.set(k,[p]);continue}
      // At 4 m sampling, two nearly coincident points on roads more than
      // 4 m apart vertically indicate separate decks in this search cell.
      if(!crossings.has(k)&&list.some(q=>Math.abs(q.elevationM-p.elevationM)>4&&
          (q.x-p.x)**2+(q.y-p.y)**2<25))crossings.add(k);
      list.push(p);
    }
  }
  const far=old.filter((_,i)=>i%40===0);
  return (x:number,y:number,originalHeight?:number)=>{
    const k=key(x,y),near=grid.get(k)??far;
    const level=originalHeight!==undefined&&crossings.has(k)?originalHeight:undefined;
    let best=Infinity,p=near[0];
    for(const q of near){
      // One vertical metre separates decks more reliably than a metre
      // across a lane. Cap its weight for scenery above either road.
      const penalty=level===undefined?0:9*Math.min(25,(q.elevationM-level)**2);
      const d=(x-q.x)**2+(y-q.y)**2+penalty;
      if(d<best){p=q;best=d}
    }
    const t=(x-p.x)*p.tangentX+(y-p.y)*p.tangentY;
    const u=(p.index+t+old.length*2)%old.length,i=Math.floor(u);
    return T.MathUtils.lerp(dz[i],dz[(i+1)%old.length],u-i);
  };
}

// The UVs of horizontal surfaces are functions of their authored position.
// Reconstruct them in the vertex stage. The racing-line dust and panel
// joints have independent UVs, so their own texture coordinates stay intact.
function planarSurface(mat:T.MeshStandardMaterial,metres:number,paint:boolean){
  const key=mat.customProgramCacheKey();
  const previous=mat.onBeforeCompile.bind(mat);
  mat.customProgramCacheKey=()=>key+'-projection-'+metres+(paint?'-mix':'');
  mat.onBeforeCompile=(shader,renderer)=>{
    previous(shader,renderer);
    const scale=paint?'(panelUV.x<.1 ? floor((1.-panelUV.y)*100.+.5)*.1 : 3.1)':metres.toFixed(3);
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      float roadScale = ${scale};
      vec2 projectedUV = vec2(0.,1.) + position.xz / roadScale;
      ${T.ShaderChunk.uv_vertex.replace(/\b(?:MAP_UV|NORMALMAP_UV)\b/g,'projectedUV')}
    `);
  };
}

function sceneryMaterial(key:string,texture:(key:string,linear?:boolean)=>T.Texture,desert:boolean,panels=false){
  if(key==='Crowd'||key==='Fronds'){
    const leaves=key==='Fronds';
    const map=texture(leaves?'fronds':'terrace');map.flipY=false;
    if(leaves)map.wrapS=map.wrapT=T.ClampToEdgeWrapping;
    return new T.MeshBasicMaterial({name:key,map,vertexColors:true,alphaTest:leaves?.36:.44,side:T.DoubleSide});
  }
  const m=new T.MeshStandardMaterial({name:key,side:T.DoubleSide,vertexColors:true,roughness:.84});
  switch(key){
    case 'Drive':
      m.map=texture('clean_asphalt');
      m.normalMap=texture('clean_asphalt_normal',true);m.normalScale.set(.43,.43);
      m.aoMap=texture('rubber.png',true);m.aoMap.channel=1;m.aoMap.wrapS=T.ClampToEdgeWrapping;
      // Rubber deposits affect reflected sunlight as well as ambient light.
      // The second UV set follows the dry line, independently of study edits.
      m.color.setRGB(.814,.957,1.155);
      m.roughness=.81;
      m.aoMapIntensity=.37;
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>
            float deposit = clamp(1.0 - texture2D(aoMap, vAoMapUv).r, 0.0, 0.74);
            // Keep an irregular aggregate at road scale and a second,
            // non-aligned variation at the scale of resurfaced patches.
            vec2 patchUv = mat2(.178,.037,-.037,.178)*vMapUv;
            float aggregate=clamp((sampledDiffuseColor.g-.063)*6.,-.19,.28);
            float uneven=clamp((texture2D(map,patchUv).g-.063)*4.2,-.14,.16);
            diffuseColor.rgb *= max(0.28, 1.05 - 1.26*deposit)*(1.+aggregate+uneven);`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = clamp(roughnessFactor-.44*deposit+.14*aggregate+.26*uneven,.42,.91);`);
      };
      break;
    case 'Pasture':case 'Ground':case 'Bank':
      m.map=texture(desert?'dry':'grass_ground');m.roughness=.96;break;
    case 'Stones':
      m.map=texture('stadium_limestone_gravel_floor');m.roughness=.96;break;
    case 'Runoff':
      m.map=texture('asphalt_pit_lane');m.color.setRGB(1.26,1.69,2.24);break;
    case 'Paint':
      m.map=texture('clean_asphalt');m.color.setScalar(10.9);
      m.normalMap=texture('clean_asphalt_normal',true);m.normalScale.set(.41,.41);m.roughness=.68;
      m.customProgramCacheKey=()=>panels?'kerb-panels-v1':'flat-paint';
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          // Worn asphalt flecks break up the uniformly colored paint.
          float chip = 1.-smoothstep(.019,.052,sampledDiffuseColor.g);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.049,.054,.057),.88*chip);
        `);
        if(!panels)return;
        shader.vertexShader='attribute vec2 panelUV; varying vec2 panel;\n'+shader.vertexShader
          .replace('#include <begin_vertex>','#include <begin_vertex>\npanel = panelUV;');
        shader.fragmentShader='varying vec2 panel;\n'+shader.fragmentShader
          .replace('#include <map_fragment>',`#include <map_fragment>
            // The kerb follows the real geometry. Fine seams and wear
            // fade when a pixel covers more than a fraction of a wedge.
            float row = (1. - panel.y) * 36.;
            float footprint = max(.001, fwidth(row));
            float kerb = step(.1, panel.x);
            float across = clamp((panel.x-.125)/.75, 0., 1.);
            float joint = .5 - abs(fract(row)-.5);
            float seam = kerb * (1.-smoothstep(.006,.018+footprint*.45,joint))
                         * min(1.,.025/footprint) * (1.-smoothstep(.08,.36,footprint));
            float edge = 1.-smoothstep(.01,.092,min(across,1.-across));
            // The inner shoulder collects tyre rubber, while the outside
            // has exposed aggregate at the joint with the runoff.
            float rake = 1.-smoothstep(.02,.46,across);
            float grain = clamp((.067-sampledDiffuseColor.g)*14.,-.2,.58);
            float wear = kerb * clamp(.19*rake + .14*edge + grain*(.26+edge),0.,.67);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.05,.054,.056), wear) * (1.-.52*seam);`)
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
            roughnessFactor = clamp(roughnessFactor+.19*seam+.13*wear-.14*kerb*rake,.43,.87);`);
      };
      break;
    case 'Concrete':
      m.map=texture('wall');m.color.setScalar(1.6);break;
    case 'Enamel':
      m.polygonOffset=true;m.polygonOffsetUnits=-2;m.polygonOffsetFactor=-1;m.roughness=.68;break;
    case 'Seats':
      m.map=texture('seating.png');m.color.setScalar(1.58);break;
    case 'Wire':
      m.alphaMap=texture('mesh.png',true);m.alphaTest=.05;m.transparent=true;m.opacity=.70;m.depthWrite=false;m.forceSinglePass=true;
      m.metalness=.38;break;
    case 'Guard':case 'TyreWall':case 'Cushion':
      m.map=texture(key==='Guard'?'rail':key==='TyreWall'?'tyrestack':'pads');
      m.map.flipY=false;m.map.wrapT=T.ClampToEdgeWrapping;
      if(key==='Guard'){m.metalness=.18;m.roughness=.57}
      else if(key==='Cushion'){m.color.setScalar(1.46);m.roughness=.62}
      break;
    case 'Steel':
      m.metalness=.53;m.roughness=.46;break;
    case 'Glass':
      // Façade strips can sit 30 mm off the wall. With an 84 mm near
      // plane one 24-bit depth step already spans 64 mm at 300 m.
      m.polygonOffset=true;m.polygonOffsetUnits=-1;
      m.metalness=.62;m.roughness=.2;break;
    case 'Water':
      m.normalMap=texture('clean_asphalt_normal',true);m.normalScale.set(.22,.19);
      m.metalness=.67;m.roughness=.24;break;
    case 'Neon':
      // Bake the palette into the mesh. One draw for all luminous signs in
      // a sector, with no extra light sources or runtime texture lookups.
      m.polygonOffset=true;m.polygonOffsetUnits=-2;
      m.emissive.set(0xffffff);m.emissiveIntensity=1.5;
      m.onBeforeCompile=shader=>{
        const label='#include <emissivemap_fragment>';
        shader.fragmentShader=shader.fragmentShader.replace(label,label+'\n totalEmissiveRadiance *= vColor.rgb;');
      };
      break;
    case 'Lamp':
      m.emissive.set(0xffece6);m.emissiveIntensity=2.7;break;
  }
  return m;
}

export async function loadCircuit(track:TrackDefinition,refresh:()=>void,source?:ArrayBuffer){
  const scene=await loadModel(source??'/drive/circuits/'+track.id+'.glb');
  try{
    const meta=scene.getObjectByName('Circuit')?.userData;
    if(!meta||meta.layout!==track.id||Math.abs(meta.lengthM-track.lengthM)>.01)throw new Error('Circuit layout mismatch');
    scene.name='venue-'+track.id;
    const correct=heightCorrection(track);
    const materials=new Map<string,T.Material>(),textures=new Map<string,T.Texture>();
    function texture(name:string,linear=false){
      let m=textures.get(name);
      if(!m){
        m=imageMap(name,refresh,linear);
        m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=name==='clean_asphalt'?8:4;
        textures.set(name,m);
      }
      return m;
    }
    // Imported height profiles can move the ground relative to the
    // buildings. Only project a baked field onto its authored surface.
    const sun=correct?undefined:groundLight(track.id,texture);
    const expose=attachExposure(scene);
    const sunlight=airAxis(track.id);
    const floodlit=lightFor(track.id).floodlit;
    const contact=attachContact(scene,floodlit);
    const replaced=new Set<T.Material>();
    let windows=0,towers=0;
    scene.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      const key=o.name.split('-')[0];
      const metres=Number(o.userData.surfaceMetres);
      if(metres>0&&o.geometry.getAttribute('uv')){
        o.geometry.setAttribute('uv1',o.geometry.getAttribute('uv'));
        o.geometry.deleteAttribute('uv');
      }
      let mat=materials.get(key);
      if(!mat){
        if(key==='Relief'){
          const cover=texture('terrain/'+track.id);
          cover.flipY=false;cover.wrapS=cover.wrapT=T.ClampToEdgeWrapping;cover.anisotropy=1;
          mat=ridgeMaterial(cover,meta.compositeExtentM,sunlight);
        }else mat=sceneryMaterial(key,texture,meta.landscape==='desert',!!o.geometry.getAttribute('uv1'));
        if(metres>0&&mat instanceof T.MeshStandardMaterial){
          if(key==='Paint'&&!o.geometry.getAttribute('normal'))mat.flatShading=true;
          planarSurface(mat,metres,key==='Paint');
          if(mat.map)expose(mat);
        }
        if(mat instanceof T.MeshStandardMaterial&&['Drive','Ground','Pasture','Stones','Runoff','Paint'].includes(key)){
          sun?.(mat);
          contact(mat);
        }
        if(floodlit&&mat instanceof T.MeshStandardMaterial){
          if(['Facade','Roof','Tower','Bank','Water','Bark','Fronds','Steel'].includes(key))mat.color.multiplyScalar(.4);
          if(key==='Lamp')mat.emissive.set(0xe1edff);
          if(key==='Neon')mat.emissiveIntensity=2.2;
        }
        materials.set(key,mat);
      }
      if(key==='Paint'&&o.geometry.getAttribute('uv1')){
        o.geometry.setAttribute('panelUV',o.geometry.getAttribute('uv1'));
      }
      if(key==='Glass'){
        windows+=mapWindows(o.geometry);
        towers+=o.geometry.userData.towerFaces;
      }
      replaced.add(o.material);o.material=mat;
      if(key==='Relief'){
        o.geometry.computeBoundingSphere();
        o.frustumCulled=false;
        o.renderOrder=5;
        if(correct){
          const p=o.geometry.attributes.position;
          const delta=correct(0,0);
          // At the shared edge use exactly the local road offset. Continue
          // with a common datum in the surrounding hills away from the joins.
          for(let i=0;i<p.count;i++){
            const x=p.getX(i),y=-p.getZ(i);
            const m=T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(y)),4500,6500);
            p.setY(i,p.getY(i)+(m===1?delta:T.MathUtils.lerp(correct(x,y),delta,m)));
          }
          o.geometry.computeBoundingSphere();
        }
        return;
      }
      if(key==='Drive')o.name='road';
      o.receiveShadow=!['Glass','Lamp','Neon','Wire'].includes(key);
      o.castShadow=['Facade','Fronds','Bark','Roof','Bridge','Steel','Glass','Tower','Cushion','Concrete','Guard','TyreWall'].includes(key);
      if(o instanceof T.InstancedMesh){
        if(correct){
          // Move a planted tree as a rigid object. Its geometry is shared by
          // all placements, including the other batches of this grove.
          const transform=new T.Matrix4();
          for(let i=0;i<o.count;i++){
            o.getMatrixAt(i,transform);
            const e=transform.elements;
            e[13]+=correct(e[12],-e[14]);
            o.setMatrixAt(i,transform);
          }
          o.instanceMatrix.needsUpdate=true;
        }
        o.computeBoundingSphere();
        return;
      }
      if(correct){
        // Imported elevations can move scenery outside its authored bounds.
        if(o.userData.ranges){
          const a=o.userData.ranges;
          for(let j=0;j<a.length;j+=8){a[j+3]=-1e4;a[j+6]=1e4}
        }
        const p=o.geometry.attributes.position;
        for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+correct(p.getX(i),-p.getZ(i),p.getY(i)));
        o.geometry.computeVertexNormals();o.geometry.computeBoundingBox();
      }
      o.geometry.computeBoundingSphere();
    });
    const glazing=materials.get('Glass');
    if(windows&&glazing instanceof T.MeshStandardMaterial)installWindows(glazing,texture('interiors'),floodlit,towers>0);
    if(floodlit&&meta.floodlights)scene.add(lightLenses(meta.floodlights,correct));
    replaced.forEach(m=>m.dispose());
    if(!scene.getObjectByName('road'))throw new Error('Circuit road missing');
    const foliage=addTreeLines(scene,{tree:meta.tree,grove:meta.grove},correct,texture);
    if(foliage)circuitAir(foliage,sunlight);
    for(const [key,mat] of materials){
      if(mat instanceof T.MeshStandardMaterial||mat instanceof T.MeshBasicMaterial){
        circuitAir(mat,sunlight,key==='Ground'&&!!meta.reliefStepM,
          floodlit&&(key==='Neon'||key==='Glass'));
      }
    }
    scene.updateMatrixWorld(true);
    scene.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false});
    return scene;
  }catch(error){disposeGroup(scene);throw error}
}
