import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSync} from '../src/sync.js';
function fixture(overrides={}){
 const calls=[];let allowed=true,rev=0,loads=0;
 const s=createSync({load:async()=>++loads,canApply:()=>allowed,revision:()=>rev,apply:x=>calls.push(x),delay:60000,blockedDelay:60000,errorDelay:60000,...overrides});
 return {s,calls,allow:v=>allowed=v,bump:()=>rev++,loads:()=>loads};
}
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject}}
test('many events are coalesced into a single read',async()=>{const f=fixture();try{f.s.request();f.s.request();f.s.request();await f.s.flush();assert.deepEqual(f.calls,[1]);assert.equal(f.loads(),1)}finally{f.s.stop()}});
test('an open editor defers reads until safe',async()=>{const f=fixture();try{f.allow(false);f.s.request();await f.s.flush();assert.equal(f.loads(),0);f.allow(true);await f.s.flush();assert.deepEqual(f.calls,[1])}finally{f.s.stop()}});
test('editor opened during read prevents applying snapshot',async()=>{const d=deferred();const f=fixture({load:()=>d.promise});try{f.s.request();const p=f.s.flush();f.allow(false);d.resolve(42);await p;assert.deepEqual(f.calls,[]);f.allow(true);await f.s.flush();assert.deepEqual(f.calls,[42])}finally{f.s.stop()}});
test('local mutation during read rejects the old snapshot',async()=>{const d=deferred();let count=0;const f=fixture({load:()=>++count===1?d.promise:Promise.resolve(2)});try{f.s.request();const p=f.s.flush();f.bump();d.resolve(1);await p;assert.deepEqual(f.calls,[]);await f.s.flush();assert.deepEqual(f.calls,[2])}finally{f.s.stop()}});
test('new changes during a read trigger a follow-up read',async()=>{const d=deferred();let count=0;const f=fixture({load:()=>++count===1?d.promise:Promise.resolve(2)});try{f.s.request();const p=f.s.flush();f.s.request();d.resolve(1);await p;await f.s.flush();assert.deepEqual(f.calls,[1,2])}finally{f.s.stop()}});
test('failed network reads are retried',async()=>{let n=0,errors=0;const f=fixture({load:async()=>{if(++n===1)throw Error('offline');return n},onError:()=>errors++});try{f.s.request();await f.s.flush();assert.equal(errors,1);await f.s.flush();assert.deepEqual(f.calls,[2])}finally{f.s.stop()}});
test('logout cancels outstanding reads and timers',async()=>{const d=deferred();const f=fixture({load:()=>d.promise});f.s.request();const p=f.s.flush();f.s.stop();d.resolve(42);await p;f.s.request();await f.s.flush();assert.deepEqual(f.calls,[])});
