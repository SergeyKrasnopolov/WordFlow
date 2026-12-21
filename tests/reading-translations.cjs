const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['release-info.js','data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','reading.js','app.js','anki-import.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
(async()=>{
 const a=app(),{w,ev,$,click}=a;
 assert(!$('#wfHomeVersion'));assert($('#wfVersionLabel'));
 {
  const home=app();
  vm.runInContext(fs.readFileSync(path.join(root,'profiles.js'),'utf8'),home.dom.getInternalVMContext());
  assert.equal(home.$('#hiText').textContent,'Hi!');
  for(const name of ['Alex','Main','main','Main profile','Основной профиль','Анна']){
   home.w.prompt=()=>name;home.click('.wf-profile-rename');
   assert.equal(home.$('#hiText').textContent,['Alex','Анна'].includes(name)?'Hi, '+name+'!':'Hi!');
  }
  home.ev("LANG='ru';renderHome()");assert.equal(home.$('#hiText').textContent,'Привет, Анна!');
  home.dom.window.close();
 }
 click('[data-go="learn"]');
 const star=$('#learn .ex .sentence-star');
 assert.notEqual(w.getComputedStyle(star).display,'none');
 star.click();assert.equal(star.getAttribute('aria-pressed'),'true');
 assert.equal($('#learn .trex').getAttribute('aria-expanded'),'false');
 w.fixture={id:'fixture',en:'test',ru:'тест',def:'A short assessment of knowledge. || A trial.',defRu:'тест || Пробная попытка.',ex:[['A ','test','.','','','wftext:o:1'],['A ','test','.','','','wftext:h:2'],['Another ','test','.','','','unrelated']]};
 ev('W.push(fixture)');
 assert.equal(ev('definitionTranslation(fixture,0)'),'');
 assert.equal(ev('definitionTranslation(fixture,1)'),'Пробная попытка.');
 const panel=w.document.createElement('div');
 panel.className='wc';w.document.body.append(panel);w.testPanel=panel;
 panel.innerHTML='<div class="show" data-card-translation="example" data-translation-index="0">'+ev("cardTranslationContent('',true,true)")+'</div>';
 ev('bindCardTranslations(testPanel,fixture)');
 const button=panel.querySelector('[data-generate-card-translation]');
 assert.equal(button.textContent,'Translate');
 assert(ev("editorTranslationHTML('definition')").includes('>Translate<'));
 let prompts=0;w.confirm=()=>{prompts++;return false};
 button.click();assert.equal(prompts,1);assert(!ev('translationAllowed()'));
 w.confirm=()=>{prompts++;return true};
 ev("window.originalTranslation=requestTranslation;requestTranslation=()=>new Promise((resolve,reject)=>{window.fail=reject;window.requests=(window.requests||0)+1})");
 button.click();button.click();assert.equal(w.requests,1);
 assert(button.disabled);assert.equal(button.textContent,'Translating…');assert.equal(button.getAttribute('aria-busy'),'true');
 w.fail(Error('Offline'));await wait(5);
 assert.equal(button.textContent,'Translate');assert(!button.disabled);assert.equal(button.getAttribute('aria-busy'),'false');
 assert.equal(panel.querySelector('[role=status]').textContent,'Offline');
 ev("requestTranslation=originalTranslation");panel.remove();
 let calls=0;
 w.Worker=class{postMessage({text}){calls++;setTimeout(()=>this.onmessage({data:{type:'result',value:text==='A test.'?'Это тест.':'Краткая проверка знаний.'}}),5)}terminate(){}};
 assert.equal(prompts,2);assert(ev('translationAllowed()'));
 const reopened=app(a.snapshot());reopened.w.confirm=()=>{throw Error('repeated prompt')};
 assert(reopened.ev('translationConsentOK()'));
 reopened.w.WFProfiles={id:'other'};assert(!reopened.ev('translationAllowed()'));
 reopened.w.WFProfiles={id:'default'};
 reopened.w.WFLanguageEngine={models:{tiny:{},base:{},grammar:{},gec:{}},settings:()=>({speech:'browser',grammar:'rules'}),status:()=>({}),modelStatus:()=>({}),subscribe:()=>()=>{},verifyCache(){}};
 reopened.ev('openLanguageTools()');reopened.click('#forgetTranslationConsent');
 assert(!reopened.ev('translationAllowed()'));reopened.w.close();
 ev('openTranslationBatch([fixture],true)');click('#translateLocal');
 for(let i=0;i<100&&$('#translationBatchProgress').value<3;i++)await wait(15);
 assert.equal(calls,2,$('#translationBatchStatus').textContent);
 assert.equal(w.fixture.defRu,'Краткая проверка знаний. || Пробная попытка.');
 assert.deepEqual(w.fixture.ex.map(x=>x[3]),['Это тест.','Это тест.','']);
 w.close();console.log('reading translations passed');
})().catch(e=>{console.error(e);process.exit(1)});
