import type * as T from 'three';

/** Track submitted work across all passes. renderer.info resets during
 * nested renders and normally loses the mirror and shadow breakdown.
 * This hook exists only in the offline ANGLE inspector. */
export function measureDraws(renderer:T.WebGLRenderer,camera:T.Camera,body:T.Object3D,road:T.Object3D){
  const belongs=new Map<T.Object3D,string>();
  for(const [id,root] of [['car',body],['circuit',road]] as const)
    root.traverse(node=>belongs.set(node,id));
  const actual=renderer.renderBufferDirect;
  let active=false;
  const tally=new Map<string,{calls:number;triangles:number}>();
  const details=new Map<string,number>();
  renderer.renderBufferDirect=function(lens,scene,geometry,material,obj,group){
    const view=renderer.info.render,tri=view.triangles,draw=view.calls;
    actual.call(this,lens,scene,geometry,material,obj,group);
    if(!active||draw===view.calls)return;
    const owner=belongs.get(obj)??'other';
    const pass=lens===camera?'view':(lens as T.OrthographicCamera).isOrthographicCamera?'sun':'rear';
    const id=pass+'-'+owner;
    const n=view.triangles-tri;
    const total=tally.get(id)??{calls:0,triangles:0};
    total.triangles+=n;total.calls+=view.calls-draw;tally.set(id,total);
    const key=id+'/'+obj.name;
    details.set(key,n+(details.get(key)??0));
  };
  return {
    start(){active=true;tally.clear();details.clear()},
    end(spec:string){
      active=false;
      console.log('Draws',JSON.stringify({spec,...Object.fromEntries(tally)}));
      if(process.env.PROFILE_MESHES)console.log('Meshes',spec,JSON.stringify(
        Object.fromEntries([...details].sort((a,b)=>b[1]-a[1]))));
    }
  };
}
