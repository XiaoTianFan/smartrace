/** The old post was placed 3.5 m from the white line. At narrow
 * aprons bring the face inside the barrier and leave room on both edges.
 * The input is a conservative distance from the edge in centimetres. */
export function fitBoard(spaceCm=600){
  const space=spaceCm*.01;
  const width=Math.min(1.65,space-.28);
  const offset=Math.min(3.5,space-.12-width*.5);
  // On tight straights place the legend above the top of the guard rail.
  const height=1.10+.87*Math.max(0,Math.min(1,(4.45-space)/1.25));
  return {width,offset,height};
}
