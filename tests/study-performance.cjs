// Run: node tests/study-performance.cjs [number of cards] [optional baseline app.js]
// Measures JS + jsdom only. No device I/O, network, layout, TTS or animation timing.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
const size=Number(process.argv[2]||3000);
assert(Number.isInteger(size)&&size>=10);
const read=file=>fs.readFileSync(path.resolve(root,file),'utf8');
const code=read(process.argv[3]||'app.js');
const dom=new JSDOM(read('index.html'),{runScripts:'outside-only',url:'https://test.invalid/'});
const w=dom.window,run=src=>vm.runInContext(src,dom.getInternalVMContext());
w.Audio=class{play(){return Promise.resolve()}pause(){}};
w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};
w.indexedDB=new IDBFactory();w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
w.HTMLElement.prototype.scrollIntoView=()=>{};
for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js'])run(read(file));
w.size=size;
run(`
 const template=W[0]; W.length=0;
 for(let n=0;n<size;n++)W.push({...template,id:'card-'+n,block:0,stem:'word'+n,en:'word'+n,ex:[['A ','word'+n,' here.','Пример.']]});
 localStorage.setItem('wf_session_learn',JSON.stringify({ids:W.map(w=>w.id),i:1,highWater:1}));
 localStorage.setItem('wf_progress',JSON.stringify({'card-0':WFStudy.introduce()}));
 localStorage.setItem('wf_audio_settings',JSON.stringify({autoplay:false}));
`);
function time(src){const start=performance.now();run(src);return Math.round(performance.now()-start)}
const init=time(code);
run("go('learn')");
assert.equal(run('NAV.learn.cur().id'),'card-1');
const steps=w.document.querySelector('#lsteps');
const back=time("document.querySelector('#lprev').click()");
assert.equal(run('NAV.learn.cur().id'),'card-0');
assert.equal(JSON.parse(w.localStorage.wf_session_learn).i,0);
const samples=Array.from({length:5},()=>time('NAV.learn.redraw(true)')).sort((a,b)=>a-b);
console.log({size,initMs:init,backMs:back,redrawMedianMs:samples[2],progressNodes:steps.querySelectorAll('*').length});
if(!process.argv[3]){
 assert(steps.childElementCount<=48);
 assert.equal(steps.getAttribute('aria-valuemax'),String(size));
 assert.equal(steps.getAttribute('aria-valuenow'),'0');
 assert.equal(run("restoreStudyQueue(['card-2','card-0']).map(w=>w.id).join(',')"),'card-2,card-0');
 assert.equal(run("restoreStudyQueue(['missing'])"),null);
 run("NEXT=['card-7','card-0'];PROG['card-2']=WFStudy.deferKnown()");
 assert.equal(run("queueFor('learn').slice(0,2).map(w=>w.id).join(',')"),'card-7,card-0');
 assert(run("counts().nNew===queueFor('learn').length&&counts().nRev===queueFor('review').length"));
 run("refreshProgressViews()");
 assert(run('vocabularyDirty'));
 run("go('home')");
 assert.equal(w.document.querySelector('#nLearn').textContent,String(run('counts().nNew')));
 run("go('blocks')");
 assert(!run('vocabularyDirty'));
 run("registerRecording('unit-test',new Blob(['clip']))");
 assert(run("!!Object.getOwnPropertyDescriptor(REC,'unit-test').get"));
 assert.equal(run("REC['unit-test']"),'blob:test');
 assert(run("!Object.getOwnPropertyDescriptor(REC,'unit-test').get"));
 assert.equal(run("SEL.clear();restoreStudyQueue(['card-0'])"),null);
 run("paintStudySteps(document.querySelector('#lsteps'),15,49)");
 assert.equal(steps.childElementCount,1);
 assert(Math.abs(parseFloat(steps.querySelector('span').style.width)-1500/49)<.001);
 run("paintStudySteps(document.querySelector('#lsteps'),1,1)");
 assert(!steps.querySelector('span'));
 assert(steps.firstElementChild.classList.contains('d'));
 run("paintStudySteps(document.querySelector('#lsteps'),3,48)");
 assert.equal(steps.querySelectorAll('.d').length,3);
 run("paintStudySteps(document.querySelector('#lsteps'),0,0)");
 assert.equal(steps.childElementCount,0);
}
dom.window.close();
