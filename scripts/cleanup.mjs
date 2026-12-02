import {pathToFileURL} from 'node:url';
const validPath = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.mp3$/;
export async function cleanup({url,key,dryRun=true,fetcher=fetch,log=console.log}) {
  if(url!=='https://hvknublnmvduvamjqynt.supabase.co'||!key?.startsWith('sb_secret_'))throw Error('Maintenance configuration missing or invalid');
  async function req(path,method='GET',body,extra={}) {
    const r=await fetcher(url+path,{method,headers:{apikey:key,'Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw Error(`${method} ${path.split('?')[0]}: HTTP ${r.status}`);
    return r.status===204?null:r.json();
  }
  const batch=async preview=>{
    const r=await req('/rest/v1/rpc/songbank_purge_batch','POST',{preview});
    if(!r||!['ideas','songs','albums','pending_audio'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0))throw Error('Invalid purge response');
    return r;
  };
  if(dryRun!==false){const r=await batch(true);log(`Dry run: eligible items: ${r.ideas+r.songs+r.albums}; pending audio: ${r.pending_audio}`);return r;}
  let removed=0,audio=0;
  for(let i=0;;i++){
    if(i>=1000)throw Error('Database batch limit exceeded');
    const r=await batch(false),n=r.ideas+r.songs+r.albums;removed+=n;if(n===0)break;
  }
  for(let i=0;;i++){
    if(i>=1000)throw Error('Audio batch limit exceeded');
    const rows=await req('/rest/v1/songbank_audio_purge?select=audio_path&queued_at=not.is.null&completed_at=is.null&order=audio_path.asc&limit=100');
    if(!Array.isArray(rows))throw Error('Invalid audio queue response');if(!rows.length)break;
    for(const row of rows){
      if(!validPath.test(row.audio_path))throw Error('Invalid audio path');
      // A deleted idea cannot be recreated with this path (persistent registry).
      const filter=new URLSearchParams({audio_path:'eq.'+row.audio_path});
      const refs=await req('/rest/v1/ideas?select=id&limit=1&'+filter);
      if(!Array.isArray(refs)||refs.length)throw Error('Audio still referenced; deletion stopped');
      const result=await req('/storage/v1/object/songbank-audio','DELETE',{prefixes:[row.audio_path]});
      if(!Array.isArray(result))throw Error('Invalid storage deletion response');
      filter.set('completed_at','is.null');filter.set('queued_at','not.is.null');
      const marked=await req('/rest/v1/songbank_audio_purge?'+filter,'PATCH',{completed_at:new Date().toISOString()},{Prefer:'return=representation'});
      if(!Array.isArray(marked)||marked.length!==1)throw Error('Could not acknowledge audio deletion');
      audio++;
    }
  }
  log(`Purged expired items: ${removed}; audio queue completed: ${audio}`);return {removed,audio};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await cleanup({url:process.env.SUPABASE_URL,key:process.env.SUPABASE_CLEANUP_SECRET,dryRun:process.env.DRY_RUN!=='false'});}
  catch(e){console.error('Cleanup failed:',e.message);process.exitCode=1;}
}
