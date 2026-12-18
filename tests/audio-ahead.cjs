const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test/'}),w=dom.window;
w.Audio=class{play(){return Promise.resolve()}pause(){}};
w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
(async()=>{try{
 for(const file of ['profiles.js','data.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','grammar.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext(),{filename:file});
 const $=s=>w.document.querySelector(s),click=s=>{assert($(s),s);$(s).click()};
const ev=code=>vm.runInContext(code,dom.getInternalVMContext());
await new Promise(r=>setTimeout(r,50));
Object.defineProperty(w.document,'hidden',{value:false,configurable:true});
const calls=[],ready=new Set(['term1']);
w.WFKokoro={
 ready:()=>true,cacheKnown:()=>true,isBusy:()=>false,eligible:t=>!!t,
 hasCached:t=>ready.has(t),get:async(t,v,valid,pinned)=>{calls.push(t);assert(valid());assert(pinned);ready.add(t)}
};
const tick=ms=>new Promise(r=>setTimeout(r,ms));
ev(`WFSpeech.configure({engine:'kokoro',autoplay:false});
 const sample=Array.from({length:15},(_,i)=>({id:'tmp'+i,stem:'term'+i,en:'term'+i,def:'',ex:[],block:0}));
 NAV.review.remaining=()=>sample;
 NAV.learn.remaining=()=>sample;
 aheadLoaded=true;
 document.querySelector('.scr.on').classList.remove('on');$('#review').classList.add('on');
 scheduleAhead()`);
assert.equal(ev('aheadCards("review").length'),11);
assert.equal(ev('aheadCards("learn").length'),11);
assert.equal(ev('aheadCards("home").length'),10);
await tick(1080);
assert.deepEqual(calls,['term0','term2']);
ev('NAV.review.remaining=()=>sample.slice(12);scheduleAhead()');
await tick(800);assert.equal(calls.at(-1),'term12');
ev('devicePrefStorage().setItem("wf_audio_ahead","false");scheduleAhead()');
const n=calls.length;await tick(800);assert.equal(calls.length,n);
ev('devicePrefStorage().setItem("wf_audio_ahead","true");scheduleAhead()');
Object.defineProperty(w.document,'hidden',{value:true});
await tick(800);assert.equal(calls.length,n);
console.log('PASS: review window, cache hits, rescheduling, opt-out and hidden page');
}finally{w.close()}})().catch(e=>{console.error(e);process.exitCode=1});
