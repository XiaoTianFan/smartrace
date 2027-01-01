import {test} from 'node:test';
import assert from 'node:assert/strict';
import {act,createElement,Suspense,startTransition,use,useEffect,useLayoutEffect} from 'react';
import {create,type ReactTestRenderer} from 'react-test-renderer';
import {useStudyTravel} from '../src/lib/useStudyTravel';
import {defaultLineSetup,type CircuitStudySession} from '../src/model';

function study(trackId:string):CircuitStudySession{
  const pair=(dir:'forward'|'reverse')=>({base:defaultLineSetup(dir),candidate:defaultLineSetup(dir)});
  return {trackId,schemaVersion:1,vehicleId:'aeroFormula',activeDirection:'forward',
    setupsByDirection:{forward:pair('forward'),reverse:pair('reverse')}};
}

function deferred(){
  let finish!:(value:boolean)=>void;
  const ready=new Promise<boolean>(resolve=>{finish=resolve;});
  return {ready,finish};
}

test('an older replay resolving during a new circuit download cannot change the visible study',async()=>{
  const delayedLap=deferred(),delayedCatalog=deferred();
  const prepare=(id:string)=>id==='baku-gp'?delayedCatalog.ready:undefined;
  const acting=Object.getOwnPropertyDescriptor(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',{configurable:true,value:true});
  let app:ReactTestRenderer|undefined;
  let state!:ReturnType<typeof useStudyTravel>;
  const arrived:string[]=[];
  function Lab(){
    const status=useStudyTravel(()=>study('suzuka-gp'),prepare);
    if(status.session.trackId==='monaco-gp')use(delayedLap.ready);
    useLayoutEffect(()=>{state=status;});
    return createElement('span',{},status.session.trackId);
  }
  function select(id:string){
    void state.visit(id,()=>study(id),undefined,()=>arrived.push(id));
  }
  try{
    await act(()=>{app=create(createElement(Suspense,{fallback:'pending'},createElement(Lab)));});
    await act(()=>select('monaco-gp'));
    assert.equal(state.travel,'loading');
    await act(()=>select('baku-gp'));
    await act(async()=>{delayedLap.finish(true);});
    assert.equal(state.session.trackId,'suzuka-gp');
    assert.equal(state.travel,'loading');
    assert.deepEqual(arrived,[]);
    await act(async()=>{delayedCatalog.finish(true);});
    assert.equal(state.session.trackId,'baku-gp');
    assert.deepEqual(arrived,['baku-gp']);
    assert.equal(state.travel,undefined);
  }finally{
    await act(()=>app?.unmount());
    if(acting)Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',acting);
    else Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});

test('reselecting the visible circuit, editing, retrying and opening a preset supersede pending loads',async()=>{
  const acting=Object.getOwnPropertyDescriptor(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',{configurable:true,value:true});
  const waits:ReturnType<typeof deferred>[]=[];
  const prepare=()=>{const next=deferred();waits.push(next);return next.ready;};
  let app:ReactTestRenderer|undefined;
  let state!:ReturnType<typeof useStudyTravel>;
  function Lab(){
    state=useStudyTravel(()=>study('monza-gp'),prepare);
    return null;
  }
  try{
    await act(()=>{app=create(createElement(Lab));});
    const preset={...study('shanghai-gp'),activeDirection:'reverse' as const};
    const open=()=>{void state.visit(preset.trackId,()=>preset,preset);};
    await act(open);
    await act(()=>state.cancelVisit());
    await act(async()=>{waits[0].finish(true);});
    assert.equal(state.session.trackId,'monza-gp');
    assert.equal(state.travel,undefined);
    await act(open);
    await act(()=>state.setSession(s=>({...s,activeDirection:'reverse'})));
    await act(async()=>{waits[1].finish(true);});
    assert.equal(state.session.trackId,'monza-gp');
    assert.equal(state.session.activeDirection,'reverse');
    await act(open);
    await act(async()=>{waits[2].finish(false);});
    const failure=(state as ReturnType<typeof useStudyTravel>).travel;
    assert.ok(failure&&failure!=='loading');
    assert.equal(failure.study,preset);
    await act(failure.retry);
    await act(async()=>{waits[3].finish(true);});
    assert.equal(state.session,preset);
    assert.equal(state.travel,undefined);
  }finally{
    await act(()=>app?.unmount());
    if(acting)Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',acting);
    else Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});

test('settling a previous vehicle replay does not cancel a newer preset download',async()=>{
  const delayedLap=deferred(),delayedCatalog=deferred();
  const prepare=()=>delayedCatalog.ready;
  const acting=Object.getOwnPropertyDescriptor(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',{configurable:true,value:true});
  let app:ReactTestRenderer|undefined;
  let state!:ReturnType<typeof useStudyTravel>;
  function Lab(){
    const status=useStudyTravel(()=>study('suzuka-gp'),prepare);
    if(status.session.vehicleId==='touringRWD')use(delayedLap.ready);
    useLayoutEffect(()=>{state=status;});
    // Match the workspace effect for normalizing already-correct baselines.
    useEffect(()=>{status.reconcileSession(current=>current);},[status.session.vehicleId]);
    return null;
  }
  try{
    await act(()=>{app=create(createElement(Suspense,{fallback:'pending'},createElement(Lab)));});
    await act(()=>startTransition(()=>state.setSession(current=>({...current,vehicleId:'touringRWD'}))));
    const preset=study('baku-gp');
    await act(()=>{void state.visit(preset.trackId,()=>preset,preset);});
    assert.equal(state.travel,'loading');
    await act(async()=>{delayedLap.finish(true);});
    assert.equal(state.travel,'loading');
    await act(async()=>{delayedCatalog.finish(true);});
    assert.equal(state.session,preset);
    assert.equal(state.travel,undefined);
  }finally{
    await act(()=>app?.unmount());
    if(acting)Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',acting);
    else Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  }
});

test('a circuit selection retains the car whose replay is still loading',async t=>{
  const acting=Object.getOwnPropertyDescriptor(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',{configurable:true,value:true});
  t.after(()=>{
    if(acting)Object.defineProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT',acting);
    else Reflect.deleteProperty(globalThis,'IS_REACT_ACT_ENVIRONMENT');
  });
  for(const cached of [false,true]){
    const delayedLap=deferred(),delayedCatalog=deferred();
    const prepare=()=>cached?undefined:delayedCatalog.ready;
    let app:ReactTestRenderer|undefined;
    let state!:ReturnType<typeof useStudyTravel>;
    function Lab(){
      const status=useStudyTravel(()=>study('suzuka-gp'),prepare);
      if(status.session.vehicleId==='touringRWD'&&status.session.trackId==='suzuka-gp')use(delayedLap.ready);
      useLayoutEffect(()=>{state=status;});
      return null;
    }
    try{
      await act(()=>{app=create(createElement(Suspense,{fallback:'pending'},createElement(Lab)));});
      await act(()=>startTransition(()=>state.setSession(current=>({...current,vehicleId:'touringRWD'}))));
      await act(()=>{void state.visit('baku-gp',current=>({...study('baku-gp'),vehicleId:current.vehicleId}));});
      await act(async()=>{delayedLap.finish(true);});
      await act(async()=>{delayedCatalog.finish(true);});
      assert.equal(state.session.trackId,'baku-gp');
      assert.equal(state.session.vehicleId,'touringRWD');
    }finally{
      await act(()=>app?.unmount());
    }
  }
});
