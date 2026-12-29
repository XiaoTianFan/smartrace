import * as T from 'three';

/** In a native review process only, temporarily restore complete index
 * draws for a reference frame. Keep the same light, LOD and shadow geometry.
 * Shadow projection and the mirrors must be warm before reading either view. */
export function visibilityComparison(road:T.Group,car:T.Group){
  const state:Array<(enabled:boolean)=>void>=[];
  road.traverse(obj=>{
    if(!(obj instanceof T.Mesh)||obj.intersectsFrustum===T.Mesh.prototype.intersectsFrustum)return;
    const {material,intersectsFrustum}=obj;
    if(!Array.isArray(material)||material.length!==1)throw new Error('Expected a tiled material');
    state.push(enabled=>{
      obj.material=enabled?material:material[0];
      obj.intersectsFrustum=enabled?intersectsFrustum:T.Mesh.prototype.intersectsFrustum;
    });
  });
  car.traverse(obj=>{
    if(!(obj instanceof T.Mesh)||obj.onBeforeRender===T.Mesh.prototype.onBeforeRender)return;
    if(!['Coachwork','Interior'].includes(obj.parent?.name??''))return;
    const {onBeforeRender,onAfterRender}=obj;
    state.push(enabled=>{
      obj.onBeforeRender=enabled?onBeforeRender:T.Mesh.prototype.onBeforeRender;
      obj.onAfterRender=enabled?onAfterRender:T.Mesh.prototype.onAfterRender;
    });
  });
  if(state.length===0)throw new Error('No visibility optimizations active');
  return (enabled:boolean)=>state.forEach(fn=>fn(enabled));
}
