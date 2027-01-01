/** The old post was placed 3.5 m from the white line. At narrow
 * aprons bring the face inside the barrier and leave room on both edges.
 * The input is a conservative distance from the edge in centimetres. */
export function fitBoard(spaceCm=600,upright=false){
  const space=spaceCm*.01;
  // Stacked numbers are narrower than a horizontal panel. The top
  // and all supports stay below the 3 m profile probed in boards.ts.
  // Use the standard high horizontal arm on the very narrowest aprons.
  if(upright&&spaceCm>=83){
    const width=Math.min(.66,space-.28);
    return {width,offset:Math.min(4,space-.12-width*.5),height:2.04,cantilever:false};
  }
  // Wall-lined street circuits can have as little as 0.39 m outside
  // the white line. A narrow mast stays on the apron while the high
  // plate cantilevers over the road, clear of the car and its camera.
  if(spaceCm<108){
    const width=1.32;
    return {width,offset:space-.17-width*.5,height:5.18,cantilever:true};
  }
  const width=Math.min(1.65,space-.28);
  const offset=Math.min(3.5,space-.12-width*.5);
  // On tight straights place the legend above the top of the guard rail.
  const height=1.10+.87*Math.max(0,Math.min(1,(4.45-space)/1.25));
  return {width,offset,height,cantilever:false};
}
