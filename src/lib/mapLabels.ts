import {worldToScreen, type CameraView, type Point2} from './trackLens';

/** Screen-space boxes. Angles and label offsets are independent of the playhead and selection. */
export interface MapPin {
  point: Point2;
  sector?: boolean;
  toward?: Point2;
}

export function circuitFit(bounds:{width:number; height:number}, width:number, height:number) {
  const w = Math.max(100, width - 68);
  // Under 621 px the timing strip sits below the controls. Keep the track itself visible.
  const h = Math.max(100, height - Math.min(height * .48, width <= 620 ? 148 : 114));
  const northUp = Math.min(w / bounds.width, h / bounds.height);
  const quarterTurn = Math.min(w / bounds.height, h / bounds.width);
  return {pixelsPerMeter: Math.max(northUp,quarterTurn), rotationRad: quarterTurn > northUp ? Math.PI/2 : 0};
}

type Placed = Point2 & {root:Point2; w:number; h:number};
function side(a:Point2,b:Point2,c:Point2) {
  return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
}
function crosses(a:Point2,b:Point2,c:Point2,d:Point2) {
  return side(a,b,c)*side(a,b,d)<0 && side(c,d,a)*side(c,d,b)<0;
}
function through(a:Point2,b:Point2,box:Placed) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((box.x-a.x)*dx+(box.y-a.y)*dy)/(dx*dx+dy*dy||1)));
  return Math.abs(a.x+t*dx-box.x)<box.w-1 && Math.abs(a.y+t*dy-box.y)<box.h-1;
}

const spokes=Array.from({length:20},(_,k)=>{
  const angle=Math.PI*k/10;
  return {cos:Math.cos(angle),sin:Math.sin(angle)};
});

/** Plan the crowded groups first. A small occupancy grid avoids a scan of every vertex
 * for every placement. Returns offsets so panning the map never moves a label on its own. */
export function mapLabelOffsets(pins:MapPin[], road:readonly Point2[], view:CameraView, fitted:boolean):Point2[] {
  const {width,height}=view, compact=width<=620;
  // Use a sparse raster for zoomed-in circuits, even when the viewport only sees one turn.
  const raster=new Set<number>();
  for(const p of road) {
    const q=worldToScreen(p,view);
    raster.add(Math.round(q.y/5)*1048576+Math.round(q.x/5));
  }
  const roots=pins.map(pin=>worldToScreen(pin.point,view));
  const placed:Placed[]=[], offsets:Point2[]=[];
  const order=roots.map((p,i)=>({i,sector:pins[i].sector?1:0,
    density:roots.reduce((sum,q)=>sum+Math.max(0,3600-(p.x-q.x)**2-(p.y-q.y)**2),0)}));
  order.sort((a,b)=>a.sector-b.sector || b.density-a.density || a.i-b.i);
  for(const {i,sector} of order) {
    const root=roots[i], toward=pins[i].toward;
    const target=toward?worldToScreen(toward,view):{x:2*root.x-width/2,y:2*root.y-height/2};
    const angle=Math.atan2(target.y-root.y,target.x-root.x);
    const ux=Math.cos(angle),uy=Math.sin(angle);
    const w=sector?(compact?9:22):14, h=sector?8:12;
    let best=Infinity,bx=0,by=0;
    for(const radius of [21,29,39,51,65,81,98,116]){
      if(radius-21>best) break;
      for(const {cos,sin} of spokes){
        let cost=radius-21 + 6*(1-cos);
        if(cost>=best)continue;
        const x=root.x+radius*(ux*cos-uy*sin), y=root.y+radius*(ux*sin+uy*cos);
        if(fitted){
          const top=compact&&Math.abs(x-width/2)<98+w?73:41;
          const bottom=height-(x+w>width-94?66:width<500?51:36);
          if(x-w<3 || x+w>width-3 || y-h<top || y+h>bottom)cost+=100000;
        }
        if(cost>=best)continue;
        const box={x,y,root,w,h};
        for(const mark of placed) {
          if(Math.abs(x-mark.x)<w+mark.w && Math.abs(y-mark.y)<h+mark.h)cost+=10000;
          else if(through(mark.root,mark,box)||through(root,box,mark))cost+=64;
          else if(crosses(root,box,mark.root,mark))cost+=34;
        }
        if(cost>=best)continue;
        for(const pin of roots)if(Math.abs(x-pin.x)<w+4 && Math.abs(y-pin.y)<h+4)cost+=350;
        if(cost>=best)continue;
        const cx=Math.round(x/5),cy=Math.round(y/5);
        for(let j=cy-2;j<=cy+2;j++)for(let k=cx-Math.round(w/5);k<=cx+Math.round(w/5);k++)
          if(raster.has(1048576*j+k))cost+=8;
        if(cost<best){best=cost;bx=x;by=y}
      }
    }
    placed.push({x:bx,y:by,root,w,h});
    offsets[i]={x:bx-root.x,y:by-root.y};
  }
  return offsets;
}

/** The closest projected dot wins regardless of SVG stacking order. A named
 * turn's rectangular target remains selectable when dots coincide at a hairpin. */
export function hitMapTurn(point:Point2, anchors:readonly Point2[], offsets:readonly Point2[]):number {
  let nearest=-1, distance=36+1e-6;
  for(let i=0;i<anchors.length;i++){
    const {x,y}=anchors[i];
    const dx=point.x-x,dy=point.y-y;
    if(Math.abs(dx-offsets[i].x)<14 && Math.abs(dy-offsets[i].y)<12)return i;
    const d=dx*dx+dy*dy;
    if(d<distance){nearest=i;distance=d}
  }
  return nearest;
}
