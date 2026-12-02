import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanup} from '../scripts/cleanup.mjs';
const path='00000000-0000-4000-8000-000000000001.mp3';
const counts=(ideas=0,pending_audio=0)=>({ideas,songs:0,albums:0,pending_audio});
function fixture({failStorage=false,referenced=false,failAck=false,pending=true,first=1}={}){
 const calls=[];let batches=0,queued=pending;
 const fetcher=async(url,o)=>{const u=new URL(url),p=u.pathname,b=o.body&&JSON.parse(o.body);calls.push({p,m:o.method,b});let r;
 if(p.endsWith('/rpc/songbank_purge_batch'))r=b.preview?counts(first,Number(queued)):counts(batches++?0:first,Number(queued));
 else if(p.endsWith('/ideas'))r=referenced?[{id:'active'}]:[];
 else if(p.includes('/storage/')){if(failStorage)return {ok:false,status:503};r=[];}
 else if(p.endsWith('/songbank_audio_purge')&&o.method==='GET')r=queued?[{audio_path:path}]:[];
 else if(p.endsWith('/songbank_audio_purge')&&o.method==='PATCH'){if(failAck)return {ok:false,status:503};queued=false;r=[{audio_path:path}];}
 else throw Error('unexpected request');return {ok:true,status:200,json:async()=>r};};
 return {calls,opts:{url:'https://hvknublnmvduvamjqynt.supabase.co',key:'sb_secret_mock',fetcher,log:()=>{}},queued:()=>queued};
}
test('preview only invokes read-only RPC branch',async()=>{const f=fixture();assert.deepEqual(await cleanup(f.opts),counts(1,1));assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0].b,{preview:true});});
test('purges database before removing audio, then acknowledges',async()=>{const f=fixture();assert.deepEqual(await cleanup({...f.opts,dryRun:false}),{removed:1,audio:1});assert.deepEqual(f.calls.map(x=>x.m),['POST','POST','GET','GET','DELETE','PATCH','GET']);assert.equal(f.queued(),false);});
test('storage error leaves queue pending',async()=>{const f=fixture({failStorage:true});await assert.rejects(cleanup({...f.opts,dryRun:false}),/HTTP 503/);assert.equal(f.queued(),true);assert.ok(!f.calls.some(c=>c.m==='PATCH'));});
test('referenced file not removed',async()=>{const f=fixture({referenced:true});await assert.rejects(cleanup({...f.opts,dryRun:false}),/still referenced/);assert.ok(!f.calls.some(c=>c.m==='DELETE'));});
test('ack error leaves queue pending for retry',async()=>{const f=fixture({failAck:true});await assert.rejects(cleanup({...f.opts,dryRun:false}),/HTTP 503/);assert.equal(f.queued(),true);});
test('empty queue and no eligible records',async()=>{const f=fixture({pending:false,first:0});assert.deepEqual(await cleanup({...f.opts,dryRun:false}),{removed:0,audio:0});assert.equal(f.calls.length,2);});
