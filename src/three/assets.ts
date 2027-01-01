import {driveUrl} from '../lib/driveUrl';
import {driveAsset} from '../lib/driveFetch';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {BufferGeometry, Group, InstancedMesh, Material, Mesh, Points, Texture} from 'three';

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function loadModel(url:string|ArrayBuffer):Promise<Group>{
  const data=typeof url==='string'?await driveAsset(driveUrl(url)):url;
  const {scene,scenes}=await loader.parseAsync(data,'');
  // Secondary glTF scene for the sunlight pass only. Each hull uses the
  // existing suspension/steering pivot, including the rolling wheel angle.
  const light=scenes.find(s=>s.name==='Shadows');
  if(light)for(const caster of [...light.children]){
    const pivot=scene.getObjectByName(caster.userData.pivot);
    if(!pivot||!(caster instanceof Mesh))throw new Error('Missing caster attachment '+caster.name);
    caster.layers.set(1);
    caster.castShadow=true;
    pivot.add(caster);
  }
  return scene;
}

export function disposeGroup(group:Group){
  const geometry=new Set<BufferGeometry>(),finishes=new Set<Material>(),maps=new Set<Texture>();
  group.removeFromParent();
  group.traverse(o=>{
    if(o instanceof InstancedMesh)o.dispose();
    if(!(o instanceof Mesh||o instanceof Points))return;
    geometry.add(o.geometry);
    if(Array.isArray(o.material))o.material.forEach(m=>finishes.add(m));
    else finishes.add(o.material);
  });
  for(const m of finishes){
    for(const prop of Object.values(m))if(prop instanceof Texture)maps.add(prop);
    m.dispose();
  }
  for(const map of maps)map.dispose();
  for(const g of geometry)g.dispose();
  group.clear();
}
