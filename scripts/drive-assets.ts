/** Validate after Vercel's ignore rules and before Vite emits any URLs.
 * A missing texture can leave legitimate geometry black with no GL error. */
const materials=[
  'clean_asphalt.webp','clean_asphalt_normal.webp','asphalt_pit_lane.webp','rubber.png',
  'dry.webp','grass_ground.webp','stadium_limestone_gravel_floor.webp',
  'fir_tree_01.webp','island_tree_01.webp','pine_tree_01.webp','tree_small_02.webp','fronds.webp',
  'canopy/fir_tree_01.webp','canopy/island_tree_01.webp',
  'canopy/pine_tree_01.webp','canopy/tree_small_02.webp',
  'rail.webp','tyrestack.webp','pads.webp','mesh.png','wall.webp','terrace.webp','seating.png','interiors.webp',
  'probe-day.hdr','probe-dusk.hdr','sky.webp','sky-env.webp','evening.webp','evening-env.webp','tread.webp','finish.webp',
];

export function requireDriveAssets(files:Record<string,string>,
    records:readonly {trackId:string;vehicleId:string;direction:string}[]){
  const required=new Set(materials.map(name=>'/drive/'+name));
  for(const {trackId,vehicleId,direction} of records){
    required.add('/drive/models/'+vehicleId+'.glb');
    required.add('/drive/models/'+vehicleId+'-ink.webp');
    required.add('/drive/contact/'+vehicleId+'.webp');
    if(vehicleId==='touringRWD'||vehicleId==='momentumFWD')required.add('/drive/glass-'+vehicleId+'.webp');
    required.add('/drive/circuits/'+trackId+'.glb');
    required.add('/drive/light/'+trackId+'.webp');
    required.add('/drive/radiance/'+trackId+'.webp');
    if(!trackId.startsWith('indy-')&&!trackId.startsWith('yas-marina'))
      required.add('/drive/terrain/'+trackId+'.webp');
    required.add('/drive/laps/'+[trackId,vehicleId,direction].join('.')+'.slp');
  }
  const missing=[...required].filter(url=>!files[url]);
  if(missing.length)throw new Error('Missing production replay assets: '+missing.join(', '));
}

/** Catch empty files, accidental LFS pointers and incomplete binary exports
 * while the bytes are already in memory for content hashing. */
export function checkDriveHeader(path:string,data:Buffer){
  const tag=(at:number,name:string)=>data.toString('latin1',at,at+name.length)===name;
  const valid=data.length>32&&(
    path.endsWith('.glb')?tag(0,'glTF')&&data.readUInt32LE(4)===2&&data.readUInt32LE(8)===data.length:
    path.endsWith('.webp')?tag(0,'RIFF')&&tag(8,'WEBP')&&data.readUInt32LE(4)+8===data.length:
    path.endsWith('.png')?tag(0,'\x89PNG\r\n\x1a\n')&&tag(data.length-8,'IEND'):
    path.endsWith('.hdr')?tag(0,'#?RADIANCE')||tag(0,'#?RGBE'):
    path.endsWith('.slp')?tag(0,'\x1f\x8b\x08'):true);
  if(!valid)throw new Error('Invalid production replay resource: '+path);
}
