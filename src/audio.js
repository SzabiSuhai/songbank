let ff, loading;
export async function convert(file,report=()=>{}){
 if(!file.size)throw Error('Empty file.'); if(file.size>150*1024*1024)throw Error('Source exceeds the 150 MiB safety limit.');
 if(!loading)loading=(async()=>{report('Loading audio engine…');const {FFmpeg}=await import('../vendor/ffmpeg/index.js');ff=new FFmpeg();await ff.load({coreURL:new URL('../vendor/core/ffmpeg-core.js',import.meta.url).href,wasmURL:new URL('../vendor/core/ffmpeg-core.wasm',import.meta.url).href});})().catch(e=>{loading=null;ff?.terminate();ff=null;throw Error('Audio engine could not load. Use the built site (npm run build). '+e.message)});
 await loading;const input='source',output='result.mp3';
 const progress=({progress})=>report(`Converting… ${Math.max(0,Math.min(99,Math.round(progress*100)))}%`);ff.on('progress',progress);
 try{await ff.writeFile(input,new Uint8Array(await file.arrayBuffer()));report('Converting to MP3…');const rc=await ff.exec(['-i',input,'-map','0:a:0','-vn','-c:a','libmp3lame','-b:a','96k','-ar','44100','-map_metadata','-1','-y',output]);if(rc!==0)throw Error('Unsupported or damaged audio file.');const data=await ff.readFile(output);const blob=new Blob([data],{type:'audio/mpeg'});if(blob.size<1)throw Error('No audio produced.');if(blob.size>50*1024*1024)throw Error('Converted file exceeds 50 MiB.');return blob;}finally{ff.off('progress',progress);for(const n of [input,output])try{await ff.deleteFile(n)}catch{}}
}
