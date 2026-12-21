const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {JSDOM}=require('jsdom');const {indexedDB}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries(seed).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=indexedDB;
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','practice-stories.js','reading.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q);const ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {w,$,ev,click:q=>$(q).click(),dom};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const {w,$,ev,click,dom}=app();
 ev("go('free');showTab('books')");
 await wait(60);
 const input=$('#bookCard input');
 ev(`W[0].ex=[['A ','wizard',' arrived before sunrise.'],['Dwight ','Schrute','!'],['This ','is',' a common phrase.']];
  PROG[W[0].id]=WFStudy.deferKnown();
  SEL.add(W[0].block);
 `);
 const pack={wordskillReading:1,books:[
  {name:'Harry Potter',sections:[{text:'A wizard arrived before sunrise. This is a common phrase. '+'A wizard took the long way around the village. '.repeat(510)}]},
  {name:'The Office',sections:[{text:'Dwight Schrute! This is a common phrase.'}]}
 ]};
 Object.defineProperty(input,'files',{value:[new File([JSON.stringify(pack)],'pack.json')]});
 await input.onchange();await wait(80);
 assert.equal(ev('WFReading.origin(W[0],0)'),'h');
 assert.equal(ev('WFReading.origin(W[0],1)'),'o');
 assert.equal(ev('WFReading.origin(W[0],2)'),'base');
 click('#bookCard .book-item button');await wait(60);
 assert($('#practiceBack').classList.contains('book-back'));
 click('.book-pager button:last-child');await wait(80);
 assert.equal($('.book-pager select').value,'1');assert($('#bookCard summary strong').textContent.endsWith('11'));
 const pages=$('.book-pager select');pages.value='0';pages.dispatchEvent(new w.Event('change'));await wait(80);
 assert($('.book-pager button').disabled);
 for(const [pct,color] of [[79.9,'red'],[80,'orange'],[84.9,'orange'],[85,'yellow'],[90.9,'yellow'],[91,'green'],[100,'green']])
  assert.equal(ev('coverageBand('+pct+')[1]'),color);
 click('#bookCard .coverage-help');
 assert(!$('#bookCard details').open);
 assert.equal(w.document.querySelectorAll('#sheet .coverage-band').length,4);
 assert($('#sheet .coverage-value').textContent.includes($('#bookCard .book-score').textContent));
 click('#sheet .btn');
 click('#bookCard details > button');assert.equal(ev('storyList[stI].kind'),'passage');
 click('#practiceBack');await wait(60);assert.match($('#practiceBack').textContent,/Back to list/);click('#practiceBack');await wait(60);
 w.confirm=()=>false;click('#bookCard .book-item .pill');await wait(30);
 assert.equal(w.document.querySelectorAll('#bookCard .book-item').length,2);
 w.confirm=()=>true;click('#bookCard .book-item .pill');await wait(60);
 assert.equal(w.document.querySelectorAll('#bookCard .book-item').length,1);
 ev("showTab('drive');drivePrefs.order='known';drivePaint()");
 assert.equal($('#drvOrder').value,'known');
 assert(ev('driveEligible().includes(W[0])'));
 ev(`for(let i=1;i<=3;i++){
  const p=WFStudy.introduce();p.history=Array.from({length:3+i},()=>({source:'review',rating:3}));
  PROG[W[i].id]=p;SEL.add(W[i].block)
 }`);
 assert.equal(ev('driveEligible().includes(W[1])'),false);
 assert(ev('driveEligible().includes(W[2])&&driveEligible().includes(W[3])'));
 ev('driveStart()');assert(ev('drv.on'));ev('driveStop()');
 ev("showTab('stories')");click('#speakFilter');
 assert.equal(ev('storyList.length'),20);
 assert(ev('storyList.every(s=>storyUnlocked(s)&&s.targets.every(k=>s.text.toLowerCase().includes(k)))'));
 click('#speakTask button');assert($('#stText').hidden);click('#speakTask button');assert(!$('#stText').hidden);
 ev('WFSpeech.configure({playAllPauseMs:1000})');
 for(const ms of [3000,4000,5000]){
  const cfg=ev('WFSpeech.configure({playAllPauseMs:'+ms+'})');
  assert.equal(cfg.wordGapMs,1000);assert.equal(cfg.playAllPauseMs,ms);
 }
 ev('window.calls=[];WFSpeech.play=(text,opt)=>calls.push({text,opt});playStory(storyList[0]);calls[0].opt.onend()');
 assert(ev('shadowTimer!==null&&calls.length===1'));
 ev('toggleStoryListen()');assert(ev('shadowTimer===null'));
 const cloud=[{title:'Harry Potter',passages:[{label:'Chapter 1',text:'Deleted local book.'}]},{title:'Demo',passages:[{label:'S01E01',text:'First episode.'},{label:'S01E02',text:'Old clip.'}]},{title:'Demo · WordSkill full',passages:[{label:'S01E02',text:'Second complete episode.'}]}];
 await w.WFReading.receiveShelf('test',async()=>cloud,()=>false);
 await w.WFReading.receiveShelf('test',async()=>cloud,()=>true);
 await w.WFReading.books();assert(!$('#bookCard').textContent.includes('Harry Potter'));assert($('#bookCard').textContent.includes('Demo · 2'));
 [...w.document.querySelectorAll('#bookCard .book-item button')].find(x=>x.textContent.startsWith('Demo')).click();await wait(80);
 assert.equal(w.WFReading.stories()[1].text,'Second complete episode.');
 await w.WFReading.receiveShelf('test',async()=>assert.fail('downloaded twice'),()=>true);
 dom.window.close();console.log('PASS: shelf, attribution, Drive listening, active recall and shadowing');
})().catch(e=>{console.error(e);process.exit(1)});
