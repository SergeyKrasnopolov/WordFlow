const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const P=require('../placement.js'),study=require('../study.js');
assert.equal(P.items.length,108);assert(P.referenceSize>8000);
assert.equal(P.levelOf({en:'to attempt'}),2);assert.equal(P.levelOf({en:'unrecognizable fake test phrase'}),-1);
for(const item of P.items){assert.equal(P.levelOf({en:item.pos==='v'?'to '+item.word:item.word}),item.level,item.word)}
for(const strategy of ['all','none','medium']){
 const test=P.makeTest(()=>.4),seen=new Set();while(!test.done()){
  const q=test.next();assert(!seen.has(q.item.word));seen.add(q.item.word);
  if(q.type!=='recall'){assert.equal(q.options.length,4);assert(q.options.some(x=>x.word===q.item.word))}
  test.submit(strategy==='all'||strategy==='medium'&&test.results.length%2===0?q.item.word:'');
 }
 const r=P.report(test.results);assert(r.questions>=48&&r.questions<=60);assert(r.active.center<=r.passive.center);
 assert(r.bands.every(x=>x.n>=8));if(strategy==='all')assert.equal(r.recommended,5);if(strategy==='none')assert.equal(r.recommended,0);
}
const current=Array.from({length:90},(_,i)=>({id:'c'+i,cefr:'B1'})),lower=Array.from({length:100},(_,i)=>({id:'l'+i,cefr:'A2'}));
const mixed=P.order(current.concat(lower,[{id:'higher',cefr:'C1'},{id:'u',en:'unclassifiable xxx'}]),2,10);
assert.equal(mixed.words.length,100);assert.equal(mixed.words.slice(0,10).filter(w=>w.cefr==='A2').length,1);assert(!mixed.words.some(w=>w.id==='higher'||w.id==='u'));
const root=path.join(__dirname,'..');
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplayLevel:'off',reviewRevealLevel:'off'}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();w.confirm=()=>true;
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','cefr-data.js','placement.js','practice-stories.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','import-store.js','grammar.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q),ev=x=>vm.runInContext(x,dom.getInternalVMContext());
 return {dom,w,$,ev,click:q=>$(q).click()};
}
{
 const a=app();assert(a.$('#introSkip'));a.click('#introSkip');assert.equal(a.ev('levelPlan.level'),0);assert(a.ev('levelPath()'));assert(!a.$('#wfWelcome'));assert(a.ev("queueFor('learn').every(w=>WFPlacement.levelOf(w)===0)"));
 assert(!a.$('#wfLevelHome'));a.click('[data-go="blocks"]');a.click('#wfLevelBlocks');a.click('#placementTest');
 for(let i=0;i<60&&a.$('#placementPass');i++)a.click('#placementPass');
 assert(a.$('#placementAccept'));const before=a.ev('JSON.stringify(PROG)');a.click('#placementAccept');assert.equal(a.ev('levelPlan.level'),0);assert.equal(a.ev('JSON.stringify(PROG)'),before);
 a.click('#wfLevelBlocks');a.click('#placementBlocks');assert(!a.ev('levelPath()'));assert(a.ev("queueFor('learn').length")>1);
 a.dom.window.close();
}
{
 const a=app({wf_progress:JSON.stringify({attempt:'learning'}),wf_level_plan_v1:JSON.stringify({mode:'level',level:2,lower:10})});
 assert(a.ev('levelPath()'));assert(a.ev("queueFor('review').some(w=>w.id==='attempt')"));
 a.ev("setLevelPlan({mode:'blocks'});SEL=new Set([1]);NAV.learn.restart()");
 assert(a.ev("queueFor('learn').every(w=>inBlock(w,1))"));assert.equal(a.ev("status(W[0])"),'learning');a.dom.window.close();
}
console.log('PASS: independent vocabulary assessment, all level bands, 90/10 ordering, skip, result and selected decks');process.exit()
