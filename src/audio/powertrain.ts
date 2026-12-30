import type {LapFrame,VehicleProfile} from '../model';

/** Presentation model only. Speed at shift in km/h, revs per minute.
 * Axle and tread dimensions are those of the three Blender meshes.
 * Custom speed limits change the effective final drive. */
const boxes={
  aeroFormula:{index:0, idle:3650, redline:12100, limits:[111,146,181,211,241,269,292,310],
    halfBase:1.8,front:.835,rear:.785,frontTyre:.305,rearTyre:.405},
  touringRWD:{index:1, idle:1530, redline:7350, limits:[99,137,174,210,247,285],
    halfBase:1.315,front:.8595,rear:.848,frontTyre:.325,rearTyre:.325},
  momentumFWD:{index:2, idle:1280, redline:6480, limits:[65,101,140,177,220],
    halfBase:1.2895,front:.775,rear:.745,frontTyre:.20,rearTyre:.20},
};
export type Transmission=typeof boxes.aeroFormula;
export function transmission(id:string):Transmission {
  return boxes[id as keyof typeof boxes]??boxes.touringRWD;
}

export class RevCounter {
  gear=1;
  rpm=0;
  private readonly scale:number;
  readonly box:Transmission;
  constructor(vehicle:Pick<VehicleProfile,'id'|'maxSpeedKph'>) {
    this.box=transmission(vehicle.id);
    const speeds=this.box.limits;
    this.scale=speeds[speeds.length-1]/vehicle.maxSpeedKph;
  }
  /** No playback history. A seek lands on the same gear as an uninterrupted lap. */
  sample(frame:Pick<LapFrame,'speedKph'>){
    const {limits,redline,idle}=this.box;
    const speed=frame.speedKph*this.scale;
    let i=0;
    while(i<limits.length-1&&speed>=limits[i])i++;
    this.gear=i+1;
    this.rpm=Math.min(redline,Math.max(idle,redline*speed/limits[i]));
    return this;
  }
}
