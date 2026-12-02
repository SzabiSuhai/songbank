// Coalesces server invalidations; never applies a stale or unsafe snapshot.
export function createSync({load,canApply,revision,apply,onError=()=>{},onPending=()=>{},delay=300,blockedDelay=800,errorDelay=5000}){
 let pending=false,running=false,stopped=false,timer=null;
 function mark(value){if(pending!==value){pending=value;onPending(value)}}
 function schedule(ms=delay){if(stopped||running||!pending||timer!==null)return;timer=setTimeout(()=>{timer=null;void flush()},ms)}
 function request(){if(stopped)return;mark(true);schedule()}
 async function flush(){
  if(timer!==null){clearTimeout(timer);timer=null}
  if(stopped||running||!pending)return;
  if(!canApply()){schedule(blockedDelay);return}
  running=true;mark(false);const before=revision();let nextDelay=delay;
  try{
   const snapshot=await load();
   if(stopped)return;
   if(!canApply()||revision()!==before){mark(true);nextDelay=blockedDelay;return}
   apply(snapshot);
  }catch(error){if(!stopped){mark(true);nextDelay=errorDelay;onError(error)}}
  finally{running=false;if(!stopped)schedule(nextDelay)}
 }
 function stop(){stopped=true;if(timer!==null)clearTimeout(timer);timer=null;mark(false)}
 return {request,flush,stop};
}
