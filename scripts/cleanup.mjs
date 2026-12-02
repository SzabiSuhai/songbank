import {pathToFileURL} from 'node:url';
// Server-only maintenance. Never copy secret keys into source or logs.
export async function cleanup({url,key,dryRun=true,fetcher=fetch,now=Date.now(),log=console.log}) {
  if (url !== 'https://hvknublnmvduvamjqynt.supabase.co' || !key?.startsWith('sb_secret_')) throw Error('Maintenance configuration missing or invalid');
  const headers={apikey:key,'Content-Type':'application/json'};
  const cutoff=new Date(now-30*86400000).toISOString();
  async function request(path,method='GET',body,extra={}) {
    const r=await fetcher(url+path,{method,headers:{...headers,...extra},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw Error(`${method} ${path.split('?')[0]}: HTTP ${r.status}`);
    return r.status===204?null:r.json();
  }
  let count=0;
  for(const table of ['ideas','songs','albums']) {
    let last=null;
    for(let page=0;;page++) {
      if(page>=1000)throw Error('Maintenance batch limit exceeded');
      const q=new URLSearchParams({select:table==='ideas'?'id,audio_path':'id',deleted_at:'lte.'+cutoff,limit:'100',order:'id.asc'});
      if(last)q.set('id','gt.'+last);
      const rows=await request(`/rest/v1/${table}?${q}`);
      if(!Array.isArray(rows))throw Error('Unexpected database response');
      if(!rows.length)break;
      for(const row of rows) {
        if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(row.id))throw Error('Unexpected record identifier');
        if(table==='ideas'&&row.audio_path && row.audio_path!==row.id+'.mp3')throw Error('Unexpected audio path');
        if(!dryRun){
          if(table==='ideas'&&row.audio_path)await request('/storage/v1/object/songbank-audio','DELETE',{prefixes:[row.audio_path]});
          const f=new URLSearchParams({id:'eq.'+row.id,deleted_at:'lte.'+cutoff});
          const deleted=await request(`/rest/v1/${table}?${f}`,'DELETE',undefined,{Prefer:'return=representation'});
          if(!Array.isArray(deleted))throw Error('Unexpected delete response');
          count+=deleted.length;
        }else count++;
      }
      last=rows.at(-1).id;
      if(rows.length<100)break;
    }
  }
  log(`${dryRun?'Dry run: eligible items':'Purged expired items'}: ${count}`);
  return count;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { await cleanup({url:process.env.SUPABASE_URL,key:process.env.SUPABASE_CLEANUP_SECRET,dryRun:process.env.DRY_RUN!=='false'}); }
  catch(e){ console.error('Cleanup failed:',e.message);process.exitCode=1; }
}
