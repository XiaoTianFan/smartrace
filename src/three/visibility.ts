import { Box3, Mesh, Vector3, type BufferGeometry, type Group } from 'three';

type Tile = {start:number;count:number;box:Box3};
type Groups = BufferGeometry['groups'];

/** The optional line changes on edits. Its triangles follow station order,
 * so the bounds of each consecutive span are cheap to rebuild in place. */
function updateLine(geometry:BufferGeometry,tiles:Tile[]){
  const p=geometry.getAttribute('position'),point=new Vector3();
  const step=6*240;
  let n=0;
  for(let start=0;start<p.count;start+=step){
    const tile=tiles[n++]??={start,count:0,box:new Box3()};
    const end=Math.min(start+step,p.count);
    tile.count=end-start;
    tile.box.makeEmpty();
    for(let i=start;i<end;i++)tile.box.expandByPoint(point.fromBufferAttribute(p,i));
    tile.box.expandByScalar(.002);
  }
  tiles.length=n;
}

/** Select geometry separately for the driver's view, rear feed and sun.
 * Three queues references to view groups before drawing the shadow pass.
 * Keep a separate reusable pool per frustum or a later pass can overwrite
 * the ranges in the pending view, producing holes in the road. The static
 * circuit and updated guide vertices are already in world coordinates. */
export function circuitVisibility(road: Group) {
  road.traverse(object => {
    if (!(object instanceof Mesh)) return;
    const ranges: number[] | undefined = object.userData.ranges;
    const line=object.name==='racing-line';
    if (!line&&(!ranges?.length||ranges.length%8!==0))return;
    const tiles:Tile[]=[];
    if(ranges)for (let j = 0; j < ranges.length; j += 8) {
      const box = new Box3(new Vector3().fromArray(ranges,j+2),new Vector3().fromArray(ranges,j+5));
      tiles.push({ start:ranges[j],count:ranges[j+1],box });
    }
    if (!Array.isArray(object.material)) object.material = [object.material];
    const pools=new WeakMap<object,{groups:Groups,spare:Groups}>();
    const geometry:BufferGeometry=object.geometry;
    let version=-1,attribute:unknown;
    object.intersectsFrustum=frustum=>{
      if(!frustum.intersectsObject(object))return false;
      if(line){
        const pos=geometry.attributes.position;
        const revision='version' in pos?pos.version:pos.data.version;
        if(attribute!==pos||version!==revision){
          updateLine(geometry,tiles);attribute=pos;version=revision;
        }
      }
      let pool=pools.get(frustum);
      if(!pool){pool={groups:[],spare:[]};pools.set(frustum,pool)}
      const {groups,spare}=pool;
      let active=0;
      let last:Groups[number]|undefined;
      for(const tile of tiles){
        if(!frustum.intersectsBox(tile.box))continue;
        if(last&&last.start+last.count===tile.start){
          last.count+=tile.count;
        }else{
          last=spare[active]??={start:0,count:0,materialIndex:0};
          last.start=tile.start;last.count=tile.count;
          groups[active++]=last;
        }
      }
      groups.length=active;
      geometry.groups=groups;
      return active>0;
    };
  });
}
