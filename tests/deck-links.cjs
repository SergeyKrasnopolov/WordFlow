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
ev(fs.readFileSync(path.join(root,'import-store.js'),'utf8'));
const c=await ev("WFImports.commit([{id:'linked',en:'test',stem:'test',ru:'',tr:'',syn:[],def:'example',ex:[],importBlock:'orig',ankiSource:'deck'}],new Map([['orig','Deck A']]),3)");
const b=await ev("WFImports.createBlock('Deck B',3)");
w.cards=c.cards;w.blocks=[...c.blocks,b];w.confirm=()=>true;
ev("W.push(...window.cards);for(const b of window.blocks){L.en.blockNames[b.index]=b.name;L.ru.blockNames[b.index]=b.name}PROG.linked={seen:true};openWordInfo(W.at(-1))");
click('#sheet [data-card-decks]');click('[data-link-index="'+b.index+'"]');await $('#saveLinks').onclick({currentTarget:$('#saveLinks')});
assert.equal(ev('W.at(-1).linkedBlocks.length'),1);
click('#sheet [data-card-decks]');assert.equal(w.document.querySelectorAll('#sheet input:checked').length,2);
ev('closeSheet();SEL=new Set(window.blocks.map(b=>b.index))');assert.equal(ev("pool().filter(w=>w.id==='linked').length"),1);
ev('SEL=new Set([window.blocks[1].index]);PROG={}');
assert.equal(ev("pool().filter(w=>w.id==='linked').length"),1);
assert.equal(ev("queueFor('learn').filter(w=>w.id==='linked').length"),1);
ev('PROG.linked={seen:true}');
await ev('deleteVocabSelection({blocks:[window.blocks[0].index]})');
assert.equal(ev("W.at(-1).block"),b.index);assert(ev("PROG.linked.seen"));console.log('PASS: membership popup, links, queue, progress after delete');
}finally{w.close()}})()
