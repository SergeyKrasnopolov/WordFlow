const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {JSDOM}=require('jsdom');const {IDBFactory}=require('fake-indexeddb');
const root=path.join(__dirname,'..');
function app(seed={}){
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{runScripts:'outside-only',url:'https://wordflow.test'}),w=dom.window;
 Object.entries({wf_audio_settings:JSON.stringify({autoplay:false,pauseMs:0}),...seed}).forEach(([k,v])=>w.localStorage.setItem(k,v));
 w.Audio=class{play(){return Promise.resolve()}pause(){}};w.matchMedia=()=>({matches:false});w.speechSynthesis={getVoices:()=>[],cancel(){},speak(){}};w.indexedDB=new IDBFactory();
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const file of ['data.js','vendor/ts-fsrs.js','study.js','storage.js','audio-clips.js','audio-male-clips.js','audio-player.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),dom.getInternalVMContext());
 const $=q=>w.document.querySelector(q),$$=q=>[...w.document.querySelectorAll(q)],ev=c=>vm.runInContext(c,dom.getInternalVMContext());
 return {w,$,$$,ev,click:q=>$(q).click(),dom};
}
(async()=>{
 const a=app();a.click('[data-go="learn"]');
 // The card menu is short: card actions, the hidden word, and one door to Settings.
 assert.deepEqual(a.$$('#lmenu button').map(b=>b.id),['lmiEdit','lmiAdd','lmiMask','lmiSettings']);
 assert.deepEqual(a.$$('#rmenu button').map(b=>b.id),['rmiEdit','rmiAdd','rmiMask','rmiSettings']);
 assert.match(a.$('#lmiSettings').textContent,/Settings/);
 // One Settings sheet holds every preference, in groups.
 a.click('#lmore');a.click('#lmiSettings');
 assert.deepEqual(a.$$('#sheet .sgroup').map(g=>g.textContent),['Audio','Study','Interface','Data']);
 for(const id of ['audioAutoplay','audioVoice','audioPause','learnDefinition','audioMine','showRecordButtons','settingsShowControls','settingsMask','settingsKeys','resetBtn','settingsDone'])assert(a.$('#'+id),id);
 assert.equal(a.$$('#sheet [data-speed]').length,6);assert.equal(a.$$('#sheet [data-hints]').length,3);assert.equal(a.$$('#sheet [data-line]').length,3);
 // The same sheet opens from the Home gear, and the old entry points still lead to it.
 a.click('#settingsDone');a.click('[data-go="home"]');a.click('#settingsBtn');assert(a.$('#audioMine'));a.click('#settingsDone');
 a.ev('openAudioSettings()');assert(a.$('#showRecordButtons'));a.ev('openHintSettings()');assert(a.$('#sheet [data-hints="all"]'));a.click('#settingsDone');

 // Underline: on sentences and the definition (split text), not on the word; three levels in the settings.
 a.click('[data-go="learn"]');
 const lines=()=>a.$$('#learn .aline').length;
 assert.equal(lines(),a.$$('#learn .example-play').length+1);          // every example + the definition
 assert.equal(a.$('#learn .word-play .aline'),null);
 assert.equal(a.w.document.documentElement.dataset.line,'full');
 assert.match(a.$('#learn .example-play .aho').textContent,/Original/);assert.match(a.$('#learn .example-play .ahm').textContent,/hold to record/);
 assert.equal(a.$('#learn .example-play').dataset.mine,'0');
 a.click('#lmore');a.click('#lmiSettings');
 a.click('#sheet [data-line="line"]');assert.equal(a.w.document.documentElement.dataset.line,'line');assert.equal(a.w.localStorage.getItem('wf_line'),'line');assert(a.$('#sheet [data-line="line"]').classList.contains('on'));
 a.click('#sheet [data-line="off"]');assert.equal(a.w.document.documentElement.dataset.line,'off');
 a.click('#sheet [data-line="full"]');assert.equal(a.w.document.documentElement.dataset.line,'full');
 // A saved recording turns the right half solid and renames its label.
 const key=a.$('#learn .example-play').dataset.playbackKey;
 a.ev(`REC['${key}']='blob:mine';updateRecordingCount()`);
 assert.equal(a.$('#learn .example-play').dataset.mine,'1');assert.match(a.$('#learn .example-play .ahm').textContent,/My recording/);
 assert.equal(a.ev('WFSpeech.progress()'),null);                          // nothing is playing

 // Interface rows: language, theme, language/theme buttons in the study screens, hints.
 a.click('#sheet [data-l="ru"]');assert.equal(a.w.document.documentElement.lang,'ru');assert.match(a.$('#sheet h2').textContent,/Настройки/);
 a.click('#sheet [data-l="en"]');assert.equal(a.w.document.documentElement.lang,'en');
 a.click('#sheet [data-th="dark"]');assert.equal(a.w.document.documentElement.dataset.theme,'dark');assert(a.$('#sheet [data-th="dark"]').classList.contains('on'));
 a.click('#sheet [data-th="light"]');assert.equal(a.w.document.documentElement.dataset.theme,'light');
 assert(a.$('#settingsShowControls').checked);a.click('#settingsShowControls');assert(a.$('#learn .langToggle').hidden);a.click('#settingsShowControls');assert(!a.$('#learn .langToggle').hidden);
 a.click('#sheet [data-hints="none"]');assert.equal(a.w.document.documentElement.dataset.hints,'none');
 // Hidden word opens from Settings too.
 a.click('#settingsMask');assert.equal(a.$$('#sheet .mopt').length,4);
 a.dom.window.close();
 console.log('PASS: four-item card menu, one Settings sheet, underline levels and states, interface rows');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
