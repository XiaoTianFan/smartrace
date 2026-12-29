/** Rendered with tools/blender/profile.py at five millimetres per pixel.
 * The figures are mesh extents and axle centres in mm. The old GT's
 * antenna, for example, is included in its height. See coachwork.md. */
export const cars=[
  {id:'aeroFormula',label:['Formula','方程式'],note:'open-single-seater',
    old:[4648,1943,3100,1321],new:[5616,2000,3600,1142]},
  {id:'touringRWD',label:['GT','GT'],note:'front-engine-gt',
    old:[5184,2292,2750,1570],new:[4746,2048,2630,1239]},
  {id:'momentumFWD',label:['Cup','杯赛'],note:'front-drive-cup-hatch',
    old:[4537,2122,2550,1656],new:[4050,1988,2579,1400]},
] as const;

export const views=[
  {id:'side',label:['Side','侧面'],width:1280,height:400},
  {id:'top',label:['Top','俯视'],width:1280,height:500},
  {id:'front',label:['Front','正面'],width:640,height:400},
  {id:'rear',label:['Rear','尾部'],width:640,height:400},
] as const;

export type Car=(typeof cars)[number];
export type View=(typeof views)[number];

export function profile(car:Car,view:View,age:'old'|'new'){
  const suffix=view.id==='side'?'':'-'+view.id;
  return age+'-'+car.id+suffix+'.jpg';
}

export function selection(search:string){
  const url=new URLSearchParams(search);
  const car=cars.find(x=>x.id===url.get('car'))??cars[0];
  const view=views.find(x=>x.id===url.get('angle'))??views[0];
  const split=Number(url.get('split')||35);
  return {car,view,split:Number.isInteger(split)&&split>=0&&split<=100?split:35};
}

export function replay(car:Car,view:View){
  const location=car.id==='momentumFWD'?'silverstone-gp&at=3463':'cota-gp&at=680';
  return '/?view=orbit&angle='+view.id+'&car='+car.id+'&track='+location;
}
