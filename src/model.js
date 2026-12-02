export const categories=['Uncategorized','Melody','Chord progression','Riff','Bassline','Rhythm','Lyrics','Lyric concept','Song title','Arrangement','Sound concept','Song concept','Other'];
export const statuses=['Concept','In development','Demo','Finished','On hold'];
export const sections=['Unassigned','Intro','Verse','Pre-chorus','Chorus','Bridge','Solo','Outro','Lyrics','Song title','General concept'];
export const tables=['albums','ideas','songs','song_ideas','comments','favorites','profiles'];
export const DAY=86400000;
export const expired=(r,now=Date.now())=>!!r.deleted_at&&Date.parse(r.deleted_at)<=now-30*DAY;
export const code=(r,t)=>`${t==='ideas'?'IDEA':'SONG'}-${String(r.no).padStart(t==='ideas'?4:3,'0')}`;
export const titleOf=(r,t='ideas')=>r.title||`${t==='ideas'?'Untitled idea':'Untitled song'} · ${code(r,t)}`;
export const match=(r,q)=>{const s=[r.title,r.body,r.category,(r.tags||[]).join(' '),r.original_name,code(r,'ideas')].join(' ').toLocaleLowerCase();return q.trim().toLocaleLowerCase().split(/\s+/).every(w=>s.includes(w))};
export const stamp=()=>new Date().toISOString();
export function tagsOf(s){return [...new Set(s.split(',').map(x=>x.trim()).filter(Boolean))]}
export function fileTitle(name){return name.replace(/\.[^.]+$/,'')||name}
export function duration(s){return Number.isFinite(s)?`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`:'–'}
export function orderedLinks(rows,song){return rows.filter(x=>x.song_id===song).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id))}
export const uid=()=>crypto.randomUUID();
