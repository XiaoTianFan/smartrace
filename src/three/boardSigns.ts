import * as T from 'three';
import {surfaceHeight} from '../model/crossfall';
import type {DistanceBoard} from '../lib/distanceBoards';
import type {ActivationBoard} from '../lib/activationMarks';
import {fitBoard} from './boardFit';
import barrierClearance from './boardSpace.json';

type Board = DistanceBoard | ActivationBoard;
type Legend = number | ActivationBoard['legend'];
const space:Record<string,Record<string,number>>=barrierClearance;
const digits=new Set([50,100,150,200,250]);

// Original condensed lettering. Triangulate ink and white together so the
// distant face cannot clip the numbers as the depth buffer loses precision.
function letter(value:string,dx:number){
  const path=new T.Path();
  const curves: T.Vector2[][]=[];
  if(value==='1'){
    path.moveTo(-.143,.245).lineTo(-.015,.336).lineTo(.072,.336)
      .lineTo(.072,-.335).lineTo(-.042,-.335).lineTo(-.042,.193).lineTo(-.143,.126);
  }else if(value==='2'){
    path.moveTo(-.19,.128).bezierCurveTo(-.19,.414,.198,.408,.198,.164)
      .bezierCurveTo(.198,.058,.143,-.01,.071,-.085)
      .lineTo(-.066,-.231).lineTo(.194,-.231).lineTo(.194,-.335)
      .lineTo(-.19,-.335).lineTo(-.19,-.229).lineTo(.004,-.011)
      .bezierCurveTo(.134,.13,.091,.232,.006,.232)
      .bezierCurveTo(-.052,.232,-.079,.193,-.079,.128);
  }else if(value==='5'){
    path.moveTo(.171,.336).lineTo(-.167,.336).lineTo(-.185,-.043).lineTo(-.082,-.043)
      .bezierCurveTo(-.04,.021,.087,.019,.087,-.086)
      .lineTo(.087,-.157).bezierCurveTo(.087,-.265,-.085,-.269,-.085,-.151)
      .lineTo(-.195,-.151).bezierCurveTo(-.195,-.412,.197,-.412,.197,-.157)
      .lineTo(.197,-.075).bezierCurveTo(.197,.077,.066,.139,-.071,.077)
      .lineTo(-.064,.236).lineTo(.171,.236);
  }else if(value==='D'){
    path.moveTo(-.18,.335).lineTo(.005,.335)
      .bezierCurveTo(.143,.335,.194,.268,.194,.144).lineTo(.194,-.144)
      .bezierCurveTo(.194,-.271,.136,-.335,.005,-.335).lineTo(-.18,-.335);
    const centre=new T.Path().moveTo(-.07,.225).lineTo(.006,.225)
      .bezierCurveTo(.056,.225,.078,.191,.078,.139).lineTo(.078,-.139)
      .bezierCurveTo(.078,-.197,.055,-.225,.006,-.225).lineTo(-.07,-.225);
    curves.push(path.getPoints(6),centre.getPoints(6));
  }else if(value==='R'){
    path.moveTo(-.181,.335).lineTo(.005,.335)
      .bezierCurveTo(.142,.335,.189,.273,.189,.13)
      .bezierCurveTo(.189,.03,.167,-.02,.101,-.058)
      .lineTo(.2,-.335).lineTo(.072,-.335).lineTo(-.012,-.084)
      .lineTo(-.068,-.084).lineTo(-.068,-.335).lineTo(-.181,-.335);
    const centre=new T.Path().moveTo(-.068,.225).lineTo(.009,.225)
      .bezierCurveTo(.059,.225,.075,.196,.075,.127)
      .bezierCurveTo(.075,.044,.058,.022,.009,.022).lineTo(-.068,.022);
    curves.push(path.getPoints(6),centre.getPoints(6));
  }else if(value==='S'){
    path.moveTo(.185,.145).bezierCurveTo(.185,.413,-.188,.407,-.188,.153)
      .bezierCurveTo(-.188,-.067,.077,-.029,.077,-.155)
      .bezierCurveTo(.077,-.276,-.075,-.263,-.075,-.134).lineTo(-.19,-.134)
      .bezierCurveTo(-.19,-.412,.194,-.408,.194,-.149)
      .bezierCurveTo(.194,.063,-.073,.044,-.073,.154)
      .bezierCurveTo(-.073,.263,.072,.266,.072,.145);
  }else if(value==='M'){
    path.moveTo(-.2,-.335).lineTo(-.2,.335).lineTo(-.084,.335)
      .lineTo(0,.034).lineTo(.084,.335).lineTo(.2,.335).lineTo(.2,-.335)
      .lineTo(.1,-.335).lineTo(.1,.034).lineTo(.038,-.181)
      .lineTo(-.038,-.181).lineTo(-.1,.034).lineTo(-.1,-.335);
  }else{
    function oval(x:number,y:number){
      return new T.Path().moveTo(x,.16).bezierCurveTo(x,y, -x,y, -x,.16)
        .lineTo(-x,-.16).bezierCurveTo(-x,-y,x,-y,x,-.16).getPoints(7);
    }
    curves.push(oval(.195,.405),oval(.084,.264));
  }
  if(!curves.length)curves.push(path.getPoints(6));
  for(const ring of curves)for(const p of ring)p.x+=dx;
  return curves;
}

