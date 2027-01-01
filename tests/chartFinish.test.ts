import test from 'node:test';
import assert from 'node:assert/strict';
import {chartSeek,chartStation,initialCursor} from '../src/lib/roadPosition';
import type {LapResult} from '../src/model/schema';

test('a seek to the last chart tick retains the finish until the replay crosses the line',()=>{
  const length=6201;
  const lap={corners:[]} as unknown as LapResult;
  for(const n of [310,length,2*length]){
    assert.equal(chartSeek(0,0,n),0);
    assert.equal(chartStation(n,0,n),n);
    assert.equal(chartSeek(n,0,n),.999999);
    assert.equal(initialCursor(lap,length,n,chartSeek(n,0,n)),n);
    assert.equal(initialCursor(lap,length,n,chartSeek(0,0,n)),0);
  }
});

test('a start-line crossing keeps the distance label and clock aligned in either wrapped section',()=>{
  const n=310;
  for(const at of [0,n]){
    const start=at-4;
    assert.equal(chartStation(at-1,start,n),n-1);
    assert.equal(chartSeek(at,start,n),.999999);
    assert.equal(chartStation(at,start,n),n);
    assert.equal(chartSeek(at+1,start,n),1/n);
    assert.equal(chartSeek(at,at,n),0);
  }
});
