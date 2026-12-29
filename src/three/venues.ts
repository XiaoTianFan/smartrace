import * as T from 'three';
import {type GeometrySample, type TrackDefinition} from '../model';
import {surfacePoint} from './driveMath';

type Tree='pine_tree_01'|'tree_small_02'|'fir_tree_01'|'island_tree_01';
type Venue={tree:Tree;density:number;dry:boolean;kerb:string;stands:string;pitLength:number;landmark:string;hills:number};
function park(tree:Tree,density:number,dry:boolean,kerb:string,stands:string,pitLength:number,landmark:string,hills:number):Venue{
  return {tree,density,dry,kerb,stands,pitLength,landmark,hills}
}
const pine='pine_tree_01',fir='fir_tree_01',oak='island_tree_01',gum='tree_small_02';
const indy=park(oak,.23,false,'#2071b4','#496078',500,'pagoda',0);
export const venues:Record<string,Venue>={
  'indy-sport-historic':indy,'indy-gp-historic':indy,'indy-scca-runoffs':indy,'indy-f1-2000':indy,
  'brands-hatch-gp':park(oak,.91,false,'#cd2029','#bc343d',160,'lodge',37),
  'cota-gp':park(oak,.29,true,'#ce2130','#294879',345,'tower',29),
  'hockenheim-gp':park(pine,.86,false,'#308cd2','#4578bd',290,'stadium',8),
  'istanbul-gp':park(gum,.36,true,'#cf2e32','#3687ad',340,'canopy',55),
  'jarama-gp':park(pine,.53,true,'#cc2424','#b7b8b2',184,'control',39),
  'mont-tremblant-gp':park(fir,1,false,'#d13422','#59795b',95,'lodge',110),
  'portimao-gp':park(gum,.32,true,'#cc2424','#c74438',370,'wave',69),
  'red-bull-ring-gp':park(fir,.78,false,'#e12e20','#3667a4',320,'wing',125),
  'sepang-gp':park(gum,.71,false,'#ce172b','#668829',430,'petals',42),
  'silverstone-gp':park(oak,.18,false,'#292c30','#3762ae',385,'wing',6),
  'spa-francorchamps-gp':park(fir,.98,false,'#ce2a22','#c53835',285,'ridge',120),
  'yas-marina-gp':park(gum,.10,true,'#14bcc6','#2cb8c9',380,'marina',0),
  'yas-marina-gp-2009':park(gum,.10,true,'#17a9c8','#27b5d6',380,'marina',0)
};

export function imageMap(name:string,refresh:()=>void){
  const map=typeof document==='undefined'?new T.Texture():new T.TextureLoader().load('/drive/'+name+'.webp',refresh);
  map.name=name;map.colorSpace=T.SRGBColorSpace;
  return map;
}

function surface(mesh:T.Mesh,map:T.Texture,scale:number,color:string){
  const g=mesh.geometry,position=g.getAttribute('position'),uv=[];
  for(let i=0;i<position.count;i++){
    uv.push(position.getX(i)/scale,(mesh.name==='ground'?position.getY(i):position.getZ(i))/scale);
  }
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  mesh.material=new T.MeshStandardMaterial({map,color,roughness:.92,side:T.DoubleSide});
  mesh.receiveShadow=true;
}

// A coarse distance field supplies surrounding relief. Vertices close to a
// roadway stay below its surveyed edges, including the lower of adjacent roads.
function buildTerrain(ground:T.Mesh,samples:GeometrySample[],relief:number){
  const base=ground.geometry as T.PlaneGeometry;
  const w=base.parameters.width-900,d=base.parameters.height-900;
  const grid=new T.PlaneGeometry(w,d,Math.ceil(w/24),Math.ceil(d/24));
  const pos=grid.attributes.position;
  const refs=samples.filter((_,i)=>i%12===0);
  const lowest=ground.position.y;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+ground.position.x,z=ground.position.z-pos.getY(i);
    let close=Infinity,low=Infinity,nearest=lowest;
    for(let j=0;j<refs.length;j++){
      const p=refs[j],ds=(x-p.x)**2+(z+p.y)**2;
      if(ds<close){close=ds;nearest=p.elevationM}
      if(ds<52*52)low=Math.min(low,p.elevationM-Math.abs(Math.sin(p.bankRad))*(Math.max(p.widthRightM,p.widthLeftM)+3));
    }
    const distance=Math.sqrt(close);
    const ridges=.58+.16*Math.sin(x*.019+z*.008)+.13*Math.cos(z*.027-x*.004)+.08*Math.sin(x*.057+z*.064)+.05*Math.sin(z*.12);
    const blend=T.MathUtils.smoothstep(distance,55,325);
    const high=nearest-1.45+relief*blend*ridges;
    const h=low===Infinity?high:Math.min(high,low-1.35);
    pos.setZ(i,h-lowest);
  }
  grid.computeVertexNormals();ground.geometry=grid;base.dispose();
}

