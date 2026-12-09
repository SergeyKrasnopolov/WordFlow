const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function app({defer=false,permissionQuery=true}={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 w.localStorage.setItem('wf_audio_settings',JSON.stringify({autoplay:false,pauseMs:0}));
 w.matchMedia=()=>({matches:false});w.Audio=class{play(){return Promise.resolve()}pause(){}};
 w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();
 w.URL.createObjectURL=()=> 'blob:mine';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 const streams=[],recorders=[],prompts=[],constraints=[];let requests=0,hidden=false,deny=false,failStart=false;
 Object.defineProperty(w.document,'hidden',{get:()=>hidden});
 const permission=new w.EventTarget();permission.state='prompt';
 Object.defineProperty(w.navigator,'permissions',{value:{query:async()=>{if(!permissionQuery)throw new TypeError('Unsupported permission');return permission}}});
 function stream(){const track=new w.EventTarget();Object.assign(track,{kind:'audio',readyState:'live',enabled:true,stops:0,stop(){this.readyState='ended';this.stops++}});const s={getTracks:()=>[track]};streams.push(s);return s}
 Object.defineProperty(w.navigator,'mediaDevices',{value:{getUserMedia:async options=>{constraints.push(options);requests++;if(deny)throw new w.DOMException('Denied','NotAllowedError');if(defer)return new Promise(resolve=>prompts.push(()=>resolve(stream())));return stream()}}});
 w.MediaRecorder=class{
  static isTypeSupported(type){return type==='audio/webm;codecs=opus'}
  constructor(stream,options){this.options=options;this.stream=stream;this.state='inactive';this.mimeType='audio/webm';recorders.push(this)}
  start(){if(failStart)throw new w.DOMException('Cannot record','NotSupportedError');assert.equal(this.stream.getTracks()[0].enabled,true);this.state='recording'}
  stop(){if(this.state!=='recording')throw new Error('Already stopped');this.state='inactive';w.setTimeout(()=>{this.ondataavailable?.({data:new w.Blob(['voice'])});this.onstop?.()},0)}
 };
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const ev=code=>vm.runInContext(code,dom.getInternalVMContext()),$=s=>w.document.querySelector(s);
 $('[data-go="learn"]').click();
 return {dom,w,$,ev,streams,recorders,prompts,constraints,permission,get requests(){return requests},set deny(v){deny=v},set failStart(v){failStart=v},background(v){hidden=v;w.document.dispatchEvent(new w.Event('visibilitychange'))},close(){w.dispatchEvent(new w.Event('pagehide'));w.close()}};
}
(async()=>{
 const a=app();await wait(10);const rec=a.$('#learn .defaudio .vrec');assert.equal(a.requests,0,'Opening the app does not request the microphone');
 await rec.toggleRecording();assert.equal(a.requests,1);assert.equal(a.constraints[0].audio.noiseSuppression.ideal,true);assert.equal(a.recorders[0].options.audioBitsPerSecond,128000);assert.equal(a.recorders[0].options.mimeType,'audio/webm;codecs=opus');const first=a.streams[0],track=first.getTracks()[0];assert.equal(track.enabled,true);
 await rec.toggleRecording();await wait(25);assert.equal(track.enabled,false,'Idle stream is muted');assert.equal(track.readyState,'live');assert(a.ev('!!REC["d:attempt"]'));
 await rec.toggleRecording();assert.equal(a.requests,1,'Second recording reuses granted access');assert.equal(a.recorders.at(-1).stream,first);
 a.$('[data-go="home"]').click();await wait(10);assert.equal(track.enabled,false);assert.equal(a.recorders.at(-1).state,'inactive');
 a.$('[data-go="learn"]').click();a.$('#learn .nx').click();await wait(410);assert.equal(a.ev('NAV.learn.cur().id'),'maintain');
 const next=a.$('#learn .defaudio .vrec');await next.toggleRecording();assert.equal(a.requests,1,'New card shares the same microphone');
 a.background(true);await wait(10);assert.equal(track.readyState,'ended');assert.equal(a.ev('!!REC["d:maintain"]'),false,'Backgrounding cancels unfinished audio');
 a.background(false);assert.equal(a.requests,1,'Returning does not automatically request the microphone');await next.toggleRecording();assert.equal(a.requests,2);
 a.permission.state='denied';a.permission.dispatchEvent(new a.w.Event('change'));await wait(10);assert.equal(a.streams.at(-1).getTracks()[0].readyState,'ended');assert(!next.classList.contains('on'));a.close();

 const rapid=app();const definition=rapid.$('#learn .defaudio .vrec'),word=rapid.$('#learn .rbox .vrec');await definition.toggleRecording();await definition.toggleRecording();await word.toggleRecording();await wait(25);
 assert.equal(rapid.requests,1);assert.equal(rapid.streams[0].getTracks()[0].enabled,true,'Old stop event cannot mute a newer recording');assert(rapid.ev('!!REC["d:attempt"]'),'Explicitly stopped audio still saves during a rapid handoff');
 await word.toggleRecording();await wait(25);assert(rapid.ev('!!REC["w:attempt"]'));rapid.close();

 const b=app({defer:true});await wait(10);const original=b.$('#learn .defaudio .vrec');const oldRequest=original.toggleRecording();
 b.$('[data-go="home"]').click();b.$('[data-go="learn"]').click();const replacement=b.$('#learn .defaudio .vrec');const newRequest=replacement.toggleRecording();
 assert.equal(b.requests,1,'Concurrent starts share one pending browser request');b.prompts[0]();await Promise.all([oldRequest,newRequest]);
 assert.equal(b.recorders.length,1,'Cancelled request cannot create a recorder later');assert.equal(b.streams[0].getTracks()[0].enabled,true);
 b.w.dispatchEvent(new b.w.Event('pagehide'));await wait(10);assert.equal(b.streams[0].getTracks()[0].readyState,'ended');assert.equal(b.ev('!!REC["d:attempt"]'),false);b.close();

 const c=app({defer:true});const pending=c.$('#learn .defaudio .vrec').toggleRecording();c.background(true);c.background(false);c.prompts[0]();await pending;
 assert.equal(c.recorders.length,0,'Permission granted after backgrounding cannot start recording');assert.equal(c.streams[0].getTracks()[0].readyState,'ended');c.close();

 const d=app({permissionQuery:false});await wait(10);const dr=d.$('#learn .defaudio .vrec');d.deny=true;await dr.toggleRecording();assert.equal(d.recorders.length,0);assert(!dr.classList.contains('on'));
 d.deny=false;await dr.toggleRecording();assert.equal(d.requests,2,'A denied request does not poison a later retry');assert(dr.classList.contains('on'));
 d.streams[0].getTracks()[0].readyState='ended';d.streams[0].getTracks()[0].dispatchEvent(new d.w.Event('ended'));await wait(10);assert(!dr.classList.contains('on'));
 await dr.toggleRecording();assert.equal(d.requests,3,'Ended device is reacquired on explicit retry');dr.toggleRecording();await wait(15);d.close();

 const e=app();e.failStart=true;const er=e.$('#learn .defaudio .vrec');await er.toggleRecording();assert.equal(e.streams[0].getTracks()[0].enabled,false,'Recorder failure leaves no live audio');assert(!er.classList.contains('on'));
 e.failStart=false;await er.toggleRecording();assert.equal(e.requests,1);const failed=e.recorders.at(-1);failed.state='inactive';failed.onerror(new e.w.Event('error'));failed.ondataavailable({data:new e.w.Blob(['failed'])});await failed.onstop();assert(!er.classList.contains('on'));assert.equal(e.streams[0].getTracks()[0].enabled,false);assert.equal(e.ev('!!REC["d:attempt"]'),false);e.close();
 const m=app();m.$('[data-go="home"]').click();m.$('#settingsBtn').click();m.$('#settingsMicrophone').click();
 assert.equal(m.$('#micMode').value,'enhanced');assert(m.$('[data-mic-pref="noiseSuppression"]').checked);assert(!m.$('[data-mic-pref="trim"]').checked);assert(m.$('[data-mic-pref="trimStart"]').checked);
 m.$('#micMode').value='natural';m.$('#micMode').dispatchEvent(new m.w.Event('change'));assert(!m.$('[data-mic-pref="autoGainControl"]').checked);assert.equal(JSON.parse(m.w.localStorage.getItem('wf_microphone_settings')).mode,'natural');
 m.$('#micBitrate').value='96';m.$('#micBitrate').dispatchEvent(new m.w.Event('change'));
 m.w.HTMLMediaElement.prototype.pause=function(){};m.w.HTMLMediaElement.prototype.load=function(){};
 await m.$('#micRecord').onclick();assert.equal(m.constraints[0].audio.noiseSuppression.ideal,false);assert.equal(m.recorders[0].options.audioBitsPerSecond,96000);assert(m.$('#micMode').disabled);
 await m.$('#micRecord').onclick();await wait(25);assert(!m.$('#micPlayback').hidden);assert(!m.$('#micMode').disabled);assert.equal(m.ev('Object.keys(REC).length'),0);
 m.$('[data-mic-pref="noiseSuppression"]').click();assert.equal(m.$('#micMode').value,'custom');assert.equal(m.streams[0].getTracks()[0].readyState,'ended');
 m.$('#settingsBack').click();assert(m.$('#settingsMicrophone'));m.$('#settingsDone').click();assert.equal(m.ev('MIC_TEST'),null);
 const plan=m.ev("(()=>{const a=new Float32Array(4000);a.fill(.2,1000,3000);return voiceEditPlan(a,1000,{trim:true,normalize:true})})()");assert.equal(plan.start,750);assert.equal(plan.end,3250);assert.equal(plan.gain,1.8);
 const head=m.ev("(()=>{const a=new Float32Array(5000);a.fill(.2,1500,2000);a.fill(.1,2800,3500);return voiceEditPlan(a,1000,{trimStart:true,trim:false,normalize:false})})()");assert.equal(head.start,1250);assert.equal(head.end,5000);assert.equal(head.gain,1);
 const tail=m.ev("(()=>{const a=new Float32Array(5000);a.fill(.2,1500,3500);return voiceEditPlan(a,1000,{trimStart:false,trim:true})})()");assert.equal(tail.start,0);assert.equal(tail.end,3750);
 const disabled=m.ev("(()=>{const a=new Float32Array(5000);a.fill(.2,1500,3500);return voiceEditPlan(a,1000,{trimStart:false,trim:false})})()");assert.equal(disabled.start,0);assert.equal(disabled.end,5000);
 const early=m.ev("(()=>{const a=new Float32Array(2000);a.fill(.2,100,1000);return voiceEditPlan(a,1000,{trimStart:true,trim:false})})()");assert.equal(early.start,0);assert.equal(early.end,2000);
 const silence=m.ev("voiceEditPlan(new Float32Array(1000),1000,{trim:true,normalize:true})");assert.equal(silence.start,0);assert.equal(silence.end,1000);assert.equal(silence.gain,1);
 assert.equal(m.ev("voiceWav(new Float32Array([0,.5,-.5]),24000,{start:0,end:3,gain:1}).size"),50);
 m.close();
 console.log('PASS: microphone reuse, muted idle, card changes, lifecycle/revocation, cancelled/concurrent permission requests, denial and recorder errors');
})().catch(e=>{console.error(e);process.exitCode=1});
