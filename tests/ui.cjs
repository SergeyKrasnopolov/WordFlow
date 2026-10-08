const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);const ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {w,$,ev,click:q=>$(q).click(),dom};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 // One metadata line on the card, no swipe hint row.
 const a=app();a.click('[data-go="learn"]');
 assert.equal(a.w.document.querySelectorAll('#learn .tags').length,1);
 assert.equal(a.$('#learn .schedule'),null);assert.equal(a.$('#learn .recall-count'),null);assert.equal(a.$('#learn .hint'),null);
 assert.match(a.$('#learn .tags').textContent,/Basic verbs · New · 0\/6 reviews/);
 assert.equal(a.w.document.querySelectorAll('#learn .nx').length,2);   // the visible choices stay
 const tools=a.$('#learn .card-tools');assert(tools.nextElementSibling.classList.contains('art')||tools.nextElementSibling.classList.contains('wordblock'));

 // Review: swipe left = Good, swipe right = Hard (never Forgot).
 const seed={wf_progress:JSON.stringify({attempt:'learning',maintain:'learning'})};
 const left=app(seed);left.click('[data-go="review"]');
 assert.equal(left.$('#review .stampL').textContent,'Good');assert.equal(left.$('#review .stampR').textContent,'Hard');
 assert.equal(left.$('#review .hint'),null);assert.equal(left.w.document.querySelectorAll('#review .four .nx').length,4);
 const first=left.ev('NAV.review.cur().id');left.ev('NAV.review.left()');await wait(450);
 assert.equal(left.ev(`PROG['${first}'].history.at(-1).rating`),3);
 const right=app(seed);right.click('[data-go="review"]');
 const id=right.ev('NAV.review.cur().id');right.ev('NAV.review.right()');await wait(450);
 assert.equal(right.ev(`PROG['${id}'].history.at(-1).rating`),2);
 // Learn keeps Got it (left) / Show again (right).
 const l=app();l.click('[data-go="learn"]');assert.equal(l.$('#learn .stampL').textContent,'Got it');assert.equal(l.$('#learn .stampR').textContent,'Show again');

 // Practice: one mode at a time, the choice is remembered.
 const p=app();p.click('[data-go="free"]');
 const vis=()=>['#drvCard','#stCard','#writeCard'].map(s=>!p.$(s).hidden).join();
 assert.equal(vis(),'true,false,false');
 p.click('#pTabs [data-tab="stories"]');assert.equal(vis(),'false,true,false');assert.equal(p.w.localStorage.getItem('wf_practice_tab'),'stories');
 p.click('#pTabs [data-tab="write"]');assert.equal(vis(),'false,false,true');
 const q=app({wf_practice_tab:'write'});assert.equal(['#drvCard','#stCard','#writeCard'].map(s=>!q.$(s).hidden).join(),'false,false,true');
 assert(q.$('#pTabs .on').dataset.tab==='write');
 assert.equal(q.$('#drvDesc').textContent.length<70,true);
 for(const x of [a,left,right,l,p,q])x.dom.window.close();
 console.log('PASS: single header line, no swipe hint row, swipe Good/Hard, Practice tabs');
})().catch(e=>{console.error(e);process.exitCode=1});
