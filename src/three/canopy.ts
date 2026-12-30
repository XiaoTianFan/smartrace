import * as T from 'three';

type Metadata={tree:string;grove?:number[]};
type Correction=(x:number,y:number)=>number;

/** The terrain immediately outside the barriers is a regular grid with
 * triangular faces. Recover the diagonal used by each quad so individual
 * trunks can be planted at their own ground level on a steep hillside. */
export function plantingSurface(mesh:T.Mesh){
  const g:T.BufferGeometry=mesh.geometry;
  const p=g.getAttribute('position'),ids=g.index?.array;
  if(!ids?.length||!p)return;
  if(!g.boundingBox)g.computeBoundingBox();
  const {min,max}=g.boundingBox!;
  const step=Math.round(Math.max(
    Math.abs(p.getX(ids[0])-p.getX(ids[1])),Math.abs(p.getZ(ids[0])-p.getZ(ids[1]))));
  if(step<1)return;
  const nx=1+Math.round((max.x-min.x)/step),nz=1+Math.round((max.z-min.z)/step);
  if(nx*nz>p.count*2||nx<2||nz<2)return;
  const heights=new Float32Array(nx*nz).fill(NaN);
  const keys=new Int32Array(p.count);
  for(let j=0;j<p.count;j++){
    const i=Math.round((p.getX(j)-min.x)/step)+nx*Math.round((p.getZ(j)-min.z)/step);
    keys[j]=i;
    heights[i]=p.getY(j);
  }
  const main=new Uint8Array(nx*nz);
  for(let i=0;i<ids.length;i+=3){
    const a=keys[ids[i]],b=keys[ids[i+1]],c=keys[ids[i+2]];
    const low=Math.min(a,b,c);
    if(Math.max(a,b,c)===low+nx+1)main[low]=1;
  }
  return (x:number,z:number,fallback:number)=>{
    const u=(x-min.x)/step,v=(z-min.z)/step;
    const i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i+1>=nx||j+1>=nz)return fallback;
    const k=j*nx+i,a=u-i,b=v-j;
    const y00=heights[k],y10=heights[k+1],y01=heights[k+nx],y11=heights[k+nx+1];
    const y=main[k]?
      (a>b?y00*(1-a)+y10*(a-b)+y11*b:y00*(1-b)+y01*(b-a)+y11*a):
      (a+b<1?y00*(1-a-b)+y10*a+y01*b:y11*(a+b-1)+y10*(1-b)+y01*(1-a));
    return Number.isFinite(y)?y:fallback;
  };
}

function bearings(material:T.MeshBasicMaterial|T.MeshDepthMaterial,forest:boolean){
  const dimensions=forest?'vec2(8.,3.)':'vec2(4.,2.)';
  material.customProgramCacheKey=()=>forest?'fir-directions-v1':'canopy-directions-v1';
  material.onBeforeCompile=program=>{
    const fields=`
      varying vec4 canopyUV;
      varying float viewMix;
    `;
    program.vertexShader=fields+`
      const vec2 canopySize=${dimensions};
      vec2 atlasUV(vec2 base,float viewID){
        vec2 cell=vec2(mod(viewID,canopySize.x),canopySize.y-1.-floor(viewID/canopySize.x));
        return (base+cell)/canopySize;
      }
    `+program.vertexShader.replace('#include <project_vertex>',`
      // Preserve the root and the orientation of each individual tree.
      // In the sun pass use the light direction for the whole crown.
      mat4 planted=modelMatrix*instanceMatrix;
      vec3 center=planted[3].xyz;
      vec2 dir=isOrthographic?vec2(viewMatrix[0][2],viewMatrix[2][2]):cameraPosition.xz-center.xz;
      dir=length(dir)<.001?vec2(0.,1.):normalize(dir);
      vec2 side=vec2(dir.y,-dir.x);
      float w=length(planted[0].xyz),h=length(planted[1].xyz);
      float id=floor(length(instanceMatrix[2].xyz)+.5)-1.;
      float turn=atan(dot(dir,planted[0].xz/w),dot(dir,normalize(planted[2].xz)))*1.273239545+8.;
      vec3 plant=center+vec3(side.x*w*position.x,h*position.y,side.y*w*position.x);
      vec4 mvPosition=viewMatrix*vec4(plant,1.);
      gl_Position=projectionMatrix*mvPosition;
      float tile=floor(turn);
      canopyUV=vec4(atlasUV(uv,id*8.+mod(tile,8.)),atlasUV(uv,id*8.+mod(tile+1.,8.)));
      viewMix=smoothstep(.04,.96,fract(turn));
    `);
    program.fragmentShader=fields+program.fragmentShader.replace('#include <map_fragment>',`
      // Interpolate radiance weighted by leaf coverage. Otherwise the
      // transparent part of the adjacent frame paints black fringes.
      vec4 a=texture2D(map,canopyUV.xy),b=texture2D(map,canopyUV.zw);
      vec2 area=vec2(a.a*(1.-viewMix),b.a*viewMix);
      float cover=area.x+area.y;
      diffuseColor.a*=cover;
      diffuseColor.rgb*=(a.rgb*area.x+b.rgb*area.y)/max(.001,cover);
    `);
  };
}

