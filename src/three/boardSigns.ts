import * as T from 'three';
import type {DistanceBoard} from '../lib/distanceBoards';
import {fitBoard} from './boardFit';
import barrierClearance from './boardSpace.json';

const space:Record<string,Record<string,number>>=barrierClearance;
const digits=new Set([50,100,150]);

// Original condensed numerals. Triangulate ink and white together so the
// distant face cannot clip the numbers as the depth buffer loses precision.
function letter(value:string,dx:number){
  const path=new T.Path();
  const curves: T.Vector2[][]=[];
  if(value==='1'){
    path.moveTo(-.143,.245).lineTo(-.015,.336).lineTo(.072,.336)
      .lineTo(.072,-.335).lineTo(-.042,-.335).lineTo(-.042,.193).lineTo(-.143,.126);
  }else if(value==='5'){
    path.moveTo(.171,.336).lineTo(-.167,.336).lineTo(-.185,-.043).lineTo(-.082,-.043)
      .bezierCurveTo(-.04,.021,.087,.019,.087,-.086)
      .lineTo(.087,-.157).bezierCurveTo(.087,-.265,-.085,-.269,-.085,-.151)
      .lineTo(-.195,-.151).bezierCurveTo(-.195,-.412,.197,-.412,.197,-.157)
      .lineTo(.197,-.075).bezierCurveTo(.197,.077,.066,.139,-.071,.077)
      .lineTo(-.064,.236).lineTo(.171,.236);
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

function sign(distance:number){
  const ink=new T.Color('#12181d'),white=new T.Color('#f5f6ec');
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
  const shapes=Array.from(text,(c,i)=>letter(c,(i-(text.length-1)/2)*.454));
  const plate=[[-.790,-.47],[.790,-.47],[.825,-.435],[.825,.435],[.790,.47],
    [-.790,.47],[-.825,.435],[-.825,-.435]].map(([x,y])=>new T.Vector2(x,y));
  face(plate,white,shapes.map(r=>r[0]));
  for(const [outline,hole] of shapes){
    face(outline,ink,hole?[hole]:[]);
    if(hole)face(hole,white);
  }
  for(let i=0;i<plate.length;i++){
    const a=plate[i],b=plate[(i+1)%plate.length];
    vertex(a.x,a.y,-.04,rim);vertex(b.x,b.y,-.04,rim);vertex(b.x,b.y,.04,rim);
    vertex(a.x,a.y,-.04,rim);vertex(b.x,b.y,.04,rim);vertex(a.x,a.y,.04,rim);
    vertex(b.x,b.y,-.04,rim);vertex(a.x,a.y,-.04,rim);vertex(0,0,-.04,rim);
  }
  // Both support channels end below grade, including on the tall mount.
  const post=new T.BoxGeometry(.061,3.08,.065).toNonIndexed();
  const p=post.getAttribute('position');
  for(const x of [-.56,.56])for(let j=0;j<p.count;j++)
    vertex(p.getX(j)+x,p.getY(j)-1.18,p.getZ(j)-.0725,alloy);
  post.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();geometry.computeBoundingSphere();
  return geometry;
}

export function placeBoards(group:T.Group,track:string,boards:DistanceBoard[]){
  const measures=space[track]??{};
  const rot=new T.Quaternion(),matrix=new T.Matrix4();
  const front=new T.Vector3(0,0,1);
  for(const distance of digits){
    const markers=boards.filter(b=>b.distanceM===distance);
    if(!markers.length)continue;
    const material=new T.MeshStandardMaterial({name:'Boards',vertexColors:true,roughness:.73});
    const batch=new T.InstancedMesh(sign(distance),material,markers.length);
    batch.name='braking-'+distance;
    batch.receiveShadow=true;
    batch.userData.ids=markers.map(m=>m.id);
    for(const [i,marker] of markers.entries()){
      const {width,offset,height}=fitBoard(measures[marker.id]);
      const {road:r,side}=marker;
      const lateral=side==='left'?r.widthLeftM+offset:-r.widthRightM-offset;
      const pos=new T.Vector3(r.x+r.normalX*lateral,r.elevationM-lateral*Math.tan(r.bankRad)+height,
        -r.y-r.normalY*lateral);
      rot.setFromUnitVectors(front,new T.Vector3(-r.tangentX,0,r.tangentY).normalize());
      batch.setMatrixAt(i,matrix.compose(pos,rot,new T.Vector3(width/1.65,1,1)));
    }
    batch.computeBoundingSphere();
    group.add(batch);
  }
  return boards.filter(b=>!digits.has(b.distanceM));
}
