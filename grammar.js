/* Optional, on-device sentence correction. No sentence is sent to an inference API. */
(function(root){
 const tokens=s=>String(s).match(/\s+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s]/gu)||[];
 function diff(before,after){
  const a=tokens(before),b=tokens(after),dp=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i][j]=a[i]===b[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
  const out=[];let i=0,j=0;
  function push(kind,text){const last=out.at(-1);if(last?.kind===kind)last.text+=text;else out.push({kind,text})}
  while(i<a.length||j<b.length){
   if(i<a.length&&j<b.length&&a[i]===b[j]){push('same',a[i++]);j++}
   else if(i<a.length&&(j===b.length||dp[i+1][j]>=dp[i][j+1]))push('delete',a[i++]);
   else push('insert',b[j++]);
  }
  return out;
 }
 let worker=null,pending=null,idle=null,nextId=0;
 function release(reason='cancelled'){
  clearTimeout(idle);idle=null;
  if(worker){worker.terminate();worker=null}
  if(pending){const p=pending;pending=null;clearTimeout(p.timer);const error=new Error(reason);error.name='AbortError';p.reject(error)}
 }
 function check(text,onProgress=()=>{}){
  text=String(text).trim();if(!text||text.length>300)return Promise.reject(new Error('Use 1–300 characters.'));
  if(pending)return Promise.reject(new Error('Another check is in progress.'));
  if(typeof Worker==='undefined')return Promise.reject(new Error('Web Workers are unavailable.'));
  clearTimeout(idle);
  return new Promise((resolve,reject)=>{
   try{
    if(!worker){
     worker=new Worker(new URL('grammar-worker.js',document.baseURI),{type:'module'});
     worker.onmessage=({data})=>{
      const p=pending;if(!p||data.id!==p.id)return;
      if(data.type==='progress'){p.onProgress(data);return}
      pending=null;clearTimeout(p.timer);
      if(data.type==='result'){idle=setTimeout(()=>release(),45000);p.resolve(data.text)}
      else{release();p.reject(new Error(data.message||'Model could not run.'))}
     };
     worker.onerror=()=>{const p=pending;pending=null;if(p){clearTimeout(p.timer);p.reject(new Error('The local model could not start on this browser.'))}release()};
    }
    const id=++nextId;
    pending={id,resolve,reject,onProgress,timer:setTimeout(()=>{const p=pending;pending=null;release();p?.reject(new Error('The local check timed out.'))},180000)};
    worker.postMessage({id,text});
   }catch(error){release();reject(error)}
  });
 }
 if(typeof document!=='undefined'){
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()});
  root.addEventListener('pagehide',()=>release());
 }
 const api={diff,check,cancel:release};root.WFGrammar=api;
 if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
