import * as T from 'three';

/** One narrow rear camera serves both exterior mirrors and the cabin mirror.
 * The two wings sample the outward parts of its horizontally flipped frame. */
export function mountMirrors(body:T.Group,mount?:T.Object3D){
  const feed=new T.WebGLRenderTarget(448,128,{depthBuffer:true,stencilBuffer:false});
  const camera=new T.PerspectiveCamera(29,448/128,.45,300);
  const reverse=new T.Quaternion().setFromEuler(new T.Euler(-.082,Math.PI,0,'YXZ'));
  const material=new T.MeshBasicMaterial({map:feed.texture,side:T.DoubleSide,color:0xc0cfd8});
  const panes=new Map<T.Mesh,T.Material>();
  const glass:{mesh:T.Mesh;boxes:T.Box3[]}[]=[];
  const point=new T.Vector3();
  body.traverse(obj=>{
    if(!(obj instanceof T.Mesh)||obj.material.name!=='Mirror')return;
    const p=obj.geometry.attributes.position,uv=new Float32Array(p.count*2);
    const split=obj.parent?.name!=='Interior';
    const boxes=split?[new T.Box3(),new T.Box3()]:[new T.Box3()];
    const left=[Infinity,-Infinity],right=[Infinity,-Infinity];
    let bottom=Infinity,top=-Infinity;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),bounds=split&&x>0?right:left;
      bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.max(bounds[1],x);
      bottom=Math.min(bottom,y);top=Math.max(top,y);
      boxes[split&&x>0?1:0].expandByPoint(point.fromBufferAttribute(p,i));
    }
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),bounds=split&&x>0?right:left;
      const u=(x-bounds[0])/(bounds[1]-bounds[0]||1);
      uv[i*2]=split?(x<0?1:.51)-.51*u:.92-.84*u;
      uv[i*2+1]=.05+.90*(y-bottom)/(top-bottom||1);
    }
    obj.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
    panes.set(obj,obj.material);
    glass.push({mesh:obj,boxes:boxes.filter(b=>!b.isEmpty()).map(b=>b.expandByScalar(.001))});
  });
  const y=new T.Vector3(0,1,0);
  // The two wings often share a single mesh. Testing its combined sphere
  // keeps the rear pass alive even when both wings fall outside a narrow
  // phone screen. Transform the actual main frustum into each pane's space.
  const frustum=new T.Frustum(),vp=new T.Matrix4(),mvp=new T.Matrix4();
  function inFrame(main:T.Camera){
    main.updateWorldMatrix(true,false);
    vp.multiplyMatrices(main.projectionMatrix,main.matrixWorldInverse);
    for(const {mesh,boxes} of glass){
      if(!mesh.visible)continue;
      let parent=mesh.parent;
      while(parent&&parent.visible)parent=parent.parent;
      if(parent)continue;
      mesh.updateWorldMatrix(true,false);
      mvp.multiplyMatrices(vp,mesh.matrixWorld);
      frustum.setFromProjectionMatrix(mvp,main.coordinateSystem,main.reversedDepth);
      for(const box of boxes)if(frustum.intersectsBox(box))return true;
    }
    return false;
  }
  let last=-Infinity,active=false;
  return {
    // In chase and orbit the screen is seen from an entirely different
    // angle. Restore the physical glass instead of showing a stale feed.
    setDriver(driver:boolean){
      if(driver===active)return;
      active=driver;
      last=-Infinity;
      panes.forEach((original,mesh)=>mesh.material=driver?material:original);
    },
    inFrame,
    view(playing:boolean,interval=65,main?:T.Camera){
      const now=performance.now();
      if(playing&&now-last<interval)return;
      if(main&&!inFrame(main))return;
      last=now;
      camera.position.set(0,1.05,1.10);
      camera.quaternion.copy(body.quaternion);
      if(mount){
        camera.position.applyQuaternion(mount.quaternion).add(mount.position);
        camera.quaternion.multiply(mount.quaternion);
      }
      camera.up.copy(y).applyQuaternion(camera.quaternion);
      camera.position.applyQuaternion(body.quaternion).add(body.position);
      camera.quaternion.multiply(reverse);
      return {camera,body};
    },
    render(renderer:T.WebGLRenderer,scene:T.Scene,playing:boolean,main?:T.Camera){
      if(!this.view(playing,65,main))return false;
      const visible=body.visible,old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
      // Reuse the previous frame's local shadow without another depth pass.
      body.visible=false;
      try{
        renderer.shadowMap.autoUpdate=false;
        renderer.setRenderTarget(feed);
        renderer.render(scene,camera);
      }finally{
        renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=auto;body.visible=visible;
      }
      return true;
    },
    dispose(){
      panes.forEach((original,mesh)=>mesh.material=original);
      material.dispose();
      feed.dispose();
    }
  };
}
export type Mirrors=ReturnType<typeof mountMirrors>;
