import {AdditiveBlending,BufferGeometry,Float32BufferAttribute,Points,ShaderMaterial} from 'three';

/** Six authoring coordinates per fitting, optical centre and target in
 * Blender XYZ. Pools on the ground are baked into the existing light atlas.
 * A single depth-tested point draw gives the bright lenses a small optical
 * halo. No point lights, additional shadow maps or bloom framebuffer. */
export function lightLenses(fixtures:number[],shift?: (x:number,y:number)=>number) {
  if(!fixtures.length||fixtures.length%6)throw new Error('Invalid circuit lights');
  const positions=new Float32Array(fixtures.length/2);
  for(let i=0;i<fixtures.length;i+=6){
    const x=fixtures[i],y=fixtures[i+1];
    positions[i/2]=x;
    positions[i/2+1]=fixtures[i+2]+(shift?.(x,y)??0);
    positions[i/2+2]=-y;
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  const material=new ShaderMaterial({
    name:'Floodlight lenses',transparent:true,depthTest:true,depthWrite:false,
    toneMapped:false,blending:AdditiveBlending,
    vertexShader:`
      varying float strength;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        float depth=max(1.,-eye.z);
        // The lens is slightly in front of the housing. World-space
        // occlusion by grandstands, bridges and the cockpit is preserved.
        eye.z+=min(.6,depth*.01);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(1050.*projectionMatrix[1][1]/depth,3.,54.);
        strength=(1.-smoothstep(95.,340.,depth))*smoothstep(1.,6.,depth);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float d=dot(uv,uv);
        float lens=exp(-d*74.)*.76+exp(-d*7.5)*.155+.032*max(0.,1.-d);
        gl_FragColor=vec4(.78,.88,1.,strength*lens);
      }`,
  });
  const result=new Points(geometry,material);
  result.name='Floodlights';
  result.renderOrder=4;
  return result;
}
