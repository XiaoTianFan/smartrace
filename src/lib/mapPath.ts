import type {GeometrySample} from '../model/schema';
import type {Point2} from './trackLens';

// At the largest overview scale, the chord error and SVG rounding together
// move an edge by less than 0.082 CSS pixels. Higher zoom uses every point.
export const OVERVIEW_SCALE = 1.5;
const chordError = .04; // metres

/** For drawing only. Each segment keeps both end points, including transitions
 * between the pedal colours. Clipping, hit testing and telemetry use the
 * original samples. Check every point to preserve bends and reversals. */
export function overviewPoints<T extends Point2>(points:readonly T[]):readonly T[] {
  if(points.length < 3)return points;
  const result = [points[0]];
  for(let i=0, last=points.length-1; i<last;){
    const {x,y} = points[i];
    let step = Math.min(last-i,32);
    // Try successively shorter chords. Bounding the search also bounds
    // the work for a tightly curved line or a very uneven sample grid.
    chord: for(;step>1;step>>=1){
      const dx = (points[i+step].x-x)/step;
      const dy = (points[i+step].y-y)/step;
      for(let j=1;j<step;j++){
        const ex = points[i+j].x-x-j*dx;
        const ey = points[i+j].y-y-j*dy;
        if(ex*ex+ey*ey>chordError*chordError)continue chord;
      }
      break;
    }
    i+=step;
    result.push(points[i]);
  }
  return result;
}

export function mapPath(points:readonly Point2[],overview:boolean,close=false) {
  const shown = overview ? overviewPoints(points) : points;
  return shown.map((p,i)=>`${i?'L':'M'}${p.x.toFixed(2)} ${(-p.y).toFixed(2)}`).join(' ')+(close?'Z':'');
}

export function pavementEdges(samples:readonly GeometrySample[]){
  const left:Point2[]=[],right:Point2[]=[];
  for(const p of samples){
    left.push({x:p.x+p.normalX*p.widthLeftM, y:p.y+p.normalY*p.widthLeftM});
    right.push({x:p.x-p.normalX*p.widthRightM, y:p.y-p.normalY*p.widthRightM});
  }
  return {left,right};
}
type Edges = ReturnType<typeof pavementEdges>;

/** Two closed contours with opposite winding. Nonzero fill keeps the road
 * solid where the two decks cross at Suzuka, with no line across the seam. */
export function pavementPath({left,right}:Edges,overview:boolean){
  return mapPath(left,overview,true)+mapPath(right.slice().reverse(),overview,true);
}

/** Highlight the road between the section's exact progress boundaries.
 * The end may be on the next lap. Never draw a chord across the infield. */
export function sectionPath({left,right}:Edges,start:number,end:number,overview:boolean){
  const count=left.length;
  const a=start*count,b=(end<start?end+1:end)*count;
  function part(edge:Point2[]){
    function at(s:number){
      const i=Math.floor(s),f=s-i,p=edge[i%count],q=edge[(i+1)%count];
      return {x:p.x+(q.x-p.x)*f,y:p.y+(q.y-p.y)*f};
    }
    const points=[at(a)];
    for(let i=Math.floor(a)+1;i<b;i++)points.push(edge[i%count]);
    points.push(at(b));
    return overview?overviewPoints(points):points;
  }
  return mapPath([...part(left),...part(right).slice().reverse()],false,true);
}
