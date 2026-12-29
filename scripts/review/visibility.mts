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
    if(!(obj instanceof T.Mesh))return;
    if(obj.parent?.name.startsWith('rear-')&&!obj.layers.isEnabled(1)){
      // Restore the matching front wheel's exposure state. The swept and
      // solid spokes are alternatives, as are the integrated and physical
      // sidewall markings. Never render both in the reference capture.
      const matching=car.getObjectByName(obj.name.replace(/^rear-/,'front-'));
      let visible=true;
      state.push(enabled=>{
        if(!enabled)visible=obj.visible;
        obj.visible=enabled?visible:matching?.visible??true;
      });
    }
    if(obj.intersectsFrustum!==T.Mesh.prototype.intersectsFrustum){
      const bounds=obj.intersectsFrustum;
      state.push(enabled=>{obj.intersectsFrustum=enabled?bounds:T.Mesh.prototype.intersectsFrustum});
    }
    if(obj.onBeforeRender===T.Mesh.prototype.onBeforeRender)return;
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
