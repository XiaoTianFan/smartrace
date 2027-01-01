import {MathUtils, Vector4} from 'three';
import profiles from './lighting.json';

// Photometric calibration of the direct-to-diffuse ratio for AgX. Keep
// the authored sun colour, energy and probe capture unchanged. A quarter
// stop of headroom in the shadow toe reveals detail in the tub and tyres.
export const replayExposure=1.54;
const lighting=Object.fromEntries(Object.entries(profiles).map(([id,p])=>[
  id,{...p,floodlit:'floodlit' in p&&p.floodlit,fill:p.fill*1.21,environment:p.environment*1.14},
]));

/** Art direction shared with the Blender stages. Angles in degrees measured
 * from east toward south. At night, a steep key represents the dominant
 * floodlight bank. Setting clouds to 1 removes all atmospheric solar glare. */
export function lightFor(id:string) {
  const venue=id.startsWith('indy-')?'indy':id.split('-gp')[0];
  return Object.hasOwn(lighting,venue)?lighting[venue as keyof typeof lighting]:lighting.indy;
}

/** The analytic forward lobe is shared by the sky and all sight lines into
 * the scene. The fourth component is the unobstructed fraction of sunlight. */
export function airAxis(id:string){
  const light=lightFor(id);
  const az=MathUtils.degToRad(light.azimuth),alt=MathUtils.degToRad(light.elevation);
  return new Vector4(Math.cos(az)*Math.cos(alt),Math.sin(alt),Math.sin(az)*Math.cos(alt),1-light.clouds);
}

export const forwardLight=`
  float sunLobe(float mu, float clearSky) {
    float cone = 1. / (1. + 14. * max(0., 1. - mu));
    return clearSky * cone * (.30 + .70 * cone);
  }
  vec3 litAir(vec3 haze, float phase) {
    return haze + (1. - haze) * vec3(1., .78, .49) * phase;
  }
`;
