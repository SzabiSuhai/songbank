// Server-only scheduled purge. Never put this service-role key in config.js.
const url=process.env.SUPABASE_URL?.replace(/\/$/,'');const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!url||!key){console.log('Cleanup not configured; app will purge on open/refresh.');process.exit(0)}
const headers={apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'};
const cutoff=new Date(Date.now()-30*86400000).toISOString();
async function request(path,method='GET',body){const r=await fetch(url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw Error(`${method} ${path.split('?')[0]}: ${r.status} ${await r.text()}`);return r.status===204?null:r.json()}
let count=0;
for(const table of ['ideas','songs','albums']){
 while(true){const q=new URLSearchParams({select:table==='ideas'?'id,audio_path':'id',deleted_at:'lte.'+cutoff,limit:'100',order:'id'});const rows=await request(`/rest/v1/${table}?${q}`);if(!rows.length)break;
 for(const row of rows){if(table==='ideas'&&row.audio_path)await request('/storage/v1/object/songbank-audio','DELETE',{prefixes:[row.audio_path]});const f=new URLSearchParams({id:'eq.'+row.id,deleted_at:'lte.'+cutoff});await request(`/rest/v1/${table}?${f}`,'DELETE');count++;}
 }
}console.log(`Purged ${count} expired items.`);
