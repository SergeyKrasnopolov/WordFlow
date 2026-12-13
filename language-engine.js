/* Optional language engines. Preferences and downloaded models are device-local. */
(function(root){
 const models={tiny:{name:'Whisper Tiny EN',repo:'onnx-community/whisper-tiny.en',mb:'45–80 MB'},base:{name:'Whisper Base EN',repo:'onnx-community/whisper-base.en',mb:'80–120 MB'},grammar:{name:'FLAN-T5 Small (experimental)',repo:'Xenova/flan-t5-small',mb:'90–150 MB'},gec:{name:'GEC-T5 Small (experimental)',repo:'Alfre9s/ourfamilybook-grammar',mb:'~97 MB'}};
 const key='wf_language_engine_v1';
 function clean(v){return {speech:['tiny','base'].includes(v?.speech)?v.speech:'browser',grammar:['grammar','gec'].includes(v?.grammar)?v.grammar:'rules'}}
 function chunks(text){const s=String(text);if(!s.trim()||s.length>12000)throw Error('Use 1–12000 characters');const parts=[];let rest=s;while(rest.length>300){let n=300;const prefix=rest.slice(0,n),sentence=[...prefix.matchAll(/[.!?]\s+/g)].at(-1);if(sentence&&sentence.index>60)n=sentence.index+1;else {const i=prefix.lastIndexOf(' ');if(i>0)n=i}parts.push(rest.slice(0,n));rest=rest.slice(n)}if(rest)parts.push(rest);return parts}
 // A grammar correction must remain recognizably the same text.
 function validCorrection(before,after){
  if(typeof after!=='string'||!after.trim())return false;
  const src=String(before).trim(),dst=after.trim(),words=t=>t.toLowerCase().match(/[a-z]+(?:['’][a-z]+)*/g)||[];
  const x=words(src),y=words(dst);if(!x.length||!y.length)return false;
  if(src===dst)return true;
  // Do not silently change numerical facts or add/remove negation.
  const numbers=t=>t.match(/\d+(?:[.,]\d+)*/g)||[],negative=t=>(t.toLowerCase().replace(/’/g,"'").match(/\b(?:not|never|no|without)\b|n't\b/g)||[]).length;
  if(JSON.stringify(numbers(src))!==JSON.stringify(numbers(dst))||negative(src)!==negative(dst))return false;
  if(/^(?:[-–—•.*\s]+|(?:yes|no|correct|incorrect|none|n\/a|ok|okay|true|false)[.!]?|(?:no (?:correction|errors|changes)(?: needed| found| necessary| suggested)?)[.!]?)$/i.test(dst))return false;
  if(y.length<Math.ceil(x.length*.65)||y.length>Math.max(x.length+4,Math.ceil(x.length*1.6)))return false;
  if(dst.length<Math.max(1,src.length*.5)||dst.length>Math.max(src.length+30,src.length*1.8))return false;
  // Match exact words and modest inflections/typos in order; reject unrelated rewrites.
  const norm=t=>t.replace(/’/g,"'"),near=(a,b)=>{a=norm(a);b=norm(b);if(a===b)return true;if(Math.min(a.length,b.length)<3)return false;if(Math.abs(a.length-b.length)>3)return false;if(a.length>=4&&b.length>=4&&a.slice(0,4)===b.slice(0,4))return true;let i=0,j=0,d=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue}if(++d>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++}}return d+a.length-i+b.length-j<=1};
  const dp=new Uint16Array(y.length+1);for(const w of x){let prev=0;for(let j=1;j<=y.length;j++){const old=dp[j];dp[j]=near(w,y[j-1])?prev+1:Math.max(dp[j],dp[j-1]);prev=old}}
  return dp[y.length]>=Math.max(1,Math.ceil(x.length*.55));
 }
 if(typeof module!=='undefined')module.exports={clean,chunks,models,validCorrection};
 if(typeof document==='undefined')return;
 const preferenceStorage=root.WFDeviceSettings?.storage??localStorage;
 let prefs=clean(null);try{prefs=clean(JSON.parse(preferenceStorage.getItem(key)))}catch(_){}
 const listeners=new Set(),verified=new Set(),records={};let worker=null,pending=null,seq=0,idle=null,status={model:'',stage:'idle',detail:'',percent:null};
 const manifestKey='wf_language_model_files_v1';
 let manifests={};try{manifests=JSON.parse(localStorage.getItem(manifestKey)||'{}')||{}}catch(_){}
 const tracked={},expected={};let inventory={};let scanSeq=0;
 function notify(){for(const cb of listeners)try{cb()}catch(_){}}
 function saveManifest(){try{localStorage.setItem(manifestKey,JSON.stringify(manifests))}catch(_){}}
 function aggregate(files){const all=Object.values(files||{}),known=all.filter(f=>f.total>0);const total=known.reduce((n,f)=>n+f.total,0),loaded=known.reduce((n,f)=>n+Math.min(f.total,f.loaded||0),0);return {percent:total?Math.round(100*loaded/total):null,loaded,total,files:all.length}}
 function track(model,d){if(d.event==='manifest'&&Array.isArray(d.files)){expected[model]=new Set(d.files.map(x=>x.file));const files=tracked[model]||(tracked[model]={});for(const x of d.files){if(Number.isFinite(x.total)&&x.total>0)files[x.file]={loaded:0,total:x.total,done:false}}return}if(!d.file)return;const files=tracked[model]||(tracked[model]={}),f=files[d.file]||(files[d.file]={loaded:0,total:0,done:false});if(Number.isFinite(d.total)&&d.total>0)f.total=d.total;if(Number.isFinite(d.loaded)&&d.loaded>=0)f.loaded=d.loaded;if(d.event==='done'){f.done=true;f.loaded=f.total||f.loaded;if(!manifests[model]?.tested){manifests[model]={tested:false,files:{...manifests[model]?.files,...files}};saveManifest()}}if(d.event==='progress'&&Number.isFinite(d.percent)&&f.total&&!Number.isFinite(d.loaded))f.loaded=f.total*d.percent/100;}
 function publish(next){status=next;if(next.model)records[next.model]={...next};if(['cancelled','error'].includes(next.stage)){const files=tracked[next.model];if(files&&Object.keys(files).length&&!manifests[next.model]?.tested){manifests[next.model]={tested:false,files:{...manifests[next.model]?.files,...files}};saveManifest()}verifyCache()}notify()}
 function fileInCache(urls,model,file){return urls.some(u=>u.includes('/'+models[model].repo+'/')&&u.split(/[?#]/)[0].endsWith('/'+file))}
 async function verifyCache(){const token=++scanSeq;let urls=[];try{for(const name of await caches.keys()){const cache=await caches.open(name);for(const r of await cache.keys())urls.push(r.url)}}catch(_){if(token===scanSeq){inventory={};notify()}return}
  if(token!==scanSeq)return;
  for(const id of Object.keys(models)){const manifest=manifests[id],files=manifest?.files||{},names=Object.keys(files),matching=urls.filter(u=>u.includes('/'+models[id].repo+'/'));const found=names.filter(file=>fileInCache(urls,id,file));const complete=!!manifest?.tested&&names.length>0&&found.length===names.length;const known=aggregate(Object.fromEntries(names.map(file=>[file,{total:files[file].total||0,loaded:found.includes(file)?files[file].total||0:0}])));inventory[id]={checked:true,complete,count:matching.length,percent:known.percent};}notify();
 }
 function modelStatus(id){const r=records[id],cache=inventory[id]||{},active=pending?.model===id,stats=aggregate(expected[id]?.size?Object.fromEntries(Object.entries(tracked[id]||{}).filter(([file])=>expected[id].has(file))):tracked[id]);return {...cache,active,startTime:active?pending.startedAt:null,stage:active?status.stage:r?.stage||'idle',detail:active?status.detail:r?.detail||'',percent:active?status.percent:cache.complete?100:cache.percent??null,transferPercent:active?stats.percent:null,totalKnown:!!expected[id]?.size,loaded:stats.loaded,total:stats.total,verified:verified.has(id),ready:!!cache.complete,sessionReady:verified.has(id)}}

 function release(){clearTimeout(idle);worker?.terminate();worker=null}
 function cancel(reason='Cancelled'){if(pending){const p=pending;pending=null;clearTimeout(p.timer);release();publish({model:p.model,stage:'cancelled',detail:reason,percent:null});const e=Error(reason);if(reason==='Grammar check timed out')e.name='TimeoutError';p.reject(e);verifyCache()}else release()}
 function run(model,type,extra={},timeout=type==='prepare'?600000:180000){
  if(!models[model])return Promise.reject(Error('Unknown model'));
  if(pending)return Promise.reject(Error('Language engine busy'));
  clearTimeout(idle);
  return new Promise((resolve,reject)=>{
   try{
    if(!worker){worker=new Worker(new URL('language-worker.js',document.baseURI),{type:'module'});
     worker.onmessage=({data})=>{if(!pending||data.id!==pending.id)return;const p=pending;if(data.type==='progress'){track(p.model,data);publish({model:p.model,stage:data.event==='testing'?'testing':'loading',detail:data.detail,percent:Number.isFinite(data.percent)?data.percent:null});return}
      pending=null;clearTimeout(p.timer);idle=setTimeout(release,90000);
      if(data.type==='result'){verified.add(p.model);const files=tracked[p.model]||{};if(Object.keys(files).length){manifests[p.model]={tested:true,files:{...manifests[p.model]?.files,...files}};saveManifest()}publish({model:p.model,stage:'ready',detail:'Ready',percent:100});verifyCache();p.resolve(data.value)}
      else{publish({model:p.model,stage:'error',detail:data.message,percent:null});p.reject(Error(data.message))}
     };
     worker.onerror=()=>{if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);release();publish({model:p.model,stage:'error',detail:'Worker failed',percent:null});p.reject(Error('Language worker failed'))};
    }
    tracked[model]={};delete expected[model];const id=++seq,timer=setTimeout(()=>{if(pending?.id===id)cancel(type==='grammar'?'Grammar check timed out':'Cancelled')},timeout);
    pending={id,model,type,resolve,reject,timer,startedAt:Date.now()};publish({model,stage:type==='prepare'?'loading':'running',detail:'',percent:null});worker.postMessage({id,model,type,...extra},extra.samples?[extra.samples.buffer]:[]);
   }catch(e){if(pending){clearTimeout(pending.timer);pending=null}release();publish({model,stage:'error',detail:String(e.message||e),percent:null});reject(e)}
  });
 }
 function configure(next){const p=clean({...prefs,...next});preferenceStorage.setItem(key,JSON.stringify(p));prefs=p;for(const cb of listeners)try{cb()}catch(_){}}
 async function pcm(blob){const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('Audio decoding unavailable');const c=new C();try{const b=await c.decodeAudioData(await blob.arrayBuffer());if(!b.length||b.duration>60)throw Error('Record up to 60 seconds');const n=Math.max(1,Math.round(b.duration*16000));const off=new OfflineAudioContext(1,n,16000),source=off.createBufferSource();source.buffer=b;source.connect(off.destination);source.start();const rendered=await off.startRendering();return rendered.getChannelData(0).slice()}finally{await c.close().catch(()=>{})}}
 // Local Whisper is batch recognition; keep recording/processing distinct and cancellable.
 class LocalRecognition{
  constructor(){this.model=prefs.speech;this.isLocal=true;this.epoch=0;this.rec=null;this.stream=null;this.timer=null;this.stopping=false;this.running=false;this.inferenceId=null}
  start(){if(this.running)throw Error('Already recording');this.running=true;this.stopping=false;const epoch=++this.epoch;this.timer=setTimeout(()=>this.fail(epoch,'microphone-timeout'),15000);this.capture(epoch)}
  async capture(epoch){let stream;try{
   if(!navigator.mediaDevices?.getUserMedia||!root.MediaRecorder)throw Error('audio-capture');
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
   if(epoch!==this.epoch||!this.running){stream.getTracks().forEach(t=>t.stop());return}
   clearTimeout(this.timer);this.stream=stream;const recorder=new MediaRecorder(stream),parts=[];this.rec=recorder;
   recorder.ondataavailable=e=>{if(epoch===this.epoch&&this.running&&e.data.size)parts.push(e.data)};
   recorder.onerror=()=>this.fail(epoch,'audio-capture');
   recorder.onstop=async()=>{if(epoch!==this.epoch||!this.running)return;this.cleanup();this.stopping=true;this.onprocessing?.();this.timer=setTimeout(()=>this.fail(epoch,'recognition-timeout'),40000);try{
    if(!parts.length){this.fail(epoch,'no-speech');return}
    const audio=await pcm(new Blob(parts,{type:recorder.mimeType||'audio/webm'}));if(epoch!==this.epoch||!this.running)return;
    let peak=0;for(const x of audio)peak=Math.max(peak,Math.abs(x));if(peak<.004){this.fail(epoch,'no-speech');return}
    if(pending)throw Error('Language engine busy');
    const task=run(this.model,'speech',{samples:audio},35000);this.inferenceId=pending?.id??null;let text;try{text=await task}finally{if(epoch===this.epoch)this.inferenceId=null}if(epoch!==this.epoch||!this.running)return;
    if(!text){this.fail(epoch,'no-speech');return}
    const result=[{transcript:text,confidence:1}];result.isFinal=true;this.onresult?.({resultIndex:0,results:[result]});this.end(epoch);
   }catch(e){this.fail(epoch,'recognition-failed: '+String(e.message||e))}};
   recorder.start();this.timer=setTimeout(()=>this.stop(),59000);this.onstart?.();
  }catch(e){stream?.getTracks().forEach(t=>t.stop());this.fail(epoch,e.name==='NotAllowedError'?'not-allowed':'audio-capture')}}
  cleanup(){clearTimeout(this.timer);this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.rec=null}
  end(epoch){if(epoch!==this.epoch||!this.running)return;clearTimeout(this.timer);this.running=false;this.stopping=false;this.onend?.()}
  fail(epoch,error){if(epoch!==this.epoch||!this.running)return;this.abort();try{this.onerror?.({error})}finally{this.onend?.()}}
  stop(){if(!this.running||this.stopping)return;this.stopping=true;const epoch=this.epoch;if(!this.rec){this.abort();this.onend?.();return}this.onprocessing?.();clearTimeout(this.timer);this.timer=setTimeout(()=>this.fail(epoch,'recorder-stop-timeout'),5000);try{if(this.rec.state!=='inactive')this.rec.stop();else this.fail(epoch,'audio-capture')}catch(_){this.fail(epoch,'audio-capture')}}
  abort(){this.epoch++;if(this.inferenceId!==null&&pending?.id===this.inferenceId&&pending?.type==='speech')cancel();this.inferenceId=null;const r=this.rec;if(r){r.onstop=r.onerror=r.ondataavailable=null;try{if(r.state!=='inactive')r.stop()}catch(_){}}this.cleanup();this.running=this.stopping=false}
 }
 function recognition(){return prefs.speech==='browser'?(root.SpeechRecognition||root.webkitSpeechRecognition):LocalRecognition}
 async function grammar(text,baseline,onFallback=()=>{}){const parts=chunks(text),out=[],selected=prefs.grammar,deadline=Date.now()+29000;const basic=part=>{const m=part.match(/^(\s*)([\s\S]*?)(\s*)$/);return m[1]+(m[2]?baseline(m[2]):'')+m[3]};if(selected==='rules')return parts.map(basic).join('');try{if(selected==='gec'&&!inventory.gec?.complete&&!verified.has('gec'))throw Error('Install GEC-T5 in Language engine first');for(const part of parts){const m=part.match(/^(\s*)([\s\S]*?)(\s*)$/),body=m[2];if(!body){out.push(part);continue}const remaining=deadline-Date.now();if(remaining<=0)throw Error('Grammar check timed out');const corrected=await run(selected,'grammar',{text:body},remaining);if(!validCorrection(body,corrected))throw Error('Unsafe grammar correction rejected');out.push(m[1]+corrected.trim()+m[3])}return out.join('')}catch(e){if(e.message==='Cancelled')throw e;onFallback({stage:'fallback',reason:String(e.message||e)});return parts.map(basic).join('')}}
 root.WFLanguageEngine={models,validCorrection,settings:()=>({...prefs}),configure,recognition,grammar,prepare:model=>inventory[model]?.complete?Promise.resolve(true):run(model,'prepare'),cancel,cancelGrammar:()=>{if(pending?.type==='grammar')cancel()},status:()=>({...status,busy:!!pending}),verified:model=>verified.has(model),modelStatus,verifyCache,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}};
 verifyCache();
})(typeof globalThis!=='undefined'?globalThis:this);
