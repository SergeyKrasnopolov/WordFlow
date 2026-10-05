const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');const study=require('../study.js');
let now=1700000000000,s=study.rate(null,'learn',now);
assert.equal(s.stage,0);assert.equal(study.isDue(s,now),false);
for(let k=1;k<=6;k++){now=s.due;s=study.rate(s,'good',now);assert.equal(s.stage,k);if(k<6)assert.equal(study.rate(s,'good',now).stage,k)}
assert.equal(study.isDue(s,now+1e12),false);s=study.rate(s,'forgot',now);assert.equal(s.stage,5);assert.equal(study.isDue(s,s.due),true);
assert.equal(study.read('known').stage,1);assert.equal(study.read('learning').stage,0);
assert(study.containsWord('He persuaded her.',{en:'to persuade',stem:'persuade'}));
assert(!study.containsWord('She is unreliable.',{en:'reliable',stem:'reliable'}));
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;
 w.URL.createObjectURL=()=>`blob:test-${Math.random()}`;w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','study.js','storage.js','audio-clips.js','audio-player.js','app.js'])require('node:vm').runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);return {dom,w,$,click:q=>$(q).click(),snapshot:()=>Object.fromEntries(Array.from({length:w.localStorage.length},(_,i)=>{const k=w.localStorage.key(i);return[k,w.localStorage.getItem(k)]}))};
}
(async()=>{
 const a=app({wf_progress:JSON.stringify({attempt:'known',maintain:'learning'})});
 assert.equal(a.$('#nReview').textContent,'2');
 a.click('[data-go="review"]');a.click('#review .favorite');
 assert.deepEqual(JSON.parse(a.w.localStorage.getItem('wf_favorites')),['attempt']);
 a.click('[data-go="blocks"]');a.click('[data-pick="0"]');a.click('[data-pick="1"]');
 assert.equal(a.$('#nReview').textContent,'1'); // My words only
 a.click('[data-pick="0"]');assert.equal(a.$('#nReview').textContent,'2'); // no duplicates
 a.click('#resetBtn');a.click('#sCancel');assert.equal(a.$('#nReview').textContent,'2');
 a.click('[data-go="review"]');
 a.click('#rmore');a.click('#rmiEdit');a.$('#eDef').value='A locally edited definition';a.click('#sSave');
 assert.match(a.w.localStorage.getItem('wf_user_words'),/locally edited/);
 a.click('[data-go="free"]');a.click('#writeNew');
 const ta=a.$('#writeText');ta.value='I attempted to maintain a conversation.';ta.dispatchEvent(new a.w.Event('input'));
 assert.equal(a.$('#writeFinish').disabled,false); // only 2 familiar words
 const draft=a.snapshot();
 const b=app(draft);assert.equal(b.$('#writeText').value,ta.value);b.click('[data-go="review"]');assert.match(b.$('#review .def').textContent,/locally edited/);
 b.click('[data-go="free"]');b.click('#writeFinish');assert.equal(JSON.parse(b.w.localStorage.getItem('wf_stories')).length,1);
 b.$('#stText .sw').click();const before=b.w.localStorage.getItem('wf_progress');b.$('#wpanel .wtr').click();assert.equal(b.w.localStorage.getItem('wf_progress'),before);
 b.click('.story-forgot');assert.equal(JSON.parse(b.w.localStorage.getItem('wf_progress')).attempt.stage,0);
 await require('node:vm').runInContext('WFAudio.put("w:attempt",new Blob(["test"],{type:"audio/webm"}))',b.dom.getInternalVMContext());
 const c=app(b.snapshot());await new Promise(r=>setTimeout(r,30));assert.equal(c.$('#cnt').textContent,'1');
 c.click('#resetBtn');c.click('#confirmReset');assert.equal(c.$('#nReview').textContent,'0');assert.equal(c.$('#cnt').textContent,'1');assert(c.w.localStorage.getItem('wf_user_words'));assert(c.w.localStorage.getItem('wf_favorites'));assert(c.w.localStorage.getItem('wf_stories'));
 // Disabled storage must not report successful updates.
 const d=app();d.w.Storage.prototype.setItem=()=>{throw new Error('quota')};d.click('[data-go="learn"]');d.click('#learn .favorite');assert.equal(d.$('#learn .favorite').getAttribute('aria-pressed'),'false');
 // UI: 10 illustrated words, keyboard animation, no duplicate ratings, back shortcut and persisted chrome.
 const u=app();const evaluate=code=>require('node:vm').runInContext(code,u.dom.getInternalVMContext());
 assert.equal(evaluate('W.length'),10);assert.equal(evaluate('Object.keys(WORD_ART).length'),10);
 for(const src of evaluate('Object.values(WORD_ART)'))assert(fs.existsSync(path.join(root,src)));
 u.click('[data-go="learn"]');assert(u.$('#learn .art img'));
 const key=(key,extra={})=>u.w.document.dispatchEvent(new u.w.KeyboardEvent('keydown',{key,bubbles:true,...extra}));
 key('ArrowLeft');assert(u.$('#learn .wc').classList.contains('leaving'));
 key('ArrowLeft');await new Promise(r=>setTimeout(r,430));assert.equal(evaluate('NAV.learn.cur().id'),'maintain');
 const saved=u.w.localStorage.getItem('wf_progress');key('ArrowLeft',{shiftKey:true});assert.equal(evaluate('NAV.learn.cur().id'),'attempt');assert.equal(u.w.localStorage.getItem('wf_progress'),saved);
 u.click('#learn .settingsFold');assert.equal(u.$('#learn .settingsFold').getAttribute('aria-expanded'),'false');
 const v=app(u.snapshot());assert.equal(v.$('#home .settingsFold').getAttribute('aria-expanded'),'false');
 for(const x of [a,b,c,d,u,v])x.dom.window.close();
 console.log('PASS: six spaced stages, migration, favorites/dedup, reset cancel/confirm, card persistence, draft/archive, story recall, audio reload, quota errors');
})().catch(e=>{console.error(e);process.exitCode=1});
