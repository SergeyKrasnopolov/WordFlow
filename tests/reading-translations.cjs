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
 assert.equal($('#wfHomeVersion').textContent,w.WFReleaseInfo.label);
 click('[data-go="learn"]');
 const star=$('#learn .ex .sentence-star');
 assert.notEqual(w.getComputedStyle(star).display,'none');
 star.click();assert.equal(star.getAttribute('aria-pressed'),'true');
 assert.equal($('#learn .trex').getAttribute('aria-expanded'),'false');
 w.fixture={id:'fixture',en:'test',ru:'тест',def:'A short assessment of knowledge. || A trial.',defRu:'тест || Пробная попытка.',ex:[['A ','test','.','','','wftext:o:1'],['A ','test','.','','','wftext:h:2'],['Another ','test','.','','','unrelated']]};
 ev('W.push(fixture)');
 assert.equal(ev('definitionTranslation(fixture,0)'),'');
 assert.equal(ev('definitionTranslation(fixture,1)'),'Пробная попытка.');
 let calls=0;
 w.Worker=class{postMessage({text}){calls++;setTimeout(()=>this.onmessage({data:{type:'result',value:text==='A test.'?'Это тест.':'Краткая проверка знаний.'}}),5)}terminate(){}};
 ev('openTranslationBatch([fixture],true)');click('#translateLocal');
 for(let i=0;i<100&&$('#translationBatchProgress').value<3;i++)await wait(15);
 assert.equal(calls,2,$('#translationBatchStatus').textContent);
 assert.equal(w.fixture.defRu,'Краткая проверка знаний. || Пробная попытка.');
 assert.deepEqual(w.fixture.ex.map(x=>x[3]),['Это тест.','Это тест.','']);
 w.close();console.log('reading translations passed');
})().catch(e=>{console.error(e);process.exit(1)});