export function addTreeLines(scene:T.Group,meta:Metadata,correct:Correction|undefined,texture:(key:string)=>T.Texture){
  const trees=meta.grove;
  if(!trees?.length)return;
  const fir=meta.tree==='fir_tree_01';
  const forest=fir||meta.tree==='pine_tree_01';
  const leaves=texture('canopy/'+meta.tree);
  leaves.wrapS=leaves.wrapT=T.ClampToEdgeWrapping;
  leaves.anisotropy=1;
  const material=new T.MeshBasicMaterial({map:leaves,alphaTest:.32,side:T.DoubleSide});
  const shadow=new T.MeshDepthMaterial({map:leaves,alphaTest:.32,side:T.DoubleSide});
  bearings(material,forest);
  bearings(shadow,forest);
  material.addEventListener('dispose',()=>shadow.dispose());
  const geometry=new T.PlaneGeometry(1,1);
  const matrix=new T.Matrix4(),tint=new T.Color(),scale=new T.Vector3();
  const ground=scene.getObjectByName('Ground');
  const level=ground instanceof T.Mesh?plantingSurface(ground):undefined;
  const patches=new Map<number,number[]>();
  for(let i=0;i<trees.length;i+=5){
    const key=Math.floor(trees[i]/320)*8192+Math.floor(trees[i+1]/320);
    const patch=patches.get(key);
    if(patch)patch.push(i);else patches.set(key,[i]);
  }
  const groupSize=forest?3:1;
  for(const patch of patches.values()){
    const mesh=new T.InstancedMesh(geometry,material,patch.length*groupSize);
    mesh.name='tree-lines';
    mesh.castShadow=true;
    mesh.customDepthMaterial=shadow;
    for(let j=0;j<patch.length;j++){
      const i=patch[j],h=trees[i+3],w=trees[i+4];
      const yaw=i*2.39,spacing=forest?Math.min(w*.26,h*.3):0;
      for(let k=0;k<groupSize;k++){
        const angle=yaw+k*2*Math.PI/3;
        const x=trees[i]+spacing*Math.cos(angle),z=-trees[i+1]+spacing*Math.sin(angle);
        const y=level?.(x,z,NaN);
        const base=Number.isFinite(y)?y!-.43:trees[i+2]+(correct?.(x,-z)??0);
        const seed=i*2.791+k*7.13;
        const variety=fir&&k===2&&Math.sin(seed)>0?1:k;
        const height=h*(forest?1.09:meta.tree==='island_tree_01'?1.11:1.38)*(1+.064*Math.sin(seed));
        const width=(forest ? .5 : 1)*height*T.MathUtils.clamp(w/h,.82,1.13);
        const shade=.81+.185*Math.sin(seed*4.41);
        tint.setRGB(shade,shade*1.036,shade*.89);
        // A zero-thickness plane only needs X and Y for dimensions. The
        // unused normal length carries the capture index for this trunk.
        scale.set(width,height,variety+1);
        matrix.makeRotationY(seed*2.94).scale(scale).setPosition(x,base+height*.465,z);
        mesh.setMatrixAt(groupSize*j+k,matrix);
        mesh.setColorAt(groupSize*j+k,tint);
      }
    }
    scene.add(mesh);
  }
  return material;
}
