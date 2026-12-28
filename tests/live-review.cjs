const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const study=require('../study.js'),root=path.join(__dirname,'..'),start=Date.now();
function app(seed,now=start){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 const clock={now};w.Date.now=()=>clock.now;
 Object.entries({wf_audio_settings:JSON.stringify({autoplayLevel:'off',reviewRevealLevel:'off'}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=q=>({matches:q.includes('prefers-reduced-motion')});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();w.confirm=()=>true;
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','grammar.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q),ev=x=>vm.runInContext(x,dom.getInternalVMContext()),click=q=>$(q).click(),snapshot=()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}));
 return {dom,w,clock,$,ev,click,snapshot};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const due=Object.fromEntries([['attempt',start-1000],['persuade',start],['maintain',start+1000]].map(([id,t])=>[id,study.introduce(undefined,t)]));
 const a=app({wf_progress:JSON.stringify(due)});
 const {ev,$,click,clock,w}=a;
 click('#nav [data-go="review"]');
 const ids=()=>Array.from(ev('NAV.review.remaining().map(w=>w.id)'));
 assert.deepEqual(ids(),['attempt','persuade']);
 const grade=async rating=>{click('#review .showbtn');click('#review [data-grade="'+rating+'"]');await wait(30)};
 await grade('hard');assert.deepEqual(ids(),['persuade']);
 const state0=ev('state(W.find(w=>w.id==="attempt"))'),hardDue=state0.due;
 assert(hardDue>start);assert.equal(state0.history.length,1);
 const input=$('#review .kbinput'),card=input.closest('.wc');input.value='draft';input.dispatchEvent(new w.Event('input',{bubbles:true}));input.focus();input.setSelectionRange(2,2);
 clock.now=start+1000;assert(ev('NAV.review.refreshDue()'));
 assert.deepEqual(ids(),['persuade','maintain']);assert.equal($('#review .wc'),card);assert.equal(w.document.activeElement,input);assert.equal(input.value,'draft');assert.equal(input.selectionStart,2);
 assert.equal($('#rsteps').getAttribute('aria-valuemax'),'3');assert(!ev('NAV.review.refreshDue()'));
 // A hard card enters again, even though its first review is still in session history.
 clock.now=hardDue;assert(ev('NAV.review.refreshDue()'));assert.deepEqual(ids(),['persuade','maintain','attempt']);assert(!ev('NAV.review.refreshDue()'));
 await grade('easy');await grade('easy');assert.deepEqual(ids(),['attempt']);
 await grade('good');const twice=ev('state(W.find(w=>w.id==="attempt"))');
 assert.equal(twice.history.length,2);assert.equal(twice.last,hardDue);
 assert(!$('#review .wc'));assert.deepEqual(ids(),[]);
 assert.equal($('#reviewToLearn').previousElementSibling.dataset.go,'home');
 assert.equal($('#reviewToLearn').dataset.go,'learn');
 assert.match($('#reviewToLearn').textContent,/10/);
 // Back edits only the most recent encounter, rather than adding a third review.
 click('#rprev');assert.deepEqual(ids(),['attempt']);await grade('hard');
 const corrected=ev('state(W.find(w=>w.id==="attempt"))');
 assert.equal(corrected.history.length,2);assert.equal(corrected.last,hardDue);assert.equal(corrected.history[1].rating,2);
 // A word becomes due while the completed Review screen stays open.
 clock.now=corrected.due;await wait(3200);assert($('#review .wc'));assert.equal(ev('NAV.review.cur().id'),'attempt');assert.deepEqual(ids(),['attempt']);
 // Save/reload preserves per-visit history, the current encounter and queue.
 const b=app(a.snapshot(),clock.now);b.click('#nav [data-go="review"]');assert.equal(b.ev('NAV.review.cur().id'),'attempt');assert.equal(b.ev('state(W.find(w=>w.id==="attempt")).history.length'),2);
 b.click('#review .showbtn');b.click('#review [data-grade="easy"]');await wait(30);assert.equal(b.ev('state(W.find(w=>w.id==="attempt")).history.length'),3);
 a.dom.window.close();b.dom.window.close();
 // Existing saved sessions (ID-keyed corrections) migrate without changing a grade.
 const p=study.introduce(undefined,start-1000),rated=study.rate(p,'hard',start);
 const legacy=app({wf_progress:JSON.stringify({attempt:rated,persuade:due.persuade}),wf_session_review:JSON.stringify({ids:['attempt','persuade'],i:1,highWater:1,source:'review',reviewEdits:{attempt:study.reviewRecord(p,rated)}})});
 legacy.click('#nav [data-go="review"]');legacy.click('#rprev');legacy.click('#review .showbtn');legacy.click('#review [data-grade="good"]');await wait(30);
 assert.equal(legacy.ev('state(W.find(w=>w.id==="attempt")).history.length'),1);assert.equal(legacy.ev('state(W.find(w=>w.id==="attempt")).history[0].rating'),3);
 legacy.dom.window.close();
 // Empty Review exposes Learn below Home, with the same day goal as Learn.
 const empty=app({wf_daily_goal:'12'});empty.ev('storeJSON("wf_daily_learn",{date:dailyDate(),ids:["a","b","c"],extra:2})');
 empty.click('#nav [data-go="review"]');
 assert.equal(empty.$('#reviewToLearn').previousElementSibling.dataset.go,'home');
 assert.match(empty.$('#reviewToLearn').textContent,/11/);
 empty.ev('storeJSON("wf_daily_learn",{date:dailyDate(),ids:Array.from({length:15},(_,i)=>String(i)),extra:2});NAV.review.refreshDue()');
 assert.match(empty.$('#reviewToLearn').textContent,/\(0\)/);
 empty.click('#reviewToLearn');assert(empty.$('#learn.on'));assert(!empty.$('#learn #reviewToLearn'));assert.match(empty.$('#ldaily').textContent,/15 \/ 14/);
 empty.dom.window.close();
 console.log('PASS: live Review additions, hard-card second visit, draft preservation, completion auto-resume, Back and old session migration');process.exit()
})().catch(e=>{console.error(e);process.exit(1)});
