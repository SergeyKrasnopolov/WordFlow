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
 q('.example-quick-sentence').value='I will attempt the task tomorrow.';
 a.ev('var originalPut=WFAudio.putMany;WFAudio.putMany=async()=>{throw Error("disk")}');click('[data-example-action=edit]');await wait(30);
 assert(!q('.example-quick-error').hidden);assert(q('.example-quick-confirm').hidden);assert.equal(a.ev('W[0].ex[0].slice(0,3).join("")'),prev);assert.equal(a.w.localStorage.getItem('wf_user_words'),null);assert(await a.ev('WFAudio.get("attempt:ex0")'));
 a.ev('WFAudio.putMany=originalPut');click('[data-example-action=edit]');await wait(50);
 assert.equal(a.ev('W[0].ex[0].slice(0,3).join("")'),'I will attempt the task tomorrow.');assert.equal(a.ev('W[0].ex[0][4]'),null);assert(a.ev('originalAudioRemoved("attempt:ex0")'));assert.equal(await a.ev('WFAudio.get("attempt:ex0")'),undefined);assert.equal(await a.ev('WFAudio.get("kokoro:attempt:ex0")'),undefined);assert(await a.ev('WFAudio.get("attempt:ex1")'));assert(a.$(card+'.wc').classList.contains('open'));assert(q('.ex-tr').classList.contains('show'));assert.equal(a.w.localStorage.getItem('wf_progress'),progress);
 // A translation-only change keeps English audio and unrelated draft data.
 await a.ev('WFAudio.putMany([["attempt:ex0",new Blob(["new mine"])],["kokoro:attempt:ex0",new Blob(["new original"])]])');click('[data-example-action=edit]');q('.example-quick-translation').value='Я попробую завтра.';click('[data-example-action=edit]');await wait(50);assert(await a.ev('WFAudio.get("attempt:ex0")'));
 click('.ex-tr > .trash-inline-translation');await wait(50);
 assert(q('.example-quick-confirm').hidden);assert.equal(a.ev('W[0].ex.length'),2);assert.equal(a.ev('W[0].ex[0][3]'),'');assert(await a.ev('WFAudio.get("attempt:ex0")'));
 assert(a.$('#review .example-undo'));a.click('#review .example-undo button');await wait(50);assert.equal(a.ev('W[0].ex[0][3]'),'Я попробую завтра.');assert(!a.$('#review .example-undo'));
 // Translation collapse expires Undo immediately.
 click('.ex-tr > .trash-inline-translation');await wait(50);assert(a.$('#review .example-undo'));click('.trex');assert(!a.$('#review .example-undo'));click('.trex');
 click('.ex-tr > .trash-inline-translation');await wait(50);
 assert.equal(a.ev('W[0].ex.length'),1);assert.equal(a.ev('exampleKey(W[0],0)'),'attempt:ex1');assert(await a.ev('WFAudio.get("attempt:ex1")'));assert.equal(await a.ev('WFAudio.get("attempt:ex0")'),undefined);
 a.click('#review .example-undo button');await wait(50);assert.equal(a.ev('W[0].ex.length'),2);assert(await a.ev('WFAudio.get("attempt:ex0")'));assert(await a.ev('WFAudio.get("kokoro:attempt:ex0")'));
 if(!q('.ex-tr').classList.contains('show'))click('.trex');click('.ex-tr > .trash-inline-translation');await wait(50);
 assert.equal(a.ev('W[0].ex.length'),1);assert.equal(a.w.localStorage.getItem('wf_progress'),progress);
 const b=app(a.snapshot(),a.db);await wait(30);b.click('[data-go="review"]');assert.equal(b.ev('exampleKey(W[0],0)'),'attempt:ex1');assert(b.ev('!!REC["attempt:ex1"]'));
 // Swipe works before revealing the translation. A click synthesized after a drag must not dismiss the menu.
 const c=app({wf_example_actions:JSON.stringify('swipe')});c.click('[data-go="learn"]');const row=c.$('#learn .ex[data-idx="0"]'),arrow=row.querySelector('.trex'),actions=row.querySelector('.example-quick-actions');
 const opened=()=>row.classList.contains('example-quick-open');
 const full=()=>row.classList.contains('example-quick-full');
 const gesture=(dir=-1,distance=144,target=row.querySelector('.example-play'))=>{const stage=full()?2:opened()?1:0,offset=stage===2?-176:stage===1?-148:0;
 for(const [type,clientX] of [['pointerdown',200],...[distance/2,distance].map(d=>['pointermove',200+dir*d]),['pointerup',200+dir*distance]]){
  const event=new c.w.MouseEvent(type,{bubbles:true,clientX,clientY:100});Object.defineProperty(event,'pointerId',{value:1});target.dispatchEvent(event);
  if(type==='pointermove'){
   assert(row.classList.contains('sentence-dragging'));
   assert.equal(row.style.getPropertyValue('--sentence-offset'),Math.max(-176,Math.min(0,offset+clientX-200))+'px');
   assert.equal(c.w.getComputedStyle(actions).visibility,'visible');
   assert.equal(c.w.getComputedStyle(row.querySelector('.exhead')).translate,'var(--sentence-offset,0px)');assert.equal(c.w.getComputedStyle(actions).translate,'calc(var(--sentence-travel,176px) + var(--sentence-offset,0px))');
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
 // First stage shows a sliver of the trash, but it is unavailable until swipe two.
 assert.equal(actions.children.length,5);assert.equal(c.w.getComputedStyle(actions).gridTemplateColumns,'repeat(4,40px)');
 if(row.querySelector('.ex-tr').classList.contains('show'))arrow.click();
 const orig=c.ev('JSON.stringify(NAV.learn.cur().ex)'),key=c.ev('exampleKey(NAV.learn.cur(),0)');
 await c.ev('WFAudio.put(exampleKey(NAV.learn.cur(),0),new Blob(["mine"]))');
 gesture();assert(opened()&&!full());const trash=actions.querySelector('.example-quick-delete');assert.equal(trash.tabIndex,-1);assert.notEqual(displayOf(trash),'none','trash occupies the fourth slot even in the preview');assert.equal(c.w.getComputedStyle(trash).pointerEvents,'none');
 actions.querySelector('.example-quick-delete').click();assert(row.querySelector('.example-quick-confirm').hidden);
 gesture(-1,24,actions.querySelector('.study-book'));assert(full());assert.equal(actions.querySelector('.example-quick-delete').tabIndex,0);gesture(1,40,actions.querySelector('.example-quick-delete'));assert(!opened()&&!full());gesture(-1,176);assert(full());assert.equal(trash.tabIndex,0);for(const button of actions.querySelectorAll('button:not([hidden])')){assert.notEqual(displayOf(button),'none','button is visible: '+button.className);assert.equal(c.w.getComputedStyle(button).pointerEvents,'auto');}const ghost=new c.w.MouseEvent('click',{bubbles:true,cancelable:true,detail:1});actions.querySelector('.example-quick-delete').dispatchEvent(ghost);assert(ghost.defaultPrevented);assert(row.querySelector('.example-quick-confirm').hidden);
 for(const type of ['pointerdown','pointerup']){const event=new c.w.MouseEvent(type,{bubbles:true,cancelable:true,button:0,clientX:240,clientY:100});Object.defineProperty(event,'pointerId',{value:2});trash.dispatchEvent(event)}
 trash.dispatchEvent(new c.w.MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));assert(!row.querySelector('.example-quick-confirm').hidden);
 assert(!row.querySelector('[data-quick-delete-translation]').hidden);assert.equal(c.ev('JSON.stringify(NAV.learn.cur().ex)'),orig);
 row.querySelector('[data-quick-delete-translation]').click();await wait(60);
 assert.equal(c.ev('NAV.learn.cur().ex[0][3]'),'');assert.equal(c.ev('NAV.learn.cur().ex.length'),JSON.parse(orig).length);assert(await c.ev('WFAudio.get(exampleKey(NAV.learn.cur(),0))'));
 assert(c.$('#learn .example-undo'));c.click('#learn .example-undo button');await wait(60);assert.equal(c.ev('JSON.stringify(NAV.learn.cur().ex)'),orig);
 // Full delete from the choice menu, then Undo restores both the exact text and audio.
 let fresh=c.$('#learn .ex[data-idx="0"]');fresh.setQuickSwipe(2);fresh.querySelector('.example-quick-delete').click();fresh.querySelector('[data-quick-confirm]').click();await wait(60);
 assert.equal(c.ev('NAV.learn.cur().ex.length'),JSON.parse(orig).length-1);assert.equal(await c.ev('WFAudio.get("'+key+'")'),undefined);
 c.click('#learn .example-undo button');await wait(60);assert.equal(c.ev('JSON.stringify(NAV.learn.cur().ex)'),orig);assert(await c.ev('WFAudio.get("'+key+'")'));
 // Accidental retargeted touch click cannot switch to Practice.
 const nav=c.$('#nav [data-go="free"]'),arrow2=c.$('#learn .trex');
 arrow2.dispatchEvent(new c.w.MouseEvent('pointerdown',{bubbles:true,button:0}));arrow2.click();
 const accidental=new c.w.MouseEvent('click',{bubbles:true,cancelable:true,detail:1});nav.dispatchEvent(accidental);assert(accidental.defaultPrevented);assert(c.$('#learn.on'));
 nav.dispatchEvent(new c.w.MouseEvent('pointerdown',{bubbles:true,button:0}));nav.dispatchEvent(new c.w.MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));assert(c.$('#free.on'));c.click('[data-go="learn"]');
 // Timeout, navigation, and suspension all dismiss Undo.
 fresh=c.$('#learn .ex[data-idx="0"]');fresh.setQuickSwipe(2);fresh.querySelector('.example-quick-delete').click();fresh.querySelector('[data-quick-delete-translation]').click();await wait(60);assert(c.$('#learn .example-undo'));await wait(6100);assert(!c.$('#learn .example-undo'));
 fresh=c.$('#learn .ex[data-idx="0"]');fresh.setQuickSwipe(2);fresh.querySelector('.example-quick-delete').click();await wait(60);assert(c.$('#learn .example-undo'));Object.defineProperty(c.w.document,'hidden',{value:true,configurable:true});c.w.document.dispatchEvent(new c.w.Event('visibilitychange'));assert(!c.$('.example-undo'));Object.defineProperty(c.w.document,'hidden',{value:false,configurable:true});
 fresh=c.$('#learn .ex[data-idx="0"]');fresh.setQuickSwipe(2);fresh.querySelector('.example-quick-delete').click();fresh.querySelector('[data-quick-confirm]').click();await wait(60);assert(c.$('#learn .example-undo'));c.click('[data-go="home"]');assert(!c.$('.example-undo'));
 c.click('[data-go="review"]');c.click('#review .showbtn');await wait(400);
 const reviewRow=c.$('#review .ex[data-idx="0"]'),reviewTrash=reviewRow.querySelector('.example-quick-delete');
 reviewRow.setQuickSwipe(2);assert.notEqual(displayOf(reviewTrash),'none');assert.equal(c.w.getComputedStyle(reviewTrash).pointerEvents,'auto');
 reviewTrash.click();assert(!reviewRow.querySelector('.example-quick-confirm').hidden);reviewRow.querySelector('[data-quick-cancel]').click();
 for(const x of [a,b,c])x.w.close();
 console.log('PASS: inline example actions, translation gating, direct save, rollback, reversible deletion, stable keys, two-stage swipe and protected navigation');
})().catch(e=>{console.error(e);process.exitCode=1});

