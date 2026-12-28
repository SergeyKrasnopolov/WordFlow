const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{pretendToBeVisual:true,runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.TextEncoder=TextEncoder;w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','reading.js','app.js','anki-import.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {dom,w,db,$,$$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}


(async()=>{
 const a=app({wf_progress:JSON.stringify({attempt:'learning'})}),{w,ev,$,click}=a;
 let requests=[],answers=[],prompts=0,allow=true;
 w.confirm=()=>{prompts++;return allow};
 w.fetch=url=>new Promise((resolve,reject)=>{requests.push(new URL(url).searchParams.get('q'));answers.push({resolve,reject})});
 const finish=(text='Перевод примера')=>answers.shift().resolve({ok:true,json:async()=>({responseStatus:200,responseData:{translatedText:text}})});
 ev("W[0].def='To try a difficult task || An effort to reach a goal';W[0].defRu='';W[0].definitionCredits=[null,null];W[0].ru='';W[0].ex[0][3]='';NAV.review.startWith(W[0])");
 click('[data-go="review"]');
 assert.equal(requests.length,0);
 // Opening a missing translation asks permission once and starts immediately.
 click('#review .trdef');assert.equal(prompts,1);assert.deepEqual(requests,['To try a difficult task']);
 assert($('#review .def-translation [data-generate-card-translation]').disabled);
 click('#review .trdef');click('#review .trdef');assert.equal(requests.length,1);
 // Switching meanings with the translation open starts only the new sense;
 // returning to the first meaning reuses its pending request.
 click('#review [data-def-next]');assert.deepEqual(requests,['To try a difficult task','An effort to reach a goal']);
 click('#review [data-def-prev]');assert.equal(requests.length,2);
 finish('Попытаться выполнить трудную задачу');await wait(30);
 assert.match($('#review .def-translation').textContent,/Попытаться/);
 finish('Усилие для достижения цели');await wait(30);
 click('#review [data-def-next]');assert.match($('#review .def-translation').textContent,/Усилие/);assert.equal(requests.length,2);
 // Existing translations never request again. A failed request can be retried.
 click('#review .ex[data-idx="0"] .trex');assert.equal(requests.length,3);
 answers.shift().reject(Error('offline'));await wait(30);
 assert.match($('#review .ex[data-idx="0"] .ex-tr [role=status]').textContent,/offline/);
 click('#review .ex[data-idx="0"] [data-generate-card-translation]');assert.equal(requests.length,4);
 finish('Пример сохранён');await wait(30);
 assert.equal(ev("W[0].ex[0][3]"),'Пример сохранён');
 // Opening a word translation also works; after a redraw, it is not regenerated.
 click('#review .showbtn');click('#review .trword');assert.equal(requests.length,5);
 finish('попытка');await wait(30);assert.equal(ev('W[0].ru'),'попытка');
 click('#review .trword');click('#review .trword');assert.equal(requests.length,5);
 assert.equal(prompts,1);
 const b=app(a.snapshot());b.w.fetch=()=>{throw Error('Unexpected request')};b.w.confirm=()=>{throw Error('Unexpected prompt')};
 b.click('[data-go="review"]');b.click('#review .trdef');assert.match(b.$('#review .def-translation').textContent,/Попытаться/);
 // Learn also requests missing translations, and consent refusal keeps manual fallback.
 const c=app();c.w.confirm=()=>{prompts++;return false};c.w.fetch=()=>{throw Error('Unexpected request')};
 c.ev("W[0].ex[0][3]='';NAV.learn.restart()");
 c.click('[data-go="learn"]');const before=prompts;c.click('#learn .ex[data-idx="0"] .trex');assert.equal(prompts,before+1);
 c.click('#learn .ex[data-idx="0"] .trex');c.click('#learn .ex[data-idx="0"] .trex');assert.equal(prompts,before+1);assert(!c.$('#learn .ex[data-idx="0"] [data-generate-card-translation]').disabled);
 a.w.close();b.w.close();c.w.close();console.log('PASS: auto-translation on expansion, consent, independent meanings, request deduplication, errors and persistence');process.exit()
})().catch(e=>{console.error(e);process.exit(1)});
