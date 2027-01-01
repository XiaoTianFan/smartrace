import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tracks} from '../src/data';
import {circuitFit,hitMapTurn,mapLabelOffsets} from '../src/lib/mapLabels';
import {worldToScreen} from '../src/lib/trackLens';

test('every fitted layout separates apex targets from adjacent turns, sector labels and timing controls',()=>{
  const failures:string[]=[];
  for(const track of tracks){
    const road=track.centerline;
    const xs=road.map(p=>p.x),ys=road.map(p=>p.y);
    const w=Math.max(...xs)-Math.min(...xs),h=Math.max(...ys)-Math.min(...ys);
    const at=(u:number)=>road.reduce((a,b)=>Math.abs(a.u-u)<Math.abs(b.u-u)?a:b);
    const pins=[
      ...track.corners.map(corner=>({point:at(corner.apexU),sector:false})),
      ...(track.timingSectors??[]).map(s=>({point:at(s.startU),sector:true})),
    ];
    for(const [width,height] of [[320,300],[390,340],[560,360],[1030,610]]){
      const view={x:Math.min(...xs)+w/2,y:Math.min(...ys)+h/2,width,height,...circuitFit({width:w,height:h},width,height)};
      const offsets=mapLabelOffsets(pins,road,view,true);
      const boxes=offsets.map((d,i)=>{
        const p=worldToScreen(pins[i].point,view);
        return {x:p.x+d.x,y:p.y+d.y,w:pins[i].sector?(width<=620?9:22):14,h:pins[i].sector?8:12};
      });
      for(const [i,a] of boxes.entries()){
        const key=track.id+' '+width+' #'+(i+1);
        if(!(a.x-a.w>=0 && a.x+a.w<=width && a.y-a.h>=40 && a.y+a.h<height-32))failures.push(key+' bounds');
        if(width<=620&&Math.abs(a.x-width/2)<a.w+94&&a.y-a.h<70)failures.push(key+' timing');
        for(const [j,b] of boxes.slice(0,i).entries()){
          if(Math.abs(a.x-b.x)<a.w+b.w-.001 && Math.abs(a.y-b.y)<a.h+b.h-.001)failures.push(key+' overlaps '+(j+1));
        }
      }
    }
  }
  assert.deepEqual(failures,[]);
});

test('adjacent apexes do not steal taps from each other or from the turn labels',()=>{
  const anchors=[{x:101,y:245},{x:104,y:247}];
  const labels=[{x:-24,y:15},{x:23,y:-17}];
  assert.equal(hitMapTurn(anchors[0],anchors,labels),0);
  assert.equal(hitMapTurn(anchors[1],anchors,labels),1);
  assert.equal(hitMapTurn({x:72,y:255},anchors,labels),0);
  assert.equal(hitMapTurn({x:121,y:228},anchors,labels),1);
  assert.equal(hitMapTurn({x:142,y:266},anchors,labels),-1);
});
