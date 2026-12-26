const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
function app(seed={},db=new IDBFactory()){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false}),wf_example_actions:JSON.stringify('buttons'),wf_progress:JSON.stringify({attempt:'learning'}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Blob=Blob;w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=db;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 const style=w.document.createElement('style');style.textContent=fs.readFileSync(path.join(root,'style.css'),'utf8');w.document.head.append(style);
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=s=>w.document.querySelector(s),ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {w,db,$,ev,click:s=>$(s).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
(async()=>{
 const a=app();const card='#review ',e=card+'.ex[data-idx="0"] ',q=s=>a.$(e+s),click=s=>q(s).click(),display=s=>a.w.getComputedStyle(q(s)).display;
 await wait(20);a.click('[data-go="review"]');
 assert.equal(display('.example-quick-actions'),'none');
 click('[data-example-action=edit]');assert(q('.example-quick-editor').hidden);
 a.click(card+'.showbtn');assert.equal(display('.example-quick-actions'),'none');
 click('.trex');assert.equal(display('.example-quick-actions'),'grid');
 assert.equal(a.w.getComputedStyle(q('.example-quick-edit')).minHeight,'30px');
 const prev=a.ev('W[0].ex[0].slice(0,3).join("")'),progress=a.w.localStorage.getItem('wf_progress');
 await a.ev('WFAudio.putMany([["attempt:ex0",new Blob(["mine"])],["kokoro:attempt:ex0",new Blob(["original"])],["attempt:ex1",new Blob(["other"])]])');
 a.ev('REC["attempt:ex0"]="blob:mine";REC["kokoro:attempt:ex0"]="blob:original";REC["attempt:ex1"]="blob:other"');
 click('[data-example-action=edit]');assert.equal(q('.example-quick-editor').hidden,false);assert.equal(q('[data-example-action=edit]').textContent,'Save changes');assert(!a.$('#ovl').classList.contains('on'));assert.equal(q('.example-quick-sentence').value,prev);
 q('.example-quick-sentence').value='Wrong text.';click('[data-example-action=edit]');assert(!q('.example-quick-error').hidden);assert(q('.example-quick-confirm').hidden);assert.equal(a.ev('W[0].ex[0].slice(0,3).join("")'),prev);
 q('.example-quick-sentence').value='I will attempt the task tomorrow.';click('[data-example-action=edit]');assert(!q('.example-quick-confirm').hidden);assert.match(q('.example-quick-confirm p').textContent,/audio and your recording/);assert(await a.ev('WFAudio.get("attempt:ex0")'));
 click('[data-quick-cancel]');assert(q('.example-quick-confirm').hidden);assert(!q('.example-quick-editor').hidden);assert.equal(a.ev('W[0].ex[0].slice(0,3).join("")'),prev);
 click('[data-example-action=edit]');a.ev('var originalPut=WFAudio.putMany;WFAudio.putMany=async()=>{throw Error("disk")}');click('[data-quick-confirm]');await wait(30);
 assert(!q('.example-quick-error').hidden);assert.equal(a.ev('W[0].ex[0].slice(0,3).join("")'),prev);assert.equal(a.w.localStorage.getItem('wf_user_words'),null);assert(await a.ev('WFAudio.get("attempt:ex0")'));
 a.ev('WFAudio.putMany=originalPut');click('[data-example-action=edit]');click('[data-quick-confirm]');await wait(50);
 assert.equal(a.ev('W[0].ex[0].slice(0,3).join("")'),'I will attempt the task tomorrow.');assert.equal(a.ev('W[0].ex[0][4]'),null);assert(a.ev('originalAudioRemoved("attempt:ex0")'));assert.equal(await a.ev('WFAudio.get("attempt:ex0")'),undefined);assert.equal(await a.ev('WFAudio.get("kokoro:attempt:ex0")'),undefined);assert(await a.ev('WFAudio.get("attempt:ex1")'));assert(a.$(card+'.wc').classList.contains('open'));assert(q('.ex-tr').classList.contains('show'));assert.equal(a.w.localStorage.getItem('wf_progress'),progress);
 // A translation-only change keeps English audio and unrelated draft data.
 await a.ev('WFAudio.put("attempt:ex0",new Blob(["new mine"]))');click('[data-example-action=edit]');q('.example-quick-translation').value='Я попробую завтра.';click('[data-example-action=edit]');assert.match(q('.example-quick-confirm p').textContent,/Audio will be kept/);click('[data-quick-confirm]');await wait(30);assert(await a.ev('WFAudio.get("attempt:ex0")'));
 click('.ex-tr > .trash-inline-translation');assert(!q('.example-quick-confirm').hidden);assert.equal(a.ev('W[0].ex.length'),2);click('[data-quick-cancel]');assert.equal(a.ev('W[0].ex.length'),2);click('.ex-tr > .trash-inline-translation');click('[data-quick-confirm]');await wait(50);
 assert.equal(a.ev('W[0].ex.length'),2);assert.equal(a.ev('W[0].ex[0][3]'),'');assert(await a.ev('WFAudio.get("attempt:ex0")'));
 click('.ex-tr > .trash-inline-translation');click('[data-quick-confirm]');await wait(50);
 assert.equal(a.ev('W[0].ex.length'),1);assert.equal(a.ev('exampleKey(W[0],0)'),'attempt:ex1');assert(await a.ev('WFAudio.get("attempt:ex1")'));assert.equal(await a.ev('WFAudio.get("attempt:ex0")'),undefined);assert.equal(a.w.localStorage.getItem('wf_progress'),progress);
 const b=app(a.snapshot(),a.db);await wait(30);b.click('[data-go="review"]');assert.equal(b.ev('exampleKey(W[0],0)'),'attempt:ex1');assert(b.ev('!!REC["attempt:ex1"]'));
 // Swipe works before revealing the translation. A click synthesized after a drag must not dismiss the menu.
 const c=app({wf_example_actions:JSON.stringify('swipe')});c.click('[data-go="learn"]');const row=c.$('#learn .ex[data-idx="0"]'),arrow=row.querySelector('.trex'),actions=row.querySelector('.example-quick-actions');
 const opened=()=>row.classList.contains('example-quick-open');
 const gesture=(dir=-1)=>{for(const [type,clientX] of [['pointerdown',160],...[20,64,108,144,176].map(d=>['pointermove',160+dir*d]),['pointerup',160+dir*176]]){
  const event=new c.w.MouseEvent(type,{bubbles:true,clientX,clientY:100});Object.defineProperty(event,'pointerId',{value:1});row.querySelector('.example-play').dispatchEvent(event);
  if(type==='pointermove'){
   assert(row.classList.contains('sentence-dragging'));
   const distance=Math.abs(clientX-160);
   assert.equal(row.style.getPropertyValue('--sentence-offset'),(dir<0?-distance:opened()?distance-176:0)+'px');
   assert.equal(c.w.getComputedStyle(actions).visibility,'visible');
   assert.equal(c.w.getComputedStyle(actions).pointerEvents,'none');
   for(const el of [row.querySelector('.exhead'),actions])assert.equal(c.w.getComputedStyle(el).translate,'var(--sentence-offset,0px)');
  }
 }row.click()};
 const displayOf=el=>c.w.getComputedStyle(el).display;
 assert.equal(c.w.getComputedStyle(actions).visibility,'hidden');gesture(1);assert(!opened());
 gesture();assert(opened());assert.equal(displayOf(actions),'grid');
 assert.equal(c.w.getComputedStyle(actions).position,'absolute');
 assert.equal(row.style.getPropertyValue('--sentence-offset'),'');assert.equal(c.w.getComputedStyle(actions).pointerEvents,'auto');
 assert(!row.classList.contains('sentence-dragging'));
 assert.equal(displayOf(actions.querySelector('span')),'none');
 assert.equal(arrow.getAttribute('aria-expanded'),'false');
 gesture(1);assert(!opened());
 let copied='';c.w.navigator.clipboard={writeText:async text=>{copied=text}};
 gesture();actions.querySelector('.example-quick-copy').click();assert(copied);assert(!opened());
 gesture();actions.querySelector('.study-book').click();assert(!opened());assert(!row.querySelector('.example-study').hidden);
 row.querySelector('.study-close').click();assert(row.querySelector('.example-study').hidden);
 gesture();actions.querySelector('.example-quick-edit').click();assert(!opened());assert(!row.querySelector('.example-quick-editor').hidden);
 assert.equal(displayOf(actions),'grid');actions.querySelector('[data-example-action=cancel]').click();assert.equal(c.w.getComputedStyle(actions).visibility,'hidden');
 assert.equal(displayOf(row.querySelector('.ex-tr>.trash-inline-translation')),'none');
 assert.equal(displayOf(row.querySelector('.inline-tools .study-book')),'none');
 gesture();assert(opened());arrow.click();assert(!opened());assert.equal(c.w.getComputedStyle(actions).visibility,'hidden');
 // Four visible swipe actions, with a choice even when the translation is collapsed.
 assert.equal(actions.children.length,5);assert.equal(c.w.getComputedStyle(actions).gridTemplateColumns,'repeat(4,40px)');
 if(!row.querySelector('.ex-tr').classList.contains('show'))arrow.click();
 if(row.querySelector('.ex-tr').classList.contains('show'))arrow.click();
 const orig=c.ev('JSON.stringify(NAV.learn.cur().ex)'),key=c.ev('exampleKey(NAV.learn.cur(),0)');
 await c.ev('WFAudio.put(exampleKey(NAV.learn.cur(),0),new Blob(["mine"]))');
 gesture();actions.querySelector('.example-quick-delete').click();
 assert(!row.querySelector('.example-quick-confirm').hidden);assert.equal(displayOf(row.querySelector('.example-quick-confirm')),'block');
 assert(!row.querySelector('[data-quick-delete-translation]').hidden);assert.equal(c.ev('JSON.stringify(NAV.learn.cur().ex)'),orig);
 row.querySelector('[data-quick-cancel]').click();assert(opened());assert.equal(c.ev('JSON.stringify(NAV.learn.cur().ex)'),orig);
 actions.querySelector('.example-quick-delete').click();row.querySelector('[data-quick-delete-translation]').click();await wait(60);
 assert.equal(c.ev('NAV.learn.cur().ex[0][3]'),'');assert.equal(c.ev('NAV.learn.cur().ex.length'),JSON.parse(orig).length);assert(await c.ev('WFAudio.get(exampleKey(NAV.learn.cur(),0))'));
 // Full deletion is explicit, also when the example has no translation.
 const fresh=c.$('#learn .ex[data-idx="0"]');fresh.classList.add('example-quick-open');fresh.querySelector('.example-quick-delete').click();assert(!fresh.querySelector('.example-quick-confirm').hidden);
 assert(fresh.querySelector('[data-quick-delete-translation]').hidden);fresh.querySelector('[data-quick-confirm]').click();await wait(60);
 assert.equal(c.ev('NAV.learn.cur().ex.length'),JSON.parse(orig).length-1);assert.equal(await c.ev('WFAudio.get("'+key+'")'),undefined);
 // Full deletion of a translated sentence does not need an earlier translation-only delete.
 const second=c.$('#learn .ex[data-idx="0"]');if(second){const beforeLength=c.ev('NAV.learn.cur().ex.length');second.classList.add('example-quick-open');second.querySelector('.example-quick-delete').click();assert(!second.querySelector('[data-quick-delete-translation]').hidden);second.querySelector('[data-quick-confirm]').click();await wait(60);assert.equal(c.ev('NAV.learn.cur().ex.length'),beforeLength-1)}
 for(const x of [a,b,c])x.w.close();
 console.log('PASS: inline example actions, translation gating, confirmation, cancellation, rollback, audio invalidation, stable keys, progress and swipe mode');
})().catch(e=>{console.error(e);process.exitCode=1});

