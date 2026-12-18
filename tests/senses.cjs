const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
function swipe(a,selector,x,y=0){
 const target=a.$(selector);
 for(const [type,portion] of [['pointerdown',0],['pointermove',.8],['pointerup',1]]){
  if(type==='pointerup')target.dispatchEvent(new a.w.Event('lostpointercapture',{bubbles:true}));
  const ev=new a.w.MouseEvent(type,{bubbles:true,clientX:160+x*portion,clientY:100+y*portion});
  Object.defineProperty(ev,'pointerId',{value:1});target.dispatchEvent(ev);
 }
}
(async()=>{
 const a=app(),{$,click,ev}=a;
 click('[data-go="learn"]');
 const first=ev('W[0].def'),ru=ev('definitionTranslation(W[0])');
 await ev('WFAudio.put("d:attempt","personal")');ev('REC["d:attempt"]="blob:record"');
 const edit=()=>{click('#learn .card-edit');click('#menuEditCard')};
 edit();assert.equal($('#eDefRu').value,ru);click('#senseAdd');assert.equal($('#eDef').value,'');
 $('#eDef').value='an effort';$('#eDefRu').value='усилие';click('#sensePrev');assert.equal($('#eDef').value,first);
 ev("fetchDefinitions=async()=>[{def:'another sense',pos:'noun',ru:[],credit:{word:'attempt'}}]");
 await $('#editorFindDefinition').onclick();click('.definition-choice');assert.equal($('#eDef').value,'another sense');assert.equal($('#eDefRu').value,'');
 click('#sensePrev');assert.equal($('#eDefRu').value,'усилие');click('#sSave');await wait(60);
 assert.equal(ev('W[0].def'),first+' || an effort || another sense');
 assert.equal(await ev('WFAudio.get(definitionParts(W[0])[0].key)'),'personal');
 click('#learn .trdef');const panel=$('#learn .def-translation');
 assert.equal(panel.textContent,ru);
 swipe(a,'#learn .definition-play',-30);assert.equal(panel.textContent,'усилие');
 swipe(a,'#learn .definition-play',-50,100);assert.equal(panel.textContent,'усилие');
 swipe(a,'#learn .def-translation',-70);
 assert(panel.querySelector('[data-generate-card-translation]'));
 a.w.confirm=()=>true;
 ev("requestTranslation=async text=>{if(text!=='another sense')throw Error('wrong text');return 'третье'}");
 const pending=panel.onclick({target:panel.querySelector('button')});click('#learn [data-def-prev]');await pending;
 assert.equal(panel.textContent,'усилие');click('#learn [data-def-next]');assert.equal(panel.textContent,'третье');
 edit();assert.equal($('#eDef').value,'another sense');click('#senseRemove');click('#senseCancel');assert.equal($('#eDefRu').value,'третье');
 click('#senseRemove');click('#senseDelete');click('#senseRemove');click('#senseDelete');click('#sSave');await wait(60);
 assert.equal(ev('W[0].def'),first);assert.equal(ev('W[0].defRu'),ru);assert.equal(await ev('WFAudio.get("d:attempt")'),'personal');
 const b=app(a.snapshot(),a.db);await wait(30);assert.equal(b.ev('W[0].def'),first);
 swipe(a,'#learn .example-play',-130);assert($('#learn .wc').classList.contains('leaving'));
 vm.runInContext(fs.readFileSync(path.join(root,'import-store.js'),'utf8'),b.dom.getInternalVMContext());
 await b.ev("WFImports.commit([{id:'import1',importBlock:'a',def:'one || two',defRu:''}],new Map([['a','A']]),1)");
 assert(await b.ev("WFImports.updateTranslation('import1',{kind:'definition',index:1,source:'two',value:'два'})"));
 assert.equal(b.ev('definitionTranslation')((await b.ev('WFImports.readAll()')).cards[0],1),'два');
 assert(await b.ev("WFImports.updateTranslation('import1',{kind:'definition',index:0,source:'one',value:'один'})"));
 assert.equal((await b.ev('WFImports.readAll()')).cards[0].defRu,'один || два');
 a.w.close();b.w.close();console.log('PASS: meaning controls, gestures, translations, audio and reload');
})().catch(err=>{console.error(err);process.exit(1)});