export function dressCircuit(group:T.Group,track:TrackDefinition,samples:GeometrySample[],reverse:boolean,refresh:()=>void){
  const v=venues[track.id]??indy;
  const asphalt=imageMap('road',refresh),terrain=imageMap(v.dry?'dry':'grass',refresh);
  const find=(name:string)=>group.getObjectByName(name) as T.Mesh;
  const ground=find('ground');
  if(find('ground-verges'))buildTerrain(ground,samples,v.hills);
  (ground.material as T.Material).dispose();
  surface(ground,terrain,26,v.dry?'#e5d6bf':'#96e39a');
  if(find('ground-verges'))surface(find('ground-verges'),terrain,18,v.dry?'#e5d6bf':'#96e39a');
  surface(find('road'),asphalt,7.6,'#babec2');
  surface(find('shoulders'),asphalt,9,'#898b89');
  const road=find('road').material as T.MeshStandardMaterial;
  road.roughness=.76;road.bumpMap=asphalt;road.bumpScale=.006;
  const line=find('racing-line');
  line.material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.77,depthWrite:false,side:T.DoubleSide,toneMapped:false});
  const n=samples.length,sign=reverse?-1:1;
  const point=(m:number)=>samples[(Math.round(m/track.lengthM*n)*sign%n+n)%n];
  const at=(p:GeometrySample,x:number,h:number)=>surfacePoint(p,sign*x,h);
  const edge=(p:GeometrySample,s:number)=>(s*sign>0?p.widthLeftM:p.widthRightM);
  const layer=new T.Group();layer.name='venue-'+track.id;group.add(layer);
  const shape=new T.BoxGeometry();
  const paint=new T.MeshStandardMaterial({roughness:.68});
  const glazing=new T.MeshStandardMaterial({roughness:.16,metalness:.63});
  const wall=imageMap('wall',refresh);
  const masonry=new T.MeshStandardMaterial({map:wall,roughness:.87});
  const trees=new T.MeshBasicMaterial({map:imageMap(v.tree,refresh),alphaTest:.44,side:T.DoubleSide});
  const plant=new T.PlaneGeometry();
  const batches=new Map<T.Material,{matrices:T.Matrix4[];colors:T.Color[]}>();
  const dummy=new T.Object3D();
  function emit(mat:T.Material,color:string,w:number,h:number,d:number){
    let batch=batches.get(mat);
    if(!batch){batch={matrices:[],colors:[]};batches.set(mat,batch)}
    dummy.scale.set(w,h,d);dummy.updateMatrix();
    batch.matrices.push(dummy.matrix.clone());batch.colors.push(new T.Color(color));
  }
  function block(p:GeometrySample,x:number,y:number,w:number,h:number,d:number,color:string,mat:T.Material=paint,tilt=0){
    dummy.position.copy(at(p,x,y));
    dummy.rotation.set(0,Math.atan2(-p.tangentX*sign,p.tangentY*sign),tilt,'YXZ');
    emit(mat,color,w,h,d);
  }
  // Index nearby road spans once. A stand or tree must clear *both* sides of hairpins.
  const grid=new Map<string,GeometrySample[]>();
  for(let i=0;i<n;i+=4){
    const p=samples[i],key=Math.floor(p.x/40)+','+Math.floor(p.y/40);
    const entries=grid.get(key)??[];entries.push(p);grid.set(key,entries);
  }
  function clear(pos:T.Vector3,r:number){
    const x=Math.floor(pos.x/40),y=Math.floor(-pos.z/40);
    for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){
      for(const p of grid.get(a+','+b)??[]){
        if((pos.x-p.x)**2+(pos.z+p.y)**2<(r+Math.max(p.widthLeftM,p.widthRightM))**2)return false;
      }
    }
    return true;
  }
  let seed=track.id.split('').reduce((a,c)=>a*31+c.charCodeAt(0)|0,7);
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const pit=v.pitLength;
  for(let m=0;m<track.lengthM;m+=6){
    const p=point(m),q=point(Math.min(m+6,track.lengthM));
    const straight=m<pit*.65||m>track.lengthM-pit*.35;
    for(const s of [-1,1]){
      const x=s*(edge(p,s)+4.7),a=at(p,x,.16),b=at(q,s*(edge(q,s)+4.7),.16);
      if(clear(a,2.25)&&clear(b,2.25)){
        const delta=b.clone().sub(a);
        dummy.position.lerpVectors(a,b,.5);
        dummy.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),delta.clone().normalize());
        emit(masonry,straight?'#e5e3da':'#c3c5c1',.34,1.65,delta.length()+.04);
        dummy.position.y+=.84;
        emit(paint,straight?v.stands:'#777f83',.37,.09,delta.length()+.05);
        if(straight||m%24===0)block(p,x,1.76,.095,3.6,.095,'#58636c');
        if(straight){
          for(let k=0;k<6;k++){
            dummy.position.lerpVectors(a,b,.5).y+=1.2+k*.415;
            dummy.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),delta.clone().normalize());
            emit(paint,'#58636c',.019,.022,delta.length()+.03);
          }
        }
      }
      if(straight||rand()>v.density)continue;
      const offset=s*(edge(p,s)+12+rand()*43);
      const height=(v.tree===fir||v.tree===pine?15:7)*(1+rand()*.75);
      if(!clear(at(p,offset,0),height*.45))continue;
      const tint=rand()>.5?'#adbca4':'#dae2ca';
      for(let j=0;j<2;j++){
        dummy.position.copy(at(p,offset,height*.5-2.75));
        dummy.rotation.set(0,m+j*Math.PI/2,0);
        emit(trees,tint,height*(v.tree===gum?.64:1),height,1);
      }
    }
  }
  // Pit complex, spectator terraces and venue-specific rooflines.
  const pitSide=track.id.startsWith('indy')?1:-1;
  for(let m=-Math.floor(pit*.35);m<pit*.65;m+=10){
    const p=point(m),s=pitSide,x=s*(edge(p,s)+18);
    const high=v.landmark==='lodge'?5:10;
    if(clear(at(p,x,0),9)){
      block(p,x,high/2-1,13,high+2,10.08,'#d8d8d2',masonry);
      block(p,x-s*6.7,high-.9,.65,2.5,10.1,'#6e96b2',glazing);
      block(p,x-s*6.55,2,.31,4.3,8.7,'#343e44');
      block(p,x-s*6.88,4.25,.6,.36,10.1,v.stands);
      block(p,x-s*7,high+.6,1.8,.27,10.12,'#f5f5ee');
      for(const k of [-3,0,3])block(point(m+k),x-s*7.04,high-.9,.18,2.6,.16,'#d2d6d8');
      const lift=v.landmark==='wing'?Math.abs((m+200)%90-45)*.13:v.landmark==='wave'?Math.sin(m*.05)*1.6+2:0;
      block(p,x,high+1.1+lift,16,.5,10.45,'#dedfe4',paint,s*.08);
      if(lift)block(p,x,high+.8+lift/2,12,lift+.4,10.1,'#638291',glazing);
    }
    const tx=-s*(edge(p,-s)+20);
    if(!clear(at(p,tx,0),11))continue;
    block(p,tx-s*7,5,1,17,10.1,'#aeafb1',masonry);
    for(let j=0;j<12;j++){
      const cx=tx+s*(6-j);
      block(p,cx,1.45+j*.68,1.15,.82,10.1,'#b5b5ae');
      block(p,cx,2+j*.68,.61,.42,9.65,j%4===0?'#d7d8da':v.stands);
    }
    block(p,tx,13.45,19,.31,10.15,'#f4f2ee',paint,s*(v.landmark==='petals'?.29:.11));
    block(p,tx+s*9.4,14.46,.27,.61,10.15,v.stands);
  }
  const start=point(0);
  for(const s of [-1,1])block(start,s*(edge(start,s)+3.65),3.8,.55,7.8,1,'#505a61');
  block(start,(edge(start,1)-edge(start,-1))*.5,7.1,edge(start,1)+edge(start,-1)+8,1.9,.85,'#18242e');
  for(let k=-2;k<=2;k++){
    block(start,k*.77,5.67,.68,1,.54,'#17191b');
    for(const row of [5.42,5.86])block(start,k*.77,row,.32,.32,.6,'#782b24');
  }
  // Print both gantry faces in travel order, without a mirrored reverse label.
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=144;
    const c=canvas.getContext('2d');
    if(c){
      c.fillStyle='#111820';c.fillRect(0,0,1536,144);
      c.fillStyle=v.stands;c.fillRect(0,125,1536,19);
      c.fillStyle='#d8f266';c.font='italic 900 73px sans-serif';c.fillText('SMARTPLAY',35,92,498);
      c.fillStyle='white';c.textAlign='right';c.font='bold 65px sans-serif';
      c.fillText(track.shortName.toUpperCase(),1500,91,895);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      const board=new T.Mesh(new T.PlaneGeometry(edge(start,1)+edge(start,-1)+7.8,1.86),new T.MeshBasicMaterial({map,toneMapped:false}));
      board.position.copy(at(start,(edge(start,1)-edge(start,-1))*.5,7.1));
      const facing=new T.Vector3(-start.tangentX,0,start.tangentY);
      board.position.addScaledVector(facing,.46);
      board.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),facing);
      layer.add(board);
    }
  }
  for(let i=0;i<16;i++){
    const m=-10-i*8,p=point(m),x=(i%2?1:-1)*2.7;
    block(p,x,.014,2.58,.014,.14,'#e8e8df');
    for(const s of [-1,1])block(point(m-.54),x+s*1.24,.013,.1,.014,1.05,'#e8e8df');
  }
  // Multi-tier Indianapolis control tower, Austin observation mast and other silhouettes.
  const tower=point(pit*.38),tx=pitSide*(edge(tower,pitSide)+31);
  if(clear(at(tower,tx,0),13)){
    const count=v.landmark==='pagoda'?9:v.landmark==='tower'?16:v.landmark==='marina'?7:3;
    for(let j=0;j<count;j++){
      const w=v.landmark==='tower'?4:19-j*.96;
      block(tower,tx,2+j*3.7,w,3.75,w*.85,'#688598',glazing);
      block(tower,tx,3.8+j*3.7,w+4,.53,w+1,'#dadfe1');
      if(v.landmark==='tower')block(tower,tx+4,2+j*3.7,1.8,4,4,'#da2725');
    }
    block(tower,tx,3.7*count+3,.21,7,.21,'#adb8ba');
  }
  if(v.landmark==='marina'){
    for(let m=0;m<track.lengthM;m+=70){
      const p=point(m);
      for(const s of [-1,1]){
        const x=s*(edge(p,s)+9);
        if(!clear(at(p,x,0),4))continue;
        block(p,x,9,.24,22,.24,'#a3a8ad');block(p,x,20,3,1,.6,'#fff7d2');
      }
    }
  }
  for(const [mat,batch] of batches){
    const mesh=new T.InstancedMesh(mat===trees?plant:shape,mat,batch.matrices.length);
    batch.matrices.forEach((matrix,i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,batch.colors[i])});
    mesh.name=mat===trees?'tree-lines':'circuit-structures';
    mesh.castShadow=true;mesh.receiveShadow=mat!==trees;layer.add(mesh);
  }
  layer.updateMatrixWorld(true);
  layer.traverse(obj=>{obj.matrixAutoUpdate=false;obj.matrixWorldAutoUpdate=false});
  return v;
}