function sign(distance:Legend,arm:number,upright:boolean,tone:DistanceBoard['tone']){
  const ink=new T.Color(tone?'#ffffff':'#12181d'),paper=new T.Color(tone==='blue'?'#004ba9':tone==='dark'?'#141827':'#f5f6ec');
  const rim=new T.Color('#bcc1bb'),alloy=new T.Color('#697378');
  const pos:number[]=[],colors:number[]=[];
  const vertex=(x:number,y:number,z:number,c:T.Color)=>{
    pos.push(x,y,z);colors.push(c.r,c.g,c.b);
  };
  const face=(outline:T.Vector2[],color:T.Color,holes:T.Vector2[][]=[])=>{
    const indices=T.ShapeUtils.triangulateShape(outline,holes);
    const points=outline.concat(...holes);
    for(const tri of indices)for(const i of tri)vertex(points[i].x,points[i].y,.04,color);
  };
  const text=String(distance);
  const shapes=Array.from(text,(c,i)=>{
    const slot=i-(text.length-1)/2;
    const rings=letter(c,upright?0:slot*.454);
    if(upright)for(const ring of rings)for(const p of ring){
      p.x*=2.32;
      p.y=p.y*.74-slot*.54;
    }
    return rings;
  });
  const h=upright?.27*text.length+.065:.47;
  const plate=[[-.790,-h],[.790,-h],[.825,.035-h],[.825,h-.035],[.790,h],
    [-.790,h],[-.825,h-.035],[-.825,.035-h]].map(([x,y])=>new T.Vector2(x,y));
  face(plate,paper,shapes.map(r=>r[0]));
  for(const [outline,hole] of shapes){
    face(outline,ink,hole?[hole]:[]);
    if(hole)face(hole,paper);
  }
  for(let i=0;i<plate.length;i++){
    const a=plate[i],b=plate[(i+1)%plate.length];
    vertex(a.x,a.y,-.04,rim);vertex(b.x,b.y,-.04,rim);vertex(b.x,b.y,.04,rim);
    vertex(a.x,a.y,-.04,rim);vertex(b.x,b.y,.04,rim);vertex(a.x,a.y,.04,rim);
    vertex(b.x,b.y,-.04,rim);vertex(a.x,a.y,-.04,rim);vertex(0,0,-.04,rim);
  }
  const strut=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
    const box=new T.BoxGeometry(w,h,d).toNonIndexed();
    const p=box.getAttribute('position');
    for(let j=0;j<p.count;j++)vertex(p.getX(j)+x,p.getY(j)+y,p.getZ(j)+z,alloy);
    box.dispose();
  };
  if(arm){
    // 1.32 m installed width. Offset hardware toward the wall and keep
    // all of the horizontal arm and backing plate above 4.4 m.
    strut(.90*arm,-2.76,-.100,.115,6.27,.118);
    for(const y of [-.26,.26])strut(.113*arm,y,-.084,1.48,.054,.084);
  }else{
    if(upright)strut(0,-.94,-.092,.18,3.03,.095);
    else for(const x of [-.56,.56])strut(x,-1.18,-.0725,.061,3.08,.065);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  return geometry;
}

export function placeBoards(group:T.Group,track:string,boards:DistanceBoard[],activations:ActivationBoard[]=[]){
  const measures=space[track]??{};
  const rot=new T.Quaternion(),matrix=new T.Matrix4();
  const front=new T.Vector3(0,0,1);
  const sets=new Map<string,{distance:Legend;arm:number;upright:boolean;tone:DistanceBoard['tone'];markers:Board[]}>();
  for(const board of [...boards,...activations]){
    const braking='distanceM' in board;
    const distance=braking?board.distanceM:board.legend;
    if(typeof distance==='number'&&!digits.has(distance))continue;
    const mount=fitBoard(measures[board.id],board.upright);
    const arm=mount.cantilever?(board.side==='left'?-1:1):0;
    const upright=!!board.upright&&!arm;
    const tone=braking?board.tone:undefined;
    const key=(braking?'braking-':'activation-')+distance+(arm?(arm<0?'-left':'-right'):'')+(upright?'-upright':'')+(tone?'-'+tone:'');
    if(!sets.has(key))sets.set(key,{distance,arm,upright,tone,markers:[]});
    sets.get(key)!.markers.push(board);
  }
  for(const [key,{distance,arm,upright,tone,markers}] of sets){
    const material=new T.MeshStandardMaterial({name:'Boards',vertexColors:true,roughness:.73});
    const batch=new T.InstancedMesh(sign(distance,arm,upright,tone),material,markers.length);
    batch.name=key;
    batch.receiveShadow=true;
    batch.userData.ids=markers.map(m=>m.id);
    for(const [i,marker] of markers.entries()){
      const {width,offset,height}=fitBoard(measures[marker.id],marker.upright);
      const {road:r,side}=marker;
      const lateral=side==='left'?r.widthLeftM+offset:-r.widthRightM-offset;
      const pos=new T.Vector3(r.x+r.normalX*lateral,surfaceHeight(r,lateral)+height,
        -r.y-r.normalY*lateral);
      rot.setFromUnitVectors(front,new T.Vector3(-r.tangentX,0,r.tangentY).normalize());
      batch.setMatrixAt(i,matrix.compose(pos,rot,new T.Vector3(width/1.65,1,1)));
    }
    batch.computeBoundingSphere();
    group.add(batch);
  }
  return boards.filter(b=>!digits.has(b.distanceM));
}
