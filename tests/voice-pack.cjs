const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const open=[];
function app(seed={},{prep}={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false,pauseMs:0,playAllPauseMs:0}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 const players=[];w.Audio=class{constructor(){players.push(this)}play(){return Promise.resolve()}pause(){}};
 w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.SpeechSynthesisUtterance=class{};w.indexedDB=new IDBFactory();
 w.URL.createObjectURL=()=>'blob:t';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 const recognizers=[];
 w.SpeechRecognition=class{constructor(){recognizers.push(this)}start(){this.started=true}stop(){this.onend?.()}};
 const ctx=dom.getInternalVMContext();
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js']){
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
  if(file==='data.js'&&prep)vm.runInContext(prep,ctx);
 }
 const $=s=>w.document.querySelector(s),ev=c=>vm.runInContext(c,ctx);
 open.push(dom);return {dom,w,$,ev,players,recognizers,click:s=>$(s).click()};
}
;(async()=>{
 const a=app(),b=app();
 for(const x of [a,b])Object.assign(x.w,{Blob,structuredClone});
 const key='w:attempt',skey='story-record:'+JSON.stringify([1,0,'Hello!']);
 const blob=new Blob(['recording'],{type:'audio/webm;codecs=opus'});
 a.ev("openMicSettings()");assert(a.$('[data-out]'));
 await a.ev('WFAudio').putMany([[key,blob],[skey,blob],['kokoro:'+key,blob],['archive:library:1',blob]]);
 const {count,file}=await a.ev('myVoicePack()');assert.equal(count,2);
 const unpack=b.ev('unpackVoices');
 await assert.rejects(unpack(file.slice(0,file.size-1)));
 assert.equal((await unpack(file)).count,2);
 assert.equal((await unpack(file)).count,0);
 assert.equal(await (await b.ev('WFAudio').get(key)).text(),'recording');
 assert.equal((await b.ev('WFAudio').all()).length,2);
 console.log('PASS: independent voice export and additive restore')
 const server=new Map(),session={user:{id:'user'},access_token:'token',refresh_token:'token',expires_at:Date.now()/1000+3600};
 async function connect(device){
  const w=device.w;
  Object.assign(w,{Blob,FileReader:class{async readAsDataURL(b){this.result='data:audio/webm;base64,'+Buffer.from(await b.arrayBuffer()).toString('base64');this.onload()}},TextEncoder,AbortController,fetch:async(url,opt)=>{
   const u=new URL(url);let data=[];
   if(u.pathname.endsWith('voice_relay')){
    if(opt.method==='POST'){let row=JSON.parse(opt.body);server.set(row.id,row)}
    else if(u.searchParams.has('id'))data=[server.get(u.searchParams.get('id').slice(3))];
    else data=[...server.values()]
   }
   return {ok:true,json:async()=>data}
  }});
  Object.defineProperty(w,'crypto',{value:require('node:crypto').webcrypto});
  w.localStorage.setItem('wordflow.cloud.v1.default.session',JSON.stringify(session));
  w.localStorage.setItem('wordflow.cloud.v1.default.voiceOpt',JSON.stringify('user'));
  device.ev(fs.readFileSync(path.join(root,'cloud-sync.js'),'utf8'));
  while(w.WFCloud.isBusy())await wait(5)
 }
 const sender=app(),receiver=app();
 await connect(sender);
 const sb=new Blob(['test'],{type:'audio/webm'});
 await sender.ev('WFAudio').put(key,sb);
 sender.w.dispatchEvent(new sender.w.CustomEvent('wf:voice-save',{detail:key}));
 await sender.w.WFCloud.sync();assert.equal(server.size,1);
 await connect(receiver);assert.equal((await receiver.ev('WFAudio').get(key)).size,4);
 await receiver.ev('WFAudio').remove([key]);await receiver.w.WFCloud.sync();
 assert.equal(await receiver.ev('WFAudio').get(key),undefined);
 console.log('PASS: opt-in relay, receive and no resurrection')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const d of open)d.window.close()});
