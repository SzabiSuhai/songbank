import {tables,uid,stamp,expired} from './model.js';
const key='songbank-local-v1';
const bucket='songbank-audio';
function result({data,error}){if(error)throw Error(error.message);return data}
function dbOpen(){return new Promise((ok,no)=>{const r=indexedDB.open('songbank-demo-audio',1);r.onupgradeneeded=()=>r.result.createObjectStore('audio');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function idb(mode,action){const db=await dbOpen();return new Promise((ok,no)=>{const tx=db.transaction('audio',mode),r=action(tx.objectStore('audio'));tx.oncomplete=()=>{db.close();ok(r.result)};tx.onerror=()=>{db.close();no(tx.error)};tx.onabort=()=>{db.close();no(tx.error)}})}
export class LocalBackend{
 constructor(){this.local=true;this.user={id:'local-user',email:'demo@local'};this.state=JSON.parse(localStorage.getItem(key)||'null')||{...Object.fromEntries(tables.map(t=>[t,[]])),profiles:[{id:'local-user',display_name:'You'},{id:'local-gera',display_name:'Gera (sample)'}],albums:[{id:uid(),title:'First album',description:'',version:1,created_at:stamp(),updated_at:stamp(),deleted_at:null}],seq:{ideas:0,songs:0}};this.save()}
 save(){localStorage.setItem(key,JSON.stringify(this.state))}
 async load(){return structuredClone(this.state)}
 async add(t,r){const row={id:uid(),...r};if(['ideas','songs','albums'].includes(t))Object.assign(row,{created_at:stamp(),updated_at:stamp(),version:1,deleted_at:null});if(t==='ideas'||t==='songs')row.no=++this.state.seq[t];if(t==='comments')row.created_at=stamp();this.state[t].push(row);this.save();return structuredClone(row)}
 async update(t,r,patch){const found=this.state[t].find(x=>x.id===r.id);if(!found||('version'in r&&found.version!==r.version))throw Error('This item changed. Refresh and retry.');if(expired(found))throw Error('Trash retention expired.');Object.assign(found,patch);if('version'in found){found.version++;found.updated_at=stamp()}this.save();return structuredClone(found)}
 async remove(t,r){this.state[t]=this.state[t].filter(x=>x.id!==r.id);if(t==='ideas'||t==='songs'){const field=t==='ideas'?'idea_id':'song_id';for(const tab of ['song_ideas','comments',...(t==='ideas'?['favorites']:[])])this.state[tab]=this.state[tab].filter(x=>x[field]!==r.id)}this.save()}
 async upload(path,blob){await idb('readwrite',s=>s.put(blob,path))}
 async removeAudio(path){await idb('readwrite',s=>s.delete(path))}
 async audio(path){const b=await idb('readonly',s=>s.get(path));if(!b)throw Error('Audio not found.');return b}
 async url(path){return URL.createObjectURL(await this.audio(path))}
 async signOut(){}
}
export async function connect(config){if(!window.supabase){await new Promise((ok,no)=>{const s=document.createElement('script');s.src='./vendor/supabase.js';s.onload=ok;s.onerror=()=>no(Error('Supabase SDK missing. Run npm install and npm run build.'));document.head.append(s)})}return new CloudBackend(window.supabase.createClient(config.supabaseUrl,config.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true}}))}
class CloudBackend{
 constructor(client){this.client=client;this.local=false;this.user=null}
 async session(){const d=result(await this.client.auth.getSession());this.user=d.session?.user||null;return this.user}
 async login(email,password){const d=result(await this.client.auth.signInWithPassword({email,password}));this.user=d.user;return this.user}
 async signOut(){result(await this.client.auth.signOut());this.user=null}
 async load(){const loadTable=async t=>{let rows=[],start=0;while(true){const batch=result(await this.client.from(t).select('*').order('id').range(start,start+499));rows.push(...batch);if(batch.length<500)return rows;start+=500}};const all=Object.fromEntries(await Promise.all(tables.map(async t=>[t,await loadTable(t)])));if(!all.profiles.some(x=>x.id===this.user?.id))throw Error('This account is not a workspace member. Ask the administrator to add your profile.');return all}
 async add(t,r){return result(await this.client.from(t).insert(r).select().single())}
 async update(t,r,patch){let q=this.client.from(t).update(patch).eq('id',r.id);if('version'in r)q=q.eq('version',r.version);const d=result(await q.select().maybeSingle());if(!d)throw Error('This item changed or is no longer available. Close this editor, refresh and retry.');return d}
 async remove(t,r){const d=result(await this.client.from(t).delete().eq('id',r.id).select('id'));if(!d.length)throw Error('Item could not be deleted. Refresh and retry.')}
 async upload(path,blob){result(await this.client.storage.from(bucket).upload(path,blob,{contentType:'audio/mpeg',upsert:false}))}
 async removeAudio(path){result(await this.client.storage.from(bucket).remove([path]))}
 async audio(path){return result(await this.client.storage.from(bucket).download(path))}
 async url(path){return result(await this.client.storage.from(bucket).createSignedUrl(path,900)).signedUrl}
}
