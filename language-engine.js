/* Optional language engines. Preferences and downloaded models are device-local. */
(function(root){
 const models={tiny:{name:'Whisper Tiny EN',repo:'onnx-community/whisper-tiny.en',mb:'45–80 MB'},base:{name:'Whisper Base EN',repo:'onnx-community/whisper-base.en',mb:'80–120 MB'},grammar:{name:'FLAN-T5 Small (experimental)',repo:'Xenova/flan-t5-small',mb:'90–150 MB'}};
 const key='wf_language_engine_v1';
 function clean(v){return {speech:['tiny','base'].includes(v?.speech)?v.speech:'browser',grammar:v?.grammar==='grammar'?'grammar':'rules'}}
 function chunks(text){const s=String(text);if(!s.trim()||s.length>12000)throw Error('Use 1–12000 characters');const parts=[];let rest=s;while(rest.length>300){let n=300;const prefix=rest.slice(0,n),sentence=[...prefix.matchAll(/[.!?]\s+/g)].at(-1);if(sentence&&sentence.index>60)n=sentence.index+1;else {const i=prefix.lastIndexOf(' ');if(i>0)n=i}parts.push(rest.slice(0,n));rest=rest.slice(n)}if(rest)parts.push(rest);return parts}
 if(typeof module!=='undefined')module.exports={clean,chunks,models};
 if(typeof document==='undefined')return;
 let prefs=clean(null);try{prefs=clean(JSON.parse(localStorage.getItem(key)))}catch(_){}
 const listeners=new Set(),verified=new Set();let worker=null,pending=null,seq=0,idle=null,status={model:'',stage:'idle',detail:'',percent:null};
 function publish(next){status=next;for(const cb of listeners)try{cb()}catch(_){}}
 function release(){clearTimeout(idle);worker?.terminate();worker=null}
 function cancel(){if(pending){const p=pending;pending=null;clearTimeout(p.timer);release();publish({model:p.model,stage:'cancelled',detail:'Cancelled',percent:null});p.reject(Error('Cancelled'))}else release()}
 function run(model,type,extra={}){
  if(!models[model])return Promise.reject(Error('Unknown model'));
  if(pending)return Promise.reject(Error('Language engine busy'));
  clearTimeout(idle);
  return new Promise((resolve,reject)=>{
   try{
    if(!worker){worker=new Worker(new URL('language-worker.js',document.baseURI),{type:'module'});
     worker.onmessage=({data})=>{if(!pending||data.id!==pending.id)return;const p=pending;if(data.type==='progress'){publish({model:p.model,stage:'loading',detail:data.detail,percent:Number.isFinite(data.percent)?data.percent:null});return}
      pending=null;clearTimeout(p.timer);idle=setTimeout(release,30000);
      if(data.type==='result'){verified.add(p.model);publish({model:p.model,stage:'ready',detail:'Ready',percent:100});p.resolve(data.value)}
      else{publish({model:p.model,stage:'error',detail:data.message,percent:null});p.reject(Error(data.message))}
     };
     worker.onerror=()=>{if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);release();publish({model:p.model,stage:'error',detail:'Worker failed',percent:null});p.reject(Error('Language worker failed'))};
    }
    const id=++seq,timer=setTimeout(()=>{if(pending?.id===id)cancel()},type==='prepare'?600000:180000);
    pending={id,model,resolve,reject,timer};publish({model,stage:type==='prepare'?'loading':'running',detail:'',percent:null});worker.postMessage({id,model,type,...extra},extra.samples?[extra.samples.buffer]:[]);
   }catch(e){if(pending){clearTimeout(pending.timer);pending=null}release();publish({model,stage:'error',detail:String(e.message||e),percent:null});reject(e)}
  });
 }
 function configure(next){const p=clean({...prefs,...next});localStorage.setItem(key,JSON.stringify(p));prefs=p;for(const cb of listeners)try{cb()}catch(_){}}
 async function pcm(blob){const C=root.AudioContext||root.webkitAudioContext;if(!C)throw Error('Audio decoding unavailable');const c=new C();try{const b=await c.decodeAudioData(await blob.arrayBuffer());if(!b.length||b.duration>60)throw Error('Record up to 60 seconds');const n=Math.max(1,Math.round(b.duration*16000));const off=new OfflineAudioContext(1,n,16000),source=off.createBufferSource();source.buffer=b;source.connect(off.destination);source.start();const rendered=await off.startRendering();return rendered.getChannelData(0).slice()}finally{await c.close().catch(()=>{})}}
 // SpeechRecognition-compatible, explicitly tap-to-stop. No automatic VAD.
 class LocalRecognition{
  constructor(){this.model=prefs.speech;this.epoch=0;this.rec=null;this.stream=null;this.timer=null;this.stopping=false;this.running=false}
  start(){if(this.running)throw Error('Already recording');this.running=true;this.stopping=false;const epoch=++this.epoch;this.capture(epoch)}
  async capture(epoch){let stream;try{
   if(!navigator.mediaDevices?.getUserMedia||!root.MediaRecorder)throw Error('audio-capture');
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
   if(epoch!==this.epoch){stream.getTracks().forEach(t=>t.stop());return}
   this.stream=stream;const recorder=new MediaRecorder(stream),parts=[];this.rec=recorder;
   recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
   recorder.onerror=()=>this.fail(epoch,'audio-capture');
   recorder.onstop=async()=>{this.cleanup();if(epoch!==this.epoch)return;try{
    const audio=await pcm(new Blob(parts,{type:recorder.mimeType||'audio/webm'}));if(epoch!==this.epoch)return;
    let peak=0;for(const x of audio)peak=Math.max(peak,Math.abs(x));if(peak<.004){this.fail(epoch,'no-speech');return}
    this.inference=true;let text;try{text=await run(this.model,'speech',{samples:audio})}finally{this.inference=false}if(epoch!==this.epoch)return;
    if(text)this.onresult?.({results:[[{transcript:text,confidence:1}]]});else this.onerror?.({error:'no-speech'});
    this.end(epoch);
   }catch(e){this.fail(epoch,'recognition-failed: '+String(e.message||e))}};
   recorder.start();this.onstart?.();this.timer=setTimeout(()=>this.stop(),59000);if(this.stopping)this.stop();
  }catch(e){stream?.getTracks().forEach(t=>t.stop());this.fail(epoch,e.name==='NotAllowedError'?'not-allowed':'audio-capture')}}
  cleanup(){clearTimeout(this.timer);this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.rec=null}
  end(epoch){if(epoch!==this.epoch)return;this.running=false;this.onend?.()}
  fail(epoch,error){if(epoch!==this.epoch)return;this.cleanup();this.running=false;this.onerror?.({error});this.onend?.()}
  stop(){this.stopping=true;if(this.rec?.state==='recording')this.rec.stop()}
  abort(){this.epoch++;if(this.inference){this.inference=false;cancel()}const r=this.rec;if(r){r.onstop=null;try{if(r.state!=='inactive')r.stop()}catch(_){}}this.cleanup();this.running=false}
 }
 function recognition(){return prefs.speech==='browser'?(root.SpeechRecognition||root.webkitSpeechRecognition):LocalRecognition}
 async function grammar(text,baseline){const parts=chunks(text),out=[],selected=prefs.grammar;for(const part of parts){const m=part.match(/^(\s*)([\s\S]*?)(\s*)$/),body=m[2];out.push(m[1]+(body?(selected==='grammar'?await run('grammar','grammar',{text:body}):baseline(body)):body)+m[3])}return out.join('')}
 root.WFLanguageEngine={models,settings:()=>({...prefs}),configure,recognition,grammar,prepare:model=>run(model,'prepare'),cancel,status:()=>({...status,busy:!!pending}),verified:model=>verified.has(model),subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)}};
})(typeof globalThis!=='undefined'?globalThis:this);
