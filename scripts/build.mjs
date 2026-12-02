import {cp,mkdir,rm,writeFile,access} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true}); await mkdir('dist/vendor',{recursive:true});
for(const f of ['index.html','style.css','config.js','src']) await cp(f,`dist/${f}`,{recursive:true});
await cp('node_modules/@supabase/supabase-js/dist/umd/supabase.js','dist/vendor/supabase.js');
await cp('node_modules/@ffmpeg/ffmpeg/dist/esm','dist/vendor/ffmpeg',{recursive:true});
await cp('node_modules/@ffmpeg/core/dist/esm','dist/vendor/core',{recursive:true});
for(const f of ['vendor/ffmpeg/index.js','vendor/ffmpeg/worker.js','vendor/core/ffmpeg-core.js','vendor/core/ffmpeg-core.wasm']) await access('dist/'+f);
await writeFile('dist/.nojekyll',''); console.log('Built dist/');
