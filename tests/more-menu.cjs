const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),{IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const open=[];
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false,pauseMs:0}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 const players=[];w.Audio=class{constructor(){players.push(this)}play(){return Promise.resolve()}pause(){}};
 w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.SpeechSynthesisUtterance=class{};w.indexedDB=new IDBFactory();
 w.URL.createObjectURL=()=>'blob:t';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 const ctx=dom.getInternalVMContext();
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx);
 open.push(dom);
 const $=s=>w.document.querySelector(s),$$=s=>[...w.document.querySelectorAll(s)],ev=c=>vm.runInContext(c,ctx);
 return {w,$,$$,ev,players,click:s=>$(s).click(),key:(k,o={})=>w.document.body.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,bubbles:true,...o}))};
}
(async()=>{
 // 1. the ⋮ menu: tray over the back arrow + dropdown with the four blocks
 let a=app();a.click('[data-go="review"]');
 assert(a.$('#lmore')&&a.$('#rmore'),'both study screens have the ⋮ button');
 a.click('[data-go="learn"]');a.click('#lmore');
 assert(a.$('#learn .more-tray')&&a.$('#learn .more-menu'));assert.equal(a.$('#lmore').getAttribute('aria-expanded'),'true');
 assert.deepEqual(a.$$('#learn .more-tray button').map(b=>b.dataset.tray),['theme','lang'],'the tray holds Theme and the language switch only');
 assert(a.$('#lprev').hasAttribute('inert'),'the back arrow under the tray is inert');
 assert.deepEqual(a.$$('#learn .mm-head').map(b=>b.dataset.acc),['audio','word','look','keys']);
 assert.equal(a.$('#mmh-audio').getAttribute('aria-expanded'),'true');assert(a.$('#mmb-word').hidden);
 assert.deepEqual(a.$('#learn [data-autoplay-select] option').map(b=>b.value),['off','word','def','ex1','all']);
 assert(a.$('#mmb-audio [data-autoplay-select]'));a.click('#mmb-audio [data-collapse="audio"]');assert(a.$('#mmb-audio').hidden);assert.equal(a.$('#mmh-audio').getAttribute('aria-expanded'),'false');a.click('#mmh-audio');
 a.click('#mmh-word');assert(a.$('#mmb-audio').hidden&&!a.$('#mmb-word').hidden,'one block is open at a time');
 // hidden word: style and switches change the cards at once and keep the menu open
 a.click('[data-m="mask"][data-v="bar"]');assert.equal(a.ev('MASK'),'bar');assert(a.$('#learn .more-menu'),'a redraw caused by the menu keeps it open');assert(a.$('#learn .m-bar'));
 a.$('[data-msw="hsuffix"]').checked=true;a.$('[data-msw="hsuffix"]').dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(a.ev('HIDE.suffix'),true);
 assert.equal(JSON.parse(a.w.localStorage.getItem('wf_hide')).suffix,true);assert.equal(a.w.localStorage.getItem('wf_mask'),'bar');
 // theme and language from the tray, the menu stays and follows the language
 const before=a.ev("document.documentElement.dataset.theme||''");a.click('#learn [data-tray="theme"]');assert.notEqual(a.ev("document.documentElement.dataset.theme||''"),before);
 a.click('#learn [data-tray="lang"]');assert.equal(a.ev('LANG'),'ru');assert(a.$('#learn .more-menu'));assert.match(a.$('#mmh-audio').textContent,/Озвучка/);assert.equal(a.$('#learn [data-tray="lang"]').textContent.trim().slice(-2),'EN');
 a.click('#learn [data-m="lang"][data-v="en"]');assert.equal(a.ev('LANG'),'en');
 // autoplay level and pause are stored
 a.click('#mmh-audio');a.$('[data-autoplay-select]').value='all';a.$('[data-autoplay-select]').dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(a.ev('WFSpeech.settings().autoplayLevel'),'all');assert.equal(a.ev('WFSpeech.settings().autoplay'),true);assert.equal(a.ev('WFSpeech.settings().learnDefinition'),true);
 assert.match(a.$('#mmh-audio .mm-t small').textContent,/Everything|Всё подряд/);
 a.click('[data-m="gap"][data-v="1000"]');assert.equal(JSON.parse(a.w.localStorage.getItem('wf_audio_settings')).playAllPauseMs,1000);
 a.$('[data-autoplay-select]').value='off';a.$('[data-autoplay-select]').dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(a.ev('WFSpeech.settings().autoplay'),false);
 // closing: second press, Escape, outside click, navigation, pencil
 a.click('#mmb-audio [data-collapse="audio"]');assert(a.$('#mmb-audio').hidden);a.click('#mmh-word');a.click('#mmb-word [data-collapse="word"]');assert(a.$('#mmb-word').hidden);
 a.click('#lmore');assert.equal(a.$('#learn .more-menu'),null);assert(!a.$('#lprev').hasAttribute('inert'));
 a.click('#lmore');a.key('Escape');assert.equal(a.$('#learn .more-menu'),null);
 a.click('#lmore');a.w.document.body.click();assert.equal(a.$('#learn .more-menu'),null);
 a.click('#lmore');a.click('[data-go="review"]');assert.equal(a.$('#learn .more-menu'),null);a.click('[data-go="learn"]');
 a.click('#lmore');a.click('#learn .card-edit');assert.equal(a.$('#learn .more-menu'),null);assert(a.$('#cardEditorForm'),'the pencil opens the editor directly');
 // old saved settings still map to a level
 a=app({wf_audio_settings:JSON.stringify({autoplay:true,learnDefinition:true})});assert.equal(a.ev('WFSpeech.settings().autoplayLevel'),'def');
 a=app({wf_audio_settings:JSON.stringify({autoplay:true})});assert.equal(a.ev('WFSpeech.settings().autoplayLevel'),'word');
 a=app({wf_audio_settings:JSON.stringify({autoplay:false})});assert.equal(a.ev('WFSpeech.settings().autoplayLevel'),'off');

 // 2. autoplay levels in Learn: word, then definition, then examples, separated by the pause (0.6 s by default)
 assert.equal(app().ev('WFSpeech.settings().playAllPauseMs'),600);
 const keysFor=async(level,gap)=>{
  const b=app({wf_audio_settings:JSON.stringify({autoplayLevel:level,pauseMs:0,playAllPauseMs:gap})});
  const seen=[];b.ev('WFSpeech.subscribe(c=>{})');b.ev('globalThis.__k=[];WFSpeech.subscribe(c=>{if(c)__k.push(c.key)})');
  b.click('[data-go="learn"]');await wait(10);
  for(let i=0;i<6&&b.players.length;i++){const p=b.players.at(-1);if(p.onended)p.onended();await wait(gap+25)}
  return Array.from(b.ev('__k'));
 };
 const w0=app().ev('W[0].id');
 assert.deepEqual(await keysFor('word',0),['w:'+w0]);
 assert.deepEqual((await keysFor('def',0)).slice(0,2),['w:'+w0,'d:'+w0]);
 assert.equal((await keysFor('ex1',0)).length,3);
 assert(((await keysFor('all',0)).length)>=4);
 assert.deepEqual(await keysFor('off',0),[]);
 const gapTest=app({wf_audio_settings:JSON.stringify({autoplayLevel:'def',pauseMs:0,playAllPauseMs:600})});gapTest.ev('globalThis.__k=[];WFSpeech.subscribe(c=>{if(c)__k.push(c.key)})');
 gapTest.click('[data-go="learn"]');await wait(10);gapTest.players.at(-1).onended();await wait(300);assert.equal(gapTest.ev('__k.length'),1,'nothing plays during the 0.6 s pause');await wait(400);assert.equal(gapTest.ev('__k.length'),2,'the definition follows after the pause');
 // Review before the answer reads only the definition; after the answer the chosen level starts with the word
 const rv=app({wf_progress:JSON.stringify({attempt:'learning'}),wf_audio_settings:JSON.stringify({autoplayLevel:'def',pauseMs:0,playAllPauseMs:0})});
 rv.ev('globalThis.__k=[];WFSpeech.subscribe(c=>{if(c)__k.push(c.key)})');rv.click('[data-go="review"]');await wait(10);
 assert.deepEqual(Array.from(rv.ev('__k')),['d:attempt'],'Review: only the definition before the answer');

 // 3. Enter while the word is already shown = Good
 const r=app({wf_progress:JSON.stringify({attempt:'learning'})});r.click('[data-go="review"]');
 r.click('#review .showbtn');await wait(5);
 assert(r.$('#review .wc').classList.contains('open'));
 const nx=r.$$('#review .nx');assert.equal(nx.length,4);let hits=[];nx.forEach((b,i)=>b.addEventListener('click',()=>hits.push(i)));
 r.key('Enter',{shiftKey:true});assert.deepEqual(hits,[],'Shift+Enter does nothing');
 r.key('Enter',{repeat:true});assert.deepEqual(hits,[],'a held key does not repeat');
 r.key('Enter');assert.deepEqual(hits,[1],'Enter rates Good (the second grade button)');
 // before the word is shown Enter still checks the typed answer
 const c=app({wf_progress:JSON.stringify({attempt:'learning'})});c.click('[data-go="review"]');
 const input=c.$('#review .kbinput');input.value='attempt';input.dispatchEvent(new c.w.Event('input',{bubbles:true}));
 input.dispatchEvent(new c.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await wait(900);
 assert(c.$('#review .wc').classList.contains('open'),'Enter in the answer field still checks the answer');
 // the shortcut is listed
 c.click('[data-go="learn"]');c.click('#lmore');c.click('#mmh-keys');
 assert(c.$$('#learn .shortcut-row').some(row=>/Good|Хорошо/.test(row.textContent)&&row.textContent.includes('Enter')),'shortcuts list Enter = Good');
 console.log('PASS: ⋮ menu (tray over the back arrow, four blocks, live mask/theme/language/audio changes, closing routes), pencil opens the editor, autoplay levels with the pause, Enter = Good');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const d of open)d.window.close()});
