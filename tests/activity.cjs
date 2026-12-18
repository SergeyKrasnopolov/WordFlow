const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test/'}),w=dom.window;
w.Audio=class{play(){return Promise.resolve()}pause(){}};
w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
(async()=>{try{
 for(const file of ['profiles.js','data.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','grammar.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext(),{filename:file});
 const $=s=>w.document.querySelector(s),click=s=>{assert($(s),s);$(s).click()};
const ev=code=>vm.runInContext(code,dom.getInternalVMContext());
assert.equal($('.act-streak').textContent,'Streak · 0');
assert.equal(w.document.querySelectorAll('.act-days>*').length,91);
ev(`const todayDemo=Date.now(),dateAgo=n=>{const d=new Date(todayDemo);d.setDate(d.getDate()-n);return d.getTime()};
const logs=[5,4,3,2,1,0,0].map(n=>({source:'review',rating:3,review:new Date(dateAgo(n)).toISOString()}));
PROG[W[0].id]={...WFStudy.introduce(null,dateAgo(101)),history:logs};
PROG[W[1].id]=WFStudy.introduce(null,todayDemo);
PROG[W[2].id]={...WFStudy.introduce(null,dateAgo(8)),history:[{source:'manual',rating:1,review:todayDemo}]};
PROG[W[3].id]=WFStudy.deferKnown(null,todayDemo);
SEL=new Set(W.map(w=>w.block));renderHome()`);
assert.equal($('.act-streak').textContent,'Streak · 6');
assert.equal($('[data-bar="6"] b').textContent,'3');
assert.equal($('[data-group="2"] b').textContent,'1');
assert.equal($('[data-group="1"] b').textContent,'2');
assert.equal($('[data-group="0"] b').textContent,'1');
click('[data-study-day][aria-current]');
assert.equal(w.document.querySelectorAll('.act-list button').length,3);
click('#sCancel');click('[data-bar="6"]');assert.equal(w.document.querySelectorAll('.act-list button').length,3);
click('#sCancel');click('[data-group="2"]');
assert.equal($('.act-list b').textContent,ev('W[0].en'));click('.act-list button');assert($('#wiStudy'));
click('#sCancel');click('#todayCount');assert.equal(w.document.querySelectorAll('.act-list button').length,2);
click('#sCancel');click('[data-shift="1"]');assert(!$('[aria-current="date"]'));click('[data-shift="-1"]');
for(const i of [1,2,0]){
 const select=$('.act-chart select');select.value=String(i);select.dispatchEvent(new w.Event('change'));
 assert.equal(w.document.querySelectorAll('[data-bar]').length,i?12:7);
}
ev("LANG='ru';PROG={};renderHome()");assert.equal($('.act-streak').textContent,'Дней подряд · 0');
assert.equal($('[data-group="0"] b').textContent,'0');
console.log('PASS: calendar, streak, deduplication, milestones, day and period word lists, reset');
}finally{w.close()}})().catch(e=>{console.error(e);process.exitCode=1});
