import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {createElement} from 'react';
import {act,create,type ReactTestRenderer} from 'react-test-renderer';
import {cars,views,profile,replay,selection} from '../src/studio/models';
import {Studio} from '../src/studio/Studio';

const photos=Object.fromEntries(readdirSync('studio/profiles').map(name=>[name,'/studio/profiles/'+name]));

function frameDimensions(file:string){
  const jpg=readFileSync('studio/profiles/'+file);
  assert.ok(jpg[0]===255&&jpg[1]===216);
  // Length-prefixed JPEG segments, SOF0 through SOF2.
  for(let i=2;i+9<jpg.length;i+=2+jpg.readUInt16BE(i+2)){
    assert.equal(jpg[i],255);
    if([192,193,194].includes(jpg[i+1]))return [jpg.readUInt16BE(i+7),jpg.readUInt16BE(i+5)];
  }
  throw new Error('Missing frame in '+file);
}

test('studio plates are registered pairs at exactly 5 mm per pixel',()=>{
  assert.equal(Object.keys(photos).length,24);
  for(const car of cars)for(const view of views){
    const query='?car='+car.id+'&angle='+view.id+'&split=0';
    assert.deepEqual(selection(query),{car,view,split:0});
    const url=new URL(replay(car,view),'https://example.org');
    assert.equal(url.searchParams.get('view'),'orbit');
    assert.equal(url.searchParams.get('car'),car.id);
    assert.equal(url.searchParams.get('angle'),view.id);
    assert.equal(view.width*5,view.id==='side'||view.id==='top'?6400:3200);
    for(const age of ['old','new'] as const){
      const name=profile(car,view,age);
      assert.deepEqual(frameDimensions(name),[view.width,view.height],name);
    }
  }
});

test('unsupported cars, angles and divider values use the default comparison',()=>{
  for(const split of ['NaN','-1','3.34','101','Infinity','']){
    assert.deepEqual(selection('?angle=chase&car=x&split='+split),selection(''));
  }
});

test('the studio loads one pair, preserves a split across choices and returns to the chosen orbit',async context=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.assign(globalThis,{document:{documentElement:{lang:''}},IS_REACT_ACT_ENVIRONMENT:true});
  context.mock.timers.enable({apis:['setTimeout']});
  let ui:ReactTestRenderer|undefined;
  try{
    await act(async()=>{ui=create(createElement(Studio,{initialLanguage:'en',search:'',photos}))});
    const page=ui!.root;
    const click=async (label:string)=>{
      const item=page.findAllByType('button').find(x=>x.children[0]===label);
      assert.ok(item,label);
      await act(async()=>item.props.onClick());
    };
    const split=()=>page.findByType('input');
    assert.equal(split().props.value,35);
    await act(async()=>split().props.onChange({currentTarget:{valueAsNumber:71}}));
    for(const car of cars){
      await click(car.label[0]);
      for(const view of views){
        await click(view.label[0]);
        const pair=page.findAllByType('img');
        assert.equal(pair.length,2);
        assert.equal(pair[0].props.src,photos[profile(car,view,'new')]);
        assert.equal(pair[1].props.src,photos[profile(car,view,'old')]);
        await act(async()=>{pair[1].props.onLoad();pair[0].props.onLoad()});
        assert.equal(page.findByProps({className:'plate'}).props['data-ready'],true);
        assert.equal(page.findByProps({className:'open'}).props.href,replay(car,view));
        assert.equal(split().props.value,71);
      }
    }
    await click('Previous');assert.equal(split().props.value,100);
    await click('Rebuilt');assert.equal(split().props.value,0);
    await click('Rebuilt');assert.equal(split().props.value,35);
    await click('中文');await click('侧面');await click('方程式');
    assert.equal(document.documentElement.lang,'zh-CN');
    assert.match(JSON.stringify(ui!.toJSON()),/5,616/);
    await act(async()=>page.findAllByType('img')[0].props.onError());
    assert.ok(page.findByProps({role:'alert'}));
    await click('尾部');assert.equal(page.findAllByType('img').length,2);
  }finally{
    await act(async()=>ui?.unmount());
    if(prior)Object.defineProperty(globalThis,'document',prior);
    else Reflect.deleteProperty(globalThis,'document');
    context.mock.timers.reset();
  }
});
