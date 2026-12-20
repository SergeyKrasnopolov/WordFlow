const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','reading.js','app.js','anki-import.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
const a=app({wf_sentence_favorites:JSON.stringify(['m:3'])}),{ev,w,$$,click}=a;
const card=ev("Object.assign(W[0],{exampleSources:{'m:0':'h','m:1':'h','m:2':'h','m:3':'h'},ex:Array.from({length:9},(_,i)=>['Try '+i+' ','attempt','.','',null,i<4?'m:'+i:i<8?'wftext:o:'+i:'regular'])})");
const visible=()=>card.ex.map((x,i)=>w.WFReading.visible(card,i,0)?i:-1).filter(i=>i>=0).join();
assert.equal(visible(),'0,1,3,4,5,6,8');
click('[data-go="learn"]');click('#learn .wf-more');
assert.equal($$('#learn .ex:not([hidden])').length,7);
ev('openWordInfo(W[0])');assert.equal($$('[data-wi-example]').length,7);
const lib=require('../library-sync.js'),p=lib.cardText(card,'builtin:0');
const result=lib.mergeCard(card,{item_id:card.id,payload:p},0,()=>0);
assert.deepEqual(result.card.exampleSources,p.exampleSources);assert.equal(result.stale.length,0);
assert.equal(result.card.ex.length,9);assert.equal(result.card.ex[3][5],'m:3');
a.dom.window.close();console.log('PASS: independent limits, favorite priority, audio keys and source metadata');
