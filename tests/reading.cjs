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
 const a=app(),{w,ev,$,$$,click}=a,api=w.WFReading;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.remove()};
 w.JSZip=require('../vendor/jszip.min.js');
 ev("W[0].def+=' || another meaning';W[0].ex=[['One ','attempt','.','',null,'wftext:h:1:1'],['Two ','attempts','.','',null,'wftext:o:1:2'],['Three ','attempts','.','',null,'other']]");click('[data-go="learn"]');
 const visible=()=>$$('#learn .ex:not([hidden])').length;
 assert.equal(visible(),2);click('#learn .wf-more');assert.equal(visible(),3);
 const unknown=$$('#learn .ex')[2];
 assert(!unknown.querySelector('.wf-source'));assert(!unknown.textContent.includes('No source'));
 assert(unknown.querySelector('.example-quick-editor .wf-assign-source'));
 assert.equal($$('#learn .wf-source').length,2);
 click('#learn .wf-source');const selectors=$$('dialog select');selectors[1].selectedIndex=1;click('dialog .btn');
 click('#learn [data-def-next]');assert.equal(visible(),2);assert($('#learn .ex').hidden);
 click('#learn [data-def-prev]');assert(!$('#learn .ex').hidden);
 api.settings();$$('dialog input').forEach(x=>x.checked=x.value==='o');click('dialog .btn');assert.equal(visible(),1);assert.equal($('#learn .ex:not([hidden]) .wf-source').textContent,'The Office ›');
 ev('openSettings()');assert($('#exampleActionsMode'));
 for(const [key,cls] of [['showStar','hide-example-star'],['showWordStar','hide-word-star'],['showSource','hide-example-source'],['showCardSource','hide-card-source']]){
  assert($('#'+key).checked);click('#'+key);assert(w.document.documentElement.classList.contains(cls));
  assert.equal(JSON.parse(w.localStorage.wf_reading_preferences)[key],false);
  assert.equal(visible(),1);click('#'+key);assert(!w.document.documentElement.classList.contains(cls));
 }
 const f=new File(['1\n00:00:00,000 --> 00:00:03,000\nMy cat is here.\n\n2\n00:00:04,000 --> 00:00:06,000\nThe cat ran.'],'A.srt');
 api.open();const input=$('dialog input');Object.defineProperty(input,'files',{value:[f]});await input.onchange();assert($('dialog article').textContent.includes('My cat'));click('dialog details .btn:last-child');assert(ev('getPracticeStories("mine")[0].readingTitle'));click('dialog header button');
 const d=api.analyze(await api.extract(f),[]);assert.equal(d.ranked[0].key,'cat');assert.equal(d.total,7);
 const {pkg,opt}=api.prepare(d,'Demo',6,'merge',[]);
 let result=await ev('WFAnki').importSelected(pkg,opt,{baseBlockCount:10});assert.equal(result.cards.length,6);assert.equal(result.cards[0].ex.length,2);
 opt.linkCards=result.cards;result=await ev('WFAnki').importSelected(pkg,opt,{baseBlockCount:10});assert.equal(result.linked,6);
 const saved=await ev('WFImports').readAll();assert.equal(saved.cards.length,6);assert.equal(saved.cards.find(x=>x.en==='cat').ex.length,2);
 const fb=await api.extract(new File(['<FictionBook><body><section><p>Blue sea.</p></section></body></FictionBook>'],'x.fb2'));assert.equal(fb,'Blue sea.');
 const zip=new w.JSZip();zip.file('META-INF/container.xml','<container><rootfile full-path="Book/data.opf"/></container>');zip.file('Book/data.opf','<package><item id="p" href="page.xhtml"/><itemref idref="p"/></package>');zip.file('Book/page.xhtml','<html><p>Good day.</p></html>');
 assert.equal(await api.extract(new File([await zip.generateAsync({type:'uint8array'})],'x.epub')),'Good day.');
 for(const file of process.argv.slice(2)){const t=await api.extract(new File([fs.readFileSync(file)],file)),v=api.analyze(t,ev('W'));console.log(v.ranked.length,v.total,v.parts.length)}
 a.dom.window.close();console.log('reading passed');process.exit(0)
})().catch(e=>{console.error(e);process.exit(1)})
