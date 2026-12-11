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
 const a=app({wf_hints:'none'});a.click('[data-go="learn"]');
 assert(a.$('#lmore').hidden);assert(a.$('#rmore').hidden);assert.equal(a.$('#lmenu'),null);   // the ⋮ menu exists; the old folding chrome does not
 assert.equal(a.$('.chrome-fold'),null);
 // The recall action follows the concealed word, including a hint with an empty input.
 const type=value=>{const input=a.$('#learn .learn-input');input.value=value;input.dispatchEvent(new a.w.Event('input'))};
 assert(a.$('#learn .learn-show').hidden);type('atte');assert(!a.$('#learn .learn-show').hidden);type('');assert(a.$('#learn .learn-show').hidden);
 a.click('#learn .learn-help');assert(!a.$('#learn .learn-show').hidden);
 a.click('#home .langToggle');assert(!a.$('#learn .learn-show').hidden);assert(a.$('#learn .wc').classList.contains('practicing'));
 a.click('#home .langToggle');assert(!a.$('#learn .learn-show').hidden);
 a.click('#home .themeToggle');a.click('#home .themeToggle');
 a.click('#learn .learn-show');assert(a.$('#learn .learn-show').hidden);assert(!a.$('#learn .wc').classList.contains('practicing'));
 type('atte');a.click('#learn .learn-show');a.ev('NAV.learn.redraw()');assert(a.$('#learn .learn-show').hidden);assert(!a.$('#learn .wc').classList.contains('practicing'));type('attempt');a.click('#learn .learn-check');assert(a.$('#learn .learn-show').hidden);
 // The study header is absent, even with a legacy visibility setting.
 const collapsed=app({wf_hide_study_controls:'true'});collapsed.click('[data-go="learn"]');assert.equal(collapsed.$('#learn .top'),null);assert.equal(collapsed.$('#review .langToggle'),null);collapsed.dom.window.close();
 type('atte');a.click('#learn .card-edit');a.click('#menuSettings');
 for(const id of ['settingsKeys','settingsDone'])assert(a.$('#'+id));for(const id of ['settingsAudio','settingsMask','settingsMicrophone'])assert(!a.$('#'+id));assert(!a.$('#sheet #resetBtn'));
 assert.equal(a.$('#sheet [data-hints]'),null);assert.equal(a.w.document.documentElement.dataset.hints,'all');
 a.click('#settingsBack');a.click('#menuAudio');assert(a.$('#settingsBack'));assert.equal(a.$$('#sheet [data-speed]').length,6);assert.equal(a.$$('#sheet [data-pause]').length,4);
 assert.equal(a.$('[data-pause="600"]').textContent,'0.6');assert.equal(a.$('[data-gap="1500"]').textContent,'1.5');assert(a.$('#kokoroVoice option[value="alternate"]'));assert(!a.$('#audioVoice'));assert(a.$('[data-autoplay-select]'));a.$('[data-autoplay-select]').value='def';a.$('[data-autoplay-select]').dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(a.ev('WFSpeech.settings().autoplayLevel'),'def');a.$('[data-autoplay-select]').value='off';a.$('[data-autoplay-select]').dispatchEvent(new a.w.Event('change',{bubbles:true}));assert(a.$('#kokoroGenerateMissing'));assert(a.$('#kokoroExportPack'));assert(a.$('#kokoroImportPack'));a.click('[data-speed="2"]');a.click('[data-pause="600"]');a.click('#audioMine');
 assert.equal(a.ev('WFSpeech.settings().speed'),2);assert.equal(a.ev('WFSpeech.settings().pauseMs'),600);assert.equal(a.ev('WFSpeech.settings().myVoice'),true);
 const saved=JSON.parse(a.w.localStorage.getItem('wf_audio_settings'));assert.equal(saved.speed,2);assert.equal(saved.pauseMs,600);
 a.click('#showRecordButtons');assert.equal(a.w.document.documentElement.dataset.recordButtons,'hide');
 assert(!a.$('#sheet [data-line]'));a.click('#settingsBack');a.click('#menuSettings');
 const line=a.$('#sentenceLine');for(const mode of ['line','off','full']){line.value=mode;line.dispatchEvent(new a.w.Event('change',{bubbles:true}));assert.equal(a.w.document.documentElement.dataset.line,mode);assert.equal(a.w.localStorage.getItem('wf_line'),mode)}
 a.click('#settingsBack');assert(a.$('#menuAudio'));assert(a.$('#menuEditCard'));a.click('#menuEditCard');assert(a.$('#cardEditorForm'));a.click('#sCancel');assert.equal(a.$('#learn .learn-input').value,'atte');assert(a.$('#learn .wc').classList.contains('practicing'));
 assert.equal(a.w.document.querySelectorAll('#learn .aline').length,a.w.document.querySelectorAll('#learn .example-play').length+2);assert(a.$('#learn .word-play .aline'));
 const key=a.$('#learn .example-play').dataset.playbackKey;a.ev(`REC['${key}']='blob:mine';updateRecordingCount()`);assert.equal(a.$('#learn .example-play').dataset.mine,'1');assert.match(a.$('#learn .example-play .ahm').textContent,/My recording/);

 a.click('[data-go="home"]');a.click('#settingsBtn');a.click('#settingsKeys');assert.equal(a.$$('.shortcut-grades>div').length,4);assert(a.$('#settingsReturn'));a.click('#settingsReturn');assert(a.$('#settingsMask'));
 a.click('#settingsMask');assert.equal(a.$('.mask-definition').textContent,a.ev('W[0].def'));assert(a.$('.mask-example .blur'));a.click('[data-k="suffix"]');assert.equal(a.$('.mask-example .rt').textContent,'attempting');a.click('[data-m="blank"]');assert(a.$('.mask-example .m-blank'));a.click('#settingsReturn');assert(a.$('#settingsAudio'));
 a.click('[data-l="ru"]');assert.equal(a.w.document.documentElement.lang,'ru');a.click('[data-l="en"]');assert.equal(a.w.document.documentElement.lang,'en');a.click('[data-th="dark"]');assert.equal(a.w.document.documentElement.dataset.theme,'dark');a.click('[data-th="light"]');assert.equal(a.w.document.documentElement.dataset.theme,'light');a.click('#settingsDone');
 assert.equal(a.$('#home').lastElementChild.id,'continueBtn');a.dom.window.close();

 // Every visible position and matching shortcut must retain its actual FSRS rating.
 for(const [i,name,rating] of [[1,'easy',4],[2,'good',3],[3,'hard',2],[4,'forgot',1]]){
  const b=app({wf_progress:JSON.stringify({attempt:'learning'})});b.click('[data-go="review"]');b.click('#review .showbtn');assert.deepEqual(b.$$('#review .four .nx').map(el=>el.dataset.grade),['easy','good','hard','forgot']);
  b.w.document.dispatchEvent(new b.w.KeyboardEvent('keydown',{key:String(i),code:'Digit'+i,shiftKey:true,bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,420));assert.equal(b.ev('PROG.attempt.history.at(-1).rating'),rating,name);b.dom.window.close();
 }
 console.log('PASS: pencil settings, persisted control visibility, contextual recall action, settings return, audio presets, live mask preview, rating order and shortcuts');
})().catch(e=>{console.error(e);process.exitCode=1});
