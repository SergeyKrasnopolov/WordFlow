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
(async()=>{
 const a=app(),{ev,click,$,$$,w}=a;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.remove()};
 click('[data-go="learn"]');click('#learn .trex');
 assert($('#learn .example-play + .sentence-star'));
 assert(!$('#learn .sentence-footer .sentence-star'));
 click('#learn .sentence-star');const key=$('#learn .sentence-star').dataset.sentenceStar;
 function visibility(source,star){
  w.WFReading.settings();const c=$$('dialog section > label > input[type=checkbox]');assert.equal(c.length,2);
  c[0].checked=source;c[1].checked=star;click('dialog .btn');
 }
 visibility(false,true);assert(w.document.documentElement.classList.contains('hide-example-source'));assert(!w.document.documentElement.classList.contains('hide-example-star'));
 visibility(true,false);assert(!w.document.documentElement.classList.contains('hide-example-source'));assert(w.document.documentElement.classList.contains('hide-example-star'));
 assert(JSON.parse(w.localStorage.wf_sentence_favorites).includes(key));
 const edit=()=>{click('#learn .card-edit');click('#menuEditCard')};
 const paste=files=>{const e=new w.Event('paste',{cancelable:true,bubbles:true});Object.defineProperty(e,'clipboardData',{value:{files}});$('#eDef').dispatchEvent(e);return e.defaultPrevented};
 const image=new w.Blob(['test'],{type:'image/png'}),data='data:image/webp;base64,AAAA';
 w.Image=class{set src(s){this.naturalHeight=100;this.naturalWidth=200;this.onload()}};
 w.HTMLCanvasElement.prototype.getContext=()=>({drawImage(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>data;
 edit();assert(!paste([]));assert(paste([image]));await wait(100);
 assert.equal(ev('CARD_EDITOR.draft.image'),data);click('#sCancel');assert.notEqual(ev('W[0].image'),data);
 edit();Object.defineProperty(w.navigator,'clipboard',{value:{read:async()=>[]}});await $('#pasteCardImage').onclick();assert($('#imageError').textContent);assert(!$('#sSave').disabled);
 w.navigator.clipboard.read=async()=>[{types:['image/png'],getType:async()=>image}];
 await $('#pasteCardImage').onclick();assert.equal(ev('CARD_EDITOR.draft.image'),data);click('#sSave');await wait(100);
 assert.equal(ev('W[0].image'),data);
 const b=app(a.snapshot());assert.equal(b.ev('W[0].image'),data);assert(b.w.document.documentElement.classList.contains('hide-example-star'));
 a.dom.window.close();b.dom.window.close();console.log('PASS: photo paste, clipboard button, cancel/save/reload, source and star preferences');process.exit()
})().catch(e=>{console.error(e);process.exit(1)})
