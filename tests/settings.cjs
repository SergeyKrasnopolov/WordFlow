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
 assert.deepEqual(a.$$('#lmenu button').map(b=>b.id),['lmiEdit','lmiAdd','lmiMask','lmiSettings']);
 assert(a.$('#lchromeFold').hidden);a.click('#lmore');assert(!a.$('#lchromeFold').hidden);assert(a.$('#lchrome').classList.contains('is-editing'));
 a.click('#learn .definition-play');assert(a.$('#lchromeFold').hidden);
 a.click('#lmore');a.click('#lchromeFold');assert(a.$('#learn .langToggle').hidden);assert(a.$('#review .themeToggle').hidden);assert(!a.$('#home .langToggle').hidden);
 assert(!a.$('#lchromeFold').hidden);assert.equal(a.$('#lchromeFold').getAttribute('aria-expanded'),'false');assert.equal(a.w.localStorage.getItem('wf_hide_study_controls'),'true');assert(a.$('#lmenu').classList.contains('on'));
 a.click('#lchromeFold');assert(!a.$('#learn .langToggle').hidden);assert(!a.$('#lchromeFold').hidden);assert(a.$('#lmenu').classList.contains('on'));
 // The recall action follows the concealed word, including a hint with an empty input.
 const type=value=>{const input=a.$('#learn .learn-input');input.value=value;input.dispatchEvent(new a.w.Event('input'))};
 assert(a.$('#learn .learn-show').hidden);type('atte');assert(!a.$('#learn .learn-show').hidden);type('');assert(a.$('#learn .learn-show').hidden);
 a.click('#learn .learn-help');assert(!a.$('#learn .learn-show').hidden);
 a.click('#lmore');a.click('#learn .langToggle');assert(a.$('#lmenu').classList.contains('on'));assert(!a.$('#learn .learn-show').hidden);assert(a.$('#learn .wc').classList.contains('practicing'));
 a.click('#learn .langToggle');assert(a.$('#lmenu').classList.contains('on'));assert(!a.$('#learn .learn-show').hidden);
 a.click('#learn .themeToggle');assert(a.$('#lmenu').classList.contains('on'));a.click('#learn .themeToggle');assert(a.$('#lmenu').classList.contains('on'));
 a.click('#lmore');assert(!a.$('#lmenu').classList.contains('on'));assert(a.$('#lchromeFold').hidden);
 a.click('#learn .learn-show');assert(a.$('#learn .learn-show').hidden);assert(!a.$('#learn .wc').classList.contains('practicing'));
 type('atte');a.click('#learn .learn-show');a.ev('NAV.learn.redraw()');assert(a.$('#learn .learn-show').hidden);assert(!a.$('#learn .wc').classList.contains('practicing'));type('attempt');a.click('#learn .learn-check');assert(a.$('#learn .learn-show').hidden);
 // A collapsed group has no stray restore arrow outside an open menu.
 a.click('#lmore');a.click('#lchromeFold');a.click('#learn .art');assert(a.$('#lchromeFold').hidden);assert(a.$('#lchrome').hidden);a.click('#lmore');assert(!a.$('#lchromeFold').hidden);a.click('#lchromeFold');a.click('#lmore');
 const collapsed=app({wf_hide_study_controls:'true'});assert(collapsed.$('#rchromeFold').hidden);assert(collapsed.$('#rchrome').hidden);collapsed.click('[data-go="review"]');collapsed.click('#rmore');assert(!collapsed.$('#rchromeFold').hidden);collapsed.click('#rchromeFold');assert(!collapsed.$('#review .themeToggle').hidden);assert(collapsed.$('#rmenu').classList.contains('on'));collapsed.click('#rmore');assert(collapsed.$('#rchromeFold').hidden);collapsed.dom.window.close();

 a.$('#learn .learn-input').value='atte';a.$('#learn .learn-input').dispatchEvent(new a.w.Event('input'));
 a.click('#lmore');a.click('#lmiSettings');
 for(const id of ['settingsAudio','settingsMask','settingsKeys','resetBtn','settingsDone'])assert(a.$('#'+id));
 assert.equal(a.$('#settingsShowControls'),null);assert.equal(a.$('#sheet [data-hints]'),null);assert.equal(a.w.document.documentElement.dataset.hints,'all');
 a.click('#settingsAudio');assert(a.$('#settingsBack'));assert.equal(a.$$('#sheet [data-speed]').length,6);assert.equal(a.$$('#sheet [data-pause]').length,4);
 a.click('[data-speed="2"]');a.click('[data-pause="600"]');a.click('#audioMine');
 assert.equal(a.ev('WFSpeech.settings().speed'),2);assert.equal(a.ev('WFSpeech.settings().pauseMs'),600);assert.equal(a.ev('WFSpeech.settings().myVoice'),true);
 const saved=JSON.parse(a.w.localStorage.getItem('wf_audio_settings'));assert.equal(saved.speed,2);assert.equal(saved.pauseMs,600);
 a.click('#showRecordButtons');assert.equal(a.w.document.documentElement.dataset.recordButtons,'hide');
 a.click('[data-line="line"]');assert.equal(a.w.document.documentElement.dataset.line,'line');a.click('[data-line="off"]');assert.equal(a.w.document.documentElement.dataset.line,'off');a.click('[data-line="full"]');assert.equal(a.w.document.documentElement.dataset.line,'full');
 a.click('#settingsBack');assert(a.$('#settingsAudio'));a.click('#settingsDone');assert.equal(a.$('#learn .learn-input').value,'atte');assert(a.$('#learn .wc').classList.contains('practicing'));
 assert.equal(a.$$('#learn .aline').length,a.$$('#learn .example-play').length+1);assert.equal(a.$('#learn .word-play .aline'),null);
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
 console.log('PASS: persistent menu, menu-only collapse arrows, contextual recall action, settings return, audio presets, live mask preview, rating order and shortcuts');
})().catch(e=>{console.error(e);process.exitCode=1});
