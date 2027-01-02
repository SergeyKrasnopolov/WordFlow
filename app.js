const WORD_ART={"attempt": "images/attempt.svg", "maintain": "images/maintain.svg", "persuade": "images/persuade.svg", "reliable": "images/reliable.svg", "discover": "images/discover.svg", "improve": "images/improve.svg", "prepare": "images/prepare.svg", "notice": "images/notice.svg", "share": "images/share.svg", "curious": "images/curious.svg"};
const $=s=>document.querySelector(s);
function esc(s){return s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
function md(s){return s.replace(/\*(.+?)\*/g,'<b>$1</b>')}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');setTimeout(()=>e.classList.remove('on'),1800)}
const tx=(en,ru)=>LANG==='ru'?ru:en;
function devicePrefStorage(){return globalThis.WFDeviceSettings?.storage??globalThis.WFProfiles?.storage??localStorage}
const SILENT_KEY='wf_silent_mode';let SILENT_MODE=false;
try{SILENT_MODE=JSON.parse(devicePrefStorage().getItem(SILENT_KEY)||'false')===true}catch(_){}
function paintSilentMode(){
 const b=$('#silentModeToggle');if(!b)return;
 b.setAttribute('aria-pressed',String(SILENT_MODE));const label=SILENT_MODE?tx('Silent mode on · tap to enable autoplay','Без автоозвучки · нажмите для включения'):tx('Autoplay enabled · tap for silent mode','Автоозвучка включена · нажмите для отключения');
 b.title=label;b.setAttribute('aria-label',label);b.dataset.silent=String(SILENT_MODE);
 b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/>${SILENT_MODE?'<path d="m16 9 6 6m0-6-6 6"/>':'<path d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>'}</svg><span>${tx('Silent mode','Тихий режим')}</span>`;
}

function storeJSON(key,value){try{const storage=globalThis.WFDeviceSettings?.isPreference(key)?devicePrefStorage():(globalThis.WFProfiles?.storage ?? localStorage),next=JSON.stringify(value);if(storage.getItem(key)===next)return true;storage.setItem(key,next);window.WFCloud?.changed?.(key);return true}catch(e){toast(tx('Could not save on this device','Не удалось сохранить на устройстве'));return false}}
let saved=[];
/* Learn uses the same left and right actions for buttons and swipes. */
const PKEY='wf_progress';
let PROG={};try{PROG=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem(PKEY)||'{}')}catch(e){}
if(Object.values(PROG).some(v=>!v||v.version!==2)){
 try{if(!(globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_progress_before_fsrs'))(globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_progress_before_fsrs',JSON.stringify(PROG));
  const migrated=Object.fromEntries(Object.entries(PROG).map(([id,v])=>[id,WFStudy.read(v)]));
  if(storeJSON(PKEY,migrated))PROG=migrated;
 }catch(e){toast(tx('Progress migration could not be saved','Не удалось сохранить перенос прогресса'))}
}
/* Presentation preference only: never changes access, deck membership or study data. */
const INTERFACE_MODE_KEY='wf_interface_complexity',INTERFACE_MODES=['basic','standard','advanced'];
function initialInterfaceMode(){
 const profile=globalThis.WFProfiles?.storage??localStorage;
 try{
  const saved=JSON.parse(profile.getItem(INTERFACE_MODE_KEY)||'null');
  if(INTERFACE_MODES.includes(saved))return saved;
  const existing=Object.keys(PROG).length>0||['wf_intro_v1','wf_level_plan_v1','wf_user_words','wf_blocks','wf_own_examples'].some(k=>profile.getItem(k)!==null)||devicePrefStorage().getItem('wf_audio_settings')!==null;
  const mode=existing?'advanced':'basic';profile.setItem(INTERFACE_MODE_KEY,JSON.stringify(mode));return mode;
 }catch(_){return Object.keys(PROG).length?'advanced':'basic'}
}
let INTERFACE_MODE=initialInterfaceMode();
document.documentElement.dataset.interfaceMode=INTERFACE_MODE;
function basicInterface(){return INTERFACE_MODE==='basic'}
L.en.st_known='Learned';L.ru.st_known='Выучено';L.en.st_learning='Learn';L.ru.st_learning='Изучается';L.en.st_new='New';L.ru.st_new='Новое';L.en.st_next='Next';L.ru.st_next='Next';
L.en.wordsLearned='Words learned';L.ru.wordsLearned='Выучено слов';
L.en.progress='Learning progress';L.ru.progress='Прогресс обучения';
const state=w=>WFStudy.read(PROG[w.id]);
let NEXT=[];try{const a=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_next')||'[]');if(Array.isArray(a))NEXT=[...new Set(a)].filter(id=>typeof id==='string')}catch(e){}
const learned=w=>PROG[w.id]!=null&&(!!PROG[w.id].masteredAt||WFStudy.successCount(PROG[w.id])>=6);
const status=w=>learned(w)?'known':NEXT.includes(w.id)?'next':state(w).seen?'learning':'new';
function toggleNext(w,keepCurrent=false){const adding=!NEXT.includes(w.id),next=adding?[...NEXT,w.id]:NEXT.filter(id=>id!==w.id);if(!storeJSON('wf_next',next))return;NEXT=next;if(adding){if(![...SEL].some(i=>inBlock(w,i))){SEL.add(w.block);storeJSON('wf_blocks',[...SEL])}if(keepCurrent)NAV.learn.queueAfterCurrent(w);else NAV.learn.prioritize(w)}refreshProgressViews()}
function finishNext(w){if(!NEXT.includes(w.id))return;const next=NEXT.filter(id=>id!==w.id);if(storeJSON('wf_next',next)){NEXT=next;refreshProgressViews()}}
/* user changes (edited cards, added examples, added words) are kept in localStorage */
const UKEY='wf_user_words';
let CARD_EDITOR=null,CARD_MENU=null,CARD_SECTION_PARENT="settings",SETTINGS_PAGE="root",SETTINGS_PARENT="close";
const NAV_STYLE_KEY='wf_navigation_style';let NAV_STYLE='compact',NAV_EXPANDED=false;try{const v=JSON.parse(devicePrefStorage().getItem(NAV_STYLE_KEY)||'null');if(['normal','compact','collapsed'].includes(v))NAV_STYLE=v}catch(_){}
const builtinDefinitions=new Map(W.map(w=>[w.id,w.def]));
let USERW={};try{USERW=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem(UKEY)||'{}')}catch(e){}
const OWN_EX_KEY='wf_own_examples';let OWN_EX={};try{OWN_EX=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem(OWN_EX_KEY)||'{}')}catch(e){}
const CARD_HISTORY_KEY='wf_card_history',CARD_HISTORY_MAX=200,CARD_HISTORY_BYTES=500000;
function cardHistorySnapshot(w){
 if(!w)return null;
 return {en:w.en||'',tr:w.tr||'',ru:w.ru||'',def:w.def||'',defRu:w.defRu||'',definitionCredit:w.definitionCredit,definitionCredits:w.definitionCredits,syn:[...(w.syn||[])],ex:(w.ex||[]).map((x,i)=>[...x.slice(0,4),null,x[5]||w.id+':ex'+i])};
}
function cardHistoryRead(){try{const data=JSON.parse((globalThis.WFProfiles?.storage??localStorage).getItem(CARD_HISTORY_KEY)||'[]');return Array.isArray(data)?data.filter(x=>x&&typeof x.id==='string'&&x.text&&typeof x.text.en==='string'&&Array.isArray(x.text.ex)&&Array.isArray(x.text.syn)):[]}catch(_){return []}}
function rememberCardChanges(changes,source){
 let history=cardHistoryRead(),changed=false;const at=Date.now();
 for(const [old,next] of changes){if(!old)continue;const before=cardHistorySnapshot(old),after=cardHistorySnapshot(next);if(JSON.stringify(before)===JSON.stringify(after))continue;
  const last=history.find(x=>x.id===old.id);if(last&&JSON.stringify(last.text)===JSON.stringify(before))continue;
  history=[{id:old.id,at,source,text:before},...history];let count=0;history=history.filter(x=>x.id!==old.id||++count<=5);changed=true
 }
 if(!changed)return true;
 history=history.slice(0,CARD_HISTORY_MAX);let data=JSON.stringify(history);while(data.length>CARD_HISTORY_BYTES&&history.length){history.pop();data=JSON.stringify(history)}
 try{(globalThis.WFProfiles?.storage??localStorage).setItem(CARD_HISTORY_KEY,data);return true}catch(_){toast(tx('History could not be saved. Free storage and retry.','Не удалось сохранить историю. Освободите место и повторите.'));return false}
}
function saveUser(w){const old=W.find(x=>x.id===w.id);if(!rememberCardChanges([[old,w]],'edit'))return false;const copy=JSON.parse(JSON.stringify(w,(k,v)=>k!=='image'&&typeof v==='string'&&v.startsWith('data:')?undefined:v)),next={...USERW,[w.id]:copy};if(!storeJSON(UKEY,next))return false;USERW=next;return true}
Object.values(USERW).forEach(u=>{const i=W.findIndex(x=>x.id===u.id);
  if(i>=0){const o=W[i];if(!Object.hasOwn(u,'linkedBlocks')&&Array.isArray(o.linkedBlocks))u.linkedBlocks=[...o.linkedBlocks];u.ex=u.ex.map(x=>{const orig=o.ex.find(y=>y[0]+y[1]+y[2]===x[0]+x[1]+x[2]);const r=x.slice();if(orig&&orig[4])r[4]=orig[4];return r});W[i]=u}
  else W.push(u)});
if(typeof WFImports!=='undefined')WFImports.register?.(Object.values(USERW).filter(w=>Array.isArray(w.ex)));
let DELETED_WORDS=new Set();try{const d=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_deleted_words')||'[]');if(Array.isArray(d))DELETED_WORDS=new Set(d.filter(x=>typeof x==='string'))}catch(e){}
for(let i=W.length-1;i>=0;i--)if(DELETED_WORDS.has(W[i].id))W.splice(i,1);
let FAV=new Set();try{const f=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_favorites'));FAV=new Set(Array.isArray(f)?f:W.filter(w=>w.block===2).map(w=>w.id))}catch(e){}
const cardBlocks=w=>[...new Set([w.block,...(w.linkedBlocks||[])])];
const inBlock=(w,i)=>i===2?FAV.has(w.id):w.block===i||!!w.linkedBlocks?.includes(i);
let PTAB=null;
let VOCAB_BLOCK=null,VOCAB_ARCHIVE=false,VOCAB_SORT='default',VOCAB_SCROLL=0;
let VOCAB_BULK=null,VOCAB_SELECTED=new Set(),VOCAB_DELETING=false;
const VOCAB_DECK_OPEN=new Set(); // category navigation
let SEL=new Set(t('blockNames').flatMap((name,i)=>name?[i]:[]));
try{
 const storage=globalThis.WFProfiles?.storage??localStorage;
 const a=JSON.parse(storage.getItem('wf_blocks')||'null');
 if(Array.isArray(a))SEL=new Set(a.filter(i=>Number.isInteger(i)&&i>=0&&!!t('blockNames')[i]));
 // Library sync can deliver the actual decks after progress has already arrived.
 const waiting=new Set(JSON.parse(storage.getItem('wf_pending_block_ids')||'[]'));
 if(waiting.size&&typeof WFImports!=='undefined'){
  const count=waiting.size;
  for(const [index,id] of WFImports.blockIds||[])if(waiting.delete(id))SEL.add(index);
  if(count!==waiting.size){
   storage.setItem('wf_blocks',JSON.stringify([...SEL]));
   storage.setItem('wf_pending_block_ids',JSON.stringify([...waiting]));
  }
 }
}catch(e){}
const MASKS=['blur','bar','blank','dots'];
let MORE=null,MORE_OPEN='audio',KEEP_MORE=false;   // the ⋮ menu of the study screens (declared early: cards are drawn before the menu code is reached)
let MASK='blur',HIDE={suffix:false,first:true};   // HIDE.suffix: also hide the ending (-ed, -ing); HIDE.first: hide the first letter too
try{let m=devicePrefStorage().getItem('wf_mask');if(m==='first'){m='blank';HIDE.first=false}   // the old "first letter + blanks" style = blanks with the first letter shown
  if(MASKS.includes(m))MASK=m;const h=JSON.parse(devicePrefStorage().getItem('wf_hide')||'null');if(h&&typeof h==='object')HIDE={suffix:!!h.suffix,first:h.first!==false}}catch(e){}
const pool=()=>{const blocks=[...SEL];return W.filter(w=>blocks.some(i=>inBlock(w,i)))};          // words of the selected blocks
let HIDE_LEARNED=false;try{HIDE_LEARNED=(globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_hide_learned')==='1'}catch(e){}
function showTranscription(){try{return (globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_show_transcription')!=='0'}catch(e){return true}}
function transcriptionInTranslation(){try{return (globalThis.WFProfiles?.storage??localStorage).getItem('wf_transcription_in_translation')==='1'}catch(_){return false}}
function applyTranscriptionLayout(){document.documentElement.dataset.transcription=!showTranscription()?'hidden':transcriptionInTranslation()?'translation':'compact'}
applyTranscriptionLayout();

const DAILY_GOAL_KEY='wf_daily_goal';let DAILY_GOAL=10;try{const n=Number((globalThis.WFProfiles?.storage ?? localStorage).getItem(DAILY_GOAL_KEY));if(Number.isInteger(n)&&n>=1&&n<=100)DAILY_GOAL=n}catch(e){}
const dailyDate=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
function dailyState(){let s;try{s=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_daily_learn')||'null')}catch(e){}if(!s||s.date!==dailyDate()||!Array.isArray(s.ids)||!Number.isInteger(s.extra))s={date:dailyDate(),ids:[],extra:0};return s}
let DAILY=dailyState();
const dailyCount=()=>{DAILY=dailyState();return DAILY.ids.length}, dailyLimit=()=>{DAILY=dailyState();return DAILY_GOAL+DAILY.extra};
function reviewLearnLabel(){const left=Math.max(0,dailyLimit()-dailyCount());return left?tx('Learn · '+left+' '+(left===1?'word':'words')+' to daily goal','Learn · До дневной цели: '+left):tx('Learn · Daily goal reached (0)','Learn · Дневная цель достигнута (0)')}
function markDailyLearn(w){if(DAILY.date!==dailyDate())DAILY={date:dailyDate(),ids:[],extra:0};if(!DAILY.ids.includes(w.id)){DAILY.ids.push(w.id);storeJSON('wf_daily_learn',DAILY)}}
function addDailyWords(amount=5){const n=Number(amount);if(!Number.isInteger(n)||n<1||n>100)return false;DAILY=dailyState();const next={...DAILY,extra:DAILY.extra+n};if(!storeJSON('wf_daily_learn',next))return false;DAILY=next;NAV.learn.redraw();return true}
const REVIEW_SELECTED_KEY='wf_review_selected_only';
let reviewSelectedOnly=false;
try{reviewSelectedOnly=(globalThis.WFProfiles?.storage??localStorage).getItem(REVIEW_SELECTED_KEY)==='true'}catch{}
const LEVEL_PLAN_KEY='wf_level_plan_v1';
const LEVELS=['A1','A2','B1','B2','C1','C2'];
let levelPlan={mode:'blocks',level:0,lower:10,assessment:null};
try{const p=JSON.parse((globalThis.WFProfiles?.storage??localStorage).getItem(LEVEL_PLAN_KEY)||'null');if(p&&['blocks','level'].includes(p.mode)&&Number.isInteger(p.level)&&p.level>=0&&p.level<6)levelPlan={...levelPlan,...p,lower:Math.max(0,Math.min(30,Number.isInteger(p.lower)?p.lower:10))}}catch{}
const levelPath=()=>levelPlan.mode==='level'&&!!globalThis.WFPlacement;
function setLevelPlan(p,refresh=true){
 const next={...levelPlan,...p};
 if(!storeJSON(LEVEL_PLAN_KEY,next))return false;
 levelPlan=next;
 if(refresh){NAV.learn?.restart();renderHome();renderBlocks()}
 return true;
}
function levelRecommendation(){
 if(!levelPath())return null;
 const target=levelPlan.level,cutoff=Date.now()-30*86400000;
 const cards=W.filter(w=>WFPlacement.levelOf(w)===target);
 const rated=cards.filter(w=>PROG[w.id]!=null).map(w=>state(w).history?.filter(h=>['review','recall','manual'].includes(h.source)&&Date.parse(h.review)>=cutoff).at(-1)).filter(Boolean);
 if(rated.length<20)return null;
 const success=rated.filter(h=>h.rating>=3).length/rated.length;
 if(success>=.85&&target<5&&!cards.some(w=>PROG[w.id]?.learnPending)&&cards.filter(w=>!state(w).seen).length<10)return target+1;
 if(success<=.45&&target>0)return target-1;
 return null;
}
const studyPool=mode=>mode==='review'&&!reviewSelectedOnly||mode==='learn'&&levelPath()?W:pool();
const reviewEligible=(w,p)=>p.seen&&!p.learnPending&&!p.masteredAt&&(!HIDE_LEARNED||!learned(w));
function queueFor(mode){
 const selected=studyPool(mode);
 if(mode==='review'){
  const now=Date.now(),due=[];
  for(const w of selected){
   if(PROG[w.id]==null)continue;
   const p=state(w);
   if(p.due<=now&&reviewEligible(w,p))due.push({w,due:p.due});
  }
  return due.sort((a,b)=>a.due-b.due).map(entry=>entry.w);
 }
 const priority=[];
 if(NEXT.length){
  const available=new Map(selected.map(w=>[w.id,w]));
  for(const id of NEXT){const w=available.get(id);if(w&&!learned(w))priority.push(w)}
 }
 const first=new Set(priority);
 const waiting=selected.filter(w=>!first.has(w)&&PROG[w.id]?.learnPending);
 const waitingSet=new Set(waiting),fresh=selected.filter(w=>!first.has(w)&&!waitingSet.has(w)&&(PROG[w.id]==null||!state(w).seen));
 return priority.concat(waiting,levelPath()?WFPlacement.order(fresh,levelPlan.level,levelPlan.lower).words:fresh);
}
// Study changes are synchronous. Rebuild hidden vocabulary only on return.
let vocabularyDirty=false;
function refreshProgressViews(){
 if($('#blocks.on'))renderBlocks();else vocabularyDirty=true;
 if($('#home.on'))renderHome();
}
function setStatus(w,rating,source){const next={...PROG,[w.id]:WFStudy.rate(PROG[w.id],rating,Date.now(),{source})};if(!storeJSON(PKEY,next))return false;PROG=next;refreshProgressViews();return true}
function deferWord(w){const now=Date.now(),next={...PROG,[w.id]:WFStudy.deferKnown(PROG[w.id],now)};if(!storeJSON(PKEY,next))return false;PROG=next;refreshProgressViews();return true}
function go(id){if(!document.getElementById(id)?.classList.contains('scr'))return;if(id!=='home'&&$('#wfCloud')?.open)$('#wfCloud').open=false;const from=document.querySelector('.scr.on')?.id;if(VOCAB_DELETING&&from==='blocks'&&id!==from)return;if(from!==id){clearExampleUndo();clearVoiceUndo()}if(from==='blocks'&&id!==from&&VOCAB_BULK){clearVocabBulk();renderBlocks()}if(from!==id&&NAV_STYLE==='collapsed'){NAV_EXPANDED=false;applyNavStyle()}closeMore();if(document.querySelector('#sheet.card-popover'))closeSheet();applyStudyControls();const current=document.querySelector('.scr.on')?.id;if(current!==id){document.querySelector('.scr.on .own-example')?.resetOwnDraft?.();NAV[current]?.leaveRecall?.()}NAV[current]?.save?.();stopCardRecording();WFSpeech.stop();if(id!=='free'&&typeof driveStop==='function'){stopSentenceDrive();driveStop();if(typeof stopStoryAudio==='function'){cancelStoryRecord();stopStoryAudio()}}document.querySelectorAll('.scr').forEach(s=>s.classList.toggle('on',s.id===id));document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===id));if(id==='learn'||id==='review'){NAV[id].returnRecall?.();NAV[id].resume();storeJSON('wf_last_study',id);}$('main').scrollTop=0;scheduleAhead();if(id==='blocks'&&vocabularyDirty)renderBlocks();if(id==='home'){renderHome();window.dispatchEvent(new Event('wf:home'))}if(id==='free'){showTab(null);renderStory();document.dispatchEvent(new Event('wf:practice'))}}
// A tap that began on a card cannot turn into a navigation tap when the
// layout changes under the finger (e.g. hiding a translation or keyboard).
let navigationPress=null,cardActionAt=-Infinity,keyboardNav=null;
const navTarget=e=>e.target.closest?.('[data-go]')||null;
const cardTouchControl=e=>e.target.closest?.('.wc .arrow,.wc [data-playback-key],.wc .playall,.wc [data-def-prev],.wc [data-def-next],.wc .vrec,.wc [data-card-translation]');
const eventPoint=e=>e.changedTouches?.[0]||e.touches?.[0]||e;
function rememberNavPress(e){
 const point=eventPoint(e),touch=e.pointerType==='touch'||e.type==='touchstart',button=navTarget(e);
 keyboardNav=null;
 if(cardTouchControl(e))cardActionAt=Date.now();
 navigationPress={button,cancelled:false,released:false,touch,x:point.clientX,y:point.clientY,at:Date.now(),screen:document.querySelector('.scr.on')?.id};
 if(touch&&button?.closest('#nav')&&Date.now()-cardActionAt<400)navigationPress.cancelled=true;
}
function releaseNavPress(e){
 const p=navigationPress;if(!p)return;const point=eventPoint(e);
 const hit=Number.isFinite(point.clientX)&&Number.isFinite(point.clientY)?document.elementFromPoint?.(point.clientX,point.clientY):null;
 if(p.button!==navTarget(e)||hit&&hit.closest?.('[data-go]')!==p.button||Math.hypot((point.clientX||0)-(p.x||0),(point.clientY||0)-(p.y||0))>18)p.cancelled=true;
 p.released=true;
}
document.addEventListener('pointerdown',e=>{if(e.isPrimary!==false&&e.button===0&&!(e.pointerType==='mouse'&&e.sourceCapabilities?.firesTouchEvents))rememberNavPress(e)},true);
document.addEventListener('touchstart',e=>{if(e.touches.length===1)rememberNavPress(e);else navigationPress=null},{capture:true,passive:true});
document.addEventListener('pointerup',releaseNavPress,true);
document.addEventListener('touchend',releaseNavPress,{capture:true,passive:true});
for(const event of ['pointercancel','touchcancel'])document.addEventListener(event,()=>{if(navigationPress)navigationPress.cancelled=true},true);
document.addEventListener('pointermove',e=>{const p=navigationPress;if(p?.touch&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>18)p.cancelled=true},true);
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&navTarget(e)){keyboardNav=navTarget(e);navigationPress=null}},true);
document.addEventListener('click',e=>{
 const button=navTarget(e);if(!button){if(cardTouchControl(e)){cardActionAt=Date.now();navigationPress=null;keyboardNav=null}return}
 const p=navigationPress,touch=e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||!!p?.touch;
 const onStudy=/^(learn|review)$/.test(document.querySelector('.scr.on')?.id||''),bottom=!!button.closest('#nav');
 const keyboard=keyboardNav===button&&e.detail===0;
 const mobile=globalThis.WFDeviceSettings?.mode==='phone'||/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent||'');
 const pointer=e.detail>0||!!e.pointerType||e.sourceCapabilities?.firesTouchEvents||e.isTrusted&&touch;
 // Android may emit a compatibility click without pointerType or detail.
 // A card interaction cannot authorize a click on a hidden Home tile or the bar.
 const recentCard=Date.now()-cardActionAt<400;
 const hiddenSource=button.closest('.scr:not(.on)');
 if(onStudy&&button.dataset.go==='free'&&hiddenSource&&(e.isTrusted||pointer||recentCard)){e.preventDefault();e.stopImmediatePropagation();return}
 const guarded=bottom&&onStudy&&(touch||recentCard||e.isTrusted&&mobile)&&!keyboard;
 const badPress=!p||p.cancelled||p.button!==button||p.screen!==document.querySelector('.scr.on')?.id;
 if(!keyboard&&(pointer&&badPress||guarded&&(badPress||!p.released||Date.now()-p.at>1800||Date.now()-cardActionAt<400))){e.preventDefault();e.stopImmediatePropagation();return}
 if(bottom){navigationPress=null;keyboardNav=null}
},true);
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)go(g.dataset.go)});

function darkTheme(){return (document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark'}
function paintThemeControls(){
 const dark=darkTheme();
 document.querySelectorAll('.themeToggle').forEach(b=>{
  if(!b.classList.contains('home-theme')){b.textContent=t('theme');return}
  const label=dark?tx('Switch to light theme','Включить светлую тему'):tx('Switch to dark theme','Включить тёмную тему');
  b.title=label;b.setAttribute('aria-label',label);
  b.textContent=t('theme');
 });
}
document.querySelectorAll('.themeToggle').forEach(b=>b.onclick=()=>{const r=document.documentElement;r.dataset.theme=darkTheme()?'light':'dark';storeJSON('wf_theme',r.dataset.theme);paintThemeControls()});
matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change',paintThemeControls);

function speechError(e){const msg=String(e?.message||'');toast(msg.startsWith('Kokoro')?tx('Kokoro: check the model in Audio settings. ','Kokoro: проверьте модель в настройках Audio. ')+msg.replace(/^Kokoro:\s*/,''):t('toastNoTTS'))}
function speak(text){WFSpeech.play(text,{onerror:speechError})}
const PLAY='<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
const DICTATION_WAVE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 10v4M6 7v10M10 3v18M14 6v12M18 9v6M22 11v2"/></svg>';
const RECORD_DOT='<i aria-hidden="true"></i>';
const MIC='<svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 003-3V6a3 3 0 00-6 0v5a3 3 0 003 3z"/><path d="M6 11a6 6 0 0012 0M12 19v3" stroke="currentColor" stroke-width="2" fill="none"/></svg>';
const CHECK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';

// Bound the lifetime of recognizers even when Android/Web Speech never emits onend.
const DICTATION_LIMITS={start:15000,listen:65000,browserStop:5000,localStop:45000};
function dictate(btn,onText){
 if(btn.recognizer){btn.stopDictation?.();return}
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!R){toast(t('toastNoSpeech'));return}
 stopCardRecording();Microphone.reset();WFSpeech.stop();let r;try{r=new R()}catch(_){toast(t('toastNoSpeech'));return}
 r.lang='en-US';r.interimResults=false;r.maxAlternatives=5;
 let timer=null,stopping=false;
 const valid=()=>btn.recognizer===r&&btn.isConnected;
 const end=()=>{clearTimeout(timer);cardRecorders.delete(cancel);if(btn.recognizer===r){btn.recognizer=null;btn.stopDictation=null;btn.classList.remove('on');btn.removeAttribute('aria-busy')}};
 const cancel=()=>{end();try{r.abort()}catch(_){}};
 const fail=()=>{if(valid())toast(t('toastNoRecognize'));cancel()};
 const arm=(ms,fn)=>{clearTimeout(timer);timer=setTimeout(fn,ms)};
 const processing=()=>{if(!valid()||stopping)return;stopping=true;btn.setAttribute('aria-busy','true');arm(r.isLocal?DICTATION_LIMITS.localStop:DICTATION_LIMITS.browserStop,fail)};
 const stop=()=>{if(!valid()){cancel();return}if(stopping){cancel();return}processing();try{r.stop()}catch(_){fail()}};
 r.onstart=()=>{if(valid()&&!stopping)arm(DICTATION_LIMITS.listen,stop)};
 r.onprocessing=processing;
 r.onresult=e=>{if(!valid())return;const result=e.results?.[0];if(!result?.[0]||result.isFinal===false)return;const tr=result[0].transcript,alts=Array.from(result).map(a=>a.transcript);cancel();if(tr.trim())onText(tr,alts);else toast(t('toastNoRecognize'))};
 r.onerror=()=>{if(valid())fail()};
 r.onend=()=>{if(valid())fail();else end()};
 btn.recognizer=r;btn.stopDictation=stop;btn.classList.add('on');cardRecorders.add(cancel);
 arm(DICTATION_LIMITS.start,fail);
 try{r.start()}catch(e){fail()}
}

function recorder(box,label,onSave){
  box.innerHTML=`<div class="voice"><h3>${label}</h3><div class="vrow"><button class="rec" aria-label="record"><i></i></button><span class="mu st">${t('recPressSpeak')}</span></div><div class="mine" style="display:none"><button class="round o pl" aria-label="listen">${PLAY}</button><span class="mu" style="flex:1">${t('recSavedMsg')}</span><button class="pill sv">${t('saveExample')}</button><button class="pill dl">✕</button></div></div>`;
  const rec=box.querySelector('.rec'),st=box.querySelector('.st'),mine=box.querySelector('.mine');let url=null;
  const recording=recordingController({valid:()=>box.isConnected,
    onstart:()=>{rec.classList.add('on');rec.setAttribute('aria-pressed','true');st.textContent=t('recRecording');mine.style.display='none'},
    onidle:()=>{rec.classList.remove('on');rec.setAttribute('aria-pressed','false')},
    onstop:blob=>{if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob);st.textContent=t('recDoneListen');mine.style.display='flex'},
    onerror:()=>{st.textContent=t('recNoMic')}
  });
  rec.onclick=()=>recording.toggle();
  box.querySelector('.pl').onclick=()=>url&&new Audio(url).play();
  box.querySelector('.dl').onclick=()=>{if(url)URL.revokeObjectURL(url);url=null;mine.style.display='none';st.textContent=t('recDeleted')};
  box.querySelector('.sv').onclick=()=>{onSave&&onSave(url);mine.style.display='none';st.textContent=t('recSavedMsg');toast(t('toastRecSaved'))};
}

const REC=Object.create(null);
// Keep the synchronous player contract without allocating a browser URL for every clip.
function registerRecording(key,blob){
 if(Object.hasOwn(REC,key))return;
 const set=value=>Object.defineProperty(REC,key,{value,writable:true,configurable:true,enumerable:true});
 Object.defineProperty(REC,key,{configurable:true,enumerable:true,set,get(){
  const url=URL.createObjectURL(blob);
  set(url);
  return url;
 }});
}
// Feed the existing Kokoro worker one clip at a time. Never start a model download here.
let aheadTimer=null,aheadGeneration=0,aheadLoaded=false;
function aheadEnabled(){
 try{return devicePrefStorage().getItem('wf_audio_ahead')!=='false'}catch(_){return false}
}
function aheadCards(screen,preview){
 if(preview){
  const words=W.filter(w=>VOCAB_BLOCK===null||inBlock(w,VOCAB_BLOCK));
  const at=words.indexOf(preview);
  return at<0?[preview]:words.slice(at,at+11);
 }
 if(screen==='home')return audioPriorityWords().words.slice(0,10);
 if(screen==='learn'||screen==='review')return NAV[screen]?.remaining?.().slice(0,11)||[];
 return [];
}
function scheduleAhead(preview=null){
 clearTimeout(aheadTimer);
 const run=++aheadGeneration,api=globalThis.WFKokoro;
 if(!aheadLoaded||!api?.get||!aheadEnabled()||WFSpeech.settings().engine!=='kokoro')return;
 const screen=document.querySelector('.scr.on')?.id;
 if(!preview&&!['home','learn','review'].includes(screen))return;
 const voice=WFSpeech.settings().kokoroVoice;
 const valid=()=>run===aheadGeneration&&!document.hidden&&!restoringBackup&&!VOCAB_DELETING&&
   document.querySelector('.scr.on')?.id===screen&&(!preview||!!document.querySelector('#sheet .vocab-word-detail'))&&
   WFSpeech.settings().engine==='kokoro'&&WFSpeech.settings().kokoroVoice===voice;
 let texts,retries=0;
 const later=delay=>{if(valid())aheadTimer=setTimeout(()=>step().catch(()=>{}),delay)};
 async function step(){
  if(!valid())return;
  if(!api.ready?.()||!api.cacheKnown?.()){
   if(++retries<5)later(1000);
   return;
  }
  if(cardRecorders.size||api.isBusy()||WFSpeech.current()||document.querySelector('dialog[open],#wfCloud[open],#sheet.card-popover')||
      (!preview&&document.querySelector('#ovl.on'))){later(800);return}
  if(!texts)texts=missingKokoroTexts(aheadCards(screen,preview));
  while(texts.length){
   const text=texts.shift();
   if(api.hasCached(text,voice))continue;
   await api.get(text,voice,()=>true,true);
   if(texts.length)later(250);
   return;
  }
 }
 later(650);
}
document.addEventListener('visibilitychange',()=>scheduleAhead());
window.addEventListener('pagehide',()=>{clearTimeout(aheadTimer);aheadGeneration++});
window.addEventListener('pageshow',()=>scheduleAhead());

// Generated original audio and the learner's own recordings have independent durable keys.
const generatedKey=key=>'kokoro:'+key;
const exampleKey=(w,i)=>w.ex[i][5]||w.id+':ex'+i;
/* Favorites refer to the same stable example keys used for audio and edits. */
const SENTENCE_FAV_KEY='wf_sentence_favorites';
let sentenceFavorites=new Set();
try{
 const saved=JSON.parse((globalThis.WFProfiles?.storage??localStorage).getItem(SENTENCE_FAV_KEY));
 if(Array.isArray(saved))sentenceFavorites=new Set(saved.filter(k=>typeof k==='string'));
}catch{}
function paintSentenceStar(b){
 const on=sentenceFavorites.has(b.dataset.sentenceStar);
 b.setAttribute('aria-pressed',String(on));
 b.title=on?tx('Remove sentence from favorites','Убрать предложение из избранного'):tx('Save sentence to favorites','Добавить предложение в избранное');
 b.setAttribute('aria-label',b.title);
}
const favoriteIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1Z"/></svg>';
function sentenceStar(w,i){
 const b=document.createElement('button'),key=exampleKey(w,i);
 b.type='button';b.className='sentence-star';b.dataset.sentenceStar=key;
 b.innerHTML=favoriteIcon;
 paintSentenceStar(b);
 b.onclick=e=>{
  e.stopPropagation();
  const next=new Set(sentenceFavorites);
  if(next.has(key))next.delete(key);else next.add(key);
  if(!storeJSON(SENTENCE_FAV_KEY,[...next]))return;
  sentenceFavorites=next;
  document.querySelectorAll('[data-sentence-star]').forEach(paintSentenceStar);
  document.getElementById('sentenceFavorites')?.refresh?.();
 };
 return b;
}
// Definition favorites use the word ID and meaning text, not the audio key
// or page number (both can change when meanings are added/reordered).
const DEFINITION_FAV_KEY='wf_definition_favorites';
let definitionFavorites=new Set();
try{const saved=JSON.parse((globalThis.WFProfiles?.storage??localStorage).getItem(DEFINITION_FAV_KEY));if(Array.isArray(saved))definitionFavorites=new Set(saved.filter(k=>typeof k==='string'))}catch{}
const definitionFavoriteKey=(w,text)=>JSON.stringify([w.id,String(text).trim()]);
function paintDefinitionStar(b){
 const on=definitionFavorites.has(b.dataset.definitionStar);
 b.setAttribute('aria-pressed',String(on));
 b.title=on?tx('Remove definition from favorites','Убрать определение из избранного'):tx('Save definition to favorites','Добавить определение в избранное');
 b.setAttribute('aria-label',b.title);
}
function saveDefinitionFavorites(next){
 if(!storeJSON(DEFINITION_FAV_KEY,[...next]))return false;
 definitionFavorites=next;document.querySelectorAll('[data-definition-star]').forEach(paintDefinitionStar);
 $('#definitionFavorites')?.refresh?.();return true;
}
function definitionStar(w,text){
 const b=document.createElement('button');b.type='button';b.className='definition-star';
 b.innerHTML=favoriteIcon;b.dataset.definitionStar=definitionFavoriteKey(w,text);b.hidden=!String(text).trim();paintDefinitionStar(b);
 b.onclick=e=>{e.stopPropagation();if(b.hidden)return;const next=new Set(definitionFavorites),key=b.dataset.definitionStar;next.has(key)?next.delete(key):next.add(key);saveDefinitionFavorites(next)};
 return b;
}
function migrateDefinitionFavorites(w,rows){
 const next=new Set(definitionFavorites);let changed=false;
 for(const text of definitionPages(w)){
  const old=definitionFavoriteKey(w,text);if(!next.has(old))continue;
  const row=rows.find(r=>r.originalText===text);
  const updated=row?.text?.trim();if(updated===text)continue;
  next.delete(old);changed=true;if(updated)next.add(definitionFavoriteKey(w,updated));
 }
 if(changed)saveDefinitionFavorites(next);
}
function mountDefinitionFavorites(anchor,onCount=()=>{}){
 const section=document.createElement('details');section.id='definitionFavorites';
 const summary=document.createElement('summary'),title=document.createElement('strong'),count=document.createElement('span'),body=document.createElement('div');
 title.textContent=tx('Favorite definitions','Избранные определения');count.className='mu';summary.append(title,count);section.append(summary,body);anchor.after(section);
 section.refresh=()=>{
  const hits=[];if(definitionFavorites.size)for(const w of W)for(const [i,p] of definitionParts(w).entries())if(p.text&&definitionFavorites.has(definitionFavoriteKey(w,p.text)))hits.push({w,i,p});
  count.textContent=String(hits.length);onCount(hits.length);if(!section.open)return;body.replaceChildren();
  if(!hits.length){const p=document.createElement('p');p.className='mu';p.textContent=tx('Tap the star next to a definition.','Нажмите звёздочку рядом с определением.');body.append(p);return}
  for(const {w,i,p} of hits){
   const row=document.createElement('div');row.className='vocab-example saved-sentence';
   const details=document.createElement('div'),word=document.createElement('button'),def=document.createElement('p'),ru=document.createElement('p'),audio=document.createElement('button');
   word.type='button';word.className='pill';word.textContent=w.en;word.onclick=()=>openWordInfo(w);
   def.textContent=p.text;ru.className='mu';ru.textContent=definitionTranslation(w,i);
   details.append(word,def);if(ru.textContent)details.append(ru);
   audio.type='button';audio.className='round o';audio.innerHTML=PLAY;audio.setAttribute('aria-label',tx('Play definition','Озвучить определение'));audio.onclick=()=>playFor(p.key,p.text);
   row.append(details,audio,definitionStar(w,p.text));body.append(row);
  }
 };
 section.addEventListener('toggle',()=>section.refresh());section.refresh();return section;
}
const PERSONAL_LINES='wf_personal_sentences_v1';
function personalLines(){
 try{
  const lines=JSON.parse((globalThis.WFProfiles?.storage??localStorage).getItem(PERSONAL_LINES));
  if(Array.isArray(lines))return lines.filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x[0].trim()&&typeof x[1]==='string');
 }catch{}
 return [];
}
function draftTranslator(button,en,ru,status,active,signal){
 button.textContent=tx('Translate','Перевести');
 button.onclick=async()=>{
  if(button.disabled||!active())return;
  const source=en.value.trim(),before=ru.value;
  if(!source){status.textContent=tx('Enter English text first.','Сначала введите английский текст.');en.focus();return}
  if(before.trim()&&!confirm(tx('Replace the existing translation?','Заменить существующий перевод?')))return;
  if(!translationConsentOK())return;
  const current=()=>button.isConnected&&active()&&en.value.trim()===source&&ru.value===before;
  translationBusy(button,true);status.textContent='';
  try{
   const value=await requestTranslation(source,signal);
   if(current()){ru.value=value;ru.dispatchEvent(new Event('input',{bubbles:true}))}
  }catch(e){if(current())status.textContent=e.message}
  finally{if(button.isConnected)translationBusy(button,false)}
 };
}
function addPersonalLine(section){
 const sh=$('#sheet');
 sh.innerHTML=`<h2>${tx('Save a sentence','Сохранить предложение')}</h2>
 <form style="display:grid;gap:12px">
 <label>${tx('English sentence','Предложение на английском')}<textarea id="lineEN" lang="en" rows="3" required maxlength="1000"></textarea></label>
 <button type="button" class="pill" id="lineTranslate"></button>
 <label>${tx('Translation (optional)','Перевод (необязательно)')}<textarea id="lineRU" lang="ru" rows="2" maxlength="1500"></textarea></label>
 <small class="mu">${tx('Saved in this profile on this device.','Сохранится в этом профиле на этом устройстве.')}</small>
 <span role="status"></span>
 <button type="submit" class="btn" id="lineSave">${tx('Save','Сохранить')}</button>
 <button type="button" class="btn g" id="lineCancel">${t('cancel')}</button></form>`;
 const form=sh.querySelector('form'),en=$('#lineEN'),ru=$('#lineRU'),status=form.querySelector('[role=status]');
 draftTranslator($('#lineTranslate'),en,ru,status,()=>form.isConnected&&$('#ovl').classList.contains('on'));
 $('#lineCancel').onclick=closeSheet;
 form.onsubmit=e=>{
  e.preventDefault();const lines=personalLines(),value=en.value.trim();
  if(!value){en.focus();return}
  if(lines.some(x=>searchKey(x[0])===searchKey(value))){status.textContent=tx('Already saved','Уже сохранено');return}
  if(storeJSON(PERSONAL_LINES,[[value,ru.value.trim()],...lines])){closeSheet();section.refresh(true)}
 };
 $('#ovl').classList.add('on');sh.scrollTop=0;en.focus();
}
const SENTENCE_DIRECTION_KEY='wf_sentence_direction';
function reviewSentences(items){
 if(!items.length)return;
 const sh=$('#sheet'),queue=items.slice();let done=0,direction='en';
 try{if(devicePrefStorage().getItem(SENTENCE_DIRECTION_KEY)==='ru')direction='ru'}catch{}
 function draw(){
  WFSpeech.stop();sh.scrollTop=0;
  if(!queue.length){
   sh.innerHTML=`<h2>${tx('Finished','Готово')} · ${done}/${items.length}</h2><button class="btn" id="lineDone">${tx('Done','Готово')}</button>`;
   $('#lineDone').onclick=closeSheet;$('#lineDone').focus();return;
  }
  const {w,x,i}=queue[0],sentence=x.slice(0,3).join(''),ru=(x[3]||'').replace(/\*/g,'').trim();
  const reverse=direction==='ru'&&!!ru;
  sh.innerHTML=`<div class="sentence-review">
   <div class="settings-heading"><h2>${tx('Sentences','Предложения')} · ${done+1}/${items.length}</h2><button class="pill" id="lineExit">${tx('Close','Закрыть')}</button></div>
   <div class="sentence-direction" role="group" aria-label="${tx('Practice direction','Направление повторения')}">
    <button class="pill" id="lineENFirst" aria-pressed="${direction==='en'}">EN → RU</button>
    <button class="pill" id="lineRUFirst" aria-pressed="${direction==='ru'}">RU → EN</button>
   </div>
   <small class="mu">${reverse?tx('Recall the English sentence.','Вспомните предложение на английском.'):direction==='ru'?tx('No Russian translation; English shown instead.','Нет русского перевода — показан английский оригинал.'):tx('Do you understand the sentence?','Понимаете ли вы предложение?')}</small>
   <p class="sentence-cue" lang="${reverse?'ru':'en'}">${esc(reverse?ru:sentence)}</p>
   <button class="pill" id="lineListen" ${reverse?'hidden':''}>▶ ${tx('Listen','Слушать')}</button>
   <button class="btn g" id="lineReveal">${tx('Show','Показать')}</button>
   <div id="lineAnswer" class="sentence-answer" hidden><p lang="${reverse?'en':'ru'}">${esc(reverse?sentence:ru||tx('No translation saved.','Перевод не сохранён.'))}</p></div>
   <div class="wf-language-actions"><button class="btn g" id="lineAgain">${tx('Show again','Ещё раз')}</button><button class="btn" id="lineGot">${tx(reverse?'I remembered':'I understand',reverse?'Вспомнил':'Понимаю')}</button></div></div>`;
  function changeDirection(next){if(next===direction)return;direction=next;try{devicePrefStorage().setItem(SENTENCE_DIRECTION_KEY,next)}catch{}draw()}
  $('#lineENFirst').onclick=()=>changeDirection('en');$('#lineRUFirst').onclick=()=>changeDirection('ru');
  $('#lineExit').onclick=closeSheet;
  $('#lineReveal').onclick=()=>{$('#lineReveal').hidden=true;$('#lineAnswer').hidden=false;$('#lineListen').hidden=false;$('#lineGot').focus()};
  $('#lineListen').onclick=()=>w?playFor(exampleKey(w,i),sentence,x[4]):speak(sentence);
  $('#lineAgain').onclick=()=>{queue.push(queue.shift());draw()};
  $('#lineGot').onclick=()=>{queue.shift();done++;draw()};
  $('#lineReveal').focus();
 }
 $('#ovl').classList.add('on');draw();
}
function savedSentenceEntries(){
 const found=new Map();
 if(sentenceFavorites.size)for(const w of W)for(let i=0;i<w.ex.length;i++){
  const k=exampleKey(w,i);if(sentenceFavorites.has(k))found.set(k,{w,i,x:w.ex[i]});
 }
 return personalLines().map(([en,ru])=>({x:[en,'','',ru]})).concat([...sentenceFavorites].reverse().map(k=>found.get(k)).filter(Boolean));
}
function sentenceTranslation(item){return (item.x[3]||'').replace(/\*/g,'').trim()}
function speakSavedEnglish(item,options={}){
 const text=item.x.slice(0,3).join('');
 if(item.w)playFor(exampleKey(item.w,item.i),text,item.x[4],options);else WFSpeech.play(text,options);
}
function speakSavedRussian(item,options={}){
 WFSpeech.play(sentenceTranslation(item),{engine:'system',lang:'ru-RU',skipOriginal:true,allowGenerate:false,...options});
}
let sentenceDrive=null;
function stopSentenceDrive(){
 if(!sentenceDrive)return;
 const d=sentenceDrive;sentenceDrive=null;clearTimeout(d.timer);d.token++;WFSpeech.stop();
}
function renderSentencePractice(){
 stopSentenceDrive();
 const panel=$('#sentenceCard'),items=savedSentenceEntries(),translated=items.filter(x=>sentenceTranslation(x));
 panel.innerHTML=`<h2>${tx('My sentences','Мои предложения')}</h2><p class="mu">${tx('Saved sentences','Сохранённые предложения')} · ${items.length}</p>
 <button class="btn" id="mySentenceReview" ${items.length?'':'disabled'}>${tx('Practice cards','Повторить карточки')}</button>
 <div class="sbox" style="margin-top:16px"><h3>${tx('Drive mode','Drive mode')}</h3>
 <div class="practice-options"><label><span>${tx('Mode','Режим')}</span><select id="sentenceDriveMode"><option value="both">RU → EN</option><option value="ru">${tx('Russian only · Show','Только русский · Show')}</option></select></label>
 <label><span>${tx('Answer delay (s)','Пауза до ответа (с)')}</span><input id="sentenceDriveDelay" type="number" min="1" max="60" value="5"></label></div>
 <p class="mu">${translated.length} / ${items.length} ${tx('with Russian translations','с русским переводом')}</p>
 <button class="btn" id="sentenceDriveStart" ${translated.length?'':'disabled'}>${tx('Start Drive','Начать Drive')}</button>
 <div id="sentenceDriveRun" hidden></div></div>`;
 $('#mySentenceReview').onclick=()=>reviewSentences(items);
 const mode=$('#sentenceDriveMode'),delay=$('#sentenceDriveDelay');
 try{mode.value=devicePrefStorage().getItem('wf_sentence_drive_mode')==='ru'?'ru':'both';delay.value=String(Math.max(1,Math.min(60,Number(devicePrefStorage().getItem('wf_sentence_drive_delay'))||5)))}catch{}
 mode.onchange=()=>{try{devicePrefStorage().setItem('wf_sentence_drive_mode',mode.value)}catch{}};
 delay.onchange=()=>{delay.value=String(Math.max(1,Math.min(60,Number(delay.value)||5)));try{devicePrefStorage().setItem('wf_sentence_drive_delay',delay.value)}catch{}};
 $('#sentenceDriveStart').onclick=()=>startSentenceDrive(translated,mode.value,Math.max(1,Math.min(60,Number(delay.value)||5)));
}
function startSentenceDrive(items,mode,seconds){
 if(!items.length)return;
 stopSentenceDrive();const box=$('#sentenceDriveRun'),d={items,mode,seconds,k:0,token:0,timer:null,paused:false,stage:'ru',remaining:0,until:0,revealed:false};
 sentenceDrive=d;$('#sentenceDriveStart').hidden=true;$('#sentenceDriveMode').disabled=$('#sentenceDriveDelay').disabled=true;box.hidden=false;
 box.innerHTML=`<p class="mu" id="sdProgress"></p><p class="sentence-cue" id="sdCue" lang="ru"></p><p class="sentence-cue" id="sdAnswer" lang="en" hidden></p><p class="mu" id="sdStatus"></p>
 <button class="pill" id="sdShow">${tx('Show','Показать')}</button>
 <div class="drive-transport"><button type="button" class="pill" id="sdPrev" aria-label="${tx('Previous','Назад')}">⏮</button><button type="button" class="pill" id="sdRepeat" aria-label="${tx('Repeat','Повторить')}">↻</button><button type="button" class="pill" id="sdPause"></button><button type="button" class="pill" id="sdNext" aria-label="${tx('Next','Далее')}">⏭</button></div><button class="btn g" id="sdStop">${tx('Stop','Стоп')}</button>`;
 const valid=token=>sentenceDrive===d&&d.token===token&&!d.paused;
 const current=()=>items[d.k];
 function paint(){
  $('#sdProgress').textContent=(d.k+1)+' / '+items.length;$('#sdCue').textContent=sentenceTranslation(current());
  $('#sdAnswer').textContent=current().x.slice(0,3).join('');$('#sdAnswer').hidden=!d.revealed;$('#sdShow').hidden=d.revealed;
  $('#sdPrev').disabled=d.k===0;$('#sdPause').textContent=d.paused?tx('▶ Resume','▶ Продолжить'):tx('❚❚ Pause','❚❚ Пауза');
 }
 function halt(){clearTimeout(d.timer);d.token++;WFSpeech.stop()}
 function fail(){if(sentenceDrive!==d)return;d.paused=true;paint();$('#sdStatus').textContent=tx('Audio unavailable. Resume or skip.','Озвучка недоступна. Продолжите или пропустите.')}
 function playStage(){
  if(sentenceDrive!==d||d.paused)return;
  const token=++d.token;
  if(d.stage==='ru'){ $('#sdStatus').textContent=tx('Listen and recall','Слушайте и вспоминайте');speakSavedRussian(current(),{lead:0,onend:()=>{if(valid(token))waitStage('wait',d.seconds*1000)},onerror:()=>{if(valid(token))fail()}})}
  else if(d.stage==='en'){d.revealed=true;paint();$('#sdStatus').textContent=tx('English answer','Ответ на английском');speakSavedEnglish(current(),{lead:0,onend:()=>{if(valid(token))waitStage('after',1200)},onerror:()=>{if(valid(token))fail()}})}
 }
 function waitStage(stage,ms){
  d.stage=stage;d.remaining=ms;d.until=Date.now()+ms;const token=++d.token;
  const tick=()=>{if(!valid(token))return;d.remaining=Math.max(0,d.until-Date.now());$('#sdStatus').textContent=tx('Think · ','Подумайте · ')+Math.ceil(d.remaining/1000)+' s';
   if(d.remaining>0){d.timer=setTimeout(tick,100);return}
   if(stage==='wait'&&mode==='both'){d.stage='en';playStage()}else move(1);
  };tick();
 }
 function move(delta){halt();const k=d.k+delta;if(k>=items.length){renderSentencePractice();toast(tx('Practice complete','Практика завершена'));return}d.k=Math.max(0,k);d.revealed=false;d.stage='ru';paint();if(!d.paused)playStage()}
 $('#sdShow').onclick=()=>{d.revealed=true;paint()};
 $('#sdPrev').onclick=()=>move(-1);$('#sdRepeat').onclick=()=>move(0);$('#sdNext').onclick=()=>move(1);$('#sdStop').onclick=renderSentencePractice;
 $('#sdPause').onclick=()=>{if(d.paused){d.paused=false;paint();if(d.stage==='wait'||d.stage==='after')waitStage(d.stage,d.remaining);else if(!WFSpeech.resume())playStage()}else{d.paused=true;clearTimeout(d.timer);if(d.stage==='wait'||d.stage==='after')d.remaining=Math.max(0,d.until-Date.now());else WFSpeech.pause();paint();$('#sdStatus').textContent=tx('Paused','Пауза')}};
 paint();playStage();
}
function mountSentenceFavorites(group,onCount=()=>{}){
 const section=document.createElement('details');section.id='sentenceFavorites';
 const summary=document.createElement('summary'),title=document.createElement('strong'),count=document.createElement('span');
 title.textContent=tx('Favorite sentences','Избранные предложения');
 count.className='mu';summary.append(title,count);
 const body=document.createElement('div'),query=document.createElement('input'),rows=document.createElement('div');
 query.type='search';query.className='search';query.placeholder=tx('Search sentences · EN / RU','Поиск по предложениям · EN / RU');query.setAttribute('aria-label',query.placeholder);
 const tools=document.createElement('div');tools.className='wf-language-actions';
 tools.innerHTML=`<button class="pill" id="lineAdd">${tx('+ Sentence','+ Предложение')}</button>`;
 tools.firstElementChild.onclick=()=>addPersonalLine(section);
 body.append(tools,query,rows);section.append(summary,body);group.after(section);
 let entries=[],limit=30;
 function render(){
  rows.replaceChildren();
  const term=searchKey(query.value),hits=term?entries.filter(({w,x})=>searchKey([w?.en||"",x.slice(0,3).join(''),x[3]].join(' ')).includes(term)):entries;
  if(!hits.length){
   const msg=document.createElement('p');msg.className='mu';
   msg.textContent=entries.length?t('noResults'):tx('Tap the star at the end of an example.','Нажмите звёздочку в конце примера.');
   rows.append(msg);return;
  }
  for(const {w,x,i} of hits.slice(0,limit)){
   const row=document.createElement('div');row.className='vocab-example saved-sentence';
   const text=document.createElement('div'),word=document.createElement('button'),details=document.createElement('details'),line=document.createElement('summary'),bold=document.createElement('b');
   if(w){word.className='pill';word.type='button';word.textContent=w.en;word.onclick=()=>openWordInfo(w)}
   bold.textContent=x[1];line.append(x[0],bold,x[2]);if(w)text.append(word);
   if(x[3]){
    const ru=document.createElement('p');ru.className='mu';ru.textContent=x[3].replace(/\*/g,'');details.append(line,ru);text.append(details);
   }else{const p=document.createElement('div');p.append(...line.childNodes);text.append(p)}
   const audio=document.createElement('button');audio.type='button';audio.className='round o';audio.innerHTML=PLAY;
   audio.setAttribute('aria-label',tx('Play example','Слушать пример'));
   audio.onclick=()=>w?playFor(exampleKey(w,i),x.slice(0,3).join(''),x[4]):speak(x[0]);
   row.append(text,audio);
   if(w)row.append(sentenceStar(w,i));
   else{
    const remove=document.createElement('button');remove.className='pill';remove.textContent='×';remove.setAttribute('aria-label',tx('Delete sentence','Удалить предложение'));
    remove.onclick=()=>{if(confirm(tx('Delete sentence?','Удалить предложение?'))&&storeJSON(PERSONAL_LINES,personalLines().filter(pair=>pair[0]!==x[0])))section.refresh()};
    row.append(remove);
   }
   rows.append(row);
  }
  if(hits.length>limit){
   const more=document.createElement('button');more.className='btn g';more.textContent=tx('Show more','Показать ещё');more.onclick=()=>{limit+=30;render()};rows.append(more);
  }
 }
 section.refresh=(clear=false)=>{
  if(clear)query.value="";
  entries=savedSentenceEntries();
  count.textContent=String(entries.length);onCount(entries.length);query.hidden=entries.length<5&&!query.value;
  if(section.open)render();
 };
 query.oninput=()=>{limit=30;render()};
 section.ontoggle=()=>{if(section.open)section.refresh()};
 section.refresh();return section;
}
// One entry in Blocks; the saved collections and Practice remain independent.
let textFavoritesOpen=false,textFavoritesTab='sentences';
function mountTextFavorites(anchor){
 const outer=document.createElement('details');outer.id='textFavorites';outer.open=textFavoritesOpen;
 const summary=document.createElement('summary'),title=document.createElement('strong'),total=document.createElement('span'),tabs=document.createElement('div'),body=document.createElement('div');
 title.textContent=tx('Favorite text','Избранные тексты');total.className='mu';summary.append(title,total);
 tabs.className='text-favorite-tabs';body.append(tabs);outer.append(summary,body);anchor.after(outer);
 const counts={sentences:0,definitions:0},buttons={};
 for(const [key,label] of [['sentences',tx('Sentences','Предложения')],['definitions',tx('Definitions','Определения')]]){
  const button=document.createElement('button');button.type='button';button.className='pill';button.dataset.favoriteTab=key;button.dataset.label=label;tabs.append(button);buttons[key]=button;
 }
 function count(key,n){counts[key]=n;buttons[key].textContent=buttons[key].dataset.label+' · '+n;total.textContent=String(counts.sentences+counts.definitions)}
 const panels={};
 panels.sentences=mountSentenceFavorites(tabs,n=>count('sentences',n));
 panels.definitions=mountDefinitionFavorites(panels.sentences,n=>count('definitions',n));
 for(const key of Object.keys(panels)){panels[key].querySelector('summary').hidden=true;buttons[key].setAttribute('aria-controls',panels[key].id);buttons[key].onclick=()=>{textFavoritesTab=key;paint()}}
 function paint(){for(const key of Object.keys(panels)){const selected=key===textFavoritesTab,section=panels[key];buttons[key].setAttribute('aria-pressed',String(selected));buttons[key].classList.toggle('sel',selected);section.hidden=!selected;section.open=outer.open&&selected;if(section.open)section.refresh()}}
 outer.addEventListener('toggle',e=>{if(e.target!==outer||!outer.isConnected)return;textFavoritesOpen=outer.open;paint()});paint();
}

// Original app illustrations, suggested only for clear concrete senses.
function suggestedArt(w){const word=String(w.stem||w.en||'').toLowerCase().trim(),def=String(w.def||'').toLowerCase(),ru=String(w.ru||'').toLowerCase();if(def.includes(' || '))return '';if(word==='boat'&&(/\b(water|vessel|sail|ship)\b/.test(def)||/лодк|судно/.test(ru)))return 'images/boat.svg';if(word==='camera'&&(/\b(photograph|photographs|photo|photos|pictures|images|video)\b/.test(def)||/камер|фотоаппарат/.test(ru)))return 'images/camera.svg';if(word==='breakfast'&&(/\b(meal|morning)\b/.test(def)||/завтрак/.test(ru)))return 'images/breakfast.svg';return ''}
const cardImage=w=>typeof w.image==='string'&&w.image?w.image:typeof w.image!=='string'&&WORD_ART[w.id]?WORD_ART[w.id]:w.noSuggestedArt||WORD_ART[w.id]||Object.hasOwn(USERW,w.id)&&w.image===''?'':suggestedArt(w);
function cardImageHTML(w){const src=cardImage(w);return src?`<div class="art"><img ${typeof WFImports!=='undefined'&&WFImports.isMedia(src)?'data-import-image':'src'}="${esc(src).replace(/"/g,'&quot;')}" alt="${tx('Illustration of the word’s meaning','Иллюстрация к значению слова')}" decoding="async">${w.imageCredit?.title?`<small class="image-attribution">${esc(w.imageCredit.title)} · ${esc(w.imageCredit.author||'Openverse')} · ${esc(w.imageCredit.license||'')}${/^https:\/\//.test(w.imageCredit.source||'')?` · <a href="${esc(w.imageCredit.source).replace(/"/g,'&quot;')}" target="_blank" rel="noopener noreferrer">${tx('Source','Источник')}</a>`:''}</small>`:''}</div>`:''}
let originalMuteSource=null,originalMuteKeys=new Set();
function originalAudioRemoved(key){
 if(originalMuteSource!==USERW){originalMuteSource=USERW;originalMuteKeys=new Set(Object.values(USERW).flatMap(w=>Array.isArray(w.removedOriginalAudio)?w.removedOriginalAudio:[]))}
 return originalMuteKeys.has(key)
}
function originalAudioSource(key,text,src){
 if(definitionAudioChanged(key,text))return null;
 return src||(typeof WFImports!=='undefined'?WFImports.audioFor(key,text):undefined)||(typeof AUDIO_CLIPS!=='undefined'?AUDIO_CLIPS[text]:null)||(typeof AUDIO_MALE_CLIPS!=='undefined'?AUDIO_MALE_CLIPS[text]:null)||null
}
function playbackSource(key,text,src,source){
 const prefs=WFSpeech.settings(),changed=definitionAudioChanged(key,text),skipOriginal=changed||originalAudioRemoved(key);
 // Explicit half selection wins. Automatic playback respects the preference even if no original exists.
 const mine=source!=='original'&&(source==='mine'||prefs.myVoice)&&REC[key];
 if(mine)return {src:mine,recording:true,preferSrc:false,allowGenerate:false,skipOriginal:true};
 if(changed)return {src:undefined,recording:false,preferSrc:false,allowGenerate:true,skipOriginal:true};
 src=skipOriginal?undefined:src||(typeof WFImports!=='undefined'?WFImports.audioFor(key,text):undefined);
 const generated=REC[generatedKey(key)];
 return {src:generated||src,recording:false,preferSrc:!!generated,allowGenerate:!generated,skipOriginal};
}
function playFor(key,text,src,options={}){
 const {source,...rest}=options;
 const cleanText=typeof key==='string'&&key.startsWith('d:')?spokenDefinition(text):text;
 const selected=playbackSource(key,text,src,source);
 if(definitionAudioChanged(key,text)&&!cleanText&&!selected.recording){WFSpeech.stop();queueMicrotask(()=>rest.onend?.());return}
 WFSpeech.play(selected.recording?(cleanText||text):cleanText,{...selected,key,onerror:speechError,...rest});
}
/* the underline: left = original, right = my recording (dashed until there is one); it doubles as the progress bar */
const LINE_MODES=['full','line','off'];let LINE='full';try{const v=devicePrefStorage().getItem('wf_line');if(LINE_MODES.includes(v))LINE=v}catch(e){}
let highlightWord=true;
try{highlightWord=devicePrefStorage().getItem('wf_highlight_word')!=='false'}catch(_){}
function applyWordHighlight(){document.documentElement.classList.toggle('highlight-word',highlightWord)}
applyWordHighlight();
function applyLine(){document.documentElement.dataset.line=LINE}applyLine();
function refreshLines(){document.querySelectorAll('[data-playback-key]').forEach(el=>{const key=el.dataset.playbackKey,has=!!REC[key],part=el.audioPart;el.dataset.mine=has?'1':'0';
 const changed=part&&definitionAudioChanged(key,part.text),original=!!(changed?globalThis.WFKokoro?.hasCached?.(spokenDefinition(part.text),WFSpeech.settings().kokoroVoice):REC[generatedKey(key)]||(part&&((!originalAudioRemoved(key)&&originalAudioSource(key,part.text,part.src))||globalThis.WFKokoro?.hasCached?.(key.startsWith('d:')?spokenDefinition(part.text):part.text,WFSpeech.settings().kokoroVoice))));el.dataset.original=original?'1':'0';
 const o=el.querySelector('.aho'),m=el.querySelector('.ahm');if(o)o.textContent=original?tx('Original','Оригинал'):tx('Tap to generate','Нажмите для генерации');if(m)m.textContent=has?tx('My recording','Моя запись'):tx('hold to record','удерживайте для записи')})}
let progressFrame=0;const frame=f=>(window.requestAnimationFrame||(g=>setTimeout(g,60)))(f);
function trackProgress(){
 progressFrame++;const id=progressFrame;document.querySelectorAll('.aline i').forEach(i=>{i.style.removeProperty('--p');i.classList.remove('wait')});
 const cur=WFSpeech.current(),el=cur&&document.querySelector('[data-playback-key].playing-original,[data-playback-key].playing-mine');
 const seg=el&&el.querySelector(cur.recording?'.aline .am':'.aline .ao');if(!seg)return;
 const tick=()=>{if(id!==progressFrame||!WFSpeech.current())return;const v=WFSpeech.progress();seg.classList.toggle('wait',v==null);seg.style.setProperty('--p',v==null?0:v);frame(tick)};tick();
}
WFSpeech.subscribe(current=>{
 document.querySelectorAll('[data-playback-key]').forEach(el=>{
  const active=!!current&&el.dataset.playbackKey===current.key;
  el.classList.toggle('playing-original',active&&!current.recording);
  el.classList.toggle('playing-mine',active&&current.recording);el.classList.toggle('generating-audio',active&&current.phase==='generating');if(active&&current.phase==='generating')el.setAttribute('aria-busy','true');else el.removeAttribute('aria-busy');
  el.setAttribute('aria-pressed',String(active));
 });
 const status=$('#audioGenerationNotice');if(status){status.hidden=current?.phase!=='generating'||$('#drvBox')?.style.display==='block';status.textContent=tx('Generating Kokoro audio… tap again to stop','Kokoro создаёт озвучку… нажмите ещё раз для остановки')}
 trackProgress();
});
function applyRecordingVisibility(){
 document.documentElement.dataset.recordButtons=WFSpeech.settings().showRecordButtons?'show':'hide';
}
function bindHold(el,action){
 el.holdAction=action;if(el.holdBound)return;el.holdBound=true;
 let timer=null,x=0,y=0,held=false;
 const cancel=()=>{clearTimeout(timer);timer=null};
 el.addEventListener('pointerdown',e=>{
  if(e.button>0||basicInterface())return;cancel();held=false;x=e.clientX;y=e.clientY;
  timer=setTimeout(()=>{timer=null;if(!el.isConnected||el.disabled||!el.closest('.scr')?.classList.contains('on')||$('#ovl').classList.contains('on')||document.querySelector('#sheet.card-popover'))return;held=true;el.holdAction(e.target)},450);
 });
 el.addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)cancel()});
 for(const type of ['pointerup','pointercancel','pointerleave'])el.addEventListener(type,cancel);
 el.addEventListener('click',e=>{if(held){held=false;e.preventDefault();e.stopImmediatePropagation()}},true);
 el.addEventListener('contextmenu',e=>e.preventDefault());
}
function bindAudioText(button,container,key,split=true){
 button.dataset.playbackKey=key;button.audioPart=container.audioPart;button.setAttribute('aria-pressed','false');
 if(split&&!button.querySelector('.aline'))button.insertAdjacentHTML('beforeend','<span class="aline" aria-hidden="true"><i class="ao"></i><i class="am"></i></span><span class="alh" aria-hidden="true"><span class="aho"></span><span class="ahm"></span></span>');
 refreshLines();
 const rec=container.querySelector('.vrec');
 rec.audioText=button;
 button.title=split?tx('Left: original · Right: my recording · Hold right side: start recording · Tap again: stop','Слева: оригинал · Справа: моя запись · Удерживайте справа: начать запись · Нажмите ещё раз: стоп'):tx('Tap: listen / stop · Hold: record','Нажмите: слушать / стоп · Удерживайте: запись');
 button.onclick=e=>{
  if(rec.classList.contains('on')){rec.toggleRecording();return}
  const rect=button.getBoundingClientRect();
  const pointer=split&&e.detail!==0;
  const source=pointer?(e.clientX>rect.left+rect.width/2?'mine':'original'):undefined;
  container.closest('.wc')?.studyAudio?.playKey(key,source);
 };
 if(button.matches('.example-play')){
  button.title=tx('Tap to listen · Edit the example to choose a word','Нажмите для озвучки · Для выбора слова откройте правку примера');
 }
 bindHold(button,()=>{
  if(!button.matches('.example-play')||!WFSpeech.settings().showRecordButtons||rec.classList.contains('on'))rec.toggleRecording();
 });
}
/* Microphone preferences are per profile; the browser may ignore unsupported constraints. */
const MIC_KEY='wf_microphone_settings';
const MIC_PRESETS={enhanced:{noiseSuppression:true,autoGainControl:true,echoCancellation:true,trimStart:true,trim:false,normalize:false},natural:{noiseSuppression:false,autoGainControl:false,echoCancellation:false,trimStart:true,trim:false,normalize:false}};
let MIC_PREFS={mode:'enhanced',...MIC_PRESETS.enhanced,bitrate:128};
try{const p=JSON.parse(devicePrefStorage().getItem(MIC_KEY)||'null');if(p&&typeof p==='object'){const mode=p.mode==='natural'?'natural':p.mode==='custom'?'custom':'enhanced';MIC_PREFS={mode,...MIC_PRESETS[mode==='natural'?'natural':'enhanced'],bitrate:[64,96,128,160].includes(p.bitrate)?p.bitrate:128};for(const key of Object.keys(MIC_PRESETS.enhanced))if(typeof p[key]==='boolean')MIC_PREFS[key]=p[key]}}catch(_){}
function micConstraints(p=MIC_PREFS){
 const supported=navigator.mediaDevices?.getSupportedConstraints?.(),audio={};
 for(const [key,value] of Object.entries({noiseSuppression:p.noiseSuppression,autoGainControl:p.autoGainControl,echoCancellation:p.echoCancellation,channelCount:1}))if(!supported||supported[key])audio[key]={ideal:value};
 return Object.keys(audio).length?audio:true
}
function makeVoiceRecorder(stream,p=MIC_PREFS){
 const rate=p.bitrate*1000;
 for(const mimeType of ['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4']){
  try{if(MediaRecorder.isTypeSupported?.(mimeType))return new MediaRecorder(stream,{mimeType,audioBitsPerSecond:rate})}catch(_){}
 }
 try{return new MediaRecorder(stream,{audioBitsPerSecond:rate})}catch(_){return new MediaRecorder(stream)}
}
// Conservative peak normalization and edge-only trimming. Never gate syllables in the middle.
function voiceEditPlan(samples,rate,p){
 let start=0,end=samples.length,peak=0;
 for(let i=0;i<end;i++)peak=Math.max(peak,Math.abs(samples[i]));
 if(!peak||peak<0.003)return {start,end,gain:1};
 const trimStart=p.trimStart??p.trim; // Legacy trim:true meant both edges.
 if(trimStart||p.trim){
  const windowSize=Math.max(1,Math.round(rate*.02)),threshold=Math.max(.003,Math.min(.008,peak*.025)),padding=Math.round(rate*.25);
  let first=-1,last=-1;for(let i=0;i<end;i+=windowSize){let energy=0;const limit=Math.min(end,i+windowSize);for(let j=i;j<limit;j++)energy+=samples[j]*samples[j];if(Math.sqrt(energy/(limit-i))>=threshold){if(first<0)first=i;last=limit}}
  if(first>=0){if(trimStart)start=Math.max(0,first-padding);if(p.trim)end=Math.min(end,last+padding);if(end-start<rate*.25){start=0;end=samples.length}}
 }
 const gain=p.normalize&&peak>.01?Math.max(1,Math.min(1.8,.89/peak)):1;
 return {start,end,gain}
}
function voiceWav(samples,rate,plan){
 const length=plan.end-plan.start,buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);
 const tag=(i,s)=>{for(let j=0;j<s.length;j++)view.setUint8(i+j,s.charCodeAt(j))};
 tag(0,'RIFF');view.setUint32(4,36+length*2,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,length*2,true);
 for(let i=0;i<length;i++){const value=Math.max(-1,Math.min(1,samples[plan.start+i]*plan.gain));view.setInt16(44+i*2,Math.round(value*(value<0?32768:32767)),true)}
 return new Blob([buffer],{type:'audio/wav'})
}
async function processVoiceBlob(blob,p){
 if(!blob.size||(!p.trimStart&&!p.trim&&!p.normalize))return blob;
 const Context=window.AudioContext||window.webkitAudioContext;if(!Context||!blob.arrayBuffer)return blob;
 let context,timer;
 try{
  context=new Context();const audio=await Promise.race([context.decodeAudioData(await blob.arrayBuffer()),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Audio decode timeout')),4000)})]);
  // Limit peak memory and the size of uncompressed WAV. Long takes remain in their original format.
  if(!audio.length||audio.duration>60||audio.sampleRate>96000)return blob;
  const samples=new Float32Array(audio.length);for(let ch=0;ch<audio.numberOfChannels;ch++){const src=audio.getChannelData(ch);for(let i=0;i<samples.length;i++)samples[i]+=src[i]/audio.numberOfChannels}
  const plan=voiceEditPlan(samples,audio.sampleRate,p);if(plan.start===0&&plan.end===samples.length&&plan.gain<1.02)return blob;
  return voiceWav(samples,audio.sampleRate,plan)
 }catch(_){return blob}finally{clearTimeout(timer);try{context?.close()?.catch(()=>{})}catch(_){}}
}
const cardRecorders=new Set();
function stopCardRecording(){for(const cancel of cardRecorders)cancel();cardRecorders.clear()}
/* Reuse the granted stream during this visible visit. Idle tracks carry silence;
   browser permission is never simulated with a flag in localStorage. */
const Microphone=(()=>{
 let stream=null,pending=null,epoch=0;const users=new Set();
 const abort=()=>new DOMException('Microphone request cancelled','AbortError');
 const live=s=>s?.getTracks().some(t=>t.kind==='audio'&&t.readyState==='live');
 const mute=()=>stream?.getTracks().forEach(t=>{t.enabled=users.size>0});
 function reset(){epoch++;const old=stream;stream=null;pending=null;users.clear();old?.getTracks().forEach(t=>t.stop())}
 async function acquire(){
  if(document.hidden)throw abort();
  if(stream&&!live(stream))reset();
  const visit=epoch;
  if(!stream&&!pending){
   const request=navigator.mediaDevices.getUserMedia({audio:micConstraints()}).then(s=>{
    if(visit!==epoch||document.hidden){s.getTracks().forEach(t=>t.stop());throw abort()}
    stream=s;mute();
    s.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(stream===s)resetMicrophone()},{once:true}));
    return s;
   }).finally(()=>{if(pending===request)pending=null});
   pending=request;
  }
  const s=stream||await pending;
  if(visit!==epoch||document.hidden||!live(s))throw abort();
  const user={};users.add(user);mute();let released=false;
  return {stream:s,release(){if(released)return;released=true;users.delete(user);if(stream===s)mute()}};
 }
 return {acquire,reset};
})();
function resetMicrophone(){stopCardRecording();Microphone.reset()}
try{navigator.permissions?.query({name:'microphone'}).then(status=>{
 status.addEventListener('change',()=>{if(status.state!=='granted')resetMicrophone()});
}).catch(()=>{})}catch(e){/* Some browsers cannot query microphone permission. */}
function recordingController({valid,onstart,onidle,onstop,onerror}){
 let capture=null;
 const idle=session=>{session.lease?.release();if(capture===session){capture=null;cardRecorders.delete(cancel);onidle(session)}};
 const cancel=()=>{const session=capture;if(!session)return;if(!session.saveRequested)session.cancelled=true;idle(session);if(session.recorder&&session.recorder.state!=='inactive')session.recorder.stop()};
 async function toggle(){
  if(capture?.recorder&&capture.recorder.state!=='inactive'){capture.saveRequested=true;capture.recorder.stop();return}if(capture)return;
  stopCardRecording();WFSpeech.stop();const session={cancelled:false,saveRequested:false,lease:null,recorder:null};capture=session;cardRecorders.add(cancel);
  try{
   session.lease=await Microphone.acquire();
   if(session.cancelled||!valid()||document.hidden){session.cancelled=true;idle(session);return}
   const prefs={...MIC_PREFS},mr=makeVoiceRecorder(session.lease.stream,prefs),chunks=[];session.recorder=mr;
   mr.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
   mr.onstop=async()=>{session.lease?.release();if(!session.cancelled){try{const raw=new Blob(chunks,{type:mr.mimeType||chunks[0]?.type||'audio/webm'}),blob=await processVoiceBlob(raw,prefs);idle(session);if(!session.cancelled)await onstop(blob)}catch(e){idle(session);onerror(e)}}else idle(session)};
   mr.onerror=e=>{if(capture===session){session.cancelled=true;cancel();onerror(e)}};
   mr.start();onstart(session.lease.stream);
  }catch(e){const report=!session.cancelled&&e.name!=='AbortError';session.cancelled=true;idle(session);if(session.recorder?.state==='recording')session.recorder.stop();if(report)onerror(e)}
 }
 return {toggle,cancel,pause:()=>{if(capture?.recorder?.state!=='recording')return false;capture.recorder.pause();return true},resume:()=>{if(capture?.recorder?.state!=='paused')return false;capture.recorder.resume();return true}};
}
/* A saved personal take is immediately durable, but not relayed until its
   six-second undo window is committed. Never touch original/generated audio. */
let voiceUndo=null,voiceWrite=Promise.resolve();
const voicePendingKeys=new Set();
window.WFVoiceUndoPending=key=>voicePendingKeys.has(key);
function publishVoiceSave(key){window.dispatchEvent(new CustomEvent('wf:voice-save',{detail:key}))}
function clearVoiceUndo(screen=null){
 const item=voiceUndo;if(!item||screen&&item.screen!==screen)return;
 voiceUndo=null;clearTimeout(item.timer);item.element.remove();voicePendingKeys.delete(item.key);publishVoiceSave(item.key);
}
function setPersonalVoice(key,blob){
 if(REC[key])URL.revokeObjectURL(REC[key]);
 if(blob)REC[key]=URL.createObjectURL(blob);else delete REC[key];
 updateRecordingCount();
}
function serializeVoiceWrite(work){const result=voiceWrite.then(work);voiceWrite=result.catch(()=>{});return result}
function saveVoiceTake(key,blob,{valid,afterSave,afterUndo}={}){
 if(!blob?.size)return Promise.resolve(false);
 const screen=document.querySelector('.scr.on')?.id;
 return serializeVoiceWrite(async()=>{
  clearVoiceUndo();voicePendingKeys.add(key);
  let previous;
  try{previous=await WFAudio.replace(key,blob)}catch(error){voicePendingKeys.delete(key);throw error}
  const playing=WFSpeech.current();if(playing?.key===key||key.startsWith('story-record:')&&playing?.key==='story:mine')WFSpeech.stop();
  setPersonalVoice(key,blob);afterSave?.();
  if(document.hidden||!screen||document.querySelector('.scr.on')?.id!==screen||!valid?.()){
   voicePendingKeys.delete(key);publishVoiceSave(key);return true;
  }
  const element=document.createElement('div'),message=document.createElement('span'),button=document.createElement('button');
  element.className='recording-undo';element.setAttribute('role','status');
  message.textContent=tx('Recording saved','Запись сохранена');button.type='button';button.className='pill';button.textContent=tx('Undo','Отменить');element.append(message,button);document.body.append(element);
  const item={key,screen,element,deadline:Date.now()+6000,savedURL:REC[key],timer:null};
  voiceUndo=item;item.timer=setTimeout(()=>{if(voiceUndo===item)clearVoiceUndo()},6000);
  button.onclick=()=>{
   if(voiceUndo!==item)return;
   if(Date.now()>=item.deadline||document.hidden||!valid?.()||REC[key]!==item.savedURL){clearVoiceUndo();return}
   clearTimeout(item.timer);voiceUndo=null;element.remove();
   serializeVoiceWrite(async()=>{
    try{
     if(REC[key]!==item.savedURL)throw Error('Recording changed');
     const playing=WFSpeech.current();if(playing?.key===key||key.startsWith('story-record:')&&playing?.key==='story:mine')WFSpeech.stop();
     if(previous)await WFAudio.put(key,previous);else await WFAudio.remove([key]);
     setPersonalVoice(key,previous);afterUndo?.();toast(previous?tx('Recording restored','Запись восстановлена'):tx('Recording removed','Запись удалена'));
    }catch(error){publishVoiceSave(key);toast(tx('Could not undo recording','Не удалось отменить запись'))}
    finally{voicePendingKeys.delete(key)}
   });
  };
  return true;
 });
}
window.addEventListener('pagehide',()=>clearVoiceUndo());
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearVoiceUndo()});
function voiceRow(container,key,text,src){
 container.dataset.recordingKey=key;container.audioPart={text,src};
 container.innerHTML=`<div class="exvoice"><button class="round o vplay" aria-label="${tx('Listen','Прослушать')}" title="${tx('Play / repeat','Прослушать / повторить')} · Ctrl + Space; ${tx('next','далее')} · Space">${PLAY}</button><button type="button" class="vrec" aria-label="${tx('Record / stop','Записать / остановить')}" title="${tx('Record / stop','Записать / остановить')} · Shift + Space"><i></i></button></div>`;
 const play=container.querySelector('.vplay'),rec=container.querySelector('.vrec');
 applyRecordingVisibility();rec.setAttribute('aria-pressed','false');rec.title=tx('Hold to record · Tap to stop · Shift + Space','Удерживайте для записи · Нажмите для остановки · Shift + Space');
 play.setAttribute('aria-keyshortcuts','Control+Space');rec.setAttribute('aria-keyshortcuts','Shift+Space');
 play.onclick=()=>{const audio=container.closest('.wc')?.studyAudio;if(audio)audio.playKey(key);else playFor(key,text,src)};
 const recording=recordingController({valid:()=>container.isConnected,
  onstart:()=>{clearVoiceUndo();container.closest('.wc')?.studyAudio?.select(key);rec.classList.add('on');rec.audioText?.classList.add('recording-text');rec.setAttribute('aria-pressed','true')},
  onidle:()=>{rec.classList.remove('on');rec.audioText?.classList.remove('recording-text');rec.setAttribute('aria-pressed','false')},
  onstop:async blob=>{try{await saveVoiceTake(key,blob,{valid:()=>container.isConnected&&container.dataset.recordingKey===key&&!!container.closest('.scr.on')&&!container.closest('.wc.leaving')})}catch(e){toast(tx('Recording could not be saved','Не удалось сохранить запись'))}},
  onerror:()=>toast(t('toastNoMic'))
 });
 rec.toggleRecording=()=>recording.toggle();
 bindHold(rec,()=>rec.toggleRecording());
 rec.onclick=()=>rec.toggleRecording();
}

// A carried Review clip is identified by its exact playback session, never by its word key.
let reviewCarry=null;
function reviewClipCarrying(){return !!reviewCarry&&WFSpeech.current()===reviewCarry}
function leaveReviewCard(root){
 const audio=root?.studyAudio;audio?.cancelQueue();
 if(WFSpeech.settings().finishReviewClip&&WFSpeech.isPlaying()&&(reviewClipCarrying()||audio?.ownsCurrent())){reviewCarry=WFSpeech.current();return}
 reviewCarry=null;WFSpeech.stop();
}
function cardAudio(root,w,mode){
 const definitions=definitionParts(w),firstExample=1+definitions.length,defIndices=definitions.map((_,i)=>i+1);
 const parts=[{key:'w:'+w.id,text:w.stem},...definitions,...w.ex.map((x,i)=>({key:exampleKey(w,i),text:x.slice(0,3).join(''),src:x[4]}))];
 const activeDefinition=()=>Math.max(1,parts.findIndex(p=>p.key===root.activeDefinitionKey?.()));
 let index=mode==='learn'?0:1,started=false,completed=false,afterCurrent=null;
 const valid=()=>root.isConnected&&root.closest('.scr').classList.contains('on')&&!root.classList.contains('leaving')&&!$('#ovl').classList.contains('on');
 const locked=(chain=false)=>!root.classList.contains('open')||(root.classList.contains('practicing')&&!(chain&&mode==='learn'));
 const paBtn=root.querySelector('.playall');let allToken=0,allTimer=null,clipToken=0,ownedClip=null;
 function setPlayAll(on){
  root.classList.toggle('playing-all',on);
  if(paBtn){const replay=started&&completed&&index===parts.length-1;paBtn.textContent=on?tx('■ Stop audio','■ Стоп'):replay?tx('↻ Replay audio','↻ Повторить'):tx('▶ Continue audio','▶ Продолжить');paBtn.setAttribute('aria-pressed',String(on));paBtn.title=on?tx('Stop audio sequence','Остановить озвучку'):replay?tx('Replay from the word','Повторить со слова'):tx('Continue from the current or next audio part','Продолжить с текущего или следующего аудиофрагмента')}
 }
 function select(key){const n=parts.findIndex(p=>p.key===key);if(n>=0&&n!==index){index=n;completed=false;started=true}if(defIndices.includes(index))root.showDefinitionAudio?.(parts[index].key);root.querySelectorAll('[data-recording-key]').forEach(el=>el.classList.toggle('audio-current',el.dataset.recordingKey===parts[index].key));setPlayAll(root.classList.contains('playing-all'))}
 function cancelAll(){allToken++;clearTimeout(allTimer);allTimer=null;afterCurrent=null;setPlayAll(false)}
 function cancelQueue(){cancelAll();clipToken++}
 function afterCarry(callback){if(mode!=='review'||!reviewClipCarrying())return false;const token=allToken;return WFSpeech.whenFinished(reviewCarry,()=>{if(token===allToken&&valid())callback()})}
 function play(n=index,onend,source,toggle=false,chain=false,lead){
  if(!valid())return;if(!chain)cancelAll();if(locked(chain)&&!defIndices.includes(n))n=activeDefinition();const p=parts[n];if(!p)return;
  if(toggle&&WFSpeech.current()?.key===p.key&&WFSpeech.current().recording===playbackSource(p.key,p.text,p.src,source).recording){clipToken++;completed=false;WFSpeech.stop();setPlayAll(false);return}
  stopCardRecording();index=n;started=true;completed=false;select(p.key);const ticket=++clipToken;
  playFor(p.key,p.text,p.src,{source,lead,onend:()=>{if(ticket!==clipToken||!valid())return;completed=true;const next=afterCurrent;afterCurrent=null;setPlayAll(root.classList.contains('playing-all'));if(next)next();else onend?.()},onerror:e=>{if(ticket===clipToken){completed=false;cancelAll();speechError(e)}}});ownedClip=WFSpeech.current();
 }
 /* Autoplay still follows its configured level; Continue is an independent explicit action. */
 const allowed=n=>n<firstExample||!window.WFReading||WFReading.visible(w,n-firstExample,activeDefinition()-1);
 const firstVisible=()=>parts.findIndex((p,i)=>i>=firstExample&&allowed(i));
 function randomReviewParts(){
  const examples=parts.map((p,i)=>i>=firstExample&&allowed(i)&&p.text.trim()?i:-1).filter(i=>i>=0);
  return examples.length?[0,examples[Math.floor(Math.random()*examples.length)]]:[0]
 }
 function gapAfter(i){
  const settings=WFSpeech.settings();
  return i===0?(settings.wordGapMs??settings.playAllPauseMs):settings.playAllPauseMs;
 }
 function seq(list){
  // When examples are assigned, keep autoplay on the selected meaning.
  const scoped=window.WFReading&&definitions.length>1&&w.ex.some((x,i)=>definitions.some((_,j)=>WFReading.visible(w,i,j)!==WFReading.visible(w,i,0)));
  list=list.filter(n=>n>=0&&n<parts.length&&allowed(n)&&(!scoped||!defIndices.includes(n)||n===activeDefinition()));if(!list.length){cancelAll();return}
  cancelAll();const token=++allToken;setPlayAll(true);
  const step=(k,lead)=>{if(token!==allToken)return;if(!valid()||locked(true)&&!defIndices.includes(list[k])||k>=list.length){cancelAll();return}
   play(list[k],()=>{if(token!==allToken)return;if(k+1>=list.length){cancelAll();return}allTimer=setTimeout(()=>step(k+1,0),gapAfter(list[k]))},undefined,false,true,lead)};
  // A single automatic clip should not look like a running sequence.
  if(list.length===1){cancelAll();play(list[0]);return}
  step(0)
 }
 function continueAudio(){
  if(!valid()||locked())return;
  if(root.classList.contains('playing-all')){cancelAll();clipToken++;WFSpeech.stop();return}
  const cur=WFSpeech.current(),n=parts.findIndex(p=>p.key===cur?.key);
  if(n>=0&&n===index){
   if(cur.paused)WFSpeech.resume?.();
   const token=++allToken;setPlayAll(true);
   afterCurrent=()=>{if(token!==allToken)return;if(n+1>=parts.length){cancelAll();return}allTimer=setTimeout(()=>{if(token===allToken)seq(parts.map((_,i)=>i).slice(n+1))},gapAfter(n))};
   return;
  }
  const from=!started?0:completed?(index+1<parts.length?index+1:0):index;
  seq(parts.map((_,i)=>i).slice(from));
 }
 function browseDefinition(key){
  const n=parts.findIndex(p=>p.key===key);if(!defIndices.includes(n)||!valid())return;
  if(SILENT_MODE){if(!WFSpeech.current()&&!root.classList.contains('playing-all'))select(key);return}
  cancelQueue();const token=allToken,cur=WFSpeech.current();
  const start=()=>{if(token===allToken&&valid()&&!SILENT_MODE&&root.activeDefinitionKey?.()===key)play(n)};
  if(cur&&!cur.paused){
   if(cur.key===key)return;
   if(WFSpeech.whenFinished?.(cur,start))return;
  }
  start();
 }
 const levelParts=level=>({word:[0],def:[0,activeDefinition()],ex1:[0,activeDefinition(),firstVisible()],wordex:[0,firstVisible()],all:parts.map((_,i)=>i)}[level]||[]);
 const api={select,cancelQueue,browseDefinition,cursorKey:()=>parts[index]?.key,ownsCurrent:()=>!!ownedClip&&WFSpeech.current()===ownedClip,playKey:(key,source)=>{const n=parts.findIndex(p=>p.key===key);if(n>=0)play(n,undefined,source,true)},next:()=>play(locked()?activeDefinition():parts.map((_,j)=>(index+1+j)%parts.length).find(allowed)),repeat:()=>play(allowed(index)?index:activeDefinition()),record:()=>{if(!valid())return;if(locked())index=activeDefinition();const el=[...root.querySelectorAll('[data-recording-key]')].find(el=>el.dataset.recordingKey===parts[index].key);const rec=el?.querySelector('.vrec');if(!rec)return;cancelQueue();started=true;rec.toggleRecording()},start:()=>{const prefs=WFSpeech.settings();if(SILENT_MODE||MORE||root.classList.contains('answered-correctly')||prefs.autoplayLevel==='off')return;
   if(mode==='review'){if(prefs.skipDefinitionWithWord&&definitionHasWord(w))return;const startDefinition=()=>{if(valid()&&!root.classList.contains('open'))play(activeDefinition())};if(!afterCarry(startDefinition))play(activeDefinition());return}
   // Learn cards are revealed before initial autoplay.
   seq(levelParts(prefs.autoplayLevel))},
  startRevealed:(correct=false)=>{if(SILENT_MODE){cancelAll();return}if(mode==='review'){cancelAll();const level=WFSpeech.settings().reviewRevealLevel,list=level==='random'?randomReviewParts():({word:[0],def:[0,activeDefinition()],first:[0,firstVisible()],examples:[0,...parts.map((_,i)=>i).slice(firstExample)],all:parts.map((_,i)=>i)})[level]||[];if(!list.length)return;const start=()=>seq(list);if(!afterCarry(start))start();return}const level=WFSpeech.settings().autoplayLevel;if(level==='off'){cancelAll();return}seq(levelParts(level))},
  correctWord:()=>{if(SILENT_MODE){cancelAll();return}const level=WFSpeech.settings().autoplayLevel;if(level==='off'){cancelAll();return}seq(levelParts(level))},continueAudio,playAll:continueAudio};
 root.studyAudio=api;setPlayAll(false);return api;
}


/* the hidden word: real text (.rt) plus a mask (.mt) - CSS shows one of them depending on the style (m-blur / m-bar / m-blank / m-dots) */
function maskSpan(s,mode=MASK,extra=''){
  return `<span class="blur m-${mode}${extra}"><span class="rt">${s}</span><span class="mt" aria-hidden="true" data-b="${'_'.repeat(s.length)}"></span></span>`}
/* the hidden part of an example: the root by default; the ending (-ed, -ing) and the first letter follow the settings */
function hiddenHTML(root,after,mode=MASK,extra=''){
  if(!root)return after;
  let hide=root,rest=after,pre='';
  if(HIDE.suffix){const m=/^[A-Za-z']+/.exec(after);if(m){hide+=m[0];rest=after.slice(m[0].length)}}
  if(!HIDE.first&&hide.length>1){pre=hide[0];hide=hide.slice(1)}
  const tail=/^[a-zA-Z'’]+/.exec(rest)?.[0]||'';
  return '<span class="study-target">'+pre+maskSpan(hide,mode,extra)+tail+'</span>'+rest.slice(tail.length);
}
/* Imported irregular-verb grammar labels are visual hints, not spoken definitions.
   Keep the source card and existing audio intact; use the cleaned text as the TTS cache key. */
function irregularDefinitionParts(value){
 const raw=String(value||'');
 const note=/(?:\b(?:past participle|past simple|simple past|past tense)\s+)?\(V[23]\)\s+of\s+[A-Za-z]+(?:[-'][A-Za-z]+)*(?:[.!:;])?/gi;
 const hasLabel=/(?:\(V[23]\)\s+of\s+[A-Za-z])/i.test(raw);
 const visible=hasLabel?raw.replace(/\s*Used after have,\s*has,\s*or had\.?(?=\s|$)/gi,' ').replace(/\s{2,}/g,' ').trim():raw;
 const pos='(?:noun|verb|adjective|adverb|pronoun|preposition|conjunction|interjection|article|determiner|numeral|particle|auxiliary(?: verb)?|modal(?: verb)?|phrasal verb|transitive verb|intransitive verb|countable noun|uncountable noun|proper noun|n\\.|v\\.|adj\\.|adv\\.|pron\\.|prep\\.|conj\\.|interj\\.|det\\.)';
 const prefix=new RegExp('(?:^|\\|\\|)(\\s*)(\\('+pos+'\\)|\\['+pos+'\\]|'+pos+'(?:\\s*[:–—-]|(?=[\\t ]*\\r?\\n)))','gi');
 const labels=[...visible.matchAll(note)].map(m=>({start:m.index,end:m.index+m[0].length}));
 for(const m of visible.matchAll(prefix)){const start=m.index+m[0].length-m[2].length;labels.push({start,end:start+m[2].length})}
 labels.sort((a,b)=>a.start-b.start);
 let last=0,parts=[];
 for(const m of labels){if(m.start<last)continue;parts.push({text:visible.slice(last,m.start),label:false},{text:visible.slice(m.start,m.end),label:true});last=m.end}
 parts.push({text:visible.slice(last),label:false});
 const spoken=labels.length?parts.filter(p=>!p.label).map(p=>p.text).join(' ').replace(/\s+([.,;:!?])/g,'$1').replace(/^[\s.,;:!?–—-]+/,'').replace(/\s{2,}/g,' ').trim():raw;
 return {visible,parts,spoken,changed:labels.length>0&&spoken!==raw};
}
function spokenDefinition(value){return irregularDefinitionParts(value).spoken.replace(/([.!?])?\s+\|\|\s+/g,(_,punct)=>(punct||'.')+' ')}
function displayDefinition(value,render=esc){return irregularDefinitionParts(value).parts.map(p=>p.label?'<span class="definition-form-note" style="color:var(--mu);font-weight:400">'+render(p.text)+'</span>':render(p.text)).join('')}
function definitionAudioChanged(key,text){return typeof key==='string'&&key.startsWith('d:')&&irregularDefinitionParts(text).changed}
function definitionHasWord(w){return WFStudy.containsWord(spokenDefinition(w.def),w)}
function definitionPages(w){const raw=String(w.def||'');const pages=raw.split(/\s+\|\|\s+/).map(s=>s.trim()).filter(Boolean);return pages.length?pages:[raw]}
function definitionParts(w){const pages=definitionPages(w);return pages.map(text=>({key:pages.length>1&&text!==w.primaryAudioText?'d:'+w.id+':sense:'+encodeURIComponent(text):'d:'+w.id,text}))}
function definitionRecordingKeys(w){return [...new Set(['d:'+w.id,...definitionParts(w).map(p=>p.key),...Object.keys(REC).filter(k=>k.startsWith('d:'+w.id+':sense:'))])]}

// Keep the stored example/audio key unchanged; repair missing or incomplete
// target markup at display time using the same inflection matcher as lookup.
function wordFormSplit(match,w){
 const stem=String(w.stem||w.en||'').replace(/^to\s+/i,'').toLowerCase();
 const form=match.toLowerCase(),root=form.startsWith(stem)?stem:stem.replace(/[ey]$/,'');
 const n=root&&form.startsWith(root)&&root.length>=2?root.length:match.length;
 return [match.slice(0,n),match.slice(n)];
}
function maskedForms(text,w,format=esc){
 let out='',last=0;
 for(const m of WFStudy.wordMatches(text,w)){
  const [root,tail]=wordFormSplit(m[0],w);
  out+=format(text.slice(last,m.index))+hiddenHTML(esc(root),format(tail));last=m.index+m[0].length;
 }
 return out+format(text.slice(last));
}
function definitionHTML(w){return displayDefinition(w.def,text=>maskedForms(text,w))}
function bindMeaningSwipe(area,translation,move,current,count){
 let drag=null,suppress=0;
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const targets=[area,translation];
 function finish(e,cancel=false){
  const g=drag;if(!g||g.id!==e.pointerId)return;drag=null;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  const horizontal=Math.abs(dx)>Math.abs(dy)*1.25;
  const commit=!cancel&&horizontal&&Math.abs(dx)>=(e.timeStamp-g.time<210?22:34);
  if(g.moved||commit)suppress=Date.now()+320;
  const old=current();
  if(commit){move(dx<0?1:-1);e.stopPropagation()}
  for(const el of targets){
   el.style.translate='';
   if(!reduced()&&el.animate&&(commit||g.moved)){
    const offset=old===current()?g.offset:Math.sign(-dx)*22;
    el.animate([{translate:offset+'px',opacity:old===current()?1:.65},{translate:'0px',opacity:1}],{duration:165,easing:'ease-out'});
   }
  }
 }
 for(const el of targets){
  el.addEventListener('pointerdown',e=>{
   if(e.button>0||e.isPrimary===false||e.target.closest('.translation-actions,textarea,input'))return;
   e.stopPropagation();drag={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,offset:0};
   try{el.setPointerCapture?.(e.pointerId)}catch(_){}
  });
  el.addEventListener('pointermove',e=>{
   const g=drag;if(!g||g.id!==e.pointerId)return;
   const dx=e.clientX-g.x,dy=e.clientY-g.y;
   if(!g.moved&&Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){finish(e,true);return}
   if(Math.abs(dx)<7&&!g.moved)return;
   g.moved=true;
   const edge=dx>0?current()===0:current()===count-1;
   g.offset=Math.max(-48,Math.min(48,dx*(edge ? .14 : .55)));
   if(!reduced())for(const item of targets)item.style.translate=g.offset+'px';
  });
  el.addEventListener('pointerup',e=>finish(e));
  for(const type of ['pointercancel','lostpointercapture'])el.addEventListener(type,e=>{if(type==='pointercancel'||e.target===el)finish(e,true)});
  el.addEventListener('click',e=>{if(Date.now()<suppress){e.preventDefault();e.stopImmediatePropagation()}},true);
 }
}
function bindDefinitionPages(root,w){const parts=definitionParts(w),area=root.querySelector('.definition-play'),voice=root.querySelector('.defaudio'),nav=root.querySelector('.definition-pages');let index=-1;
 const translation=root.querySelector('.def-translation'),credit=root.querySelector('.sense-credit');
 const star=definitionStar(w,'');area.after(star);
 const paint=n=>{if(n===index||!parts[n])return;if(index>=0&&voiceUndo?.key===parts[index]?.key)clearVoiceUndo();index=n;const p=parts[index];
  window.WFReading?.paint(root,w,index);
  translation.dataset.translationIndex=String(index);
  translation.innerHTML=cardTranslationContent(definitionTranslation(w,index),!!p.text,false,false,w);
  credit.innerHTML=definitionCreditHTML(w.definitionCredits?.[index]||(!index?w.definitionCredit:null),true);
  area.classList.remove('playing-original','playing-mine','recording-text');area.innerHTML=definitionHTML({...w,def:p.text});star.dataset.definitionStar=definitionFavoriteKey(w,p.text);star.hidden=!p.text.trim();paintDefinitionStar(star);
  voiceRow(voice,p.key,p.text);voice.querySelector('.vplay').hidden=true;area.classList.add('defplay');bindAudioText(area,voice,p.key);
  const current=WFSpeech.current(),playing=current?.key===p.key;
  area.classList.toggle('playing-original',!!playing&&!current.recording);area.classList.toggle('playing-mine',!!playing&&current.recording);area.classList.toggle('generating-audio',!!playing&&current.phase==='generating');area.setAttribute('aria-pressed',String(!!playing));
  if(playing&&current.phase==='generating')area.setAttribute('aria-busy','true');else area.removeAttribute('aria-busy');
  if(current)trackProgress();

  if(nav){nav.querySelector('span').textContent=(index+1)+' / '+parts.length;nav.querySelector('[data-def-prev]').disabled=index===0;nav.querySelector('[data-def-next]').disabled=index===parts.length-1}
 };
 root.showDefinitionAudio=key=>{const n=parts.findIndex(p=>p.key===key);if(n>=0)paint(n)};
 root.activeDefinitionKey=()=>parts[index]?.key;
 const move=d=>{if(translation.querySelector('textarea')||root.querySelector('.ex-tr.show textarea,.example-quick-editor:not([hidden])')){toast(tx('Save or cancel the translation first','Сохраните или отмените правку перевода'));return}const n=Math.max(0,Math.min(parts.length-1,index+d));if(n===index)return;stopCardRecording();paint(n);if(translation.classList.contains('show'))generateCardTranslation(translation,w,true);root.studyAudio?.browseDefinition(parts[n].key)};
 if(nav){nav.querySelector('[data-def-prev]').onclick=()=>move(-1);nav.querySelector('[data-def-next]').onclick=()=>move(1);
 bindMeaningSwipe(area,translation,move,()=>index,parts.length)}
 paint(0);
}

const EXAMPLE_ACTION_KEY='wf_example_actions',EXAMPLE_ACTION_MODES=['hidden','buttons','swipe'];
let EXAMPLE_ACTION_MODE='hidden';try{const v=JSON.parse(devicePrefStorage().getItem(EXAMPLE_ACTION_KEY)||'null');if(EXAMPLE_ACTION_MODES.includes(v))EXAMPLE_ACTION_MODE=v}catch(_){}
function applyExampleActionMode(){document.documentElement.dataset.exampleActions=EXAMPLE_ACTION_MODE;document.querySelectorAll('.ex[data-idx]').forEach(row=>row.resetQuickExample?.())}
function exampleQuickHTML(){
 const icons={edit:'<path d="m15 5 4 4M4 20l4-.8L20 7l-4-4L4 15z"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',delete:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>'};
 return `<div class="example-quick-editor" hidden><label>${tx('English example','Пример на английском')}<textarea class="example-quick-sentence" rows="2" ${keyboardHintAttrs(true)}></textarea></label><label>${tx('Translation','Перевод')}<textarea class="example-quick-translation" rows="2"></textarea></label></div>
 <div class="example-quick-actions" role="group" aria-label="${tx('Example actions','Действия с примером')}">${[['edit',tx('Correct','Исправить')],['copy',tx('Copy','Копировать')],['delete',tx('Delete','Удалить')]].map(([key,label])=>`<button type="button" class="pill example-quick-${key}" data-example-action="${key}" title="${label}" aria-label="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg><span>${label}</span></button>`).join('')}<button type="button" class="pill" data-example-action="cancel" hidden>${t('cancel')}</button></div>
 <div class="example-quick-confirm" hidden role="group" aria-label="${tx('Confirm changes','Подтвердить изменения')}"><p role="status"></p><div><button type="button" class="pill" data-quick-cancel>${t('cancel')}</button><button type="button" class="pill danger" data-quick-delete-translation hidden>${tx('Delete translation','Удалить перевод')}</button><button type="button" class="pill" data-quick-confirm>${tx('Confirm','Подтвердить')}</button></div></div><p class="example-quick-error" role="status" hidden></p>`
}
function exampleGesture(dx,dy,min=30){return Math.abs(dx)>=min&&Math.abs(dx)>Math.abs(dy)*1.3}
let quickExampleSaving=false,exampleUndo=null;
function clearExampleUndo(screen=null){
 if(!exampleUndo||screen&&exampleUndo.screen!==screen)return;
 const item=exampleUndo;exampleUndo=null;clearTimeout(item.timer);item.element.remove();
}
window.addEventListener('pagehide',()=>clearExampleUndo());
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearExampleUndo()});
function offerExampleUndo(w,screen,index,key,previousEx,previousRemoved,expectedEx,expectedRemoved,blobs,full){
 clearExampleUndo();
 const root=document.querySelector('#'+screen+'.on .wc');
 if(document.hidden||root?.studyWord!==w)return;
 const element=document.createElement('div'),message=document.createElement('span'),button=document.createElement('button');
 element.className='example-undo';element.setAttribute('role','status');
 message.textContent=full?tx('Sentence deleted','Предложение удалено'):tx('Translation deleted','Перевод удалён');
 button.type='button';button.className='pill';button.textContent=tx('Undo','Отменить');element.append(message,button);
 const rows=[...root.querySelectorAll('.ex[data-idx]')],row=rows[index];
 if(full&&row)row.before(element);else if(row)row.after(element);else if(rows.length)rows.at(-1).after(element);else root.querySelector('.inline-definition').after(element);
 const item={screen,key,element,timer:null};
 exampleUndo=item;item.timer=setTimeout(()=>{if(exampleUndo===item)clearExampleUndo()},6000);
 button.onclick=async()=>{
  if(exampleUndo!==item||quickExampleSaving||document.hidden||!element.isConnected)return;
  if(JSON.stringify(w.ex)!==expectedEx||JSON.stringify(w.removedOriginalAudio||[])!==expectedRemoved){clearExampleUndo();toast(tx('Card changed; undo unavailable','Карточка изменилась; отмена недоступна'));return}
  button.disabled=true;clearTimeout(item.timer);
  const storage=globalThis.WFProfiles?.storage??localStorage,previous=USERW,previousStored=storage.getItem(UKEY),next={...w,ex:previousEx,removedOriginalAudio:previousRemoved};
  const wasInert=document.body.inert;quickExampleSaving=true;document.body.inert=true;
  try{
   if(!saveUser(next))throw Error(tx('Could not restore','Не удалось восстановить'));
   try{if(blobs.length)await WFAudio.putMany(blobs)}catch(error){
    try{if(previousStored===null)storage.removeItem(UKEY);else storage.setItem(UKEY,previousStored);USERW=previous;window.WFCloud?.changed?.(UKEY)}catch(_){}
    throw error;
   }
   for(const [k,blob] of blobs){if(REC[k])URL.revokeObjectURL(REC[k]);REC[k]=URL.createObjectURL(blob)}
   Object.assign(w,next);clearExampleUndo();refreshQuickExampleCards(w);toast(tx('Restored','Восстановлено'));
  }catch(_){clearExampleUndo();toast(tx('Could not undo deletion','Не удалось отменить удаление'))}
  finally{quickExampleSaving=false;document.body.inert=wasInert}
 };
}

function quickExampleVisible(root,row){return !basicInterface()&&root.classList.contains('open')&&!root.classList.contains('practicing')&&!root.classList.contains('leaving')&&(EXAMPLE_ACTION_MODE==='swipe'||row.querySelector('.ex-tr').classList.contains('show'))&&(EXAMPLE_ACTION_MODE!=='hidden'||row.classList.contains('quick-direct'))}
function quickExampleDraft(w,item,sentence,translation){
 const text=clean(sentence),original=item.slice(0,3).join('');
 if(!text)throw Error(t('errFill'));
 // Preserve the existing masked part for unchanged text, including imported irregular forms.
 let split=text===original?item.slice(0,3):splitSentence(text,w);
 if(!split&&item[1]){const mask=item[1].replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),m=new RegExp('\\b'+mask+'\\b','i').exec(text);if(m)split=[text.slice(0,m.index),m[0],text.slice(m.index+m[0].length)]}
 if(!split)throw Error(t('needWordIn',w.stem));
 const changed=editorAudioTextKey(split.join(''))!==editorAudioTextKey(original);
 return {split,translation:autoBold(clean(translation),w),changed};
}
function refreshQuickExampleCards(w){
 const scroll=$('main').scrollTop;
 for(const mode of ['learn','review']){
  if(NAV[mode]?.cur()!==w)continue;
  const root=$('#'+mode+' .wc');if(!root)continue;
  const wordOpen=root.querySelector('.word-translation').classList.contains('show'),defOpen=root.querySelector('.def-translation').classList.contains('show'),definition=root.activeDefinitionKey?.();
  const expanded=new Set([...root.querySelectorAll('.ex[data-idx]')].filter(row=>row.querySelector('.ex-tr').classList.contains('show')).map(row=>row.quickExampleKey));
  const own=root.querySelector('.own-example'),ownOpen=own?.open,ownText=own?.querySelector('.own-example-text')?.value;
  NAV[mode].redraw(true);
  const fresh=$('#'+mode+' .wc');if(!fresh)continue;
  if(wordOpen)fresh.openCardTranslation(fresh.querySelector('.trword'),false);
  if(defOpen)fresh.openCardTranslation(fresh.querySelector('.trdef'),false);
  if(definition)fresh.showDefinitionAudio?.(definition);
  fresh.querySelectorAll('.ex[data-idx]').forEach(row=>{if(expanded.has(row.quickExampleKey)){fresh.openCardTranslation(row.querySelector('.trex'),false);}});
  const newOwn=fresh.querySelector('.own-example');if(newOwn&&own){newOwn.open=ownOpen;const input=newOwn.querySelector('.own-example-text');if(ownText){input.value=ownText;input.dispatchEvent(new Event('input',{bubbles:true}))}}
  NAV[mode].save();
 }
 renderFree();renderHome();renderBlocks();renderSearch();updateRecordingCount();$('main').scrollTop=scroll;
}
async function commitQuickExample(w,key,before,draft){
 if(quickExampleSaving)return false;
 const idx=w.ex.findIndex((_,i)=>exampleKey(w,i)===key);
 if(idx<0||JSON.stringify(w.ex[idx])!==JSON.stringify(before))throw Error(tx('This example changed. Reopen it and try again.','Пример изменился. Откройте его заново.'));
 // Freeze the fallback keys of every remaining row before a deletion can shift indices.
 const ex=w.ex.map((x,i)=>[...x.slice(0,4),x[4]||null,exampleKey(w,i)]),removed=new Set(w.removedOriginalAudio||[]);
 const invalidate=!draft||draft.changed;
 const screen=document.querySelector('.scr.on')?.id,active=document.querySelector('.scr.on .wc');
 const undoable=active?.studyWord===w&&(!draft||(!draft.changed&&!!String(before[3]||'').trim()&&!draft.translation));
 const previousEx=undoable?JSON.parse(JSON.stringify(w.ex)):null,previousRemoved=undoable?[...(w.removedOriginalAudio||[])]:null,blobs=[];
 clearExampleUndo();
 if(draft){ex[idx]=[...draft.split,draft.translation,draft.changed?null:ex[idx][4],key];if(draft.changed)removed.add(key)}
 else{ex.splice(idx,1);removed.delete(key)}
 const next={...w,ex,removedOriginalAudio:[...removed]},previous=USERW,storage=globalThis.WFProfiles?.storage??localStorage,previousStored=storage.getItem(UKEY);
 quickExampleSaving=true;
 const body=document.body,wasInert=body.inert;body.inert=true;
 try{
  stopCardRecording();document.querySelectorAll('.wc').forEach(card=>card.studyAudio?.cancelQueue());WFSpeech.stop();
  if(undoable&&invalidate)for(const k of [key,generatedKey(key)]){const blob=await WFAudio.get(k);if(blob)blobs.push([k,blob])}
  if(!saveUser(next))throw Error(tx('Could not save changes.','Не удалось сохранить изменения.'));
  if(invalidate){
   const keys=[key,generatedKey(key)];
   try{await WFAudio.putMany([],keys)}catch(e){
    try{if(previousStored===null)storage.removeItem(UKEY);else storage.setItem(UKEY,previousStored);USERW=previous;window.WFCloud?.changed?.(UKEY)}catch(_){}
    throw Error(tx('Could not remove old audio. Try again.','Не удалось удалить старые записи. Повторите попытку.'));
   }
   for(const k of keys){if(REC[k])URL.revokeObjectURL(REC[k]);delete REC[k]}
  }
  Object.assign(w,next);refreshQuickExampleCards(w);
  if(undoable)offerExampleUndo(w,screen,idx,key,previousEx,previousRemoved,JSON.stringify(w.ex),JSON.stringify(w.removedOriginalAudio||[]),blobs,!draft);
  toast(!draft?tx('Example deleted','Пример удалён'):draft.changed?tx('Saved · old audio removed','Сохранено · старое аудио удалено'):t('toastCardSaved'));
  return true;
 }finally{body.inert=wasInert;quickExampleSaving=false}
}
// The study sentence is an audio control. Only the inline editor exposes words.
function findSentenceWord(value,current){
 const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ').replace(/^to /,'').replace(/’/g,"'");
 const key=norm(value);
 // Exact entries retain priority (e.g. 'saw' as a noun); prefer the
 // sentence's current card when it is a matching inflection.
 return W.find(v=>norm(v.stem||v.en)===key)||(current&&WFStudy.wordForms(current).includes(key)?current:W.find(v=>WFStudy.wordForms(v).includes(key)));
}
function bindExampleWords(row,w,idx){
 const group=document.createElement('div'),choices=document.createElement('div'),action=document.createElement('div');
 group.className='example-study';choices.className='study-tokens';action.className='study-selected';
 const hint=document.createElement('small');
 const close=document.createElement('button');
 close.type='button';close.className='pill study-close';close.textContent='×';
 close.setAttribute('aria-label',tx('Close word selection','Закрыть выбор слов'));
 close.onclick=()=>expand(false);
 group.append(close,choices,hint,action);group.hidden=true;
 row.querySelector('.example-play').after(group);
 const quick=row.querySelector('.example-quick-actions');
 const shortcut=row.querySelector('.study-book').cloneNode(true);
 quick.insertBefore(shortcut,quick.querySelector('[data-example-action=delete]'));
 function expand(open){
  row.classList.toggle('choosing-words',open);
  row.querySelectorAll('.study-book').forEach(b=>b.setAttribute('aria-pressed',String(open)));
  group.hidden=!open;choices.replaceChildren();action.replaceChildren();
  if(open){
   stopCardRecording();row.closest('.wc').studyAudio?.cancelQueue();WFSpeech.stop();
   render();
  }
 }
 row.toggleWords=()=>{
  if(quickExampleSaving||!row.closest('.wc.open:not(.practicing)')||(EXAMPLE_ACTION_MODE!=='swipe'&&!row.querySelector('.ex-tr.show'))||!row.querySelector('.example-quick-confirm').hidden)return;
  expand(group.hidden);
 };
 shortcut.onclick=()=>{row.toggleWords();row.setQuickSwipe?.(0)};
 row.closeWords=()=>expand(false);
 function render(){
  const text=w.ex[idx].slice(0,3).join('');
  const words=[...text.matchAll(/[a-z]+(?:['’-][a-z]+)*/gi)];
  let start=-1,end=-1;
  const joined=i=>i>0&&/^\s+$/.test(text.slice(words[i-1].index+words[i-1][0].length,words[i].index));
  hint.textContent=words.length?tx('Tap adjacent words to select a phrase','Нажимайте соседние слова, чтобы собрать фразу'):tx('No English words','Нет английских слов');
  words.forEach(([part],i)=>{
   const token=document.createElement('button');token.type='button';token.textContent=part;
   token.setAttribute('aria-pressed','false');choices.append(token);
   token.onclick=()=>{
    if(start===-1)start=end=i;
    else if(i===end+1&&joined(i))end=i;
    else if(i===start-1&&joined(start))start=i;
    else if(i===start&&i===end)start=end=-1;
    else if(i===start)start++;
    else if(i===end)end--;
    else start=end=i;
    Array.from(choices.children).forEach((el,k)=>el.setAttribute('aria-pressed',String(k>=start&&k<=end)));
    action.replaceChildren();if(start<0)return;
    const word=text.slice(words[start].index,words[end].index+words[end][0].length);
    const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ').replace(/^to /,'').replace(/’/g,"'");
    const value=word.toLowerCase(),key=norm(word);
    const found=findSentenceWord(key,w);
    const button=document.createElement('button');button.type='button';button.className='pill';
    if(found){
     const info=document.createElement('span');info.textContent=[found.en,found.ru].filter(Boolean).join(' · ');
     action.append(info);
     const queued=()=>NEXT.includes(found.id);
     const paint=()=>{
      button.disabled=found.id===w.id||queued()||learned(found);
      button.textContent=found.id===w.id?tx('Current card','Текущая карточка'):queued()?tx('✓ In Next','✓ В очереди'):learned(found)?tx('✓ Learned','✓ Выучено'):tx('+ Learn next','+ Учить следующим');
     };
     paint();button.onclick=()=>{if(!queued()&&!learned(found))toggleNext(found,true);paint();if(queued())expand(false)};
    }else{
     button.textContent=(start===end?tx('+ Add word','+ Добавить слово'):tx('+ Add phrase','+ Добавить фразу'))+' · '+word;
     button.onclick=()=>{
      openAddWord(value,2,{text,translation:(w.ex[idx][3]||'').replace(/\*/g,''),source:window.WFReading?.origin(w,idx)});
     };
    }
    action.append(button);
   };
  });
 }
}
// A saved example redraws the card. Resolve the requested action again on the fresh row.
function afterExampleEdit(root,target){
 const button=target.closest('button'),box=root.parentElement;
 if(!button)return null;
 if(!root.contains(button))return ()=>{if(button.isConnected)button.click()};
 const row=button.closest('.ex[data-idx]'),key=row?.quickExampleKey;
 const selector=['.trex','.trword','.trdef','[data-def-next]','[data-def-prev]','[data-add-definition]','.edit-inline-translation','.edit-word-translation','.example-play','.word-play','.definition-play','.favorite','.sentence-star','.card-edit','.study-image-button','.nx'].find(s=>button.matches(s));
 if(!selector)return null;
 const grade=button.dataset.grade;
 return ()=>{
  const card=box.querySelector('.wc');
  if(!card||card.studyWord!==root.studyWord)return;
  const scope=row?[...card.querySelectorAll('.ex[data-idx]')].find(r=>r.quickExampleKey===key):card;
  const next=grade?[...card.querySelectorAll('.nx')].find(b=>b.dataset.grade===grade):scope?.querySelector(selector);
  next?.click();
 };
}
document.addEventListener('click',e=>{
 if(quickExampleSaving||e.target.closest('#ovl,dialog'))return;
 const root=document.querySelector('.scr.on .wc');
 const form=root?.querySelector('.edit-definition-form');
 if(form&&!form.contains(e.target)&&!form.leaveEditor(afterExampleEdit(root,e.target))){
  e.preventDefault();e.stopImmediatePropagation();return;
 }
 const active=root?.querySelector('.example-quick-editing');
 if(!active||active.contains(e.target)&&e.target.closest('.example-quick-editor,.example-quick-actions,.example-quick-confirm,.edit-inline-translation'))return;
 if(active.leaveEditor(afterExampleEdit(root,e.target)))return;
 e.preventDefault();e.stopImmediatePropagation();
},true);
function bindExampleQuick(root,w){
 root.addEventListener('click',e=>{
  if(e.target.closest('.example-quick-actions,.example-quick-confirm'))return;
  root.querySelector('.example-quick-open')?.setQuickSwipe?.(0);
 });
 root.querySelectorAll('.ex[data-idx]').forEach(row=>{
  const idx=Number(row.dataset.idx),key=exampleKey(w,idx),q=s=>row.querySelector(s);
  row.quickExampleKey=key;
  const footer=document.createElement('div');footer.className='sentence-footer';
  const sourceLabel=q('.wf-source');if(sourceLabel)footer.append(sourceLabel);
  q('.exhead').after(footer);
  const play=q('.example-play'),end=document.createElement('span');
  end.className='sentence-end';end.setAttribute('aria-hidden','true');play.append(end);
  play.addEventListener('selectstart',e=>e.preventDefault());
  play.addEventListener('contextmenu',e=>e.preventDefault());
  bindExampleWords(row,w,idx);
  play.after(sentenceStar(w,idx));
  const editor=q('.example-quick-editor'),sentence=q('.example-quick-sentence'),translation=q('.example-quick-translation'),error=q('.example-quick-error'),banner=q('.example-quick-confirm'),confirm=q('[data-quick-confirm]'),cancel=q('[data-quick-cancel]'),deleteTranslation=q('[data-quick-delete-translation]'),correct=q('[data-example-action=edit]'),copy=q('[data-example-action=copy]'),del=q('[data-example-action=delete]'),abort=q('[data-example-action=cancel]');
  let gesture=null,suppress=0,before=null,pending=null;
  const translateDraft=document.createElement('button'),translateStatus=document.createElement('small');
  translateDraft.type='button';translateDraft.className='pill';translateStatus.setAttribute('role','status');
  editor.append(translateDraft,translateStatus);
  draftTranslator(translateDraft,sentence,translation,translateStatus,()=>!editor.hidden&&!translation.disabled&&!quickExampleSaving);
  const editorTrash=q('.trash-inline-translation').cloneNode(true);
  editorTrash.classList.add('editor-trash');
  editor.prepend(editorTrash);
  editorTrash.onclick=()=>{
   if(!banner.hidden||quickExampleSaving)return;
   if(before&&(sentence.value!==before.slice(0,3).join('')||translation.value!==(before[3]||''))){
    report(tx('Save or cancel your changes first.','Сначала сохраните или отмените правки.'));return;
   }
   row.confirmTranslationDeletion();
  };
  const discard=document.createElement('button');
  discard.type='button';discard.className='pill';discard.hidden=true;
  discard.textContent=tx('Discard','Не сохранять');cancel.after(discard);
  discard.onclick=()=>{if(!quickExampleSaving){const next=pending?.next;reset(true);next?.()}};
  const report=msg=>{error.textContent=msg;error.hidden=!msg};
  const label=value=>{correct.querySelector('span').textContent=value;correct.title=value;correct.setAttribute('aria-label',value)};
  function dismissConfirmation(){pending=null;discard.hidden=true;deleteTranslation.hidden=true;banner.classList.remove('delete-choice');banner.hidden=true;sentence.disabled=translation.disabled=false;correct.disabled=copy.disabled=del.disabled=abort.disabled=false;report('')}
  function reset(closeSwipe=false){row.closeWords();dismissConfirmation();before=null;editor.hidden=true;row.classList.remove('example-quick-editing','quick-direct');if(closeSwipe)row.setQuickSwipe?.(0);label(tx('Correct','Исправить'));copy.hidden=del.hidden=false;abort.hidden=true}
  row.resetQuickExample=()=>{if(!quickExampleSaving)reset(true)};
  const available=()=>quickExampleVisible(root,row)&&(EXAMPLE_ACTION_MODE!=='swipe'||row.classList.contains('example-quick-open')||row.classList.contains('quick-direct'))&&!quickExampleSaving;
  const anotherDraft=()=>[...root.querySelectorAll('.ex[data-idx]')].some(other=>other!==row&&(other.classList.contains('example-quick-editing')||!other.querySelector('.example-quick-confirm').hidden));
  const finishOther=()=>{if(!anotherDraft())return true;toast(tx('Finish or cancel the current example first.','Сначала сохраните или отмените правку текущего примера.'));return false};
  const current=()=>w.ex.find((_,i)=>exampleKey(w,i)===key);
  function prompt(draft,removeTranslation=false){pending={draft};deleteTranslation.hidden=true;banner.classList.remove('delete-choice');banner.hidden=false;banner.querySelector('p').textContent=removeTranslation?tx('Delete just the translation? The sentence and audio will stay.','Удалить только перевод? Предложение и аудио останутся.'):draft?(draft.changed?tx('Save changes? The original audio and your recording for this example will be deleted.','Сохранить изменения? Оригинальная озвучка и ваша запись этого примера будут удалены.'):tx('Save changes? Audio will be kept.','Сохранить изменения? Аудио сохранится.')):tx('Delete this example and both audio recordings?','Удалить этот пример и обе аудиозаписи?');confirm.textContent=draft?tx('Confirm','Подтвердить'):tx('Delete','Удалить');confirm.classList.toggle('danger',!draft);sentence.disabled=translation.disabled=true;correct.disabled=copy.disabled=del.disabled=abort.disabled=true;confirm.focus({preventScroll:true})}
  row.leaveEditor=next=>{
   if(sentence.value===before.slice(0,3).join('')&&translation.value===(before[3]||'')){reset(true);return true}
   if(!pending){try{prompt(quickExampleDraft(w,before,sentence.value,translation.value))}catch(e){report(e.message);sentence.focus({preventScroll:true});return false}}
   if(editor.hidden)return true;
   if(pending){
    pending.next=next;discard.hidden=false;confirm.textContent=tx('Save','Сохранить');
    banner.scrollIntoView?.({block:'nearest'});
   }
   return false;
  };
  correct.onclick=()=>{
   if(!available())return;report('');
   if(editor.hidden){if(!finishOther())return;const item=current();if(!item)return;
    if(EXAMPLE_ACTION_MODE==='swipe'){
     if(!q('.ex-tr.show'))root.openCardTranslation(q('.trex'),false);
     row.setQuickSwipe?.(0);row.classList.add('quick-direct');
    }
    before=item.slice();stopCardRecording();root.studyAudio?.cancelQueue();WFSpeech.stop();
    translateStatus.textContent='';sentence.value=item.slice(0,3).join('');translation.value=item[3]||'';row.closeWords();editor.hidden=false;row.classList.add('example-quick-editing');copy.hidden=del.hidden=true;abort.hidden=false;label(tx('Save changes','Сохранить изменения'));return}
   try{const draft=quickExampleDraft(w,before,sentence.value,translation.value);if(draft.split.join('')===before.slice(0,3).join('')&&draft.translation===(before[3]||'')){reset();return}submitQuick(draft)}
   catch(e){report(e.message);sentence.focus({preventScroll:true})}
  };
  copy.onclick=()=>{if(!available()||!current())return;row.setQuickSwipe?.(0);copyTranslationSource(current().slice(0,3).join(''))};
  function prepareDeletion(){
   if(!available()||!current()||!finishOther()||!banner.hidden)return false;
   row.closeWords();before=current().slice();report('');return true;
  }
  const translationDeletion=()=>({split:before.slice(0,3),translation:'',changed:false});
  // The trash on an expanded translation keeps its existing direct action.
  row.confirmTranslationDeletion=()=>{
   if(!prepareDeletion())return;
   submitQuick(String(before[3]||'').trim()?translationDeletion():null);
  };
  // The swipe toolbar's trash lets the learner confirm either operation.
  del.onclick=()=>{
   if(EXAMPLE_ACTION_MODE==='swipe'&&!row.classList.contains('example-quick-full'))return;
   if(!prepareDeletion())return;
   const fromSwipe=row.classList.contains('example-quick-open'),hasTranslation=!!String(before[3]||'').trim();
   if(fromSwipe){row.setQuickSwipe?.(0);row.classList.add('quick-direct')}
   if(!hasTranslation){submitQuick(null);return}
   prompt(null);pending.fromSwipe=fromSwipe;
   if(hasTranslation){
    pending.choice=true;banner.classList.add('delete-choice');deleteTranslation.hidden=false;
    banner.querySelector('p').textContent=tx('Delete only the translation, or delete the entire sentence with its translation and audio?','Удалить только перевод или всё предложение вместе с переводом и озвучкой?');
    confirm.textContent=tx('Delete sentence','Удалить предложение');
   }
   banner.scrollIntoView?.({block:'nearest'});
  };
  abort.onclick=()=>{if(!quickExampleSaving){reset();correct.focus({preventScroll:true})}};
  cancel.onclick=()=>{if(!quickExampleSaving){const fromSwipe=pending?.fromSwipe;dismissConfirmation();if(editor.hidden){row.classList.remove('quick-direct');if(fromSwipe)row.setQuickSwipe?.(2)}(editor.hidden?del:correct).focus({preventScroll:true})}};
  async function submitQuick(draft){
   if(!available()||!before)return;const next=pending?.next;confirm.disabled=cancel.disabled=deleteTranslation.disabled=true;
   try{if(await commitQuickExample(w,key,before,draft))next?.()}catch(e){dismissConfirmation();report(e.message)}finally{confirm.disabled=cancel.disabled=deleteTranslation.disabled=false}
  }
  confirm.onclick=()=>{if(pending)submitQuick(pending.draft)};
  deleteTranslation.onclick=()=>{if(pending?.choice)submitQuick(translationDeletion())};
  for(const area of [editor,q('.example-quick-actions'),banner])area.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'&&!quickExampleSaving){e.preventDefault();if(!banner.hidden)cancel.click();else if(!editor.hidden)abort.click();else row.setQuickSwipe?.(0)}});
  const firstTravel=148,travel=176;
  const swipeStage=()=>row.classList.contains('example-quick-full')?2:row.classList.contains('example-quick-open')?1:0;
  row.setQuickSwipe=stage=>{
   row.classList.toggle('example-quick-open',stage>0);row.classList.toggle('example-quick-full',stage===2);
   del.tabIndex=EXAMPLE_ACTION_MODE==='swipe'&&stage<2?-1:0;
   del.setAttribute('aria-disabled',String(EXAMPLE_ACTION_MODE==='swipe'&&stage<2));
  };
  row.setQuickSwipe(0);
  row.style.setProperty('--sentence-first-travel',firstTravel+'px');row.style.setProperty('--sentence-travel',travel+'px');
  row.addEventListener('pointerdown',e=>{
   if(e.isPrimary!==false&&e.button===0)suppress=0;
   if(EXAMPLE_ACTION_MODE!=='swipe'||!quickExampleVisible(root,row)||quickExampleSaving||!editor.hidden||!banner.hidden||anotherDraft()||e.button>0||e.isPrimary===false||!q('.example-study').hidden)return;
   if((!e.target.closest('.exhead,.example-quick-actions,.ex-tr')&&e.target!==row)||e.target.closest('input,textarea,.inline-tools'))return;
   suppress=0;
   const stage=swipeStage();gesture={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false,stage,offset:stage===2?-travel:stage===1?-firstTravel:0};
  });
  const resetDrag=()=>{gesture=null;row.classList.remove('sentence-dragging');row.style.removeProperty('--sentence-offset')};
  row.addEventListener('pointermove',e=>{
   const g=gesture;if(!g||g.id!==e.pointerId)return;
   const dx=e.clientX-g.x,dy=e.clientY-g.y;
   if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){resetDrag();return}
   if(!g.horizontal){
    if(Math.abs(dx)<=8||Math.abs(dx)<=Math.abs(dy)*1.3)return;
    g.horizontal=true;row.classList.add('sentence-dragging');
    try{row.setPointerCapture?.(e.pointerId)}catch(_){}
   }
   row.style.setProperty('--sentence-offset',Math.max(-travel,Math.min(0,g.offset+dx))+'px');
  });
  row.addEventListener('pointerup',e=>{
   const g=gesture;if(!g||g.id!==e.pointerId)return;
   resetDrag();if(EXAMPLE_ACTION_MODE!=='swipe')return;
   const dx=e.clientX-g.x,dy=e.clientY-g.y;
   const valid=exampleGesture(dx,dy,g.stage===1&&dx<0?16:30);
   if(!valid){if(g.horizontal)suppress=Date.now()+450;return}
   root.querySelectorAll('.example-quick-open').forEach(el=>{if(el!==row)el.resetQuickExample?.()});
   row.setQuickSwipe(dx>0?0:g.stage>0||-dx>=travel-8?2:1);
   suppress=Date.now()+450;e.stopPropagation();
  });
  row.addEventListener('pointercancel',resetDrag);
  row.addEventListener('lostpointercapture',e=>{if(e.target===row)resetDrag()});
  row.addEventListener('click',e=>{if(Date.now()<suppress&&(e.detail>0||!e.target.closest('.example-quick-actions,.example-study,.example-quick-editor,.example-quick-confirm,.trex,[data-card-translation]'))){e.preventDefault();e.stopImmediatePropagation()}},true);
 });
}

function translatedTarget(text,w){
 if(!text||!w?.ru||/\*[^*]+\*/.test(text))return text;
 const terms=String(w.ru).split(/[,;\/|\n]/).map(s=>s.trim()).filter(s=>/^[а-яё]+(?:[ -][а-яё]+)*$/i.test(s)).sort((a,b)=>b.length-a.length);
 const mark=part=>text.replace(new RegExp('(^|[^а-яё])('+part+')(?=$|[^а-яё])','gi'),'$1*$2*');
 for(const term of terms){
  const matched=mark(term.replace(/[её]/gi,'[её]'));
  if(matched!==text)return matched;
 }
 // Only match a shared stem with common endings, never a free substring.
 for(const term of terms){
  const stem=term.replace(/(?:ться|ть|ый|ий|ая|ое|ие|а|я|о|ь)$/i,'');
  if(stem.length<4||stem.includes(' '))continue;
  const matched=mark(stem.replace(/[её]/gi,'[её]')+'(?:а|я|ы|и|у|ю|е|ом|ем|ой|ам|ами|ах|ов|ей|ую|ые|ого|ому|ым|ых|ая|ое|л|ла|ли|ло|ет|ют|ется|ются|лся|лась|лись)');
  if(matched!==text)return matched;
 }
 return text;
}
function exampleHTML(x,idx,w){
 const dialogue=/^\s*A\s*:/i.test(x.slice(0,3).join(''))&&/\s+B\s*:/i.test(x.slice(0,3).join(''));
 const dialogueText=v=>dialogue?esc(v).replace(/\s+(?=B\s*:)/i,'<br>'):esc(v);
 const suffix=/^[A-Za-z'’]+/.exec(x[2])?.[0]||'';
 return `<div class="ex" data-idx="${idx}">
   <div class="exhead"><button class="arrow trex" type="button" aria-label="translation" aria-expanded="false">▾</button><button class="ex-text example-play" disabled title="${tx('Listen to example · Space / Ctrl + Space','Прослушать пример · Space / Ctrl + Space')}">${x[1]?maskedForms(x[0],w,dialogueText)+hiddenHTML(esc(x[1]),dialogueText(suffix))+maskedForms(x[2].slice(suffix.length),w,dialogueText):maskedForms(x.slice(0,3).join(''),w,dialogueText)}</button><div class="ex-audio hid"></div></div>
   <div class="ex-tr" data-card-translation="example" data-translation-index="${idx}">${cardTranslationContent(x[3],!!x.slice(0,3).join('').trim(),true,false,w)}</div>${exampleQuickHTML()}
 </div>`;
}

function definitionTranslation(w,index=0){const m={"attempt":"пытаться сделать что-либо, особенно что-то трудное","maintain":"поддерживать что-либо в хорошем состоянии или на прежнем уровне","persuade":"добиться согласия человека с помощью доводов","reliable":"тот, на кого можно положиться; надёжный","discover":"впервые найти или обнаружить что-либо","improve":"сделать что-либо лучше","prepare":"подготовиться к чему-либо","notice":"осознать или заметить что-либо","share":"отдать часть чего-либо другому человеку","curious":"желающий узнать или изучить больше"};const raw=String(w.defRu||'');
 if(raw||w.definitionCredits){
  const value=raw.split('||')[index]?.trim()||'';
  if(!value||!w.ru)return value;
  const norm=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[.\s]+$/,'').trim();
  const copy=[w.ru,...String(w.ru).split(/\|\|| · /)].some(v=>norm(String(v))===norm(value));
  return copy&&readingCard(w)&&definitionPages(w)[index]?.split(/\s+/).length>=3?'':value;
 }
 return !index&&definitionPages(w)[0]===builtinDefinitions.get(w.id)?m[w.id]||'':''
}
const readingExample=(w,i)=>['h','o'].includes(window.WFReading?.origin(w,i));
function readingCard(w){
 return /harry[ ._-]+potter|the[ ._-]+office\b/i.test(w.ankiDeckName||'')||!!w.ex?.some((_,i)=>readingExample(w,i));
}
function translatedDefinitions(w,index,value){
 return definitionPages(w).map((_,i)=>i===index?value:definitionTranslation(w,i)).join(' || ').trim()
}
const OWN_EXAMPLE_VIS_KEY='wf_own_example_visibility',OWN_EXAMPLE_MODES_KEY='wf_own_example_modes';
let OWN_EXAMPLE_VIS='collapsed',OWN_EXAMPLE_MODES={learn:false,review:true};
try{const v=JSON.parse(devicePrefStorage().getItem(OWN_EXAMPLE_VIS_KEY)||'null');if(['expanded','collapsed'].includes(v))OWN_EXAMPLE_VIS=v;const modes=JSON.parse(devicePrefStorage().getItem(OWN_EXAMPLE_MODES_KEY)||'null');for(const mode of ['learn','review'])if(typeof modes?.[mode]==='boolean')OWN_EXAMPLE_MODES[mode]=modes[mode]}catch(_){}
function ownExampleEnabled(mode){return OWN_EXAMPLE_MODES[mode==='learn'?'learn':'review']}
function ownExampleMode(root){return root.dataset.studyMode||(root.querySelector('.learn-entry')?'learn':'review')}
function syncOwnExampleVisibility(root){const el=root?.querySelector('.own-example');if(!el)return;const mode=ownExampleMode(root);el.hidden=basicInterface()||!ownExampleEnabled(mode)||(mode==='learn'&&!root.classList.contains('answered-correctly'));if(el.hidden&&document.activeElement?.closest('.own-example')===el)document.activeElement.blur()}
function focusOwnExample(root,automatic=false){
 if(basicInterface()||!root?.isConnected||!root.closest('.scr')?.classList.contains('on')||!root.classList.contains('open')||root.classList.contains('practicing')||root.classList.contains('leaving')||$('#ovl').classList.contains('on')||document.querySelector('#sheet.card-popover')||!ownExampleEnabled(ownExampleMode(root))||(automatic&&OWN_EXAMPLE_VIS!=='expanded'))return false;
 const own=root.querySelector('.own-example'),input=own?.querySelector('.own-example-text');
 if(!own||own.hidden||!input||input.disabled)return false;
 own.open=true;input.focus();return document.activeElement===input;
}
function applyOwnExampleVisibility(){document.querySelectorAll('.own-example').forEach(el=>{el.open=OWN_EXAMPLE_VIS==='expanded';syncOwnExampleVisibility(el.closest('.wc'))})}
const VISUAL_ANSWER_KEY='wf_visual_answer_feedback';let VISUAL_ANSWER=true;
try{VISUAL_ANSWER=JSON.parse(devicePrefStorage().getItem(VISUAL_ANSWER_KEY)||'true')!==false}catch(_){}
function paintAnswerField(field,g,forms,synonyms=[],force=false){
 field.classList.remove('short','bad','ok','near','empty');
 if(g&&(force||VISUAL_ANSWER))field.classList.add(forms.includes(g)?'ok':synonyms.includes(g)?'near':forms.some(f=>f.startsWith(g))?'short':'bad');
}
const HELP_MODE_KEY='wf_help_mode';
let HELP_MODE='hint';
try{if(JSON.parse(devicePrefStorage().getItem(HELP_MODE_KEY))==='insert')HELP_MODE='insert'}catch(_){}
function helpAnswer(input,forms){
 // Preserve a trailing separator when another word follows it.
 const raw=input.value.trimStart().replace(/\s+/g,' '),g=raw.toLowerCase();
 const same=f=>{let i=0;while(i<g.length&&g[i]===f[i])i++;return i};
 const ref=forms.reduce((best,f)=>same(f)>same(best)?f:best);
 const value=ref===g.trimEnd()?raw.trimEnd():raw;
 return {value,g:value.toLowerCase(),ref,at:same(ref)};
}
function bindLetterHelp(button,input,hint,forms,display){
 let previous=null,count=0;
 input.addEventListener('input',()=>{previous=null;count=0});
 bindRecallHelp(button,input,hint,()=>{
  const {value,g,ref,at}=helpAnswer(input,forms),wrong=at<g.length;
  const repeated=previous===input.value;
  if((HELP_MODE==='insert'||(wrong&&repeated))&&g!==ref&&input.closest('.wc')?.dataset.answer!=='choice'){
   // Fix one position, keeping the rest of the answer and its casing.
   let skip=wrong?1:0,letter=ref[at]||'';
   if(wrong&&letter&&g.length<ref.length&&ref.slice(at+1).startsWith(g.slice(at)))skip=0;
   else if(wrong&&g.length>ref.length&&ref.slice(at)===g.slice(at+1))letter='';
   input.value=value.slice(0,at)+letter+value.slice(at+skip);
   input.setSelectionRange(at+letter.length,at+letter.length);
   input.dispatchEvent(new Event('input',{bubbles:true}));
   display(0);
   return;
  }
  count=repeated&&!wrong?Math.min(ref.length,count+1):1;
  previous=input.value;display(count);
 });
}
function answerHintHTML(g,ref,reveal=false){
 const vis=c=>c===' '?'␣':esc(c),prefix=ref.startsWith(g);let h='';
 for(let k=0;k<Math.max(g.length,ref.length);k++){
  if(k<g.length)h+=`<span style="color:var(--${g[k]===ref[k]?'ok':'bad'})">${vis(g[k])}</span>`;
  else if(reveal&&k<g.length+Number(reveal)&&prefix)h+=`<span style="color:var(--wa);text-decoration:underline">${vis(ref[k])}</span>`;
  else h+='<span style="color:var(--mu)">·</span>';
 }
 if(reveal&&!prefix){
  let at=0;while(g[at]===ref[at]&&at<g.length)at++;
  h+=' → <span style="color:var(--wa);text-decoration:underline">'+(ref[at]?vis(ref[at]):'⌫')+'</span>';
 }
 return h+` <span class="mu" style="letter-spacing:0;font-size:13px;font-weight:400">${ref.length} ${t('letters')}</span>`;
}
const KEYBOARD_HINTS_KEY='wf_keyboard_hints';let KEYBOARD_HINTS=false;try{KEYBOARD_HINTS=JSON.parse(devicePrefStorage().getItem(KEYBOARD_HINTS_KEY)||'false')===true}catch(_){}
const STUDY_INPUTS='.kbinput,.learn-input,.own-example-text,#writeText,#stCorrectText';
const AUTO_GROW_NATIVE=globalThis.CSS?.supports?.('field-sizing','content')===true;
function fitTextArea(el){if(AUTO_GROW_NATIVE||!el?.isConnected||!el.getClientRects().length)return;const cs=getComputedStyle(el);el.style.height='auto';el.style.height=Math.ceil(el.scrollHeight+(parseFloat(cs.borderTopWidth)||0)+(parseFloat(cs.borderBottomWidth)||0))+'px'}
function fitTextAreas(root=document){if(AUTO_GROW_NATIVE)return;root.querySelectorAll('textarea').forEach(fitTextArea)}
let fitFrame=0;function scheduleTextAreaFit(){if(AUTO_GROW_NATIVE||fitFrame)return;fitFrame=requestAnimationFrame(()=>{fitFrame=0;fitTextAreas()})}
if(!AUTO_GROW_NATIVE){document.addEventListener('input',e=>{if(e.target.tagName==='TEXTAREA')fitTextArea(e.target)});document.addEventListener('toggle',scheduleTextAreaFit,true);window.addEventListener('resize',scheduleTextAreaFit);if(typeof MutationObserver!=='undefined')new MutationObserver(scheduleTextAreaFit).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','open','hidden']})}
function applyKeyboardHints(root=document){root.querySelectorAll(STUDY_INPUTS).forEach(el=>{el.setAttribute('autocomplete','off');el.setAttribute('autocorrect',KEYBOARD_HINTS?'on':'off');el.setAttribute('spellcheck',String(KEYBOARD_HINTS));el.setAttribute('autocapitalize',KEYBOARD_HINTS&&el.tagName==='TEXTAREA'?'sentences':'off')})}
function keyboardHintAttrs(sentence=false){return `autocomplete="off" autocorrect="${KEYBOARD_HINTS?'on':'off'}" spellcheck="${KEYBOARD_HINTS}" autocapitalize="${KEYBOARD_HINTS&&sentence?'sentences':'off'}"`}
document.addEventListener('focusin',e=>{if(e.target.matches?.(STUDY_INPUTS))applyKeyboardHints(e.target.parentElement)});
const OWN_CHECK_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
function ownExampleHTML(w,mode){return `<details class="own-example" ${basicInterface()||!ownExampleEnabled(mode)||mode==='learn'?'hidden':''} ${OWN_EXAMPLE_VIS==='expanded'?'open':''} data-own-example="${esc(w.id)}"><summary title="${tx('Open and focus example','Открыть поле примера')} · Alt + Space (Alt + M)" aria-keyshortcuts="Alt+Space Alt+M">${tx('My example sentence','Мой пример предложения')}</summary><div class="own-example-input-row" data-check-state="unchecked"><textarea class="own-example-text" style="resize:none" ${keyboardHintAttrs(true)} maxlength="300" aria-label="${tx('Your example','Ваш пример')}" placeholder="${tx('Write or dictate a sentence…','Напишите или продиктуйте…')}"></textarea><div class="own-example-input-tools"><button type="button" class="pill own-example-check" aria-label="${tx('Check sentence','Проверить предложение')}">${OWN_CHECK_ICON}</button><button type="button" class="pill own-example-dictate" aria-label="${tx('Dictate text','Продиктовать текст')}" title="${tx('Dictate text without saving audio','Продиктовать текст без сохранения аудио')}" aria-pressed="false"><span class="own-example-dictate-icon" aria-hidden="true">${DICTATION_WAVE}</span><span class="own-example-dictate-label">${tx('Dictate','Диктовать')}</span></button></div></div><div class="own-example-check-state mu" role="status"></div><div class="own-example-diff" hidden aria-live="polite"></div><details class="own-example-explanation" hidden><summary>${tx('Why? · Corrections','Почему? · Исправления')}</summary><div class="own-example-explanation-body"></div></details><button type="button" class="pill own-example-undo" hidden>${tx('Undo fix','Отменить исправление')}</button><div class="own-example-actions" role="group" aria-label="${tx('Example actions','Действия с примером')}"><button type="button" class="pill own-example-add">${tx('+ Add to card','+ В карточку')}</button><button type="button" class="pill own-example-clear" aria-label="${tx('Clear all','Очистить всё')}" title="${tx('Clear all','Очистить всё')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg></button></div><p class="mu own-example-status" role="status"></p><p class="mu own-example-keys">${tx('Enter: check / fix · Ctrl + Enter: add · Shift + Space: dictate · Esc: close','Enter: проверить / исправить · Ctrl + Enter: добавить · Shift + Space: диктовка · Esc: свернуть')}</p></details>`}
function bindOwnExample(root,w){
 const box=root.querySelector('.own-example');if(!box)return;
 const q=s=>box.querySelector(s),input=q('.own-example-text'),check=q('.own-example-check'),dictation=q('.own-example-dictate'),add=q('.own-example-add'),clear=q('.own-example-clear'),diff=q('.own-example-diff'),statusEl=q('.own-example-status'),stateEl=q('.own-example-check-state'),row=q('.own-example-input-row'),explanation=q('.own-example-explanation'),why=q('.own-example-explanation-body'),undo=q('.own-example-undo');
 let suggested=null,checking=false,sequence=0,writing=false,checked='unchecked',textRecognition=null,textDictating=false,textDictationStopping=false,dictationTimer=null,requestTextStop=null,dictationRun=0,checkedText=null,suggestedFor=null,usedBasicFallback=false,undoValue=null;
 // Drafts are visit-local. Legacy saved drafts are left untouched for backup/recovery,
 // but are never restored into a new exercise.
 const report=(en,ru)=>{if(box.isConnected)statusEl.textContent=tx(en,ru)};
 const text=()=>input.value.trim();
 function buttons(){
  if((checkedText!==null&&checkedText!==input.value)||(suggestedFor!==null&&suggestedFor!==input.value)){sequence++;checkedText=suggestedFor=null;suggested=null;checked='unchecked';checking=false;diff.hidden=true;diff.replaceChildren()}
  const busy=writing||checking||textDictating;
  dictation.disabled=writing||checking;dictation.classList.toggle('on',textDictating);dictation.setAttribute('aria-pressed',String(textDictating));dictation.setAttribute('aria-label',textDictationStopping?tx('Cancel recognition','Отменить распознавание'):textDictating?tx('Stop dictation','Остановить диктовку'):tx('Dictate text','Продиктовать текст'));dictation.setAttribute('aria-busy',String(textDictationStopping));dictation.querySelector('.own-example-dictate-icon').innerHTML=textDictating?'■':DICTATION_WAVE;dictation.querySelector('.own-example-dictate-label').textContent=textDictationStopping?tx('Cancel','Отмена'):textDictating?tx('Stop','Стоп'):tx('Dictate','Диктовать');
  add.disabled=busy||!text();clear.disabled=busy;check.disabled=busy||!text();
  const action=suggested!==null?tx('Correct','Исправить'):tx('Check sentence','Проверить предложение');
  check.title=action+' · Enter';check.setAttribute('aria-label',action);check.innerHTML=suggested!==null?tx('Fix','Испр.'):OWN_CHECK_ICON;check.dataset.checkState=checked;
  row.dataset.checkState=checked;fitTextArea(input);
  stateEl.title=tx('Local check is limited, not a full grammar review','Локальная проверка ограничена, это не полная проверка грамматики');stateEl.textContent=checked==='ok'?(['grammar','gec'].includes(globalThis.WFLanguageEngine?.settings().grammar)&&!usedBasicFallback?tx('AI suggested no changes · not proof of correctness','ИИ не предложил изменений · это не гарантия правильности'):tx('Basic check: no issues found','Базовая проверка: ошибок не найдено')):checked==='issues'?tx('! Corrections suggested · tap Fix','! Есть исправления · нажмите «Испр.»'):checked==='missing'?tx('! Study word not detected','! Изучаемое слово не обнаружено'):checked==='checking'?tx('Checking…','Проверяем…'):tx('Not checked','Не проверено');
 }
 function resetSuggestion(){sequence++;checking=false;suggested=null;checkedText=suggestedFor=null;checked='unchecked';diff.hidden=true;diff.replaceChildren();explanation.hidden=true;explanation.open=false;why.replaceChildren();undoValue=null;undo.hidden=true;buttons()}
 function drawDiff(before,after){diff.replaceChildren();for(const part of WFGrammar.diff(before,after)){if(part.kind==='same')diff.append(document.createTextNode(part.text));else{const el=document.createElement(part.kind==='delete'?'del':'ins');el.textContent=part.text;diff.append(el)}}diff.hidden=false;why.replaceChildren();const notes=WFGrammar.explain?.(before,after)||[];const addNote=(text)=>{const p=document.createElement('p');p.textContent=text;why.append(p)};for(const n of notes){addNote(tx(n.en,n.ru));const p=document.createElement('p');for(const part of WFGrammar.diff(n.before,n.after)){if(part.kind==='same')p.append(document.createTextNode(part.text));else{const el=document.createElement(part.kind==='delete'?'del':'ins');el.textContent=part.text;p.append(el)}}why.append(p)}if(!notes.length)addNote(tx('AI suggestion. No verified grammar explanation is available; compare the texts before applying.','Предложение ИИ. Проверенного объяснения правила нет; сравните тексты перед исправлением.'));explanation.hidden=false;explanation.open=false}
 function cancelTextDictation(){const r=textRecognition;clearTimeout(dictationTimer);dictationRun++;textRecognition=null;textDictating=textDictationStopping=false;requestTextStop=null;cardRecorders.delete(cancelTextDictation);try{r?.abort()}catch(_){}buttons()}
 dictation.onclick=()=>{
  if(textDictating){requestTextStop?.();return}
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){report('Speech recognition unavailable in this browser.','Распознавание речи недоступно в этом браузере.');return}
  stopCardRecording();Microphone.reset();WFSpeech.stop();let r;try{r=new R()}catch(_){report('Speech recognition unavailable.','Распознавание речи недоступно.');return}
  const original=input.value,start=input.selectionStart??original.length,end=input.selectionEnd??start,run=++dictationRun;let last=original,received=false;
  textRecognition=r;textDictating=true;textDictationStopping=false;cardRecorders.add(cancelTextDictation);r.lang='en-US';r.continuous=!/Android/i.test(navigator.userAgent||'');r.interimResults=true;r.maxAlternatives=1;
  const valid=()=>run===dictationRun&&textRecognition===r&&root.isConnected&&box.isConnected&&!box.hidden&&box.open;
  const finish=(en,ru,abort=false)=>{if(run!==dictationRun||textRecognition!==r)return;clearTimeout(dictationTimer);textRecognition=null;textDictating=textDictationStopping=false;requestTextStop=null;cardRecorders.delete(cancelTextDictation);if(abort)try{r.abort()}catch(_){}buttons();report(en,ru)};
  const ready=()=>finish(received?'Dictation ready. Check the text before saving.':'No speech recognized. Try again.',received?'Диктовка готова. Проверьте текст перед сохранением.':'Речь не распознана. Попробуйте снова.');
  const timeout=()=>finish(received?'Recognition timed out. Recognized text was kept.':'Recognition timed out. Try again or check Language engine.',received?'Время ожидания истекло. Распознанный текст сохранён в поле.':'Распознавание не ответило. Повторите или проверьте Language engine.',true);
  const arm=(ms,fn)=>{clearTimeout(dictationTimer);dictationTimer=setTimeout(fn,ms)};
  const processing=()=>{if(!valid()||textDictationStopping)return;textDictationStopping=true;buttons();report('Recognizing… · tap Cancel to stop waiting.','Распознаём… · нажмите «Отмена», чтобы прекратить ожидание.');arm(r.isLocal?DICTATION_LIMITS.localStop:DICTATION_LIMITS.browserStop,timeout)};
  requestTextStop=()=>{if(!valid()){cancelTextDictation();return}if(textDictationStopping){finish('Cancelled. Recognized text was kept.','Отменено. Распознанный текст сохранён в поле.',true);return}processing();try{r.stop()}catch(_){timeout()}};
  r.onstart=()=>{if(!valid()||textDictationStopping)return;report(r.isLocal?'Recording locally · tap Stop to recognize.':'Speak English · tap again to finish.',r.isLocal?'Локальная запись · нажмите «Стоп» для распознавания.':'Говорите по-английски · нажмите ещё раз для завершения.');arm(DICTATION_LIMITS.listen,requestTextStop)};
  r.onprocessing=processing;
  r.onresult=e=>{if(!valid())return;if(input.value!==last){cancelTextDictation();return}const spoken=Array.from(e.results||[]).map(x=>x[0]?.transcript||'').join(' ').trim();if(!spoken)return;received=true;const left=original.slice(0,start),right=original.slice(end),prefix=left&&!/\s$/.test(left)?' ':'',suffix=right&&!/^\s|^[.,!?;:]/.test(right)?' ':'';last=(left+prefix+spoken+suffix+right).slice(0,300);input.value=last;resetSuggestion();if(!textDictationStopping)report('Listening…','Слушаю…')};
  r.onerror=e=>{if(!valid())return;finish('Recognition failed: '+(e.error||'unknown'),'Ошибка распознавания: '+(e.error||'неизвестно'),true)};
  r.onend=()=>{if(valid())ready();else if(textRecognition===r)cancelTextDictation()};
  buttons();report('Connecting microphone…','Подключение микрофона…');arm(DICTATION_LIMITS.start,timeout);
  try{r.start()}catch(_){finish('Could not start dictation.','Не удалось запустить диктовку.',true)}
 };
 box.addEventListener('toggle',()=>{if(!box.open&&textDictating)cancelTextDictation()});
 function resetDraft(){
  cancelTextDictation();input.value='';resetSuggestion();report('','');
 }
 box.resetOwnDraft=resetDraft;
 input.setAttribute('aria-keyshortcuts','Shift+Space Control+Space');
 input.title=tx('Shift + Space · Listen to my sentence / Ctrl + Space · Continue audio','Shift + Пробел · Слушать свой пример / Ctrl + Пробел · Продолжить озвучку');check.setAttribute('aria-keyshortcuts','Enter');add.setAttribute('aria-keyshortcuts','Control+Enter');add.title=tx('Add to card','Добавить в карточку')+' · Ctrl + Enter';
 box.addEventListener('keydown',e=>{
  if(e.isComposing||e.metaKey||e.altKey||e.defaultPrevented)return;
  const space=e.code==='Space'||e.key===' ';
  if(space&&e.target===input){
   e.stopPropagation();
   if(!e.ctrlKey&&!e.shiftKey)return;
   e.preventDefault();
   if(e.repeat||textDictating||writing)return;
   if(e.ctrlKey&&!e.shiftKey)root.studyAudio?.continueAudio();
   else if(e.shiftKey&&!e.ctrlKey&&text()){root.studyAudio?.cancelQueue();WFSpeech.stop();speak(text())}
   return;
  }
  let button=null;
  // Horizontal arrows keep the same card navigation/rating meaning even inside the example.
  if(!e.ctrlKey&&((!e.shiftKey&&['ArrowLeft','ArrowRight'].includes(e.key))||(e.shiftKey&&e.key==='ArrowLeft'))){
   e.preventDefault();e.stopPropagation();if(e.repeat||writing||checking||textDictating||root.classList.contains('leaving')||!root.classList.contains('open'))return;
   const scr=root.closest('.scr.on')?.id;if(!['learn','review'].includes(scr))return;
   const prev=$('#'+(scr==='learn'?'l':'r')+'prev');if(e.shiftKey&&prev.disabled)return;
   if(input.value.trim()&&!confirm(tx('Leave this card without adding your example?','Перейти с карточки, не сохранив свой пример?')))return;
   if(e.shiftKey)prev.click();else NAV[scr]?.[e.key==='ArrowLeft'?'left':'right']?.();return;
  }
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(textDictating){dictation.click();return}if(writing)return;box.open=false;root.querySelector('.word-play')?.focus({preventScroll:true});return}
  if(e.key==='Enter'&&e.ctrlKey&&!e.shiftKey)button=add;
  else if(e.key==='Enter'&&!e.ctrlKey&&!e.shiftKey&&e.target===input)button=check;

  if(button){e.preventDefault();e.stopPropagation();if(!e.repeat&&!button.disabled)button.click()}
 });
 buttons();
 input.addEventListener('compositionend',()=>{resetSuggestion()});input.addEventListener('change',()=>buttons());input.addEventListener('input',()=>{if(textDictating)cancelTextDictation();resetSuggestion();report('','')});
 check.onclick=async()=>{
  buttons();if(!text()||checking)return;
  if(suggested!==null){const next=suggested;if(!next.trim()||!/[a-z]/i.test(next)||!globalThis.WFLanguageEngine?.validCorrection?.(text(),next)&&globalThis.WFLanguageEngine?.validCorrection){resetSuggestion();report('Unsafe correction rejected. Original kept.','Небезопасное исправление отклонено. Исходный текст сохранён.');return}const original=input.value,notes=[...why.childNodes].map(n=>n.cloneNode(true)),wasOpen=explanation.open;input.value=next;resetSuggestion();why.append(...notes);explanation.hidden=!notes.length;explanation.open=wasOpen;undoValue={before:original,after:next};undo.hidden=false;report('Fixed','Исправлено');return}
  if(!globalThis.WFGrammar){report('Local grammar checker unavailable','Локальная проверка недоступна');return}
  const raw=input.value,before=text(),run=++sequence;checkedText=suggestedFor=null;checking=true;checked='checking';buttons();
  try{
   usedBasicFallback=false;let fallback=false;
   let reason='';let result=await WFGrammar.check(before,event=>{if(event.stage==='fallback'){fallback=true;reason=event.reason||''}});
   if(WFStudy.containsWord(before,w)&&!WFStudy.containsWord(result,w)){result=before;fallback=true;reason='Unsafe grammar correction rejected'}
   if(run!==sequence||!box.isConnected)return;if(input.value!==raw){resetSuggestion();return}
   checkedText=raw;usedBasicFallback=fallback;const unsafe=reason==='Unsafe grammar correction rejected';if(result!==before){suggested=result;suggestedFor=raw;checked='issues';drawDiff(before,result);if(unsafe)report('AI correction rejected · basic rules used.','Ответ ИИ отклонён · применены базовые правила.');else if(fallback)report('AI unavailable · basic rules used.','ИИ недоступен · применены базовые правила.');else report('','')}
   else{suggested=null;suggestedFor=null;checked=WFStudy.containsWord(before,w)?'ok':'missing';if(unsafe){checked='unchecked';report('Unsafe AI correction rejected. Original kept.','Некорректный ответ ИИ отклонён. Исходный текст сохранён.')}else if(fallback)report('AI unavailable · basic rules used.','ИИ недоступен · применены базовые правила.');else report('','')}
  }catch(e){if(run===sequence){checked='unchecked';e?.name==='TimeoutError'?report('29 s limit reached. Try Basic offline rules.','Лимит 29 с. Попробуйте Basic offline rules.'):report('Check failed. Try again.','Проверка не удалась. Повторите попытку.')}}
  finally{if(run===sequence){checking=false;buttons()}}
 };

 undo.onclick=()=>{if(undoValue&&input.value===undoValue.after){input.value=undoValue.before;resetSuggestion();report('Original restored','Исходный текст восстановлен')}else{undo.hidden=true;undoValue=null}};
 clear.onclick=()=>{if(confirm(tx('Clear this draft? Existing card examples will stay.','Очистить черновик? Примеры карточки останутся.')))resetDraft()};
 add.onclick=async()=>{
  buttons();const sentence=clean(text()).replace(/\*/g,''),sp=splitSentence(sentence,w);
  if(!sentence||!sp||!WFStudy.containsWord(sentence,w)){report(t('needWordIn',w.stem),t('needWordIn',w.stem));input.focus();return}
  if(suggested!==null){report('Accept the correction or edit the draft first.','Сначала примите исправление или отредактируйте черновик.');return}
  if(w.ex.some(x=>x.slice(0,3).join('').trim()===sentence)){report('This example is already in the card.','Этот пример уже есть в карточке.');return}
  const dest=newExampleKey(w.id),next={...w,ex:[...w.ex,[...sp,'',null,dest]]};
  writing=true;buttons();
  try{
   if(!saveUser(next))return;
   Object.assign(w,next);
   const savedSentences=new Set(sentenceFavorites);savedSentences.add(dest);if(storeJSON(SENTENCE_FAV_KEY,[...savedSentences]))sentenceFavorites=savedSentences;
   const desktop=matchMedia('(hover: hover) and (pointer: fine)').matches;
   const active=root.isConnected&&root.closest('.scr')?.classList.contains('on');
   resetDraft();updateRecordingCount();redrawCards();renderHome();renderBlocks();toast(tx('Example added to card','Пример добавлен в карточку'));
   if(desktop&&active){const fresh=document.querySelector('.scr.on .own-example');if(fresh?.dataset.ownExample===w.id&&!fresh.hidden){fresh.open=true;fresh.querySelector('.own-example-text')?.focus({preventScroll:true})}}
  }catch(e){report('Could not add the example; your draft is kept.','Не удалось добавить пример; черновик сохранён.')}
  finally{writing=false;buttons()}
 };
}

function duplicateCardReport(words=W){
 const groups=new Map();
 for(const w of words){const key=String(w.en||w.stem||'').normalize('NFKC').trim().toLowerCase().replace(/^to\s+/,'').replace(/\s+/g,' ');if(!key)continue;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(w)}
 const duplicates=[...groups].filter(([,cards])=>cards.length>1).map(([word,cards])=>({word,count:cards.length,cards:cards.map(w=>({id:w.id,deck:L.en.blockNames[w.block]||'',word:w.en}))}));
 return {total:words.length,duplicateWords:duplicates.length,duplicateCards:duplicates.reduce((n,g)=>n+g.count,0),extraCards:duplicates.reduce((n,g)=>n+g.count-1,0),groups:duplicates};
}
window.WordSkillDuplicateReport=()=>duplicateCardReport();
function showCardDecks(w,fromInfo=false){
 const names=t('blockNames'),selected=new Set(cardBlocks(w)),sh=$('#sheet');
 WFSpeech.stop();restoreSheet();
 const other=W.filter(c=>c.id!==w.id&&c.stem.toLowerCase()===w.stem.toLowerCase());
 const row=i=>`<label class="srow"><span style="overflow-wrap:anywhere">${esc(names[i])}${i===w.block?' · '+tx('Primary','Основная'):''}</span><input type="checkbox" data-link-index="${i}" ${selected.has(i)?'checked':''} ${i===w.block?'disabled':''}></label>`;
 const available=names.map((n,i)=>n&&i>=3&&!selected.has(i)?row(i):'').join('');
 sh.innerHTML=`<h2>${tx('Card decks','Колоды карточки')}</h2>
 <p class="mu">${tx('One progress record and shared audio','Общий прогресс и озвучка')}</p>
 <div class="sbox">${[...selected].filter(i=>names[i]).map(row).join('')}</div>
 ${available?'<details><summary class="srow">'+tx('Add to a deck','Добавить в подборку')+'</summary>'+available+'</details>':''}
 ${other.length?'<details><summary class="srow">'+tx('Separate cards with this spelling','Отдельные карточки с тем же написанием')+' · '+other.length+'</summary>'+other.map(c=>'<p class="mu">'+esc(cardBlocks(c).map(i=>names[i]).join(' · '))+'</p>').join('')+'</details>':''}
 <p role="status" id="linkStatus"></p><div class="wf-data-actions"><button class="pill" id="sCancel">${tx('Close','Закрыть')}</button><button class="pill" id="saveLinks">${tx('Save links','Сохранить связи')}</button></div>`;
 const finish=()=>fromInfo?openWordInfo(w):closeSheet();
 $('#sCancel').onclick=finish;
 $('#saveLinks').onclick=async e=>{
  const button=e.currentTarget,notice=$('#linkStatus');
  try{
   button.disabled=true;
   const indices=[...sh.querySelectorAll('[data-link-index]:checked')].map(x=>Number(x.dataset.linkIndex));
   w.linkedBlocks=await WFImports.setLinks(w,indices);
   if(USERW[w.id])USERW[w.id].linkedBlocks=w.linkedBlocks;
   else if(!w.importBlock)USERW[w.id]=w;
   document.querySelectorAll('[data-card-decks]').forEach(b=>{if(b.dataset.cardDecks===w.id)b.outerHTML=cardSourceHTML(w)});
   renderBlocks();renderHome();if(button.isConnected)finish();
  }catch(err){notice.textContent=String(err.message||err);button.disabled=false}
 };
 $('#ovl').classList.add('on');sh.scrollTop=0;
}
document.addEventListener('click',e=>{
 const b=e.target.closest?.('[data-card-decks]');if(!b)return;
 e.preventDefault();e.stopPropagation();
 const w=W.find(c=>c.id===b.dataset.cardDecks);
 if(w)showCardDecks(w,!!b.closest('.vocab-word-detail'));
},true);
function cardSourceHTML(w){
 const active=SEL.has(w.block)?w.block:cardBlocks(w).find(i=>SEL.has(i))??w.block;
 const full=String(t('blockNames')[active]||'').replace(/^Anki\s*·\s*/i,'').trim();if(!full)return '';
 const root=full.split('::')[0].trim();
 let short=/4000\s+essential\s+english\s+words?/i.test(root)?'4000 EEW':/new\s+general\s+(?:service|english)|\bNGSL\b/i.test(root)?'NGSL':/harry\s+potter/i.test(root)?'Harry Potter':root;
 if(short.length>18)short=short.slice(0,17)+'…';
 const extra=cardBlocks(w).length-1;
 return '<button type="button" class="pill card-source" data-card-decks="'+esc(String(w.id||'')).replace(/"/g,'&quot;')+'" title="'+esc(full).replace(/"/g,'&quot;')+'" style="margin:0;padding:4px 7px;font-size:10px;line-height:1.2;max-width:112px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;pointer-events:auto;background:var(--s1);color:var(--mu);border:1px solid var(--ln)">'+ (extra?'+'+extra+' · ':'')+esc(short)+'</button>';
}

function cardHTML(w,mode,recall=false,secondKnown=false){
 const learnLeft=recall?tx('I got it','Запомнил'):tx('I already know','Уже знаю');
 const learnRight=recall?tx('Show again','Показать ещё'):t('startLearningWord');
 const learning=mode==='learn'||recall;
 const ex=w.ex.map((x,i)=>exampleHTML(x,i,w)).join('');
 const synonyms=[...new Set((Array.isArray(w.syn)?w.syn:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim()))].filter(s=>!WFStudy.containsWord(s,w));const synonymsHTML=synonyms.length?`<p class="card-synonyms${mode==='learn'?' hid':''}"><span>${tx('Synonyms','Синонимы')}:</span> ${esc(synonyms.join(' · '))}</p>`:'';
 // Only the first encounter shows the word before the definition.
 const wordBlock=`<div class="hid wordblock"><div class="word-heading"><div class="word-title"><div class="word-label"><button class="arrow trword" type="button" aria-label="${t('translation')}" aria-expanded="false">▾</button><div class="word-text-group"><button type="button" class="big word-play">${esc(w.en)}</button>${w.tr?`<p class="mu transcription transcription-compact">${esc(w.tr)}</p>`:''}</div>${starHTML(w,true)}</div><div class="word-actions"><div class="rbox"></div><button class="pill playall word-playall" type="button" aria-pressed="false">${tx('▶ Continue audio','▶ Продолжить')}</button></div></div></div><div class="word-translation" data-card-translation="word">${wordTranslationHTML(w.ru,!!w.en)}</div>${w.tr?`<p class="mu transcription transcription-after">${esc(w.tr)}</p>`:''}</div>`;
 return `<div class="card wc" data-study-mode="${learning?'learn':'review'}"><div class="card-meta"><span class="pill card-status">${state(w).deferredUntil?dueText(w):t('st_'+status(w))}</span>${cardSourceHTML(w)}</div><div class="card-tools"><button type="button" class="study-image-button" title="${tx('Edit image','Изменить картинку')}" aria-label="${tx('Edit image','Изменить картинку')}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.6"/><path d="m4 18 5-5 3 3 4-5 5 5"/></svg></button><button type="button" class="card-edit" data-edit-card="${learning?'learn':'review'}" aria-label="${t('menuEdit')}" title="${t('menuEdit')}" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/></svg></button></div>
  ${cardImageHTML(w)}
  ${mode==='learn'?wordBlock:''}
  <div class="defrow${definitionPages(w).length>1?' defrow-multi':''}"><button type="button" class="arrow trdef" aria-label="${t('translation')}" aria-expanded="false">▾</button><button type="button" class="def definition-play" title="${tx('Listen to the definition','Прослушать определение')}">${definitionHTML(w)}</button><div class="defaudio"></div></div>${definitionPages(w).length>1?`<div class="definition-pages"><button type="button" class="pill" data-def-prev aria-label="${tx('Previous meaning','Предыдущее значение')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button><span class="mu" aria-live="polite"></span><button type="button" class="pill" data-def-next aria-label="${tx('Next meaning','Следующее значение')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></div>`:''}<div class="def-translation" data-card-translation="definition">${cardTranslationContent(definitionTranslation(w),!!w.def)}</div><div class="sense-credit">${definitionCreditHTML(w.definitionCredit,true)}</div>
  <div class="inline-definition"></div>
  ${ex}
  ${synonymsHTML}
  <div class="entry closedonly">
    <div class="kbfield"><input type="text" class="kbinput" placeholder="${tx('Try writing from memory','Попробуйте написать по памяти')}" aria-label="${tx('Write the word from memory','Напишите слово по памяти')}" ${keyboardHintAttrs()}><button type="button" class="answer-check kbcheck" aria-label="${t('check')}">${CHECK}</button></div>
    <div class="entryrow answer-actions"><div class="answer-tools"><button class="pill helpbtn">${t('helpBtn')}</button>${mode==='review'?`<button type="button" class="pill choosebtn" data-answer="choice" aria-pressed="false"><span class="answer-mode-label">${tx('Choose','Выбрать')}</span></button>`:''}<button class="mic" aria-label="${tx('Dictate an answer','Ввести ответ голосом')}">${MIC}</button></div><button class="pill showbtn">${t('showWord')}</button></div>
    ${mode==='review'?'<div class="answer-choices" hidden></div><p class="mu choice-note" hidden></p>':''}<span class="mu attempts">${t('attempts',3)}</span>
    <p class="kbmsg"></p><p class="helphint"></p>
  </div>
  ${mode==='learn'?`<div class="learn-entry"><div class="kbfield"><input id="learnMemory" class="learn-input" type="text" ${keyboardHintAttrs()} placeholder="${tx('Try writing from memory','Попробуйте написать по памяти')}" aria-label="${tx('Write the word from memory','Напишите слово по памяти')}" title="${tx('Enter: check · Esc: playback shortcuts','Enter: проверить · Esc: управление озвучкой')}"><button type="button" class="answer-check learn-check" aria-label="${t('check')}">${CHECK}</button></div><div class="answer-actions"><div class="answer-tools"><button class="pill learn-help" title="${t('helpBtn')} · Ctrl + Enter" aria-keyshortcuts="Control+Enter">${t('helpBtn')}</button></div><button class="pill learn-show" hidden>${t('showWord')}</button></div><p class="learn-hint helphint" role="status"></p><p class="learn-feedback kbmsg" role="status"></p></div>`:''}
  <div class="recall-result" hidden><div class="recall-success" role="status"><span aria-hidden="true">✓</span><div><strong class="recall-answer"></strong><span class="recall-caption">${t('msgCorrect')}</span></div></div><button type="button" class="pill try-again">${tx('Try again','Попробовать ещё раз')}</button></div>
  <div class="hid" style="margin-top:14px">${mode==='learn'?'':wordBlock}
  ${ownExampleHTML(w,learning?'learn':'review')}
  ${learning?`<div class="two"><button class="btn nx">${learnLeft}</button><button class="btn g nx">${learnRight}</button></div>`:`<div class="four"><button class="nx">${t('rateEasy')}</button><button class="nx">${t('rateGood')}</button><button class="nx">${t('rateHard')}</button><button class="nx">${t('rateForgot')}</button></div><details class="review-known"><summary>${tx('Already know','Уже знаю')}</summary><button type="button" class="btn g review-defer">${secondKnown?tx('Retire card · no more reviews','Выучено · больше не показывать'):tx('Review in 6 months','Повторить через 6 месяцев')}</button></details>`}</div>
  <div class="stamp stampL">${learning?learnLeft:t('rateGood')}</div><div class="stamp stampR${mode==='learn'?' positive':' hard'}">${learning?learnRight:t('rateHard')}</div></div>`;
}

function attachSwipe(el,onLeft,onRight,canAdvance=()=>true,onLeave=()=>{}){
 let sx=0,sy=0,dx=0,dragging=false,busy=false,pointer=null,raf=0,width=0;
 const stL=el.querySelector('.stampL'),stR=el.querySelector('.stampR');
 const reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 function position(){const r=el.getBoundingClientRect(),m=el.closest('main')?.getBoundingClientRect()||r;width=r.width||el.offsetWidth||360;const y=m.top+m.height*2/3-r.top;for(const s of [stL,stR])s.style.top=clamp(y,24,Math.max(24,r.height-64))+'px'}
 function paint(){raf=0;if(!dragging)return;const x=dx,angle=clamp(x/width*5,-3,3);el.style.transform=reduced()?'none':`translate3d(${x}px,0,0) rotate(${angle}deg)`;stL.style.opacity=clamp(-x/90,0,1);stR.style.opacity=clamp(x/90,0,1)}
 function stopFrame(){if(raf){cancelAnimationFrame(raf);raf=0}}
 function release(){const id=pointer;pointer=null;try{if(id!==null&&el.hasPointerCapture?.(id))el.releasePointerCapture(id)}catch(_){}}
 function run(dir,callback,label){if(busy||!el.isConnected||!canAdvance())return;busy=true;const wasDragging=dragging;stopFrame();dragging=false;release();if(!wasDragging)position();const stamp=dir<0?stL:stR,other=dir<0?stR:stL,oldLabel=stamp.textContent;if(label)stamp.textContent=label;other.style.opacity=0;stamp.style.opacity=1;el.classList.remove('returning','swipe-enter');el.classList.add('leaving');onLeave();
  const motion=!reduced(),duration=motion?240:0,delay=motion&&!wasDragging?45:0;
  // Finish from the last displayed position, not from a fixed 650px trajectory.
  const finish=()=>{if(!el.isConnected)return;const parent=el.parentElement;callback();if(el.isConnected){busy=false;el.classList.remove('leaving');el.style.transition='';el.style.transform='';el.style.opacity='';el.style.willChange='';stL.style.opacity=stR.style.opacity=0;stamp.textContent=oldLabel}else if(motion){const next=parent?.querySelector('.wc');if(next){next.style.setProperty('--swipe-entry-x',dir<0?'24px':'-24px');next.classList.add('swipe-enter');next.addEventListener('animationend',()=>next.classList.remove('swipe-enter'),{once:true})}}};
  const fly=()=>{if(!el.isConnected)return;el.style.willChange='transform, opacity';el.style.transition=motion?'transform 240ms cubic-bezier(.22,.65,.36,1), opacity 240ms ease-out':'none';el.style.transform=motion?`translate3d(${dir*(width+60)}px,0,0) rotate(${dir*4}deg)`:'none';el.style.opacity=motion?'0.65':'1';setTimeout(finish,duration)};
  if(delay)setTimeout(fly,delay);else fly();
 }
 let exampleStart=null,blockClickUntil=0;
 el.addEventListener('click',e=>{if(Date.now()<blockClickUntil&&e.target.closest('.example-play')){e.preventDefault();e.stopImmediatePropagation()}},true);
 function start(e){if(busy||dragging||!canAdvance()||e.button>0||e.isPrimary===false||e.target.closest('button:not(.example-play),input,textarea,a,summary,details,select,label,[contenteditable=true],.inline-definition,.example-quick-editor,.example-quick-confirm,.example-quick-actions')||(EXAMPLE_ACTION_MODE==='swipe'&&e.target.closest('.ex[data-idx]')))return;
 exampleStart=e.target.closest('.example-play');
 el.classList.remove('returning','swipe-enter');dragging=true;pointer=e.pointerId??null;dx=0;sx=e.clientX;sy=e.clientY;position();el.style.transition='none';el.style.willChange='transform';if(exampleStart)return;try{el.setPointerCapture?.(e.pointerId)}catch(_){}}
 function move(e){if(!dragging||(pointer!==null&&e.pointerId!==pointer))return;dx=e.clientX-sx;const dy=e.clientY-sy;if(Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>12){cancel();return}if(exampleStart){
  if(Math.abs(dx)<10)return;
  blockClickUntil=Date.now()+350;exampleStart=null;
  try{el.setPointerCapture?.(pointer)}catch(_){}
 }if(!raf)raf=requestAnimationFrame(paint)}
 function cancel(){if(!dragging||busy)return;stopFrame();dragging=false;release();dx=0;el.style.transition=reduced()?'none':'transform 200ms cubic-bezier(.22,.8,.36,1)';el.style.transform='';el.style.willChange='';stL.style.opacity=stR.style.opacity=0}
 function end(e){if(!dragging||(pointer!==null&&e.pointerId!==pointer))return;dx=e.clientX-sx;const dy=e.clientY-sy;if(exampleStart&&Math.abs(dx)>12)blockClickUntil=Date.now()+350;if(Math.abs(dx)>=Math.max(70,Math.min(110,width*.24))&&Math.abs(dx)>Math.abs(dy)){stopFrame();paint();run(dx>0?1:-1,dx>0?onRight:onLeft)}else cancel()}
 el.addEventListener('pointerdown',start);el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);el.addEventListener('pointercancel',cancel);el.addEventListener('lostpointercapture',e=>{if(e.target===el)cancel()});
 return {run,isBusy:()=>busy};
}

L.en.emptyReview='No reviews due now. Words return on their scheduled dates.';L.ru.emptyReview='Сейчас нет слов к повторению. Они появятся в назначенный день.';
const NAV={};
// Keep short queues segmented. Long queues need only one progress track.
function paintStudySteps(track,done,total){
 const count=total>48?1:total;
 if(track.childElementCount!==count){
  const nodes=Array.from({length:count},()=>document.createElement('i'));
  track.replaceChildren(...nodes);
 }
 track.setAttribute('role','progressbar');
 track.setAttribute('aria-label',tx('Session progress','Прогресс занятия'));
 track.setAttribute('aria-valuemin','0');
 track.setAttribute('aria-valuemax',String(total||1));
 track.setAttribute('aria-valuenow',String(done));
 if(total>48){
  const bar=track.firstElementChild;
  bar.classList.remove('d');
  if(!bar.firstChild){
   const fill=document.createElement('span');
   fill.style.cssText='display:block;height:100%;border-radius:inherit;background-color:var(--ac)';
   bar.append(fill);
  }
  bar.firstChild.style.width=(100*done/total)+'%';
 }else{
  if(count===1)track.firstElementChild.replaceChildren();
  for(let k=0;k<count;k++)track.children[k].classList.toggle('d',k<done);
 }
}
function restoreStudyQueue(ids,mode){
 const selected=new Map();
 for(const w of studyPool(mode))if(!selected.has(w.id))selected.set(w.id,w);
 return ids.every(id=>selected.has(id))?ids.map(id=>selected.get(id)):null;
}
function deck(steps,box,mode,screenId){
 let i=0,highWater=0,queue=null,reviewSource='review',started=false,pending=null,reviewEdits=Object.create(null);
 let visits=[],restoredRecallOnLoad=false,recallAwayAt=null;
 const recallGrace=5*60*1000;
 const sessionKey='wf_session_'+mode;
 try{
  const x=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem(sessionKey)||'null');
  const restored=x&&Array.isArray(x.ids)&&Number.isInteger(x.i)&&x.i>=0&&x.i<x.ids.length&&restoreStudyQueue(x.ids,mode);
  if(restored){if(mode==='learn'&&Array.isArray(x.visits))visits=x.visits;queue=restored;i=x.i;highWater=Math.max(i,Math.min(queue.length,Number(x.highWater)||0));reviewSource=x.source==='manual'?'manual':'review';started=true;if(mode==='review'){
   // Older sessions keyed corrections by word ID. New sessions key by encounter,
   // so a word becoming due again receives a new FSRS review, not a correction.
   if(x.reviewEditsByIndex&&typeof x.reviewEditsByIndex==='object')reviewEdits=Object.assign(Object.create(null),x.reviewEditsByIndex);
   else for(let k=0;k<highWater;k++){const record=x.reviewEdits?.[queue[k].id];if(record)reviewEdits[k]=record}
  }pending=mode==='review'&&i<highWater&&!reviewEdits[i]?null:x.ui||null;recallAwayAt=Number.isFinite(x.recallAwayAt)?x.recallAwayAt:null;restoredRecallOnLoad=!!pending?.success&&(recallAwayAt===null||Date.now()-recallAwayAt>=recallGrace||Date.now()<recallAwayAt)}}catch(e){}
 if(!queue)queue=queueFor(mode);
 else if(mode==='learn'){
  // Progress sync may introduce pending recalls absent from this device's session.
  const scheduled=new Set(queue.slice(i));
  const missing=studyPool('learn').filter(w=>PROG[w.id]?.learnPending&&!scheduled.has(w));
  if(missing.length)queue.splice(Math.max(i+1,highWater),0,...missing);
 }
 let inputTimer;
 function save(){clearTimeout(inputTimer);if(!started)return true;const ui=NAV[screenId]?.capture?.();return storeJSON(sessionKey,{ids:queue.map(w=>w.id),i,highWater,source:reviewSource,ui,recallAwayAt,...(mode==='review'?{reviewEditsByIndex:reviewEdits}:{visits})});}
 // Only pending encounters count as queued. Previously graded words may
 // become due again (including within this very session).
 function appendDueReviews(){
  if(mode!=='review'||reviewSource!=='review')return false;
  const scheduled=new Set(queue.slice(Math.max(highWater,i)).map(w=>w.id));
  const due=queueFor('review').filter(w=>!scheduled.has(w.id));
  if(!due.length)return false;
  queue.push(...due);return true;
 }
 function refreshDue(){
  if(!started||mode!=='review'||reviewSource!=='review'||!$('#review.on')||document.hidden||restoringBackup||document.querySelector('#ovl.on,dialog[open],#sheet.card-popover'))return false;
  const learnButton=$(box).querySelector('#reviewToLearn');if(learnButton){const label=reviewLearnLabel();if(learnButton.textContent!==label)learnButton.textContent=label}
  if(!appendDueReviews())return false;
  // Appending never rebuilds the active card, stops playback or loses a draft.
  if(!$(box).querySelector('.wc'))draw();
  else paintStudySteps($(steps),i,queue.length);
  save();return true;
 }
 // Session IDs can outlive a change of schedule. Never drop a past grade
 // being corrected with Back, or an explicitly requested early review.
 function discardStaleReviews(){
  if(mode!=='review'||reviewSource!=='review'||i<highWater)return false;
  const now=Date.now();
  let end=i;
  while(end<queue.length){
   const id=queue[end].id;
   if(reviewEdits[end]||(WFStudy.isDue(PROG[id],now)&&(!HIDE_LEARNED||!learned(queue[end]))))break;
   end++;
  }
  if(end===i)return false;
  queue.splice(i,end-i);
  pending=null;
  return true;
 }
 function resume(){
  const appended=appendDueReviews(),changed=discardStaleReviews();
  if(!started||i>=queue.length)restart();
  else if(changed||!$(box).querySelector('.wc'))draw();
  else{if(appended)paintStudySteps($(steps),i,queue.length);$(box).querySelector('.wc')?.studyAudio?.start()}
  started=true;save();
 }

 const prevBtn=$(screenId==='learn'?'#lprev':'#rprev');
 prevBtn.onclick=()=>{if(i>0&&!$(box).querySelector('.leaving')){i--;pending=null;draw(mode!=='review');save();$(box).firstElementChild.classList.add('returning')}};
 function reviewBaseline(w){return WFStudy.reviewBase(PROG[w.id],reviewEdits[i])}
 function reviewTime(w){return reviewEdits[i]?.deferredAt||WFStudy.read(PROG[w.id]).last}
 function gradeReview(w,st){
  const correction=i<highWater||!!reviewEdits[i],base=correction?reviewBaseline(w):WFStudy.read(PROG[w.id]);
  if(!base){toast(tx('Previous rating cannot be safely changed; it was saved before this update or changed elsewhere.','Предыдущую оценку нельзя безопасно изменить: она сохранена до обновления или изменена на другом устройстве.'));return 'unchanged'}
  const at=correction?reviewTime(w):Date.now();
  const rated=st==='defer'?WFStudy.deferKnown(base,at):WFStudy.rate(base,st,at,{source:reviewSource});
  const record=WFStudy.reviewRecord(base,rated);
  if(!record){if(correction)toast(tx('Previous rating was kept.','Предыдущая оценка сохранена.'));return 'unchanged'}
  const next={...PROG,[w.id]:rated};
  if(!storeJSON(PKEY,next))return false;
  PROG=next;vocabularyDirty=true;reviewEdits[i]=record;return true;
 }
 function advanceLearn(cur,st){
  const visit=visits[i]?.id===cur.id?visits[i]:null,current=PROG[cur.id];
  if(visit?.action===st)return true;
  // Back replaces this encounter, including any later attempts on the same word.
  const latest=visit&&visits.findLast(v=>v?.id===cur.id);
  if(latest&&latest.stamp!==learnStamp(current))return true;
  const base=visit?visit.before:current;
  const graded=WFStudy.learnStep(base,st);
  const next={...PROG,[cur.id]:graded};
  if(!storeJSON(PKEY,next))return false;
  PROG=next;
  visits[i]={id:cur.id,before:base,action:st,stamp:learnStamp(graded)};
  if(visit){
   for(let j=queue.length-1;j>i;j--)if(queue[j].id===cur.id){
    queue.splice(j,1);visits.splice(j,1);if(j<highWater)highWater--;
   }
  }
  if(st==='familiar'){
   const daily=dailyState();
   if(daily.ids.includes(cur.id)){
    DAILY={...daily,ids:daily.ids.filter(id=>id!==cur.id)};
    storeJSON('wf_daily_learn',DAILY);
   }
   toast(dueText(cur));
  }else{
   if(!base?.seen||base.deferredUntil)markDailyLearn(cur);
   if(st==='again'){
    // Keep at most one future encounter, a few cards away when possible.
    const pos=Math.max(i+1,highWater);
    if(queue.indexOf(cur,pos)===-1)queue.splice(pos+3,0,cur);
   }
  }
  finishNext(cur);refreshProgressViews();return true;
 }
 function learnStamp(p){return JSON.stringify([p?.last,p?.introducedAt,p?.due,p?.history?.length,p?.learnPending,p?.masteredAt])}
 function advance(msg,st){
  const cur=queue[i];if(!cur||!$(box).querySelector('.wc.open'))return;
  if(mode==='learn'){if(!advanceLearn(cur,st))return}
  else{
   const result=gradeReview(cur,st);if(!result)return;
   if(result==='unchanged')msg=null;
   else if(st==='defer'){finishNext(cur);msg=dueText(cur)}
  }
  if(msg)toast(msg);
  i++;highWater=Math.max(highWater,i);pending=null;draw(true);save();
 }
 function restart(){visits=[];pending=null;started=true;reviewSource='review';queue=queueFor(mode);i=0;highWater=0;reviewEdits=Object.create(null);draw();save()}
 function reveal(root,w){
   root.classList.add('open');
   voiceRow(root.querySelector('.rbox'),'w:'+w.id,w.stem);
   root.querySelector('.rbox .vplay').hidden=true;
   bindAudioText(root.querySelector('.word-play'),root.querySelector('.rbox'),'w:'+w.id,true);
   root.querySelectorAll('.ex').forEach((exEl,idx)=>{
     const slot=exEl.querySelector('.ex-audio');slot.classList.add('open');
     slot.innerHTML='<div class="vv"></div>';
     const x=w.ex[idx];
     voiceRow(slot.querySelector('.vv'),exampleKey(w,idx),x[0]+x[1]+x[2],x[4]);
     const play=slot.querySelector('.vplay'),sentence=exEl.querySelector('.example-play');sentence.disabled=false;bindAudioText(sentence,slot.querySelector('.vv'),exampleKey(w,idx));play.hidden=true;
   });
 }
 function draw(cardTransition=false,skipAutoplay=false){
  clearExampleUndo(screenId);clearVoiceUndo(screenId);appendDueReviews();discardStaleReviews();
  if(mode==='learn'&&i>=highWater){
   // A saved queue may predate progress from another device.
   while(i<queue.length){
    const w=queue[i],p=PROG[w.id];
    if(!p||p.learnPending||!state(w).seen||(NEXT.includes(w.id)&&!learned(w))||(i===0&&reviewSource==='manual'))break;
    queue.splice(i,1);pending=null;
   }
   if(dailyCount()>=dailyLimit()&&!PROG[queue[i]?.id]?.learnPending){
    const waiting=queue.findIndex((w,k)=>k>i&&PROG[w.id]?.learnPending);
    if(waiting>i){queue.splice(i,0,...queue.splice(waiting,1));pending=null}
   }
  }
  if(document.querySelector('.scr.on')?.id===screenId)scheduleAhead();const previous=$(box).querySelector('.wc');previous?.querySelector('.own-example')?.resetOwnDraft?.();if(!KEEP_MORE)closeMore();if(document.querySelector('#sheet.card-popover'))closeSheet();if(document.querySelector('.scr.on')?.id===screenId){stopCardRecording();if(mode==='review'&&cardTransition)leaveReviewCard(previous);else{previous?.studyAudio?.cancelQueue();reviewCarry=null;WFSpeech.stop()}}prevBtn.disabled=i===0;if(mode==='review')paintStudySteps($(steps),i,queue.length);
  const dailyEl=$('#ldaily');if(dailyEl){if(mode==='learn'){const count=dailyCount(),limit=dailyLimit(),pct=Math.min(100,Math.round(count/limit*100));dailyEl.innerHTML=`<div class="daily-head"><span>${tx('Today','Сегодня')}</span><b>${count} / ${limit}</b></div><div class="daily-bar" role="progressbar" aria-valuenow="${count}" aria-valuemin="0" aria-valuemax="${limit}"><i style="width:${pct}%"></i></div>`;dailyEl.hidden=false}else dailyEl.hidden=true}
  if(mode==='learn'&&i>=highWater&&i<queue.length&&(!state(queue[i]).seen||state(queue[i]).deferredUntil)&&dailyCount()>=dailyLimit()){NAV[screenId].capture=null;NAV[screenId].left=NAV[screenId].right=null;$(box).innerHTML=`<div class="card daily-done"><h2>${tx('Daily goal reached','Дневная цель достигнута')}</h2><p class="mu">${tx('You started ','Вы начали изучать ')}${dailyCount()} ${tx('new words today. Familiar words are not counted.','новых слов сегодня. Уже знакомые слова не учитываются.')}</p><div class="daily-amount"><label for="dailyAmount">${tx('Extra words','Дополнительные слова')}</label><div class="daily-stepper"><button type="button" class="daily-step" id="dailyLess" aria-label="${tx('One fewer word','На одно слово меньше')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button><input id="dailyAmount" type="number" inputmode="numeric" min="1" max="100" step="1" value="5"><button type="button" class="daily-step" id="dailyPlus" aria-label="${tx('One more word','На одно слово больше')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button></div></div><button class="btn" id="dailyMore">${tx('Add 5 more words','Добавить ещё 5 слов')}</button><button class="btn g" id="dailyReview">${tx('Go to Review','Перейти к повторению')}</button></div>`;const amount=$('#dailyAmount'),more=$('#dailyMore'),less=$('#dailyLess'),plus=$('#dailyPlus');const update=()=>{const n=Number(amount.value);more.disabled=!Number.isInteger(n)||n<1||n>100;less.disabled=!more.disabled&&n<=1;plus.disabled=!more.disabled&&n>=100;more.textContent=more.disabled?tx('Enter 1–100 words','Введите от 1 до 100 слов'):tx('Add '+n+' more '+(n===1?'word':'words'),'Добавить ещё: '+n);return !more.disabled};const step=direction=>{const n=amount.value===''?5:Number(amount.value);amount.value=String(Math.max(1,Math.min(100,(Number.isFinite(n)?Math.trunc(n):5)+direction)));update()};less.onclick=()=>step(-1);plus.onclick=()=>step(1);amount.oninput=update;amount.onchange=update;more.onclick=()=>{if(update())addDailyWords(Number(amount.value))};amount.onkeydown=e=>{if(e.key==='Enter'&&!e.repeat){e.preventDefault();more.click()}};$('#dailyReview').onclick=()=>go('review');update();return}
  if(i>=queue.length){const empty=!queue.length;$(box).innerHTML=`<div class="card" style="text-align:center"><h1>${t(empty?'emptyTitle':'doneTitle')}</h1><p class="mu" style="margin:8px 0 16px">${mode==='learn'&&levelPath()?tx('No more new cards in this level path. Choose another level or study selected decks.','В выбранном уровне больше нет новых карточек. Выбери другой уровень или выбранные колоды.'):empty?t(mode==='learn'?'emptyLearn':'emptyReview'):t('doneSub')}</p>${mode==='learn'&&levelPath()?'<button class="btn g" id="changeLevelPlan">'+tx('Change level','Изменить уровень')+'</button>':''}<button class="btn" data-go="home">${t('toHome')}</button>${mode==='review'?'<button class="btn g" style="margin-top:8px" id="reviewToLearn" data-go="learn">'+reviewLearnLabel()+'</button>':''}</div>`;NAV[screenId].capture=null;NAV[screenId].left=NAV[screenId].right=null;const change=$(box).querySelector('#changeLevelPlan');if(change)change.onclick=()=>openWelcome(false);return}
  const w=queue[i];const target=w.stem.toLowerCase();let attempts=3,done=false,revealTimer=null,resetAnswerMode=()=>{};
  const isVerb=/^to\s/i.test(w.en);
  const forms=isVerb?[target,'to '+target]:[target];
  const synForms=(w.syn||[]).flatMap(s=>isVerb?[s.toLowerCase(),'to '+s.toLowerCase()]:[s.toLowerCase()]);   // near-synonyms: "close", not wrong
  const isSyn=g=>synForms.includes(g);   // verbs: "attempt" and "to attempt" are both right
  const isOk=g=>forms.includes(g),pre=g=>forms.some(f=>f.startsWith(g));
  const norm=()=>kbinput.value.trim().toLowerCase().replace(/\s+/g,' ');
  const recall=mode==='learn'&&!!(visits[i]?.id===w.id?visits[i].before:PROG[w.id])?.learnPending;
  if(mode==='learn'&&pending&&!!pending.recall!==recall)pending=null;
  const testing=mode==='review'||recall,view=testing?'review':'learn';
  const base=mode==='review'&&reviewEdits[i]?reviewBaseline(w):PROG[w.id];
  const c=$(box);c.innerHTML=cardHTML(w,view,recall,!!(base?.knownCount||base?.deferredUntil));const root=c.firstElementChild;


  function translationPanel(button){
   return button.matches('.trex')?button.closest('.ex').querySelector('.ex-tr'):root.querySelector(button.matches('.trword')?'.word-translation':'.def-translation');
  }
  function showTranslation(button,open){
   button.classList.toggle('open',open);button.setAttribute('aria-expanded',String(open));
   translationPanel(button)?.classList.toggle('show',open);
   if(!open){if(exampleUndo?.screen===screenId)clearExampleUndo(screenId);button.closest('.ex')?.resetQuickExample?.()}
  }
  const arrows=root.querySelectorAll('.trword,.trdef,.trex');
  root.openCardTranslation=(button,automatic)=>{
   if(automatic){navigationPress=null;keyboardNav=null;cardActionAt=Date.now()}
   const open=!button.classList.contains('open');
   for(const other of arrows)if(other.classList.contains('open'))showTranslation(other,false);
   if(open){showTranslation(button,true);if(automatic)generateCardTranslation(translationPanel(button),w,true)}
  };
  const preventStudyControlBlur=e=>{if(e.button===0&&cardTouchControl(e)&&document.activeElement?.matches('.learn-input,.kbinput'))e.preventDefault()};
  root.addEventListener('pointerdown',preventStudyControlBlur,true);root.addEventListener('mousedown',preventStudyControlBlur,true);
  for(const button of arrows)button.onclick=e=>{e.preventDefault();e.stopPropagation();root.openCardTranslation(button,true)};
  root.studyWord=w;
  root.querySelector('.study-image-button').onclick=()=>openStudyImage(root,w);
  bindCardTranslations(root,w);bindDefinitionPages(root,w);bindExampleQuick(root,w);bindInlineDefinition(root,w);
  const kbinput=root.querySelector('.kbinput'),kbfield=root.querySelector('.kbfield'),mic=root.querySelector('.mic'),
        kbmsg=root.querySelector('.kbmsg'),helphint=root.querySelector('.helphint'),attemptsEl=root.querySelector('.attempts'),
        kbcheck=root.querySelector('.kbcheck'),helpbtn=root.querySelector('.helpbtn'),showbtn=root.querySelector('.showbtn');

  let helpOn=false,hintReveal=false,checked=false;
  function paint(force=false){paintAnswerField(kbfield,norm(),forms,synForms,force)}
  root.refreshTypingFeedback=()=>{if(!done){paint(checked);if(!VISUAL_ANSWER&&!checked){helpOn=false;helphint.textContent='';helphint.style.opacity=0}}};
  function shake(){kbfield.classList.remove('shake');void kbfield.offsetWidth;kbfield.classList.add('shake');if(!norm()){kbfield.classList.add('empty');setTimeout(()=>kbfield.classList.remove('empty'),900)}}
  function renderHelp(reveal){   // reveal = Help was just pressed: show the next letter; while typing it stays hidden
    const {g,ref:R}=helpAnswer(kbinput,forms);hintReveal=Number(reveal)||0;
    helphint.innerHTML=answerHintHTML(g,R,reveal);helphint.style.opacity=1;
    if(!g){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgEmpty')}
    else if(isOk(g)){kbmsg.style.color='var(--ok)';kbmsg.textContent=t('helpDone')}
    else if(isSyn(g)){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgSyn',g,target[0])}
    else if(pre(g)){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgShortN',g.length,R.length)}
    else{kbmsg.style.color='var(--bad)';kbmsg.textContent=t('msgWrong')}
  }
  kbinput.addEventListener('input',()=>{checked=false;paint();kbmsg.textContent='';if(helpOn&&VISUAL_ANSWER)renderHelp(false);else{helpOn=false;helphint.textContent='';helphint.style.opacity=0}});
  kbinput.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing){e.preventDefault();if(!e.repeat)doCheck()}});
  mic.onclick=()=>{
    if(done)return;
    // dictate() owns the current session; do not cancel it before a second tap.
    if(testing&&root.dataset.answer==='choice')resetAnswerMode();   // the dictated word goes into the (hidden) typing field
    dictate(mic,(tr,alts=[])=>{
      if(!testing){kbinput.value=tr.trim();kbinput.dispatchEvent(new Event('input'));return}
      const heard=[tr,...alts].map(a=>a.trim().toLowerCase().replace(/[.,!?]/g,'').replace(/\s+/g,' '));
      kbinput.value=heard.find(isOk)||heard.find(isSyn)||heard[0]||'';kbinput.dispatchEvent(new Event('input'));
      if(kbinput.value)doCheck();
    });
  };

  helpbtn.title=tx('Help','Подсказка')+' · Ctrl + Enter';helpbtn.setAttribute('aria-keyshortcuts','Control+Enter');
  bindLetterHelp(helpbtn,kbinput,helphint,forms,n=>{helpOn=true;if(!kbinput.value.trim())shake();renderHelp(n)});

  function lock(){root.querySelectorAll('[data-answer],.answer-choice').forEach(b=>b.disabled=true);kbinput.disabled=true;mic.disabled=true;kbcheck.disabled=true;helpbtn.disabled=true;showbtn.disabled=true}

  function revealLater(delay,correct=false){clearTimeout(revealTimer);revealTimer=setTimeout(()=>{if(root.isConnected&&done){reveal(root,w);root.studyAudio.startRevealed(correct)}},delay)}
  function doCheck(){
    if(done)return;
    const g=norm();
    checked=true;paint(true);
    if(!g){helpOn=true;renderHelp(true);shake();return}
    if(!reviewClipCarrying()){root.studyAudio?.cancelQueue();WFSpeech.stop()}
    if(isOk(g)){paint(true);kbmsg.style.color='var(--ok)';kbmsg.textContent=t('msgCorrect');done=true;lock();showRecallSuccess(root,kbinput.value.trim());helphint.textContent='';stopCardRecording();kbinput.blur();if(ownExampleEnabled('review')&&OWN_EXAMPLE_VIS==='expanded'){reveal(root,w);root.studyAudio.startRevealed(true);focusOwnExample(root,true)}else revealLater(350,true);save();return}
    helpOn=true;renderHelp(true);
    if(isSyn(g))return;   // a synonym costs no attempt
    shake();attempts--;attemptsEl.textContent=t('attempts',Math.max(attempts,0));
    if(attempts<=0){done=true;kbmsg.style.color='var(--mu)';kbmsg.textContent=t('msgOut');lock();showRecallRetry(root);revealLater(500);save()}
  }
  bindRecallHelp(kbcheck,kbinput,helphint,doCheck);
  showbtn.onclick=()=>{done=true;lock();reveal(root,w);showRecallRetry(root);root.studyAudio.startRevealed();save()};

  if(testing){
   const grid=root.querySelector('.answer-choices'),note=root.querySelector('.choice-note'),modeButton=root.querySelector('.choosebtn');
   const normalize=v=>v.toLowerCase().replace(/^to\s+/,'').trim();
   const excluded=new Set([target,...(w.syn||[]).map(normalize)]);
   const seen=new Set(excluded);let others=W.filter(x=>{const key=normalize(x.stem);if(seen.has(key))return false;seen.add(key);return true});
   const shuffle=a=>{for(let j=a.length-1;j>0;j--){const k=Math.floor(Math.random()*(j+1));[a[j],a[k]]=[a[k],a[j]]}return a};
   shuffle(others);others.sort((a,b)=>Number(/^to\s/i.test(b.en)===isVerb)-Number(/^to\s/i.test(a.en)===isVerb));
   const candidates=shuffle([w,...others.slice(0,5)]),available=candidates.length===6;
   grid.innerHTML=candidates.map((x,k)=>`<button class="answer-choice" data-option="${k}"><small>${k+1}</small><span>${esc(x.en)}</span></button>`).join('');
   grid.querySelectorAll('button').forEach((b,k)=>b.onclick=()=>{if(done||b.disabled)return;const chosen=candidates[k];kbinput.value=chosen.stem;doCheck();if(chosen.id!==w.id){b.disabled=true;b.classList.add('wrong')}else b.classList.add('correct')});
   const switchAnswer=mode=>{if(done)return;const selected=mode==='choice'&&available?'choice':'type';root.dataset.answer=selected;
    grid.hidden=selected!=='choice';kbfield.hidden=selected==='choice';kbcheck.hidden=selected==='choice';note.hidden=selected!=='choice';note.textContent=tx('Choose an answer · keys 1–6','Выберите ответ · клавиши 1–6');
    const choosing=selected==='choice',action=choosing?tx('Type','Ввести'):tx('Choose','Выбрать');modeButton.classList.toggle('on',choosing);modeButton.setAttribute('aria-pressed',String(choosing));modeButton.querySelector('.answer-mode-label').textContent=action;modeButton.setAttribute('aria-label',action);modeButton.title=choosing?tx('Return to keyboard input','Вернуться к вводу с клавиатуры'):tx('Choose from six answers','Выбрать из шести вариантов');
    if(selected==='choice'&&document.activeElement===kbinput)kbinput.blur();
    try{devicePrefStorage().setItem('wf_answer_mode',selected)}catch(e){}
    if(mode==='choice'&&!available)toast(tx('Six distinct options are not available. Use typing.','Недостаточно разных вариантов. Используйте ввод.'));
   };
   resetAnswerMode=()=>switchAnswer('type');
   modeButton.onclick=()=>{switchAnswer(root.dataset.answer==='choice'?'type':'choice');if(root.dataset.answer==='type'&&!done)kbinput.focus({preventScroll:true})};
   let savedMode='type';try{savedMode=devicePrefStorage().getItem('wf_answer_mode')||'type'}catch(e){}switchAnswer(savedMode);
  }

  // Learn = first look (word is shown at once); Got it -> Review as "learning". Review = recall; only a recalled word becomes "known".
  // A deferred card reopened from history keeps the same first-look actions as a new card.
  const map=mode==='learn'?[recall?'learn':'familiar','again']:['easy','good','hard','forgot'];
  root.querySelectorAll('.nx').forEach((b,k)=>{b.onclick=()=>advance(null,map[k]);if(mode==='review'){const correcting=i<highWater||!!reviewEdits[i],base=correcting?reviewBaseline(w):PROG[w.id];const next=correcting&&!base?null:WFStudy.rate(base,map[k],correcting?reviewTime(w):Date.now(),{source:reviewSource});const label=document.createElement('small');label.textContent=next?formatDue(next):tx('Rating kept','Без изменения');b.append(label)}});
  if(mode==='learn'){NAV[screenId].left=()=>advance(null,map[0]);NAV[screenId].right=()=>advance(null,map[1])}
  else{NAV[screenId].left=()=>advance(t('swipeKnowToast'),'good');NAV[screenId].right=()=>advance(t('swipeHardToast'),'hard')}
  if(!testing)reveal(root,w);
  const left=NAV[screenId].left,right=NAV[screenId].right,swipe=attachSwipe(root,left,right,()=>root.classList.contains('open'),()=>{clearVoiceUndo(screenId);if(mode==='review')leaveReviewCard(root)});
  if(testing&&!skipAutoplay)setTimeout(()=>focusStudyInput(),0);
  NAV[screenId].left=()=>swipe.run(-1,left);NAV[screenId].right=()=>swipe.run(1,right);
  root.querySelectorAll('.nx').forEach((b,k)=>{b.dataset.grade=map[k];b.title=mode==='review'?'Shift + '+(k+1):'';b.onclick=()=>swipe.run(mode==='learn'?(k===1?1:-1):(['forgot','hard'].includes(map[k])?1:-1),()=>advance(null,map[k]),mode==='learn'?b.textContent:t(['rateEasy','rateGood','rateHard','rateForgot'][k]))});
  if(mode==='review'){
   const defer=root.querySelector('.review-defer');
   defer.onclick=()=>defer.closest('details').open&&swipe.run(-1,()=>advance(null,'defer'),t('alreadyKnow'));
  }
  if(!testing)learnMemory(root,w);
  else root.querySelector('.try-again').onclick=()=>{
   clearTimeout(revealTimer);root.studyAudio?.cancelQueue();stopCardRecording();WFSpeech.stop();done=false;attempts=3;helpOn=false;checked=false;hintReveal=false;clearRecallSuccess(root);root.classList.remove('open');
   kbinput.value='';kbinput.disabled=false;mic.disabled=false;kbcheck.disabled=false;helpbtn.disabled=false;showbtn.disabled=false;
   root.querySelectorAll('[data-answer],.answer-choice').forEach(b=>{b.disabled=false;b.classList.remove('wrong','correct')});resetAnswerMode();
   kbfield.classList.remove('ok','bad','near','short','empty');kbmsg.textContent='';helphint.textContent='';helphint.style.opacity=0;attemptsEl.textContent=t('attempts',attempts);kbinput.focus({preventScroll:true});save();
  };
  bindOwnExample(root,w);
  const audio=cardAudio(root,w,view);root.querySelector('.playall').onclick=()=>audio.continueAudio();
  const snapshot=()=>({recall,attempts,done,success:root.classList.contains('answered-correctly'),retry:!root.querySelector('.recall-result').hidden,successValue:root.querySelector('.recall-answer').textContent,open:root.classList.contains('open'),practicing:root.classList.contains('practicing'),answer:root.dataset.answer,input:kbinput.value,memory:root.querySelector('.learn-input')?.value||'',wrong:[...root.querySelectorAll('.answer-choice.wrong span')].map(el=>el.textContent),hint:helphint.textContent,hintActive:helpOn,hintReveal,checked,learnHint:root.captureLearnHint?.(),message:kbmsg.textContent});
  NAV[screenId].capture=snapshot;
  if(restoredRecallOnLoad){if(pending?.success&&testing)pending=null;restoredRecallOnLoad=false}if(pending){const x=pending;pending=null;attempts=Number.isInteger(x.attempts)?Math.max(0,Math.min(3,x.attempts)):3;done=!!x.done;kbinput.value=typeof x.input==='string'?x.input:'';attemptsEl.textContent=t('attempts',attempts);helpOn=!!(x.hintActive??x.hint);checked=!!x.checked;paint(checked);if(helpOn&&!done)renderHelp(Number(x.hintReveal)||0);kbmsg.textContent=x.message||'';
   if(x.answer&&root.dataset.answer!==x.answer)root.querySelector('[data-answer="choice"]')?.click();
   root.querySelectorAll('.answer-choice').forEach(b=>{if((x.wrong||[]).includes(b.querySelector('span').textContent)){b.disabled=true;b.classList.add('wrong')}});
   if(x.open||done){reveal(root,w);if(testing)lock()}
   const memory=root.querySelector('.learn-input');if(memory){memory.value=x.memory||'';memory.dispatchEvent(new Event('input',{bubbles:true}));root.restoreLearnHint?.(x.learnHint);root.classList.toggle('practicing',!!x.practicing);root.querySelector('.learn-show').hidden=!root.classList.contains('practicing')}
   if(x.success)showRecallSuccess(root,x.successValue||x.memory||x.input||w.stem);else if(x.retry||(testing&&done))showRecallRetry(root);
  }
  root.addEventListener('input',()=>{clearTimeout(inputTimer);inputTimer=setTimeout(()=>{if(!restoringBackup)save()},160)});root.addEventListener('click',()=>queueMicrotask(save));
  if(!skipAutoplay)setTimeout(()=>{if(root.isConnected)audio.start()},0);
 }
 function append(w){if(mode==='learn'&&!queue.includes(w)&&status(w)==='new'&&(levelPath()?WFPlacement.levelOf(w)===levelPlan.level:[...SEL].some(i=>inBlock(w,i)))){queue.push(w);draw()}}
 NAV[screenId]={prioritizeMany:words=>{if(!started)return;const boundary=Math.max(i,highWater),previous=queue.slice(0,boundary),ids=new Set(words.map(w=>w.id)),doneIds=new Set(previous.map(w=>w.id));const fresh=words.filter(w=>!doneIds.has(w.id));queue=[...previous,...fresh,...queue.slice(boundary).filter(w=>!ids.has(w.id))];i=boundary;highWater=boundary;pending=null;draw();save()},queueAfterCurrent:w=>{
  if(!started||!queue[i])return;
  const boundary=Math.max(i+1,highWater);
  queue=[...queue.slice(0,boundary),w,...queue.slice(boundary).filter(item=>item.id!==w.id)];
  save();
 },prioritize:w=>{if(!started)return;const previous=queue.slice(0,i);const rest=queue.slice(i).filter(x=>x.id!==w.id);queue=[...previous,w,...rest];pending=null;draw();save()},save,resume,refreshDue,leaveRecall:()=>{if(recallAwayAt===null)recallAwayAt=Date.now();save()},returnRecall:()=>{if(recallAwayAt===null)return;const elapsed=Date.now()-recallAwayAt;recallAwayAt=null;if(elapsed>=recallGrace||elapsed<0)NAV[screenId].resetRecalled(true);save()},resetRecalled:(preserveDraft=false)=>{const ui=NAV[screenId].capture?.();if(!ui?.success||(mode==='learn'&&!ui.recall))return false;const draft=preserveDraft?$(box).querySelector('.own-example-text')?.value:'';pending=null;draw(false,true);if(draft){const field=$(box).querySelector('.own-example-text');if(field){field.value=draft;field.dispatchEvent(new Event('input',{bubbles:true}))}}save();return true},redraw:(skipAutoplay=false)=>{pending=NAV[screenId].capture?.();draw(false,skipAutoplay)},restart,append,startWith:w=>{visits=[];started=true;pending=null;reviewSource='manual';queue=[w,...queueFor(mode).filter(x=>x.id!==w.id)];i=0;highWater=0;reviewEdits=Object.create(null);draw();save()},cur:()=>queue[i],remaining:()=>started?queue.slice(i):queueFor(mode)};
 draw();
}
let restoringBackup=false;
/* Library adapter. Existing media stays on this device. Remote data is applied only on Home. */
window.WordFlowLibrarySnapshot=async()=>{
 const raw=await WFImports.readAll(),storage=globalThis.WFProfiles?.storage??localStorage;
 const liveIds=new Set(W.map(w=>w.id));if(raw.cards.some(c=>!liveIds.has(c.id)&&!DELETED_WORDS.has(c.id)))throw Error('Local dictionary is not fully loaded; reload before sync.');
 const words=JSON.parse(JSON.stringify(W)),keys=['wf_user_words','wf_deleted_words','wf_blocks'];
 for(const k of keys){const v=storage.getItem(k);if(v!==null)JSON.parse(v)}
 const storedUsers=JSON.parse(storage.getItem('wf_user_words')||'{}');
 if(!storedUsers||typeof storedUsers!=='object'||Array.isArray(storedUsers)||Object.keys(storedUsers).some(id=>!liveIds.has(id)&&!DELETED_WORDS.has(id)))throw Error('Local edits are not fully loaded; reload before sync.');
 return {raw,words,local:Object.fromEntries(keys.map(k=>[k,storage.getItem(k)])),rows:WFLibrarySync.snapshot(words,raw.blocks,window.WF_IMPORT_BASE_BLOCKS||3,DELETED_WORDS)};
};
window.WordFlowLibraryApply=async(initial,changes)=>{
 if(!document.querySelector('#home.scr.on')||document.querySelector('#ovl.on,dialog[open],#sheet.card-popover')||restoringBackup||VOCAB_DELETING)throw Error('Return to Home to apply library changes.');
 const storage=globalThis.WFProfiles?.storage??localStorage,baseCount=window.WF_IMPORT_BASE_BLOCKS||3,builtins=window.WF_LIBRARY_BUILTINS||new Map();
 const raw=initial.raw,blocks=new Map(raw.blocks.map(b=>[b.id,{...b}])),previous=new Map(initial.words.map(w=>[w.id,w]));
 const users=JSON.parse(initial.local.wf_user_words||'{}'),deleted=new Set(JSON.parse(initial.local.wf_deleted_words||'[]'));
 let nextIndex=Math.max(baseCount,...raw.blocks.map(b=>b.index+1));
 for(const r of changes.filter(r=>r.kind==='block')){
  if(r.payload===null)blocks.delete(r.item_id);
  else{const before=blocks.get(r.item_id);blocks.set(r.item_id,{...before,id:r.item_id,index:before?.index??nextIndex++,name:r.payload.name,custom:r.payload.custom})}
 }
 const indexFor=id=>id.startsWith('builtin:')?Number(id.slice(8)):blocks.get(id)?.index;
 const writes=[],deletes=[],stale=new Set(),rawIds=new Set(raw.cards.map(c=>c.id));
 const historyChanges=[];
 const remoteCardIds=new Set(changes.filter(r=>r.kind==='card').map(r=>r.item_id));
 for(const r of changes.filter(r=>r.kind==='card')){
  const id=r.item_id,old=previous.get(id)||builtins.get(id);
  if(r.payload===null){
   if(old)historyChanges.push([old,null]);
   if(old){for(const k of ['w:'+id,...definitionRecordingKeys(old),...(old.ex||[]).map((_,i)=>exampleKey(old,i))])stale.add(k)}
   delete users[id];if(builtins.has(id))deleted.add(id);
   deletes.push(id);continue;
  }
  const i=indexFor(r.payload.blockId);if(!Number.isSafeInteger(i)||i<0||(r.payload.blockId.startsWith('builtin:')&&i>=baseCount))throw Error('Invalid remote block');
  const next=WFLibrarySync.mergeCard(old,r,i,indexFor);historyChanges.push([old,next.card]);for(const k of next.stale)stale.add(k);
  deleted.delete(id);
  if(builtins.has(id)||Object.hasOwn(users,id)){users[id]=next.card;if(rawIds.has(id))writes.push(next.card)}
  else writes.push(next.card);
 }
 const removedIndices=new Set(raw.blocks.filter(b=>!blocks.has(b.id)).map(b=>b.index));
 for(const w of initial.words)if(!remoteCardIds.has(w.id)&&cardBlocks(w).some(i=>removedIndices.has(i)))throw Error('Local cards still use a removed block.');
 const nextLocal={wf_user_words:JSON.stringify(users),wf_deleted_words:JSON.stringify([...deleted]),wf_blocks:initial.local.wf_blocks};
 if(nextLocal.wf_blocks!==null)nextLocal.wf_blocks=JSON.stringify(JSON.parse(nextLocal.wf_blocks).filter(i=>!removedIndices.has(i)));
 const check=()=>{for(const [k,v] of Object.entries(initial.local))if(storage.getItem(k)!==v)throw Error('Local text changed; retry sync.')};
 const set=values=>{for(const [k,v] of Object.entries(values)){if(v===null)storage.removeItem(k);else if(storage.getItem(k)!==v)storage.setItem(k,v)}};
 // Archive displaced local recordings under unused keys rather than playing them against new text.
 const pairs=[],archive=[],audioKeys=[...stale].flatMap(k=>[k,generatedKey(k)]),stamp=window.crypto?.randomUUID?.()||Date.now().toString(36);
 const body=document.body,wasInert=body.inert;let applied=false;body.inert=true;
 try{
  check();if(!rememberCardChanges(historyChanges,'sync'))throw Error('Card history could not be saved');
  if(audioKeys.length){const existing=new Map(await WFAudio.all());for(const k of audioKeys){const blob=existing.get(k);if(blob){pairs.push([k,blob]);archive.push(['archive:library:'+stamp+':'+k,blob])}}}
  if(pairs.length)await WFAudio.putMany(archive,pairs.map(x=>x[0]));
  try{await WFImports.applyLibrary(raw,[...blocks.values()],writes,deletes,()=>set(nextLocal),()=>set(initial.local),check)}
  catch(e){if(pairs.length)await WFAudio.putMany(pairs,archive.map(x=>x[0]));throw e}
  applied=true;window.WordFlowPrepareCloudReload(true);
 }finally{if(!applied)body.inert=wasInert}
};
window.WordFlowPrepareCloudReload=active=>{restoringBackup=!!active;if(active){WFSpeech.stop();resetMicrophone()}};
window.addEventListener('pagehide',()=>{closeMicTest();if(!restoringBackup){NAV[document.querySelector('.scr.on')?.id]?.leaveRecall?.();NAV.learn?.save();NAV.review?.save()}resetMicrophone()});
window.addEventListener('beforeunload',()=>{if(!restoringBackup){NAV[document.querySelector('.scr.on')?.id]?.leaveRecall?.();NAV.learn?.save();NAV.review?.save()}});
window.addEventListener('pageshow',()=>{if(!restoringBackup&&!document.hidden)NAV[document.querySelector('.scr.on')?.id]?.returnRecall?.()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){MIC_TEST?.audio?.pause();if(!restoringBackup){const id=document.querySelector('.scr.on')?.id;NAV[id]?.leaveRecall?.();NAV.learn?.save();NAV.review?.save()}resetMicrophone()}else if(!restoringBackup)NAV[document.querySelector('.scr.on')?.id]?.returnRecall?.()});
deck('#lsteps','#lcard','learn','learn');deck('#rsteps','#rcard','review','review');
// Check active Review even while the completion screen is visible. Card
// transitions and resume also check synchronously so there is no empty flash.
setInterval(()=>NAV.review.refreshDue(),3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)NAV.review.refreshDue()});


// Help is an in-place action: tapping it must not dismiss the active keyboard.
function bindRecallHelp(button,input,hint,show){
 let keepFocus=false;
 const preventBlur=e=>{
  if(e.button!==0)return;
  keepFocus=document.activeElement===input&&!input.disabled;
  if(keepFocus)e.preventDefault();
 };
 button.addEventListener('pointerdown',preventBlur);
 button.addEventListener('mousedown',preventBlur); // fallback for older touch browsers
 button.addEventListener('pointercancel',()=>{keepFocus=false});
 button.onclick=e=>{
  const wasTyping=document.activeElement===input||(e.detail>0&&keepFocus);
  keepFocus=false;
  show();
  if(!wasTyping||!input.isConnected||input.disabled||input.closest('[hidden]'))return;
  // Some mobile browsers still move focus on tap; restore it inside the user gesture.
  if(document.activeElement!==input)input.focus({preventScroll:true});
  if(document.documentElement.dataset.keyboardOpen==='true'||!matchMedia('(hover: hover) and (pointer: fine)').matches)
   hint.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'auto'});
 };
}
function showRecallRetry(root){
 const result=root.querySelector('.recall-result');result.hidden=false;result.classList.add('retry-only');result.querySelector('.recall-success').hidden=true;
}
function showRecallSuccess(root,value){
 const result=root.querySelector('.recall-result');result.classList.remove('retry-only');result.querySelector('.recall-success').hidden=false;
 root.classList.add('answered-correctly');syncOwnExampleVisibility(root);root.querySelector('.recall-answer').textContent=value;root.querySelector('.recall-result').hidden=false;
 const input=root.querySelector('.learn-input');if(input)input.disabled=true;
 root.querySelectorAll('.learn-check,.learn-help').forEach(b=>b.disabled=true);
}
function clearRecallSuccess(root){
 root.classList.remove('answered-correctly');syncOwnExampleVisibility(root);root.querySelector('.recall-result').hidden=true;
 const input=root.querySelector('.learn-input');if(input)input.disabled=false;
 root.querySelectorAll('.learn-check,.learn-help').forEach(b=>b.disabled=false);
}
function learnMemory(root,w){
 const input=root.querySelector('.learn-input'),feedback=root.querySelector('.learn-feedback'),field=input.closest('.kbfield');
 const show=root.querySelector('.learn-show'),practice=on=>{root.classList.toggle('practicing',on);show.hidden=!on},reveal=()=>practice(false),hint=root.querySelector('.learn-hint');
 const forms=[...new Set([w.stem.toLowerCase(),w.en.toLowerCase()])],norm=()=>input.value.trim().toLowerCase().replace(/\s+/g,' ');
 let helpOn=false,checked=false,hintReveal=false;
 const paint=(force=false)=>paintAnswerField(field,norm(),forms,[],force);
 const renderHelp=(showNext=false)=>{const {g,ref}=helpAnswer(input,forms);hintReveal=Number(showNext)||0;hint.innerHTML=answerHintHTML(g,ref,hintReveal);hint.style.opacity=1};
 const hideHint=()=>{helpOn=false;hintReveal=false;hint.textContent='';hint.style.opacity=0};
 root.refreshTypingFeedback=()=>{if(!input.disabled){paint(checked);if(!VISUAL_ANSWER&&!checked)hideHint()}};
 root.captureLearnHint=()=>({helpOn,checked,hintReveal});
 root.restoreLearnHint=x=>{if(!x)return;checked=!!x.checked;helpOn=!!x.helpOn;paint(checked);if(helpOn)renderHelp(Number(x.hintReveal)||0)};
 bindLetterHelp(root.querySelector('.learn-help'),input,hint,forms,n=>{helpOn=true;renderHelp(n);practice(true);stopCardRecording()});
 input.addEventListener('input',()=>{checked=false;paint();feedback.textContent='';if(helpOn&&VISUAL_ANSWER)renderHelp();else hideHint();const entering=!!input.value.length,wasPracticing=root.classList.contains('practicing');practice(entering||helpOn);if(entering&&!wasPracticing)stopCardRecording()});
 const check=()=>{const value=norm();checked=true;paint(true);if(!value){helpOn=true;renderHelp(true);practice(true);feedback.textContent=t('msgEmpty');input.focus();return}
 root.studyAudio?.cancelQueue();WFSpeech.stop();const correct=forms.includes(value);feedback.textContent=t(correct?'msgCorrect':'msgWrong');if(correct){reveal();hideHint();showRecallSuccess(root,input.value.trim());stopCardRecording();root.studyAudio?.correctWord();input.blur();focusOwnExample(root,true);NAV.learn.save()}else{helpOn=true;renderHelp(true);practice(true);NAV.learn.save()}};
 input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing){e.preventDefault();if(!e.repeat)check()}});
 root.querySelector('.try-again').onclick=()=>{root.studyAudio?.cancelQueue();WFSpeech.stop();clearRecallSuccess(root);input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));practice(true);input.focus({preventScroll:true});NAV.learn.save()};
 bindRecallHelp(root.querySelector('.learn-check'),input,hint,check);show.onclick=()=>{reveal();hideHint();feedback.textContent='';showRecallRetry(root);input.blur();NAV.learn.save()};
}
function studyInput(){const screen=document.querySelector('.scr.on');const input=screen.querySelector('.learn-input')||screen.querySelector('.kbinput');return input&&!input.disabled&&!input.closest('[hidden]')&&(!input.closest('.wc.open')||screen.id==='learn')&&!input.closest('.wc.leaving')?input:null}
// Vertical keyboard navigation follows the visible card, not the autoplay sequence.
function desktopCardKeyboard(){return globalThis.WFDeviceSettings?globalThis.WFDeviceSettings.mode==='desktop':!(/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent||''))}
function cardKeyboardStops(root){
 const opened=root.classList.contains('open'),practicing=root.classList.contains('practicing');
 const selectors='.definition-play,.example-play,.word-play,.learn-input,.kbinput,.answer-choice,.own-example-text';
 return [...root.querySelectorAll(selectors)].filter(el=>{
  if(el.disabled||el.closest('[hidden],.empty-definition'))return false;
  if(el.matches('.word-play,.example-play,.own-example-text')&&(!opened||practicing))return false;
  if(el.matches('.kbinput,.answer-choice')&&opened)return false;
  if(el.matches('.kbinput')&&root.dataset.answer==='choice')return false;
  if(el.matches('.answer-choice')&&root.dataset.answer!=='choice')return false;
  // A collapsed My sentence is a valid stop; it will be opened when reached.
  const panel=el.closest('.own-example');
  for(let n=el;n&&n!==root;n=n.parentElement){if(panel&&!panel.open&&n!==panel&&panel.contains(n))continue;const style=getComputedStyle(n);if(style.display==='none'||style.visibility==='hidden')return false}
  return true;
 });
}
function clearCardKeyboard(root){if(!root)return;root.querySelectorAll('.card-key-focus').forEach(el=>el.classList.remove('card-key-focus'));const active=document.activeElement;if(root.contains(active)&&active.matches('.definition-play,.example-play,.word-play'))active.blur()}
function dailyKeyboard(screen,active,e){const panel=screen?.querySelector('.daily-done');if(!panel||!desktopCardKeyboard()||MORE||document.querySelector('#wfProfileMenu[open],#wfCloud[open]')||e.ctrlKey||e.shiftKey||e.altKey||e.defaultPrevented)return false;
 if(active.matches('#dailyAmount'))return false;
 if(active.matches('.daily-step')){if(['Enter',' '].includes(e.key)){if(!e.repeat&&!active.disabled)active.click();return true}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){panel.querySelector(e.key==='ArrowLeft'?'#dailyLess':'#dailyPlus')?.click();return true}}
 const buttons=[...panel.querySelectorAll('#dailyMore:not(:disabled),#dailyReview:not(:disabled)')];if(!buttons.length)return false;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){const d=e.key==='ArrowDown'?1:-1,at=buttons.indexOf(active),next=at<0?(d>0?0:buttons.length-1):Math.max(0,Math.min(buttons.length-1,at+d));buttons[next].focus({preventScroll:true});buttons[next].scrollIntoView?.({block:'nearest'});return true}
 if(e.key==='Enter'&&buttons.includes(active)){if(!e.repeat)active.click();return true}return false
}
function moveCardKeyboard(root,active,direction){
 if(!root||root.classList.contains('leaving')||!desktopCardKeyboard()||MORE||document.querySelector('#wfProfileMenu[open],#wfCloud[open]'))return false;
 if(!root.contains(active)&&active!==document.body&&active!==document.documentElement&&!active.closest('#nav [data-go]'))return false;
 const stops=cardKeyboardStops(root);if(!stops.length)return false;
 const panel=active.closest('.own-example');
 let at=stops.indexOf(panel?panel.querySelector('.own-example-text'):active);
 // After a one-shot action focus is cleared. Start at the current/last audio
 // fragment rather than jumping to the first or last item on the card.
 if(at<0){const key=root.studyAudio?.cursorKey?.();at=stops.findIndex(el=>el.dataset.playbackKey===key&&key)}
 if(at<0&&root.contains(active)){
  const key=active.closest('[data-recording-key]')?.dataset.recordingKey;
  if(key)at=stops.findIndex(el=>el.dataset.playbackKey===key);
  if(at<0){const ordered=direction>0?stops:[...stops].reverse();const next=ordered.find(el=>active.compareDocumentPosition(el)&(direction>0?Node.DOCUMENT_POSITION_FOLLOWING:Node.DOCUMENT_POSITION_PRECEDING));if(next)at=stops.indexOf(next)-direction;else return true}
 }
 const index=at<0?(direction>0?0:stops.length-1):Math.max(0,Math.min(stops.length-1,at+direction));
 const target=stops[index];if(target===active)return true;
 const own=target.closest('.own-example');if(own)own.open=true;
 root.querySelectorAll('.card-key-focus').forEach(el=>el.classList.remove('card-key-focus'));
 target.classList.add('card-key-focus');target.focus({preventScroll:true});target.scrollIntoView?.({block:'nearest',inline:'nearest'});
 return true;
}
function focusStudyInput(){if(!matchMedia('(hover: hover) and (pointer: fine)').matches||$('#ovl').classList.contains('on'))return;const input=studyInput();if(input)input.focus({preventScroll:true})}
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented)return;
 if((e.key===' '||e.code==='Space')&&e.target?.closest?.('textarea,input,[contenteditable=true]')&&!e.ctrlKey&&!e.altKey&&!e.shiftKey)return;
 const active=document.activeElement,tag=active.tagName.toLowerCase(),scr=document.querySelector('.scr.on').id;
 if(document.querySelector('dialog.wf-reader[open]'))return;
 if(MORE&&e.key==='Escape'){e.preventDefault();const b=$('#'+MORE[0]+'more');closeMore();b?.focus();return}
 if(MORE&&active.closest?.('.more-menu,.more-tray,.moreBtn'))return;
 if($('#ovl').classList.contains('on')||document.querySelector('#sheet.card-popover')||e.metaKey||e.isComposing)return;
 if(e.altKey&&!e.ctrlKey&&!e.shiftKey&&(e.code==='Space'||e.key===' '||e.code==='KeyM')&&(scr==='learn'||scr==='review')){
  e.preventDefault();const card=document.querySelector('.scr.on .wc.open:not(.practicing)');if(!e.repeat)focusOwnExample(card);return
 }
 const screens=['learn','review','free','blocks'];
 if(desktopCardKeyboard()&&e.altKey&&!e.ctrlKey&&/^Digit[1-4]$/.test(e.code)){e.preventDefault();if(!e.repeat)go(screens[Number(e.code.slice(-1))-1]);return}
 if(desktopCardKeyboard()&&e.altKey&&!e.ctrlKey&&e.shiftKey&&(e.code==='Space'||e.key===' ')){e.preventDefault();if(!e.repeat)go(screens[(screens.indexOf(scr)+1)%screens.length]);return}
 if(e.altKey)return;
 const study=scr==='learn'||scr==='review';
 const root=study&&document.querySelector('.scr.on .wc');
 const editing=!active.disabled&&(tag==='input'||tag==='textarea'||tag==='select'||active.isContentEditable);
 // Ctrl+Z navigates only in the study card / word answer field.
 // Keep browser text undo in My sentence, editors, settings and other inputs.
 if(study&&e.ctrlKey&&!e.shiftKey&&(e.code==='KeyZ'||e.key.toLowerCase()==='z')&&!MORE&&!document.querySelector('dialog[open],#wfCloud[open],#wfProfileMenu[open]')&&(!editing||active.matches('.kbinput,.learn-input'))&&!active.closest('.own-example')){
  const prev=$(scr==='learn'?'#lprev':'#rprev');
  if(prev&&!prev.disabled){e.preventDefault();if(!e.repeat)prev.click()}
  return;
 }
 // A held Enter must not verify again or activate a newly focused control.
 if(study&&e.key==='Enter'&&e.repeat){e.preventDefault();return}

 if(study&&dailyKeyboard(document.querySelector('.scr.on'),active,e)){e.preventDefault();return}
 if(study&&!e.defaultPrevented&&!e.ctrlKey&&!e.shiftKey&&['ArrowUp','ArrowDown'].includes(e.key)&&moveCardKeyboard(root,active,e.key==='ArrowUp'?-1:1)){e.preventDefault();return}
 if(study&&e.key==='Escape'&&root?.querySelector('.card-key-focus')&&active.matches('.definition-play,.example-play,.word-play')){e.preventDefault();clearCardKeyboard(root);return}
 if(active.closest?.('.own-example'))return;
 if(e.key==='?'&&!editing&&!e.ctrlKey){e.preventDefault();if(!e.repeat)openShortcuts();return}
 if(study&&e.ctrlKey&&e.key==='Enter'){e.preventDefault();if(!e.repeat)root?.querySelector(root.querySelector('.learn-entry')?'.learn-help':'.helpbtn')?.click();return}
 if(study&&(e.code==='Space'||e.key===' ')){
  const selected=desktopCardKeyboard()&&root?.contains(active)&&active.matches('.definition-play,.example-play,.word-play')&&!active.disabled?active:null;
  if(selected&&e.repeat){e.preventDefault();return}
  if(selected){e.preventDefault();if(e.shiftKey||e.ctrlKey){root.studyAudio?.select(selected.dataset.playbackKey);if(e.shiftKey)root.studyAudio?.record();else root.studyAudio?.repeat()}else selected.click();clearCardKeyboard(root);return}
  if(e.repeat){if(e.ctrlKey||e.shiftKey||!editing)e.preventDefault();return}
  if(e.ctrlKey){e.preventDefault();root?.studyAudio?.repeat();return}
  if(e.shiftKey){e.preventDefault();root?.studyAudio?.record();return}
  if(!editing){e.preventDefault();root?.studyAudio?.next();return}
 }
 if(e.ctrlKey)return;
 if(study&&desktopCardKeyboard()&&root?.contains(active)&&active.matches('.definition-play,.example-play,.word-play')&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!e.repeat&&!active.disabled){active.click();clearCardKeyboard(root)}return}
 if(scr==='review'&&e.shiftKey&&/^Digit[1-4]$/.test(e.code)){e.preventDefault();if(root?.classList.contains('open')&&!e.repeat)root.querySelectorAll('.nx')[Number(e.code.slice(-1))-1]?.click();return}
 if(study&&e.key==='Escape'&&tag==='input'){e.preventDefault();active.blur();return}

 if(study&&e.key==='ArrowLeft'&&e.shiftKey&&!e.repeat){e.preventDefault();$(scr==='learn'?'#lprev':'#rprev').click();return}
 if(tag==='input'||tag==='textarea'||tag==='select'||active.isContentEditable)return;
 /* Enter never rates an open card by itself; use an explicit rating or swipe. */
 if(study&&root?.dataset.answer==='choice'&&!root.classList.contains('open')&&/^[1-6]$/.test(e.key)){e.preventDefault();if(!e.repeat)root.querySelectorAll('.answer-choice')[Number(e.key)-1]?.click();return}
 const input=study&&studyInput();
 if(input&&e.key.length===1&&e.key!==' '){e.preventDefault();input.focus({preventScroll:true});input.setRangeText(e.key,input.selectionStart,input.selectionEnd,'end');input.dispatchEvent(new Event('input',{bubbles:true}));return}
 if(input&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();input.focus({preventScroll:true});document.querySelector(input.matches('.learn-input')?'.scr.on .learn-check':'.scr.on .kbcheck').click();return}
 if(e.repeat)return;
 if(scr==='free'){if(e.key==='ArrowLeft')goStory(-1);else if(e.key==='ArrowRight')goStory(1)}
 if(study&&NAV[scr]){if(e.key==='ArrowLeft'){e.preventDefault();NAV[scr].left?.()}else if(e.key==='ArrowRight'){e.preventDefault();NAV[scr].right?.()}}
});

/* ---------- chrome (re-rendered on language switch) ---------- */
function applyNavStyle(){const nav=$('#nav');if(!nav)return;nav.dataset.style=NAV_STYLE;const handle=nav.querySelector('.nav-handle'),items=nav.querySelector('.nav-items');const folded=NAV_STYLE==='collapsed'&&!NAV_EXPANDED;nav.dataset.folded=String(folded);if(handle){handle.hidden=NAV_STYLE!=='collapsed';handle.setAttribute('aria-expanded',String(!folded));handle.setAttribute('aria-label',folded?tx('Show navigation','Показать навигацию'):tx('Hide navigation','Свернуть навигацию'))}if(items)items.hidden=folded}
function buildNav(){
  $('#nav').innerHTML=`<button type="button" class="nav-handle" aria-controls="navItems" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 14 5-5 5 5"/></svg><span class="nav-grip" aria-hidden="true"></span></button><div class="nav-items" id="navItems">`+ [['home',t('navHome')],['blocks',t('navBlocks')],['learn',t('navLearn')],['review',t('navReview')],['free',t('navFree')]]
    .map(([k,label])=>`<button type="button" data-go="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${label}</button>`).join('')+'</div>'; 
  $('#nav .nav-handle').onclick=()=>{NAV_EXPANDED=!NAV_EXPANDED;applyNavStyle()};applyNavStyle();
  const activeId=document.querySelector('.scr.on').id;
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===activeId));
}
function counts(words=pool()){
 const now=Date.now(),day=new Date(now).toDateString(),priorities=new Set(NEXT);
 let nNew=0,nRev=0,known=0,learning=0,today=0,upcoming=null,earliest=Infinity;
 // Learn and block statistics still describe the selection. Only Review
 // and the upcoming review date can include other blocks.
 const selection=!reviewSelectedOnly&&words.length!==W.length?new Set(words):null;
 for(const w of reviewSelectedOnly?words:W){
  const selected=!selection||selection.has(w);
  if(PROG[w.id]==null){if(selected)nNew++;continue}
  const p=state(w);
  if(reviewEligible(w,p)){
   if(p.due<=now)nRev++;
   if(p.due<earliest){upcoming=w;earliest=p.due}
  }
  if(!selected)continue;
  const mastered=learned(w);
  if(mastered)known++;
  if(!p.seen||p.learnPending||(!mastered&&priorities.has(w.id)))nNew++;
  if(p.seen&&!mastered)learning++;
  if(p.history?.some(h=>['review','manual','recall'].includes(h.source)&&new Date(h.review).toDateString()===day))today++;
 }
 return {nNew,nRev,known,learning,today,upcoming};
}
// Treat local calendar days as integers, including across daylight-saving changes.
const dayMs=86400000;
function studyDay(time){
 const date=new Date(time);
 return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/dayMs;
}
function activityHistory(words,progress,today){
 const days=new Map();
 function add(time,w,kind){
  if(!time)return;
  const day=studyDay(time);if(!Number.isFinite(day)||day>today)return;
  if(!days.has(day))days.set(day,new Map());
  const events=days.get(day);
  if(!events.has(w))events.set(w,new Set());
  events.get(w).add(kind);
 }
 for(const w of words){
  const s=progress[w.id];if(!s)continue;
  add(s.introducedAt,w,0);if(s.masteredAt)add(s.masteredAt,w,2);
  let successes=0;
  for(const log of s.history||[]){
   if(!['review','manual','recall'].includes(log.source))continue;
   add(log.review,w,1);
   if(log.rating>=3&&++successes===6)add(log.review,w,2);
  }
 }
 return days;
}
const studyLocale=()=>LANG==='ru'?'ru-RU':'en-GB';
const activityFormats=new Map();
function studyDate(day,format={day:'numeric',month:'short'}){
 const key=studyLocale()+JSON.stringify(format);
 if(!activityFormats.has(key))activityFormats.set(key,new Intl.DateTimeFormat(studyLocale(),{...format,timeZone:'UTC'}));
 return activityFormats.get(key).format(day*dayMs).replace(/\.$/,'');
}
const activityNames=()=>[tx('New','Новые'),tx('Reviewed','Повторены'),tx('Learned','Выучены')];
function activityRange(days,start,end){
 const groups=[new Set(),new Set(),new Set()],all=new Set();
 for(let d=start;d<=end;d++)days.get(d)?.forEach((types,w)=>{
  all.add(w);types.forEach(k=>groups[k].add(w));
 });
 return {groups,all};
}
function activityWords(title,rows){
 const sh=$('#sheet');restoreSheet();WFSpeech.stop();
 sh.innerHTML='<div class="act-head"><strong></strong><button class="pill" id="sCancel">×</button></div><div class="act-list"></div>';
 sh.querySelector('strong').textContent=title+' · '+rows.size;
 const close=$('#sCancel');close.onclick=closeSheet;close.setAttribute('aria-label',tx('Close','Закрыть'));
 const list=sh.querySelector('.act-list');
 if(!rows.size)list.textContent=tx('No words for this period.','За этот период слов нет.');
 const entries=[...rows].sort(([a],[b])=>a.en.localeCompare(b.en,'en'));
 let at=0;
 function page(){
  const fragment=document.createDocumentFragment(),limit=Math.min(at+60,entries.length);
  for(;at<limit;at++){
   const [word,note]=entries[at],b=document.createElement('button');
   b.className='srow link';
   b.innerHTML='<span><b>'+esc(word.en)+'</b><small>'+esc(word.ru||'')+'</small></span><small>'+esc(note)+'</small>';
   b.onclick=()=>openWordInfo(word);
   fragment.append(b);
  }
  if(at<entries.length){
   const more=document.createElement('button');more.className='btn g';more.textContent=tx('Show more','Показать ещё');
   more.onclick=()=>{more.remove();page()};fragment.append(more);
  }
  list.append(fragment);
 }
 page();$('#ovl').classList.add('on');sh.scrollTop=0;
}
let activityOffset=0,activityPeriod=0;
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&$('#home.on')&&$('#studyActivity')?.dataset.localDay!==String(studyDay(Date.now())))renderHome();
});
function renderActivity(words){
 const host=$('#studyActivity');if(!host)return;
 const today=studyDay(Date.now()),days=activityHistory(words,PROG,today),names=activityNames();
 host.dataset.localDay=String(today);
 if(!days.size)activityOffset=0;
 const monday=today-(new Date(today*dayMs).getUTCDay()+6)%7;
 const mondayStart=monday-12*7-activityOffset*91,end=Math.min(today,mondayStart+90);
 let streak=0,first=today;
 for(const d of days.keys())first=Math.min(first,d);
 for(let d=days.has(today)?today:today-1;days.has(d);d--)streak++;
 const labels=[tx('Mon','Пн'),' ',tx('Wed','Ср'),' ',tx('Fri','Пт'),' ',tx('Sun','Вс')];
 const months=[],cells=[];
 let lastMonth=-1;
 for(let i=0;i<13;i++){
  const start=mondayStart+7*i,date=new Date(start*dayMs),month=date.getUTCMonth();
  if(month!==lastMonth){
   if(i<12&&(i||date.getUTCDate()<21))months.push('<span style="grid-column:'+(i+1)+' / span 2">'+studyDate(start,{month:'short'})+'</span>');
   lastMonth=month;
  }
  for(let j=0;j<7;j++){
   const day=start+j,n=days.get(day)?.size||0,level=n>=20?4:n>=10?3:n>=5?2:n?1:0;
   const description=studyDate(day,{day:'numeric',month:'long',year:'numeric'})+' · '+n;
   cells.push(day>today?'<i></i>':'<button data-study-day="'+day+'" data-level="'+level+'" title="'+description+'" aria-label="'+description+'"'+(day===today?' aria-current="date"':'')+'></button>');
  }
 }
 const periodNames=[tx('7 days','7 дней'),tx('12 weeks','12 недель'),tx('12 months','12 месяцев')];
 const bars=[],now=new Date(today*dayMs);
 for(let i=activityPeriod===0?6:11;i>=0;i--){
  let start,finish,label;
  if(activityPeriod===0){
   start=finish=today-i;label=studyDate(start,{weekday:'short'});
  }else if(activityPeriod===1){
   start=monday-7*i;finish=Math.min(today,start+6);label=studyDate(start,{day:'2-digit',month:'2-digit'});
  }else{
   const y=now.getUTCFullYear(),m=now.getUTCMonth()-i;
   start=Date.UTC(y,m,1)/dayMs;finish=Math.min(today,Date.UTC(y,m+1,1)/dayMs-1);label=studyDate(start,{month:'short'});
  }
  const title=start===finish?studyDate(start):studyDate(start)+' – '+studyDate(finish);
  const range=activityRange(days,start,finish);
  // One segment per card in each column. The detail view retains every activity type.
  const counts=[0,0,0];
  range.all.forEach(w=>counts[range.groups[2].has(w)?2:range.groups[0].has(w)?0:1]++);
  bars.push({start,finish,title,label,range,counts});
 }
 const max=Math.max(2,...bars.map(b=>b.range.all.size)),scale=2*Math.ceil(max/2);
 const total=activityRange(days,bars[0].start,today);
 const dateRange=studyDate(mondayStart)+' – '+studyDate(end,{day:'numeric',month:'short',year:'numeric'});
 host.innerHTML=`<section class="card act-calendar">
  <div class="act-head"><strong>${tx('Activity','Активность')}</strong><span class="act-streak">${tx('Streak','Дней подряд')} · ${streak}</span></div>
  <div class="act-head act-dates"><button data-shift="1" aria-label="${tx('Earlier','Раньше')}" ${first>=mondayStart?'disabled':''}>‹</button><span>${dateRange}</span><button data-shift="-1" aria-label="${tx('Later','Позже')}" ${activityOffset?'':'disabled'}>›</button></div>
  <div class="act-months">${months.join('')}</div>
  <div class="act-grid"><div class="act-week">${labels.map(l=>'<span>'+l+'</span>').join('')}</div><div class="act-days">${cells.join('')}</div></div>
  <div class="act-key">${tx('Words per day','Слов за день')}${[0,1,5,10,20].map((n,i)=>'<span><i data-level="'+i+'"></i>'+n+(i?'+':'')+'</span>').join('')}</div>
 </section>
 <section class="card act-chart">
  <div class="act-head"><strong>${tx('Words','Слова')}</strong><select aria-label="${tx('Period','Период')}">${periodNames.map((name,i)=>'<option value="'+i+'" '+(i===activityPeriod?'selected':'')+'>'+name+'</option>').join('')}</select></div>
  <div class="act-plot">
   <div class="act-axis"><span>${scale}</span><span>${scale/2}</span><span>0</span></div>
   <div class="act-bars">${bars.map((bar,i)=>{
    const n=bar.range.all.size;
    return `<button data-bar="${i}" title="${bar.title} · ${n}" aria-label="${bar.title} · ${n}"><span class="act-stack" style="height:${100*n/scale}%">${bar.counts.map((v,k)=>v?'<i data-kind="'+k+'" style="flex:'+v+'"></i>':'').join('')}</span>${n?'<b style="bottom:'+100*n/scale+'%">'+n+'</b>':''}<small>${bars.length===7||i%2===0?bar.label:''}</small></button>`;
   }).join('')}</div>
  </div>
  <div class="act-breakdown">${names.map((name,i)=>'<button data-group="'+i+'"><i data-kind="'+i+'"></i>'+name+'<b>'+total.groups[i].size+'</b></button>').join('')}</div>
  <p>${tx('Each bar counts distinct words. Tap a bar or category to see the list.','Столбец показывает число разных слов. Нажми на него или на категорию, чтобы открыть список.')}</p>
 </section>`;
 function show(title,range){
  activityWords(title,new Map([...range.all].map(w=>[w,names.filter((_,k)=>range.groups[k].has(w)).join(' · ')])));
 }
 function showGroup(title,items){activityWords(title,new Map([...items].map(w=>[w,'›'])))}
 host.querySelector('select').onchange=e=>{activityPeriod=Number(e.target.value);renderActivity(words)};
 host.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const {shift,studyDay:day,bar,group}=b.dataset;
  if(shift){activityOffset=Math.max(0,activityOffset+Number(shift));renderActivity(words)}
  else if(day)show(studyDate(+day,{day:'numeric',month:'long',year:'numeric'}),activityRange(days,+day,+day));
  else if(bar!==undefined)show(bars[bar].title,bars[bar].range);
  else if(group!==undefined)showGroup(names[group]+' · '+periodNames[activityPeriod],total.groups[group]);
 };
 const summary=$('#home .progress-summary');
 summary.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const which=[...summary.children].indexOf(b);
  showGroup(b.querySelector('span').textContent,which===2?activityRange(days,today,today).groups[1]:words.filter(w=>which===1?learned(w):state(w).seen&&!learned(w)));
 };
}

function renderGreeting(){
 const profiles=globalThis.WFProfiles;
 const name=profiles?.registry?.read().profiles.find(p=>p.id===profiles.id)?.name.trim();
 const showName=name&&!/^(main(?: profile)?|основной(?: профиль)?)$/i.test(name);
 $('#hiText').textContent=showName?t('hi').replace(/!$/,'')+', '+name+'!':t('hi');
}
window.addEventListener('wf:profile-renamed',renderGreeting);
function renderLevelAccess(){
 const el=$('#wfLevelBlocks');if(!el||!globalThis.WFPlacement)return;
 const suggest=levelRecommendation();
 el.textContent=levelPath()?tx('Learn by level: ','Обучение по уровню: ')+LEVELS[levelPlan.level]+(suggest!=null?' · '+tx('Suggested: ','Рекомендуем: ')+LEVELS[suggest]:'') :tx('Learn: selected blocks · Levels','Learn: выбранные колоды · Уровни');
 el.onclick=()=>openWelcome(false);
}
function renderWelcome(){
 let el=$('#wfWelcome');
 if(!globalThis.WFPlacement)return;
 try{if((globalThis.WFProfiles?.storage??localStorage).getItem('wf_intro_v1')==='true'||Object.keys(PROG).length){el?.remove();return}}catch{}
 if(!el){el=document.createElement('aside');el.id='wfWelcome';el.className='wf-language-offer';$('#home .top').after(el)}
 el.innerHTML=`<strong>${tx('Find your vocabulary level','Определи уровень словарного запаса')}</strong><p>${tx('Take the optional assessment or choose a starting level.','Пройди необязательный тест или выбери начальный уровень.')}</p><div class="wf-language-actions"><button class="btn" id="introOpen">${tx('Get started','Начать')}</button><button class="btn g" id="introSkip">${tx('Start at A1','Начать с A1')}</button></div>`;
 $('#introSkip').onclick=()=>{if(setLevelPlan({mode:'level',level:0})){finishWelcome();renderLevelAccess()}};
 $('#introOpen').onclick=()=>openWelcome(false);
}
function finishWelcome(){storeJSON('wf_intro_v1',true);$('#wfWelcome')?.remove()}
function openWelcome(settings){
 if(!globalThis.WFPlacement){toast(tx('Level assessment unavailable','Оценка уровня недоступна'));return}
 SETTINGS_PARENT=settings?'settings':'close';SETTINGS_PAGE='intro';
 stopSentenceDrive();driveStop();WFSpeech.stop();
 const sh=$('#sheet');
 const page=(title,body)=>{
  sh.innerHTML=settingsHeading(title,true,settings?tx('Back to settings','Назад к настройкам'):tx('Close','Закрыть'))+'<div class="placement-page">'+body+'</div>';
  bindSettingsBack();$('#ovl').classList.add('on');
  const focus=sh.querySelector('#placementInput')||sh.querySelector('h2');if(focus){focus.tabIndex=focus.tagName==='INPUT'?0:-1;focus.focus({preventScroll:true})}
 };
 const safeLevel=v=>Math.max(0,Math.min(5,Number(v)||0));
 const choose=(level,assessment=levelPlan.assessment)=>{
  const prior=Number($('#placementLower')?.value??levelPlan.lower);
  if(!setLevelPlan({mode:'level',level:safeLevel(level),lower:Math.max(0,Math.min(30,prior)),assessment}))return;
  finishWelcome();renderLevelAccess();backFromSettings();
 };
 const range=x=>x.low.toLocaleString(LANG==='ru'?'ru-RU':'en-US')+'–'+x.high.toLocaleString(LANG==='ru'?'ru-RU':'en-US');
 function result(r){
  const rows=r.bands.map(b=>`<div class="placement-band"><b>${b.level}</b><progress max="1" value="${b.score??0}"></progress><span>${b.score==null?'—':Math.round(b.score*100)+'%'} (${b.n})</span></div>`).join('');
  page(tx('Vocabulary estimate','Оценка словарного запаса'),`<p class="mu">${tx('Approximate result from','Приблизительный результат по')} ${r.questions} ${tx('questions. Not a CEFR certificate.','заданиям. Не сертификат CEFR.')}</p>
   <div class="placement-stats"><div><small>${tx('Recognition','Пассивный запас')}</small><strong>≈ ${r.passive.center.toLocaleString()}</strong><small>${range(r.passive)}</small></div><div><small>${tx('Cued recall','Активный запас')}</small><strong>≈ ${r.active.center.toLocaleString()}</strong><small>${range(r.active)}</small></div></div>
   <small class="mu">${tx('Rough intervals within the reference list of','Ориентировочные интервалы в пределах справочника из')} ${r.total.toLocaleString()} ${tx('headwords, not all English words. Recall includes definition and first-letter cues.','слов, а не всего английского языка. Припоминание проверено с определением и первой буквой.')}</small>
   ${rows}<h3>${tx('Recommended starting level','Рекомендуемый начальный уровень')} · ${LEVELS[r.recommended]}</h3>
   <button class="btn" id="placementAccept">${tx('Start from ','Начать с ')}${LEVELS[r.recommended]}</button><button class="btn g" id="placementLevelChoice">${tx('Choose another level','Выбрать другой уровень')}</button><button class="btn g" id="placementRetry">${tx('Retake','Пройти снова')}</button>`);
  $('#placementAccept').onclick=()=>choose(r.recommended,r);$('#placementLevelChoice').onclick=()=>menu(r.recommended,r);$('#placementRetry').onclick=run;
 }
 function run(){
  const test=WFPlacement.makeTest();
  function draw(){
   const q=test.next();if(!q){result(WFPlacement.report(test.results));return}
   const {item,type}=q,number=test.results.length+1,cloze=item.context;
   const title=type==='recognize'?tx('Choose the meaning','Выбери значение'):type==='context'?tx('Complete the sentence','Дополни предложение'):tx('Recall the word','Вспомни слово');
   const cue=type==='recognize'?esc(item.word):type==='context'?esc(cloze):esc(item.def)+'<br><small>'+esc(LANG==='ru'?item.ru:'')+'</small><small> · '+esc(item.word[0])+'…</small>';
   const options=q.options.map((x,i)=>`<button class="btn g" data-placement-option="${i}">${esc(type==='recognize'?(LANG==='ru'?x.ru:x.def):x.word)}</button>`).join('');
   page(title,`<small class="mu">${tx('Question','Задание')} ${number} · ${tx('48–60 total','48–60 всего')}</small><progress max="60" value="${number-1}"></progress><p class="placement-cue" id="placementCue">${cue}</p>${type==='recall'?`<form id="placementForm"><input id="placementInput" aria-labelledby="placementCue" lang="en" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${tx('Type the English word','Введите английское слово')}" required><button class="btn">${tx('Next','Далее')}</button></form>`:options}
    <button class="btn g" id="placementPass">${tx('I don’t know','Не знаю')}</button><button class="pill" id="placementQuit">${tx('Skip test','Пропустить тест')}</button>`);
   let used=false;const submit=v=>{if(used)return;used=true;test.submit(v);draw()};
   sh.querySelectorAll('[data-placement-option]').forEach(b=>b.onclick=()=>submit(q.options[+b.dataset.placementOption].word));
   if(type==='recall')$('#placementForm').onsubmit=e=>{e.preventDefault();submit($('#placementInput').value)};
   $('#placementPass').onclick=()=>submit('');$('#placementQuit').onclick=()=>menu();
  }draw();
 }
 function menu(selected=levelPlan.level,assessment=levelPlan.assessment){
  const suggest=levelRecommendation(),stored=assessment?.passive&&assessment?.active&&Number.isInteger(assessment.recommended)?assessment:null;
  const available=Array(6).fill(0);for(const w of W){const i=WFPlacement.levelOf(w);if(i>=0)available[i]++}
  const opts=LEVELS.map((l,i)=>`<option value="${i}" ${i===selected?'selected':''}>${l} · ${available[i]}</option>`).join('');
  page(tx('Vocabulary learning','Обучение лексике'),`<p class="mu">${tx('Choose a level path or study the selected decks without a level filter.','Выбери обучение по уровню или выбранные колоды без фильтра уровня.')}</p>
   <button class="btn" id="placementTest">${tx('Determine my level · 5–10 min','Определить уровень · 5–10 мин')}</button>
   ${stored?`<p class="mu">${tx('Last assessment: ','Последний тест: ')}${LEVELS[safeLevel(stored.recommended)]} · ${tx('recognition','пассивный запас')} ${range(stored.passive)} · ${tx('recall','активный запас')} ${range(stored.active)}</p>`:''}
   ${suggest!=null?`<button class="pill" id="placementSuggested">${tx('Based on recent study: ','По последним повторениям: ')}${LEVELS[suggest]}</button>`:''}
   <div class="sbox"><label class="srow"><span>${tx('Starting level','Начальный уровень')}</span><select id="placementLevel">${opts}</select></label>
   <label class="srow"><span>${tx('Earlier levels (%)','Предыдущие уровни (%)')}</span><select id="placementLower">${[0,5,10,15,20,25,30].map(v=>`<option value="${v}" ${v===levelPlan.lower?'selected':''}>${v}%</option>`).join('')}</select></label>
   <p class="mu" id="placementAvailable"></p><small class="mu">${tx('Without a matched level: ','Без определённого уровня: ')}${W.length-available.reduce((a,b)=>a+b,0)} · ${tx('available in their original decks','доступны в прежних колодах')}</small></div>
   <button class="btn" id="placementApply">${tx('Start level path','Начать по уровню')}</button>
   <button class="btn g" id="placementSkip">${tx('Skip and start at A1','Пропустить и начать с A1')}</button>
   <button class="btn g" id="placementBlocks">${tx('Study selected decks','Учить выбранные колоды')}</button>
   <details><summary>${tx('How levels are assigned','Как определяются уровни')}</summary><p class="mu">${tx('Based on CEFR-J 1.5 (Yukio Tono, TUFS) and Octanove C1/C2 1.0 (CC BY-SA 4.0). Approximate headword levels; different meanings may differ. Unclassified cards stay in their decks. Pending recalls and Learn next have priority.','По CEFR-J 1.5 (Yukio Tono, TUFS) и Octanove C1/C2 1.0 (CC BY-SA 4.0). Уровни слов ориентировочные, значения могут различаться. Слова без уровня остаются в колодах. Незавершённое обучение и Learn next имеют приоритет.')}</p><a href="https://github.com/openlanguageprofiles/olp-en-cefrj" target="_blank" rel="noopener noreferrer">${tx('Reference data and terms','Данные и условия использования')}</a></details>`);
  const update=()=>{const level=safeLevel($('#placementLevel').value),lower=Number($('#placementLower').value),fresh=W.filter(w=>PROG[w.id]==null||!state(w).seen),plan=WFPlacement.order(fresh,level,lower);
   $('#placementAvailable').textContent=tx('New cards: ','Новые карточки: ')+plan.current+' · '+tx('earlier levels','предыдущие уровни')+' '+(plan.words.length-plan.current)+(plan.current?'':'. '+tx('No new cards at this level. Import a deck or select another level.','Нет новых карточек этого уровня. Импортируй колоду или выбери другой уровень.'));
  };update();$('#placementLevel').onchange=update;$('#placementLower').onchange=update;
  $('#placementTest').onclick=run;$('#placementApply').onclick=()=>choose($('#placementLevel').value,stored);$('#placementSkip').onclick=()=>choose(0,stored);
  $('#placementBlocks').onclick=()=>{if(setLevelPlan({mode:'blocks',assessment:stored})){finishWelcome();renderLevelAccess();backFromSettings()}};
  if($('#placementSuggested'))$('#placementSuggested').onclick=()=>{ $('#placementLevel').value=String(suggest);update()};
 }menu();
}
function renderHome(){
  renderWelcome();renderLevelAccess();
  const words=pool(),c=counts(words);if(levelPath())c.nNew=queueFor('learn').length;const rev=c.nRev>0,n=rev?c.nRev:c.nNew;
  renderGreeting();
  const date=new Date(),dateLocale=LANG==='ru'?'ru-RU':'en-US',dateText=$('#dateText');
  dateText.textContent=t('today')+' · '+date.toLocaleDateString(dateLocale,{day:'numeric',month:'short'});
  dateText.title=t('today')+' '+date.toLocaleDateString(dateLocale,{day:'numeric',month:'long'});
  $('#dueLabel').textContent=t(rev?'dueLabel':'heroNew');$('#dueCount').textContent=t('words',n);$('#estimateLabel').textContent=t('estimate',Math.max(1,Math.round(n*0.7)));
  const hb=$('#startReviewBtn');hb.textContent=t(rev?'startReview':'startLearn');hb.dataset.go=rev?'review':'learn';
  $('#modesHeading').textContent=t('modes');
  $('#tileLearn').textContent=t('navLearn');$('#tileReview').textContent=t('navReview');
  $('#tileBlocks').textContent=t('navBlocks');$('#tileFree').textContent=t('navFree');
  $('#nLearn').textContent=c.nNew;$('#nReview').textContent=c.nRev;$('#nBlocks').textContent=SEL.size;
  $('#progressHeading').textContent=t('progress');$('#wordsLearnedLabel').textContent=t('wordsLearned');$('#ownExLabel').textContent=t('ownEx');
  const tot=words.length;$('#learnedFrac').textContent=c.known+' / '+tot;$('#learnedBar').style.width=(tot?c.known/tot*100:0)+'%';$('#settingsBtn').title=tx('Settings','Настройки');const profileButton=$('#wfProfileButton');if(profileButton){profileButton.title=tx('Profile and sync','Профиль и синхронизация');profileButton.setAttribute('aria-label',profileButton.title)}
  if(n===0){$('#dueLabel').textContent=tx('All caught up','На сегодня всё');$('#dueCount').textContent='✓';$('#estimateLabel').textContent=c.upcoming?dueText(c.upcoming):tx('Choose another block or practice','Выберите другой блок или практику');hb.textContent=t('navFree');hb.dataset.go='free'}
  $('#learningCount').textContent=c.learning;$('#learnedCount').textContent=c.known;$('#todayCount').textContent=c.today;
  $('#learningLabel').textContent=tx('Learning','Изучается');$('#learnedLabel').textContent=tx('Learned','Выучено');$('#todayLabel').textContent=tx('Reviewed today','Повторено сегодня');
  if($('#home').classList.contains('on'))renderActivity(words);
  const continueBtn=$('#continueBtn');let last=null;try{last=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_last_study'));const q=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_session_'+last)||'null');if(!q||q.i>=q.ids.length)last=null}catch(e){}continueBtn.hidden=false;continueBtn.textContent=tx('Continue learning','Продолжить обучение');continueBtn.dataset.go=['learn','review'].includes(last)?last:'learn';paintSilentMode();
  $('#ltitle').textContent=t('newWords');$('#rtitle').textContent=t('reviewTitle');
}
function confirmResetProgress(parent='profile'){SETTINGS_PAGE='reset';SETTINGS_PARENT=parent;const sh=$('#sheet');sh.innerHTML=`<h2>${t('resetProgress')}</h2><p>${tx('Reset progress for ALL words? Cards, stars, recordings and stories will remain.','Сбросить прогресс ВСЕХ слов? Карточки, звёздочки, записи и истории сохранятся.')}</p><div class="two"><button class="btn g" id="sCancel">${t('cancel')}</button><button class="btn" id="confirmReset">${t('resetProgress')}</button></div>`;$('#sCancel').onclick=backFromSettings;$('#confirmReset').onclick=()=>{if(!storeJSON(PKEY,{}))return;PROG={};for(const key of ['wf_session_learn','wf_session_review','wf_last_study'])try{(globalThis.WFProfiles?.storage ?? localStorage).removeItem(key)}catch(e){}closeSheet();renderHome();renderBlocks();NAV.learn.restart();NAV.review.restart();toast(t('toastReset'))};$('#ovl').classList.add('on')}
function settingsHeading(title,back=false,backLabel=CARD_MENU&&CARD_SECTION_PARENT==='menu'?tx('Back to menu','Назад в меню'):tx('Back to settings','Назад к настройкам')){return `<div class="settings-heading">${back?`<button type="button" class="settings-back" id="settingsBack" aria-label="${backLabel}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 5-7 7 7 7M5 12h14"/></svg></button>`:''}<h2>${title}</h2></div>`}
function settingsReturn(){return `<button type="button" class="btn g" id="settingsReturn">${CARD_MENU&&CARD_SECTION_PARENT==='menu'?tx('Back to menu','Назад в меню'):tx('Back to settings','Назад к настройкам')}</button>`}
function settingsSource(){if($('#ovl').classList.contains('on')&&$('#settingsDone'))return 'settings';if($('#sheet').classList.contains('card-popover')&&CARD_MENU)return 'menu';return 'close'}
function backFromSettings(){closeMicTest();WFSpeech.stop();if(SETTINGS_PARENT==='language-engine')openLanguageTools();else if(SETTINGS_PARENT==='settings')openSettings();else if(SETTINGS_PARENT==='menu'&&CARD_MENU)openCardMenu(CARD_MENU,true);else if(SETTINGS_PARENT==='profile'){closeSheet();if(profileMenu)profileMenu.open=true}else closeSheet()}
function bindSettingsBack(){for(const id of ['settingsBack','settingsReturn']){const button=$('#'+id);if(button)button.onclick=backFromSettings}$('#sheet').scrollTop=0}
function interfaceModeDescription(){
 return {basic:tx('Cards, decks and essential settings.','Карточки, колоды и основные настройки.'),standard:tx('Practice, personal examples and card editing.','Практика, свои примеры и редактирование карточек.'),advanced:tx('All tools and detailed settings.','Все инструменты и детальные настройки.')}[INTERFACE_MODE];
}
function interfaceModeHTML(){
 return `<div class="sbox interface-mode-box"><strong>${tx('Interface level','Уровень интерфейса')}</strong><div class="interface-mode-switch" role="group" aria-label="${tx('Interface level','Уровень интерфейса')}">${INTERFACE_MODES.map(mode=>`<button type="button" data-interface-choice="${mode}" aria-pressed="${mode===INTERFACE_MODE}">${mode[0].toUpperCase()+mode.slice(1)}</button>`).join('')}</div><p class="mu" id="interfaceModeDescription" aria-live="polite">${interfaceModeDescription()}</p></div>`;
}
function markInterfaceRows(selector,level){
 $('#sheet').querySelectorAll(selector).forEach(el=>(el.closest('.srow')||el).classList.add('ui-'+level));
}
function setInterfaceMode(mode){
 if(!INTERFACE_MODES.includes(mode)||mode===INTERFACE_MODE)return;
 if(restoringBackup||VOCAB_DELETING||window.WFKokoro?.isBusy?.()||window.WFLanguageEngine?.status?.()?.busy||window.WFCloud?.isBusy?.()){toast(tx('Finish active work first','Сначала завершите активные операции'));return}
 if(!storeJSON(INTERFACE_MODE_KEY,mode))return;
 INTERFACE_MODE=mode;document.documentElement.dataset.interfaceMode=mode;
 if(basicInterface()){
  closeVocabSwipe();
  if(VOCAB_BULK){clearVocabBulk();renderBlocks()}
  if($('#free').classList.contains('on'))go('home');
 }
 document.querySelectorAll('.wc').forEach(syncOwnExampleVisibility);
 $('#sheet').querySelectorAll('[data-interface-choice]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.interfaceChoice===mode)));
 const description=$('#interfaceModeDescription');if(description)description.textContent=interfaceModeDescription();
}
function openSettings(){
 clearExampleUndo();clearVoiceUndo();closeMicTest();SETTINGS_PAGE="root";leaveCardEditor();CARD_SECTION_PARENT="settings";driveStop();applyStudyControls();stopCardRecording();
 const cur=()=>document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
 $('#sheet').innerHTML=`${settingsHeading(tx('Settings','Настройки'),!!CARD_MENU,tx('Back to menu','Назад в меню'))}${interfaceModeHTML()}<div class="sbox settings-list">
 ${CARD_MENU?'':`<button type="button" class="srow link" id="settingsIntro"><span>${tx('Vocabulary level & assessment','Уровень и оценка словарного запаса')}</span><span class="v">›</span></button>
 <button type="button" class="srow link" id="settingsAudio"><span>${tx('Audio','Озвучка')}</span><span class="v">›</span></button>
 <button type="button" class="srow link" id="settingsMicrophone"><span>${tx('Microphone','Микрофон')}</span><span class="v">›</span></button>
 <button type="button" class="srow link" id="settingsMask"><span>${tx('Hidden word','Скрытое слово')}</span><span class="v">${t('mask_'+MASK)} ›</span></button>`}
 <button type="button" class="srow link" id="settingsLanguageTools"><span>${tx('Language engine','Языковой движок')}</span><span class="v">›</span></button><button type="button" class="srow link" id="settingsKeys"><span>${tx('Keyboard shortcuts (computer)','Горячие клавиши (для компьютера)')}</span><span class="v">›</span></button></div>
${!CARD_MENU&&globalThis.WFDeviceSettings?`<div class="sgroup">${tx('Device settings','Настройки устройства')}</div><div class="sbox"><label class="srow"><span>${tx('Device','Устройство')}</span><select id="deviceMode"><option value="auto">Auto · ${globalThis.WFDeviceSettings.detected==='desktop'?tx('Computer','Компьютер'):tx('Phone','Телефон')}</option><option value="desktop">${tx('Computer','Компьютер')}</option><option value="phone">${tx('Phone','Телефон')}</option></select></label></div>`:''}
 <div class="sgroup">${tx('Learning','Обучение')}</div><div class="sbox"><label class="srow"><span>${tx('New words / day','Новых слов в день')}</span><input id="dailyGoalInput" type="number" min="1" max="100" step="1" value="${DAILY_GOAL}" style="width:76px;text-align:center"></label><label class="srow"><span>${tx('Review only selected blocks','Повторять только выбранные блоки')}</span><input type="checkbox" class="swi" id="reviewSelectedOnly" ${reviewSelectedOnly?'checked':''}></label><label class="srow"><span>${tx('Hide learned words','Скрыть выученные слова')}</span><input type="checkbox" class="swi" id="hideLearnedToggle" ${HIDE_LEARNED?'checked':''}></label></div>
 <div class="sgroup">${tx('Interface','Интерфейс')}</div><div class="sbox"><label class="srow"><span>${tx('Help button','Кнопка «Помощь»')}</span><select id="helpMode"><option value="hint" ${HELP_MODE==='hint'?'selected':''}>${tx('Hint, then correct','Подсказать, затем исправить')}</option><option value="insert" ${HELP_MODE==='insert'?'selected':''}>${tx('Insert letter','Вставить букву')}</option></select></label><label class="srow"><span>${tx('Visual feedback while typing','Подсветка правильности при вводе')}</span><input id="visualAnswerFeedback" class="swi" type="checkbox" ${VISUAL_ANSWER?'checked':''}></label><label class="srow"><span>${tx('Highlight the word being learned','Выделять изучаемое слово')}</span><input id="highlightWord" class="swi" type="checkbox" ${highlightWord?'checked':''}></label><div class="srow"><label for="sentenceLine">${tx('Line under sentences','Линия под предложением')}</label><select id="sentenceLine">${[['full',tx('With labels','С подписями')],['line',tx('Line only','Только линия')],['off',tx('Off','Нет')]].map(([v,label])=>`<option value="${v}" ${LINE===v?'selected':''}>${label}</option>`).join('')}</select></div><label class="srow"><span>${tx('Navigation bar','Панель навигации')}</span><select id="navStyle"><option value="normal" ${NAV_STYLE==='normal'?'selected':''}>${tx('Normal','Обычная')}</option><option value="compact" ${NAV_STYLE==='compact'?'selected':''}>${tx('Compact','Компактная')}</option><option value="collapsed" ${NAV_STYLE==='collapsed'?'selected':''}>${tx('Collapsible','Сворачиваемая')}</option></select></label><label class="srow"><span>${tx('My sentence in Learning','Моё предложение в Learning')}</span><input type="checkbox" class="swi" id="ownExampleLearnToggle" ${ownExampleEnabled('learn')?'checked':''}></label><label class="srow"><span>${tx('My sentence in Review','Моё предложение в Review')}</span><input type="checkbox" class="swi" id="ownExampleReviewToggle" ${ownExampleEnabled('review')?'checked':''}></label><label class="srow"><span>${tx('My sentence: display','Моё предложение: отображение')}</span><select id="ownExampleVisibility" ${!OWN_EXAMPLE_MODES.learn&&!OWN_EXAMPLE_MODES.review?'disabled':''}><option value="collapsed" ${OWN_EXAMPLE_VIS==='collapsed'?'selected':''}>${tx('Collapsed','Свёрнуто')}</option><option value="expanded" ${OWN_EXAMPLE_VIS==='expanded'?'selected':''}>${tx('Expanded','Раскрыто')}</option></select></label><label class="srow"><span>${tx('Edit examples from card','Править примеры из карточки')}</span><select id="exampleActionsMode">${[['hidden',tx('Compact icons','Компактные значки')],['buttons',tx('Text buttons','Кнопки с текстом')],['swipe',tx('Swipe','Свайп')]].map(([v,label])=>`<option value="${v}" ${EXAMPLE_ACTION_MODE===v?'selected':''}>${label}</option>`).join('')}</select></label><label class="srow"><span>${tx('Keyboard suggestion hide','Скрывать подсказки клавиатуры')}</span><input type="checkbox" class="swi" id="keyboardHintsToggle" ${!KEYBOARD_HINTS?'checked':''}></label>
 ${globalThis.WFDeviceSettings?.mode==='desktop'?`<label class="srow"><span>${tx('Shortcut hints on hover','Горячие клавиши при наведении')}</span><input type="checkbox" class="swi" id="shortcutHoverToggle" ${shortcutHintsEnabled()?'checked':''}></label>`:''}
 <div class="srow"><span>${tx('Language','Язык')}</span><span class="seg"><button type="button" data-l="en" class="${LANG==='en'?'on':''}">EN</button><button type="button" data-l="ru" class="${LANG==='ru'?'on':''}">RU</button></span></div>
 <div class="srow"><span>${tx('Theme','Тема')}</span><span class="seg"><button type="button" data-th="light" class="${cur()==='light'?'on':''}">${tx('Light','Светлая')}</button><button type="button" data-th="dark" class="${cur()==='dark'?'on':''}">${tx('Dark','Тёмная')}</button></span></div></div>
 <button class="btn" id="settingsDone">${tx('Done','Готово')}</button>`;
 const modeSelect=$('#deviceMode');if(modeSelect){modeSelect.value=globalThis.WFDeviceSettings.choice;modeSelect.onchange=()=>{if(restoringBackup||window.WFKokoro?.isBusy?.()||window.WFLanguageEngine?.status?.()?.busy||window.WFCloud?.isBusy?.()){modeSelect.value=globalThis.WFDeviceSettings.choice;toast(tx('Finish active work first','Сначала завершите активные операции'));return}if(!confirm(tx('Switch device settings and reload?','Переключить настройки устройства и перезагрузить?'))){modeSelect.value=globalThis.WFDeviceSettings.choice;return}try{globalThis.WFDeviceSettings.setMode(modeSelect.value);location.reload()}catch(_){modeSelect.value=globalThis.WFDeviceSettings.choice;toast(tx('Could not save on this device','Не удалось сохранить на устройстве'))}}}
 const hoverToggle=$('#shortcutHoverToggle');if(hoverToggle)hoverToggle.onchange=()=>{if(!storeJSON('wf_shortcut_hints',hoverToggle.checked))hoverToggle.checked=shortcutHintsEnabled();};
 if($('#settingsIntro'))$('#settingsIntro').onclick=()=>openWelcome(true);
 if($('#settingsAudio'))$('#settingsAudio').onclick=openAudioSettings;if($('#settingsMicrophone'))$('#settingsMicrophone').onclick=openMicSettings;if($('#settingsMask'))$('#settingsMask').onclick=openMask;$('#settingsLanguageTools').onclick=openLanguageTools;$('#settingsKeys').onclick=openShortcuts;$('#settingsDone').onclick=finishSettings;
 $('#highlightWord').onchange=e=>{
  if(storeJSON('wf_highlight_word',e.target.checked)){highlightWord=e.target.checked;applyWordHighlight()}
  else e.target.checked=highlightWord;
 };
 $('#sentenceLine').onchange=e=>{const v=e.target.value;if(!LINE_MODES.includes(v))return;try{devicePrefStorage().setItem('wf_line',v);LINE=v;applyLine()}catch(_){e.target.value=LINE;toast(tx('Could not save on this device','Не удалось сохранить на устройстве'))}};
 $('#navStyle').onchange=e=>{const value=e.target.value;if(!['normal','compact','collapsed'].includes(value))return;if(storeJSON(NAV_STYLE_KEY,value)){NAV_STYLE=value;NAV_EXPANDED=false;applyNavStyle()}else e.target.value=NAV_STYLE};
 if(window.WFReading){WFReading.interfaceControls?.($('#sentenceLine').closest('.srow'));const b=document.createElement('button');b.className='btn g ui-advanced';b.textContent=tx('Example sources and count','Источники и число примеров');b.onclick=()=>WFReading.settings();$('#exampleActionsMode').closest('.srow').after(b)}
 $('#sheet').querySelectorAll('[data-interface-choice]').forEach(b=>b.onclick=()=>setInterfaceMode(b.dataset.interfaceChoice));
 markInterfaceRows('#settingsMicrophone,#settingsMask,#reviewSelectedOnly,#hideLearnedToggle,#highlightWord,#ownExampleLearnToggle,#ownExampleReviewToggle,#showStars','standard');
 markInterfaceRows('#settingsLanguageTools,#settingsKeys,#sentenceLine,#navStyle,#ownExampleVisibility,#exampleActionsMode,#keyboardHintsToggle,#shortcutHoverToggle,#showCardSource,#showSource','advanced');
 const deviceBox=$('#deviceMode')?.closest('.sbox');if(deviceBox){deviceBox.classList.add('ui-advanced');deviceBox.previousElementSibling?.classList.add('ui-advanced')}
 $('#exampleActionsMode').onchange=e=>{const value=e.target.value;if(!EXAMPLE_ACTION_MODES.includes(value))return;if(storeJSON(EXAMPLE_ACTION_KEY,value)){EXAMPLE_ACTION_MODE=value;applyExampleActionMode()}else e.target.value=EXAMPLE_ACTION_MODE};
 $('#helpMode').onchange=e=>{if(storeJSON(HELP_MODE_KEY,e.target.value))HELP_MODE=e.target.value;else e.target.value=HELP_MODE};
 $('#visualAnswerFeedback').onchange=e=>{if(storeJSON(VISUAL_ANSWER_KEY,e.target.checked)){VISUAL_ANSWER=e.target.checked;document.querySelectorAll('.wc').forEach(card=>card.refreshTypingFeedback?.())}else e.target.checked=VISUAL_ANSWER};
 $('#keyboardHintsToggle').onchange=e=>{if(storeJSON(KEYBOARD_HINTS_KEY,!e.target.checked)){KEYBOARD_HINTS=!e.target.checked;applyKeyboardHints()}else e.target.checked=!KEYBOARD_HINTS};
 for(const [mode,id] of [['learn','ownExampleLearnToggle'],['review','ownExampleReviewToggle']])$('#'+id).onchange=e=>{const next={...OWN_EXAMPLE_MODES,[mode]:e.target.checked};if(storeJSON(OWN_EXAMPLE_MODES_KEY,next)){OWN_EXAMPLE_MODES=next;applyOwnExampleVisibility();$('#ownExampleVisibility').disabled=!next.learn&&!next.review}else e.target.checked=ownExampleEnabled(mode)};
 $('#ownExampleVisibility').onchange=e=>{const value=e.target.value;if(!['expanded','collapsed'].includes(value))return;if(storeJSON(OWN_EXAMPLE_VIS_KEY,value)){OWN_EXAMPLE_VIS=value;applyOwnExampleVisibility()}else e.target.value=OWN_EXAMPLE_VIS};
 $('#dailyGoalInput').onchange=e=>{const n=Math.max(1,Math.min(100,Math.round(Number(e.target.value)||10)));DAILY_GOAL=n;try{(globalThis.WFProfiles?.storage ?? localStorage).setItem(DAILY_GOAL_KEY,String(n))}catch(err){}e.target.value=n;NAV.learn.redraw()};
 $('#reviewSelectedOnly').onchange=e=>{
  if(!storeJSON(REVIEW_SELECTED_KEY,e.target.checked)){e.target.checked=reviewSelectedOnly;return}
  reviewSelectedOnly=e.target.checked;
  NAV.review.restart();renderHome();
 };
 $('#hideLearnedToggle').onchange=e=>{HIDE_LEARNED=e.target.checked;try{(globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_hide_learned',HIDE_LEARNED?'1':'0');window.WFCloud?.changed?.('wf_hide_learned')}catch(err){}renderHome();renderBlocks();NAV.learn.restart();NAV.review.restart()};
 if(CARD_MENU)$('#settingsBack').onclick=()=>openCardMenu(CARD_MENU,true);
 $('#sheet').querySelectorAll('[data-l]').forEach(b=>b.onclick=()=>{if(LANG!==b.dataset.l){document.querySelector('.langToggle').click();openSettings()}});
 $('#sheet').querySelectorAll('[data-th]').forEach(b=>b.onclick=()=>{if(cur()!==b.dataset.th)document.querySelector('.themeToggle').click();$('#sheet').querySelectorAll('[data-th]').forEach(x=>x.classList.toggle('on',x.dataset.th===cur()))});
 $('#sheet').scrollTop=0;$('#ovl').classList.add('on');
}


// Estimate only from observed forward progress; reset on phase or total changes.
function progressEstimator(){
 let key=null,first=0,last=0,at=0,lastAt=0,rate=0;
 return (phase,done,total,now=Date.now())=>{
  if(!Number.isFinite(done)||!Number.isFinite(total)||total<=0)return null;
  if(phase!==key||done<last){key=phase;first=last=done;at=lastAt=now;rate=0;return done>=total?0:null}
  if(done>last&&now>lastAt){const sample=(done-last)/(now-lastAt)*1000;rate=rate?rate*.65+sample*.35:sample;last=done;lastAt=now}
  if(done>=total)return 0;
  if(done<=first||now-at<1500||now-lastAt>Math.max(15000,(total-done)/Math.max(rate,.0001)*1000)||!rate)return null;
  return Math.max(1,(total-done)/rate);
 };
}
function etaText(seconds){
 const left=window.WFTaskMeter?.timeLeft?.(seconds,LANG==='ru');
 return left?' · '+left:'';
}
function progressPercent(done,total){return total>0?Math.max(0,Math.min(done>=total?100:99,Math.floor(done/total*100))):0}
// Source links refer to the actual engines and upstream models, not unofficial mirrors.
const ENGINE_SOURCES={
 browser:[['Web Speech API','https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API']],
 system:[['Web Speech API','https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API']],
 tiny:[['OpenAI','https://huggingface.co/openai/whisper-tiny.en'],['ONNX','https://huggingface.co/onnx-community/whisper-tiny.en']],
 base:[['OpenAI','https://huggingface.co/openai/whisper-base.en'],['ONNX','https://huggingface.co/onnx-community/whisper-base.en']],
 grammar:[['Google','https://huggingface.co/google/flan-t5-small'],['ONNX','https://huggingface.co/Xenova/flan-t5-small']],
 gec:[['Unbabel','https://huggingface.co/Unbabel/gec-t5_small'],['ONNX','https://huggingface.co/Alfre9s/ourfamilybook-grammar']],
 kokoro:[['Hexgrad','https://huggingface.co/hexgrad/Kokoro-82M'],['ONNX','https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX']],
 mymemory:[['MyMemory API','https://mymemory.translated.net/doc/spec.php'],['Terms','https://mymemory.translated.net/terms-and-conditions']]
};
function engineSourceLinks(id){const links=ENGINE_SOURCES[id];return links?'<span class="engine-source-label">'+tx('Source:','Источник:')+'</span> '+links.map(([name,url])=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(name)+' ↗</a>').join(' <span aria-hidden="true">·</span> '):'<span>'+tx('Built-in WordSkill rules','Встроенные правила WordSkill')+'</span>'}
function paintEngineSource(el,id){if(!el||el.dataset.engineSource===id)return;el.dataset.engineSource=id;el.innerHTML=engineSourceLinks(id)}
let languageOffer=null,languageOfferBusy=false,languageOfferDismissed=false;
const languageOfferKey='wf_language_setup_deferred_v1';
function languageOfferMissing(){return [!globalThis.WFKokoro?.ready?.()?'kokoro':null,!globalThis.WFLanguageEngine?.modelStatus('gec')?.ready?'gec':null].filter(Boolean)}
function languageOfferStatus(){
 const k=globalThis.WFKokoro,l=globalThis.WFLanguageEngine,items=languageOfferMissing();
 return {items,ready:!!k&&!!l&&!items.length};
}
function openLanguageOffer(force=false){
 const k=globalThis.WFKokoro,l=globalThis.WFLanguageEngine;if(!k||!l)return;
 if(languageOffer?.isConnected){languageOffer.hidden=false;return}
 if(!force&&!languageOfferMissing().length)return;
 const el=document.createElement('aside');languageOffer=el;el.className='wf-language-offer';el.setAttribute('role','region');el.setAttribute('aria-label',tx('Recommended language tools','Рекомендуемые языковые инструменты'));
 if(!force&&$('#wfWelcome'))$('#wfWelcome').after(el);else $('#home').prepend(el);
 const render=()=>{
  const {items,ready}=languageOfferStatus();
  if(!el.isConnected)return;
  el.innerHTML=`<strong>${tx('Better pronunciation and grammar','Улучшенная озвучка и грамматика')}</strong><p>${tx('Set up the recommended tools on this device. Downloads only after confirmation.','Настройте рекомендуемые инструменты на этом устройстве. Загрузка только после подтверждения.')}</p><div class="wf-language-list"><span>Kokoro · ${k.ready()?tx('Installed','Установлено'):'110–150 MB'}</span><span>GEC-T5 Small (Beta) · ${l.modelStatus('gec').ready?tx('Installed','Установлено'):'~97 MB'}</span><span>MyMemory · ${tx('Online translation · no download','Онлайн-перевод · без загрузки')}</span></div><div class="wf-language-sample"><a href="https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX" target="_blank" rel="noopener noreferrer">${tx('Official voice samples','Официальные примеры голосов')} ↗</a><button type="button" class="pill" data-language-preview>${tx('▶ Listen to Kokoro','▶ Послушать Kokoro')}</button></div><audio data-language-demo controls preload="none" hidden></audio><p class="mu">${tx('MyMemory and browser recognition may send text or speech to their online providers. No voice or text is sent by this setup.','MyMemory и браузерное распознавание могут отправлять текст или речь своим онлайн-провайдерам. При установке текст и голос не отправляются.')}</p><div class="wf-language-actions"><button type="button" class="btn" data-language-install>${items.length?tx('Install missing tools','Установить недостающие')+' · '+(items.includes('kokoro')?(items.includes('gec')?'~207–247 MB':'110–150 MB'):'~97 MB'):tx('Use recommended tools','Использовать рекомендуемые')}</button><button type="button" class="btn g" data-language-later>${tx('Not now','Не сейчас')}</button></div><p data-language-progress class="mu" role="status"></p>`;
  const start=el.querySelector('[data-language-install]'),later=el.querySelector('[data-language-later]'),demo=el.querySelector('[data-language-demo]'),status=el.querySelector('[data-language-progress]');
  el.querySelector('[data-language-preview]').onclick=()=>{demo.hidden=false;demo.src='https://cdn-uploads.huggingface.co/production/uploads/61b253b7ac5ecaae3d1efe0c/IPKhsnjq1tPh3JmHH8nEg.wav';demo.play().catch(()=>{status.textContent=tx('Open the official sample page if playback fails.','Если аудио не воспроизводится, откройте страницу примеров.')})};
  later.onclick=()=>{if(languageOfferBusy)return;try{localStorage.setItem(languageOfferKey,'1')}catch(_){}languageOfferDismissed=true;demo.pause();el.remove();languageOffer=null};
  start.onclick=async()=>{
   if(languageOfferBusy||k.isBusy?.()||l.status().busy){status.textContent=tx('Another audio or model task is active.','Выполняется другая загрузка или генерация.');return}
   languageOfferBusy=true;start.disabled=later.disabled=true;demo.pause();WFSpeech.stop();
   let offK,offL,current='';
   const progress=()=>{const m=current==='kokoro'?k.status():l.modelStatus('gec'),pct=current==='kokoro'?m.percent:m.transferPercent??m.percent;status.textContent=(current==='kokoro'?'Kokoro':'GEC-T5')+' · '+(Number.isFinite(pct)?Math.floor(pct)+'%':tx('Preparing…','Подготовка…'))};
   try{
    await k.verify?.();await l.verifyCache?.();
    if(!k.ready()){current='kokoro';offK=k.subscribe(progress);progress();await k.prepare();offK?.();offK=null}
    WFSpeech.configure({engine:'kokoro'});
    if(!l.modelStatus('gec').ready){current='gec';offL=l.subscribe(progress);progress();await l.prepare('gec');offL?.();offL=null}
    await k.verify?.();await l.verifyCache?.();if(!k.ready()||!l.modelStatus('gec').ready)throw Error(tx('Model files are not fully cached','Файлы модели сохранены не полностью'));l.configure({speech:'browser',grammar:'gec'});
    try{localStorage.removeItem(languageOfferKey)}catch(_){}languageOfferDismissed=false;el.remove();languageOffer=null;toast(tx('Recommended tools are configured','Рекомендуемые инструменты настроены'))
   }catch(e){status.textContent=tx('Setup incomplete. Retry only missing models. ','Установка не завершена. Повторно загрузятся только недостающие модели. ')+String(e.message||e);start.disabled=later.disabled=false}
   finally{offK?.();offL?.();languageOfferBusy=false;if(el.isConnected){const missing=languageOfferMissing();start.textContent=missing.length?tx('Retry missing models','Установить недостающие модели'):tx('Use recommended tools','Использовать рекомендуемые');start.disabled=later.disabled=false}}
  };
 };render();
}
async function checkLanguageOffer(){
 const k=globalThis.WFKokoro,l=globalThis.WFLanguageEngine;if(!k||!l)return;
 try{await Promise.all([k.verify?.(),l.verifyCache?.()]);if(localStorage.getItem(languageOfferKey)==='1'||languageOfferDismissed)return}catch(_){}
 if(!languageOfferMissing().length)return;
 if(document.querySelector('#home.scr.on')&&!$('#ovl').classList.contains('on'))openLanguageOffer();
 else window.addEventListener('wf:home',()=>{if(!languageOfferDismissed&&!$('#ovl').classList.contains('on'))openLanguageOffer()},{once:true})
}
window.addEventListener('wf:app-ready',checkLanguageOffer,{once:true});
function openLanguageTools(){
 closeMicTest();WFSpeech.stop();stopCardRecording();SETTINGS_PARENT='settings';SETTINGS_PAGE='language-tools';
 const api=globalThis.WFLanguageEngine,kokoro=globalThis.WFKokoro,sh=$('#sheet');
 if(!api){sh.innerHTML=settingsHeading(tx('Language engine','Языковой движок'),true)+settingsReturn();bindSettingsBack();$('#ovl').classList.add('on');return}
 const option=(v,label)=>'<option value="'+v+'">'+label+'</option>';
 const modelRow=(id,name,size)=>`<div class="language-model" data-model="${id}" hidden><div class="language-model-state"><span data-state role="status"></span><button type="button" class="pill" data-download title="${size}"></button></div><progress max="100" data-progress hidden></progress><small class="mu" data-detail hidden></small></div>`;
 sh.innerHTML=`${settingsHeading(tx('Language engine','Языковой движок'),true)}

 <div class="sgroup">${tx('Grammar checker','Проверка грамматики')}</div><div class="sbox language-section"><select id="langGrammar" aria-label="${tx('Grammar checker','Проверка грамматики')}">${option('rules',tx('Basic offline rules','Базовые офлайн-правила'))}${option('grammar','FLAN-T5 Small')}${option('gec','GEC-T5 Small (Beta)')}</select><div class="engine-source" id="grammarSource"></div>${modelRow('grammar','FLAN-T5 Small',api.models.grammar.mb)}${modelRow('gec','GEC-T5 Small',api.models.gec?.mb||'~97 MB')}</div>
 <div class="sgroup">${tx('Text to speech','Озвучивание')}</div><div class="sbox language-section"><select id="langAudio" aria-label="${tx('Text to speech','Озвучивание')}">${option('system',tx('System TTS','Системная озвучка'))}${option('kokoro','Kokoro')}</select><div class="engine-source" id="languageAudioSource"></div><select id="langKokoroVoice" aria-label="${tx('Voice','Голос')}">${option('am_michael',tx('Male','Мужской'))}${option('af_heart',tx('Female','Женский'))}${option('alternate',tx('Male / Female (mixed)','Мужской / женский'))}</select>${modelRow('kokoro','Kokoro','~110–150 MB')}</div>
 <div class="sgroup">${tx('Translation','Перевод')}</div><div class="sbox"><div class="srow"><span>MyMemory</span><small class="mu">EN → RU · ${tx('Online','Онлайн')}</small></div><div class="engine-source engine-source-inset">${engineSourceLinks('mymemory')}</div><button type="button" class="srow link" id="forgetTranslationConsent" ${translationAllowed()?'':'hidden'}>${tx('Ask again before sending text to MyMemory','Снова спрашивать перед отправкой текста в MyMemory')}</button></div><button type="button" class="srow link" id="languageRecommended">${tx('Recommended language tools','Рекомендуемые языковые инструменты')}</button>${settingsReturn()}`;
 $('#forgetTranslationConsent').onclick=e=>{
  try{localStorage.removeItem(translationConsentKey());e.currentTarget.hidden=true;toast(tx('Permission removed','Разрешение отозвано'))}
  catch{toast(tx('Could not remove permission','Не удалось отозвать разрешение'))}
 };
 $('#languageRecommended').onclick=()=>{closeSheet();go('home');openLanguageOffer(true)};
 const grammar=$('#langGrammar'),audio=$('#langAudio'),voice=$('#langKokoroVoice');
 const rows=[...sh.querySelectorAll('.language-model')],estimators=new Map(rows.map(r=>[r.dataset.model,progressEstimator()]));
 const paint=()=>{if(!grammar.isConnected)return;const prefs=api.settings(),ap=WFSpeech.settings(),busy=api.status().busy,k=kokoro?.status();
  grammar.value=prefs.grammar;audio.value=ap.engine;voice.value=ap.kokoroVoice;voice.hidden=ap.engine!=='kokoro';
  paintEngineSource(sh.querySelector('#grammarSource'),prefs.grammar);paintEngineSource(sh.querySelector('#languageAudioSource'),ap.engine);
  for(const row of rows){const id=row.dataset.model,btn=row.querySelector('[data-download]'),bar=row.querySelector('[data-progress]'),detail=row.querySelector('[data-detail]'),label=row.querySelector('[data-state]'),isK=id==='kokoro',m=isK?k:api.modelStatus(id);
   const active=isK?!!k?.installing:!!m?.active,ready=!!m?.ready,checking=active&&(isK?['initializing','voice'].includes(k.phase):m.stage==='testing');
   row.hidden=!active&&!(isK?ap.engine==='kokoro':prefs.grammar===id);
   const partial=isK?m?.inventory&&[m.inventory.model,m.inventory.michael,m.inventory.heart].some(Boolean):!!m?.count;
   const pct=active?(isK?m?.percent:m?.totalKnown?m.transferPercent:null):ready?100:isK?null:m?.percent;
   const hasPct=Number.isFinite(pct),estimate=active&&!checking&&hasPct?estimators.get(id)(id+':'+(m.startedAt??m.startTime??'active'),pct,100):null;
   label.dataset.state=active?'loading':ready?'ready':m?.stage==='error'?'error':partial?'partial':'missing';
   label.textContent=active?(checking?tx('Testing','Проверка'):hasPct?tx('Downloading','Загрузка'):tx('Preparing','Подготовка'))+(hasPct&&!checking?etaText(estimate)+' · '+Math.floor(pct)+'%':''):ready?tx('✓ Installed','✓ Установлено')+' · 100%':m?.stage==='error'?tx('Error · retry','Ошибка · повторить'):partial?tx('Partial','Частично')+(hasPct?' · '+Math.round(pct)+'%':''):!m?tx('Unavailable','Недоступно'):tx('Not installed','Не установлено');
   btn.textContent=active?tx('Cancel','Отмена'):partial?tx('Resume','Продолжить'):tx('Download','Скачать');btn.hidden=ready&&!active;
   btn.disabled=!m||(!active&&(ready||busy||!!kokoro?.isBusy?.()));
   bar.hidden=!(hasPct&&(active&&!checking||!ready&&partial));bar.value=hasPct?Math.max(0,Math.min(100,pct)):0;
   detail.hidden=m?.stage!=='error'||active;
   detail.textContent=m?.stage==='error'?m.detail||'':'';
  }
 };
 const select=(kind,value)=>{try{api.configure({[kind]:value})}catch(e){toast(String(e.message||e))}paint()};
 grammar.onchange=()=>select('grammar',grammar.value);
 audio.onchange=()=>{WFSpeech.configure({engine:audio.value});paint()};voice.onchange=()=>{WFSpeech.configure({kokoroVoice:voice.value});paint()};
 for(const row of rows)row.querySelector('[data-download]').onclick=async()=>{const id=row.dataset.model,isK=id==='kokoro';if(isK?kokoro?.status().installing:api.modelStatus(id).active){isK?kokoro.cancelPrepare():api.cancel();return}if(isK?kokoro?.ready():api.modelStatus(id).ready)return;if(api.status().busy||kokoro?.isBusy?.())return;try{if(isK)await kokoro.prepare();else await api.prepare(id)}catch(_){}finally{if(isK)kokoro?.verify?.();else api.verifyCache();paint()}};
 let off,offK,timer;const refresh=()=>{if(!grammar.isConnected){off?.();offK?.();clearInterval(timer);return}paint()};off=api.subscribe(refresh);offK=kokoro?.subscribe(refresh);timer=setInterval(refresh,1000);
 bindSettingsBack();$('#ovl').classList.add('on');paint();api.verifyCache();kokoro?.verify?.();
}

let MIC_TEST=null;
function closeMicTest(){const test=MIC_TEST;if(!test)return;MIC_TEST=null;test.capture?.cancel();test.stopMeter?.();clearTimeout(test.timer);if(test.audio){test.audio.pause();test.audio.removeAttribute('src');test.audio.load?.()}if(test.url)URL.revokeObjectURL(test.url)}
function openMicSettings(){
 closeMicTest();SETTINGS_PARENT=settingsSource();SETTINGS_PAGE='microphone';leaveCardEditor();driveStop();stopCardRecording();WFSpeech.stop();
 const sh=$('#sheet'),switches=[['noiseSuppression',tx('Noise suppression','Шумоподавление')],['autoGainControl',tx('Auto gain control','Автоматическая громкость')],['echoCancellation',tx('Echo cancellation','Эхоподавление')],['trimStart',tx('Shorten initial silence (~0.25 sec)','Сократить тишину в начале (~0,25 с)')],['trim',tx('Trim trailing silence','Обрезать тишину в конце')],['normalize',tx('Normalize quiet recordings','Выравнивать тихие записи')]];
 sh.innerHTML=`${settingsHeading(tx('Microphone','Микрофон'),true)}<div class="sbox"><div class="srow col"><label for="micMode">${tx('Recording mode','Режим записи')}</label><select id="micMode"><option value="enhanced">${tx('Enhanced voice','Улучшенный голос')}</option><option value="natural">${tx('Natural voice','Естественный голос')}</option><option value="custom">${tx('Custom','Пользовательский')}</option></select></div>${switches.map(([key,label])=>`<label class="srow"><span>${label}</span><input type="checkbox" class="swi" data-mic-pref="${key}"></label>`).join('')}<div class="srow"><label for="micBitrate">${tx('Target quality','Качество записи')}</label><select id="micBitrate">${[64,96,128,160].map(n=>`<option value="${n}">${n} kbps</option>`).join('')}</select></div><details class="audio-priority-preview"><summary>${tx('Details','Подробнее')}</summary><p class="mu">${tx('Natural mode preserves pronunciation. Trimming keeps pauses inside speech. Processing may increase WAV size. Actual format depends on your device.','Естественный режим сохраняет произношение. Обрезка сохраняет паузы внутри речи. Обработка может увеличить размер WAV. Формат зависит от устройства.')}</p></details></div><div class="sgroup">${tx('Test microphone','Проверка микрофона')}</div><div class="sbox"><div class="srow col"><div class="mic-test-phrase">I would like to improve my pronunciation.</div><label for="micLevel">${tx('Input level','Уровень микрофона')}</label><meter id="micLevel" min="0" max="1" low=".1" high=".75" optimum=".45" value="0"></meter><p class="mu" id="micActual"></p><p class="mu" id="micStatus" role="status"></p><button class="btn" type="button" id="micRecord">${tx('Record test','Записать тест')}</button><audio id="micPlayback" controls hidden></audio></div></div>${settingsReturn()}`;
 recordingPanel(sh);
 const mode=$('#micMode'),rate=$('#micBitrate'),fields=[...sh.querySelectorAll('[data-mic-pref]')],button=$('#micRecord'),status=$('#micStatus'),meter=$('#micLevel'),audio=$('#micPlayback');
 const test={audio,url:null,timer:null,capture:null,stopMeter:null,recording:false};MIC_TEST=test;
 const active=()=>MIC_TEST===test&&button.isConnected;
 const paint=()=>{mode.value=MIC_PREFS.mode;rate.value=MIC_PREFS.bitrate;fields.forEach(el=>{el.checked=MIC_PREFS[el.dataset.micPref]})};
 const enable=on=>{mode.disabled=rate.disabled=!on;fields.forEach(el=>el.disabled=!on)};
 const apply=next=>{if(storeJSON(MIC_KEY,next)){MIC_PREFS=next;resetMicrophone()}paint()};
 mode.onchange=()=>{if(mode.value==='custom'){apply({...MIC_PREFS,mode:'custom'});return}apply({...MIC_PREFS,...MIC_PRESETS[mode.value],mode:mode.value})};
 rate.onchange=()=>apply({...MIC_PREFS,bitrate:Number(rate.value)});
 fields.forEach(el=>el.onchange=()=>apply({...MIC_PREFS,mode:'custom',[el.dataset.micPref]:el.checked}));
 const stopMeter=()=>{test.stopMeter?.();test.stopMeter=null;meter.value=0};
 const startMeter=stream=>{
  const Context=window.AudioContext||window.webkitAudioContext;if(!Context){meter.hidden=true;return}
  let context,source,frame=0;try{context=new Context();source=context.createMediaStreamSource(stream);const analyser=context.createAnalyser();analyser.fftSize=1024;source.connect(analyser);context.resume()?.catch(()=>{});const data=new Uint8Array(analyser.fftSize);const tick=()=>{if(!active()||!test.recording)return;analyser.getByteTimeDomainData(data);let sum=0;for(const x of data)sum+=((x-128)/128)**2;meter.value=Math.min(1,Math.sqrt(sum/data.length)*3);frame=requestAnimationFrame(tick)};test.stopMeter=()=>{cancelAnimationFrame(frame);source.disconnect();context.close()?.catch(()=>{})};tick()}catch(_){meter.hidden=true;try{source?.disconnect();context?.close()?.catch(()=>{})}catch(_){}}
 };
 test.capture=recordingController({valid:active,onstart:stream=>{
  if(!active())return;test.recording=true;button.disabled=false;button.textContent=tx('Stop recording','Остановить запись');status.textContent=tx('Recording… (15 seconds max)','Запись… (до 15 секунд)');enable(false);const actual=stream.getAudioTracks?.()[0]?.getSettings?.()||{},details=[];for(const [key,label] of switches.slice(0,3))if(typeof actual[key]==='boolean')details.push(label+': '+(actual[key]?tx('on','вкл.'):tx('off','выкл.')));if(actual.sampleRate)details.push(Math.round(actual.sampleRate/100)/10+' kHz');$('#micActual').textContent=details.length?tx('Reported by device: ','Устройство сообщает: ')+details.join(' · '):tx('Device does not report active processing settings.','Устройство не сообщает активные параметры обработки.');startMeter(stream);test.timer=setTimeout(()=>{if(active()&&test.recording)test.capture.toggle()},15000)
 },onidle:session=>{test.recording=false;clearTimeout(test.timer);stopMeter();if(active()){enable(true);button.disabled=false;button.textContent=tx('Record test','Записать тест');if(session.cancelled)status.textContent=tx('Recording cancelled','Запись отменена')}},
 onstop:blob=>{if(!active())return;if(!blob.size){status.textContent=tx('Empty recording — try again','Пустая запись — попробуйте снова');return}if(test.url)URL.revokeObjectURL(test.url);test.url=URL.createObjectURL(blob);audio.src=test.url;audio.hidden=false;status.textContent=tx('Ready to listen · ','Готово к прослушиванию · ')+(blob.type||'audio')+' · '+Math.ceil(blob.size/1024)+' KB'},
 onerror:()=>{if(active()){enable(true);button.disabled=false;status.textContent=tx('Could not access the microphone','Не удалось получить доступ к микрофону')}}});
 button.onclick=()=>{if(!test.recording){audio.pause();button.disabled=true;enable(false);status.textContent=tx('Requesting microphone…','Подключение микрофона…')}return test.capture.toggle()};
 paint();bindSettingsBack();$('#ovl').classList.add('on');
}
function missingKokoroTexts(words){
 const out=[],seen=new Set(),api=globalThis.WFKokoro;
 for(const w of words){const parts=[{key:'w:'+w.id,text:w.stem},...definitionParts(w),...(w.ex||[]).map((x,i)=>({key:exampleKey(w,i),text:x.slice(0,3).join(''),src:x[4]}))];
  for(const p of parts){const text=String(p.text||'').trim();if(!api?.eligible(text)||seen.has(text))continue;
   const changed=definitionAudioChanged(p.key,p.text),spoken=p.key.startsWith('d:')?spokenDefinition(p.text):text;
   if(!spoken||seen.has(spoken)||!api?.eligible(spoken))continue;
   const src=originalAudioRemoved(p.key)?null:originalAudioSource(p.key,p.text,p.src);
   if(!changed&&(REC[generatedKey(p.key)]||src))continue;
   seen.add(spoken);out.push(spoken)
  }
 }return out
}
function audioPriorityWords(){
 const allowed=new Set(pool().map(w=>w.id)),live=new Map(W.map(w=>[w.id,w])),unique=ws=>[...new Map(ws.filter(w=>w&&live.has(w.id)&&allowed.has(w.id)).map(w=>[w.id,live.get(w.id)])).values()];
 const review=unique([...(NAV.review?.remaining?.()||[]),...queueFor('review')]);
 const reviewIds=new Set(review.map(w=>w.id)),next=unique([...(NAV.learn?.remaining?.()||[]),...queueFor('learn')]).filter(w=>!reviewIds.has(w.id)&&!learned(w)).slice(0,10);
 return {review,next,words:[...review,...next]};
}
function prioritizeAudioWords(words,priority){
 const wanted=new Set(words.map(w=>w.id)),seen=new Set(),out=[];
 for(const w of [...priority,...words])if(wanted.has(w.id)&&!seen.has(w.id)){seen.add(w.id);out.push(w)}
 return out;
}
function audioScopeOptions(){
 const names=t('blockNames'),indices=names.map((n,i)=>n&&i>=3?i:-1).filter(i=>i>=3),{standalone,groups}=vocabularyDecks(indices);
 const options=[{value:'priority',label:tx('Study + Review','Учёба + повторение')},{value:'selected',label:tx('Selected','Выбранные')},{value:'all',label:tx('All blocks','Все блоки')},{value:'stories-ready',label:tx('Stories · ready to read','Истории · доступные')},{value:'stories-all',label:tx('Stories · all','Истории · все')},{value:'stories-mine',label:tx('Stories · my stories','Истории · мои')}];
 if(names[2])options.push({value:'category:2',label:names[2],indices:[2]});
 for(const i of standalone)options.push({value:'category:'+i,label:names[i],indices:[i]});
 for(const [name,ids] of groups)options.push({value:'group:'+ids.join(','),label:name,indices:ids});
 return options;
}
function openAudioSettings(block=null){
 SETTINGS_PARENT=settingsSource();SETTINGS_PAGE="audio";leaveCardEditor();driveStop();applyStudyControls();stopCardRecording();const prefs=WFSpeech.settings();
 const sw=(id,label,on)=>`<label class="srow"><span>${label}</span><input type="checkbox" class="swi" id="${id}" ${on?'checked':''}></label>`;
 const chips=(attr,items,selected,extra='')=>`<div class="chips ${extra}" role="group">${items.map(([value,label])=>`<button type="button" data-${attr}="${value}" class="${String(selected)===String(value)?'on':''}" aria-pressed="${String(selected)===String(value)}">${label}</button>`).join('')}</div>`;
 $('#sheet').innerHTML=`${settingsHeading(tx('Audio','Озвучка'),true)}<div class="sbox">
 <div class="srow col"><span>${tx('Autoplay (Learning / before Review answer)','Автоозвучка (Learning / до ответа Review)')}</span>${autoplaySelect(prefs.autoplayLevel)}</div>
 <div class="srow col"><span>${tx('Review: after answer','Review: после ответа')}</span>${reviewRevealSelect(prefs.reviewRevealLevel)}</div>
 ${sw('audioAhead',tx('Kokoro · prepare the next 10 cards in the background','Kokoro · готовить следующие 10 карточек в фоне'),aheadEnabled())}
 ${sw('finishReviewClip',tx('Finish current audio when changing Review cards','Доигрывать текущий фрагмент при смене карточки Review'),prefs.finishReviewClip)}
 <div class="srow"><label for="speechEngine">${tx('Engine','Движок')}</label><select id="speechEngine"><option value="system">${tx('System TTS','Системная озвучка')}</option><option value="kokoro">Kokoro · ${tx('local AI','локальная ИИ')}</option></select></div><div class="engine-source engine-source-inset" id="audioEngineSource"></div>
 <div class="srow col" id="kokoroOptions" hidden><label for="kokoroVoice">${tx('Voice','Голос')}</label><select id="kokoroVoice"><option value="am_michael">${tx('Male','Мужской')}</option><option value="af_heart">${tx('Female','Женский')}</option><option value="alternate">${tx('Male / Female (mixed)','Мужской / женский (вперемешку)')}</option></select></div> ${sw('audioMine',tx('Prefer my recording','Предпочитать мою запись'),prefs.myVoice)}<div class="srow col" id="kokoroInstall" hidden><div class="kokoro-install-state" id="kokoroInstallState" role="status"></div><progress id="kokoroProgress" max="100" hidden></progress><div class="two"><button type="button" class="btn g" id="kokoroDownload">${tx('Download model','Скачать модель')}</button><button type="button" class="btn g" id="kokoroCancel" hidden>${tx('Cancel','Отмена')}</button></div><p class="mu" id="kokoroStatus" role="status"></p></div><div class="srow col" id="kokoroBatch"><div class="audio-generation-controls" id="kokoroGenerationControls" hidden><strong>${tx('Audio generation','Генерация озвучки')}</strong><div class="audio-block-selection"><label for="kokoroScope">${tx('Selection','Выбор')}</label><select id="kokoroScope" aria-label="${tx('Selection','Выбор')}"></select></div><p class="mu" id="kokoroScopeCount"></p><div class="audio-parallel-row"><label for="kokoroParallel">${tx('Parallel tasks','Параллельные задачи')}</label><select id="kokoroParallel" aria-label="${tx('Parallel audio tasks','Параллельные задачи озвучки')}"><option value="auto">Auto</option>${(globalThis.WFDeviceSettings?.mode==='desktop'?[1,2,3,4,6,8,12,16]:[1,2,3,4,6]).map(n=>`<option value="${n}">${n}</option>`).join('')}</select></div><p class="mu" id="kokoroParallelHint" hidden></p><details class="audio-priority-preview"><summary><span>${tx('Priority queue','Приоритетная очередь')}</span><span class="mu" id="kokoroPriorityCount"></span></summary><div id="kokoroPriorityWords"></div></details><button type="button" class="btn g" id="kokoroGenerateMissing">${tx('Generate missing audio','Сгенерировать недостающую озвучку')}</button><progress id="kokoroBatchProgress" max="1" value="0" hidden></progress><button type="button" class="pill" id="kokoroStopBatch" hidden>${tx('Stop generation','Остановить генерацию')}</button><p class="mu" id="kokoroBatchStatus" role="status"></p><p class="mu" id="kokoroCoverage"></p></div><label class="srow col" for="kokoroExportScope"><span>${tx('Export contents','Что экспортировать')}</span><select id="kokoroExportScope"><option value="all">${tx('All audio','Вся озвучка')}</option><option value="stories-all">${tx('All stories only','Только истории — все')}</option><option value="stories-mine">${tx('My Write stories only','Только мои истории Write')}</option><option value="stories-generated">${tx('Generated stories only','Только готовые истории')}</option></select></label><div class="two"><button type="button" class="btn g" id="kokoroImportPack">${tx('Import audio pack','Импорт аудио')}</button><button type="button" class="btn g" id="kokoroExportPack">${tx('Export audio pack','Экспорт аудио')}</button></div><label class="srow"><span>${tx('Replace matching audio on import','Заменять совпадающую озвучку при импорте')}</span><input type="checkbox" id="kokoroReplaceAudio"></label><small class="mu">${tx('Off adds missing clips only. Both modes check the entire pack.','Без галочки добавляются только недостающие записи. Проверка одинакова в обоих режимах.')}</small><input id="kokoroPackFile" type="file" accept=".wfaudio,application/octet-stream" hidden><details class="audio-priority-preview"><summary>${tx('Audio pack details','О пакете аудио')}</summary><p class="mu">${tx('Audio only. Export on PC and import on phone. No cards, progress or personal recordings. Batch audio is outside the 256 MB automatic cache limit.','Только озвучка. Экспорт на ПК, импорт на телефон. Без карточек, прогресса и личных записей. Пакеты не ограничены автоматическим кэшем 256 МБ.')}</p></details><p class="mu" id="kokoroPackStatus" role="status"></p></div>

 ${sw('skipDefinitionWithWord',tx('Review: don’t read a definition that contains the word','Review: не озвучивать определение, если в нём есть слово'),prefs.skipDefinitionWithWord)}

 ${sw('showRecordButtons',tx('Show record buttons','Показывать кнопки записи'),prefs.showRecordButtons)}
 ${sw('showTranscription',tx('Show phonetic transcription','Показывать транскрипцию'),showTranscription())}
 ${sw('transcriptionInTranslation',tx('Transcription only with translation','Транскрипция только с переводом'),transcriptionInTranslation())}
 <div class="srow col"><div class="preset-label"><span>${tx('Speed','Скорость')}</span><span>×</span></div>${chips('speed',[.5,.75,1,1.25,1.5,2].map(n=>[n,String(n)]),prefs.speed,'speed-options')}</div>
 <div class="srow col"><div class="preset-label"><span>${tx('Pause before playback','Пауза перед воспроизведением')}</span><span>${tx('sec','с')}</span></div>${chips('pause',[0,150,300,600].map(n=>[n,String(n/1000)]),prefs.pauseMs,'pause-options')}</div>
 <div class="srow col"><div class="preset-label"><span>${tx('Pause between parts','Пауза между частями')}</span><span>${tx('sec','с')}</span></div>${chips('gap',[300,600,1000,1500,3000,4000,5000].map(n=>[n,String(n/1000)]),prefs.playAllPauseMs,'pause-options')}</div>

 </div><div class="two"><button type="button" class="btn g" id="audioSample">${tx('Listen','Прослушать')}</button><button type="button" class="btn" id="audioClose">${tx('Done','Готово')}</button></div>${settingsReturn()}`;
 markInterfaceRows('#finishReviewClip,#audioMine,#showRecordButtons,#showTranscription,#transcriptionInTranslation,[data-gap]','standard');
 markInterfaceRows('#audioAhead,#kokoroBatch,#skipDefinitionWithWord,[data-pause]','advanced');
 $('#audioAhead').onchange=e=>{
  try{devicePrefStorage().setItem('wf_audio_ahead',JSON.stringify(e.target.checked))}catch(_){e.target.checked=aheadEnabled()}
  scheduleAhead();
 };
 $('#transcriptionInTranslation').disabled=!showTranscription();$('#speechEngine').value=prefs.engine||'system';$('#kokoroVoice').value=prefs.kokoroVoice||'am_michael';
 const update=()=>{WFSpeech.configure({engine:$('#speechEngine').value,kokoroVoice:$('#kokoroVoice').value,showRecordButtons:$('#showRecordButtons').checked,myVoice:$('#audioMine').checked,skipDefinitionWithWord:$('#skipDefinitionWithWord').checked,finishReviewClip:$('#finishReviewClip').checked});try{(globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_show_transcription',$('#showTranscription').checked?'1':'0');(globalThis.WFProfiles?.storage??localStorage).setItem('wf_transcription_in_translation',$('#transcriptionInTranslation').checked?'1':'0')}catch(e){}applyTranscriptionLayout();$('#transcriptionInTranslation').disabled=!showTranscription();applyRecordingVisibility()};
 for(const id of ['speechEngine','kokoroVoice','audioMine','skipDefinitionWithWord','showRecordButtons','showTranscription','transcriptionInTranslation','finishReviewClip'])$('#'+id).oninput=update;bindAutoplaySelect($('#sheet'));bindReviewRevealSelect($('#sheet'));
 for(const attr of ['speed','pause','gap'])$('#sheet').querySelectorAll('[data-'+attr+']').forEach(b=>b.onclick=()=>{
  WFSpeech.configure({[attr==='pause'?'pauseMs':attr==='gap'?'playAllPauseMs':'speed']:Number(b.dataset[attr])});
  $('#sheet').querySelectorAll('[data-'+attr+']').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b))});
 });
 const download=$('#kokoroDownload'),cancel=$('#kokoroCancel'),ks=$('#kokoroStatus'),engineSelect=$('#speechEngine'),bar=$('#kokoroProgress'),installState=$('#kokoroInstallState'),installPanel=$('#kokoroInstall'),voicePanel=$('#kokoroOptions');
 const api=globalThis.WFKokoro;
 const generate=$('#kokoroGenerateMissing'),scope=$('#kokoroScope'),stopBatch=$('#kokoroStopBatch'),batchBar=$('#kokoroBatchProgress'),batchStatus=$('#kokoroBatchStatus'),exportPack=$('#kokoroExportPack'),importPack=$('#kokoroImportPack'),packFile=$('#kokoroPackFile'),packStatus=$('#kokoroPackStatus');
 const parallel=$('#kokoroParallel'),parallelHint=$('#kokoroParallelHint'),parallelStorage=devicePrefStorage();
 try{const saved=parallelStorage.getItem('wf_audio_parallel');parallel.value=[...parallel.options].some(o=>o.value===saved)?saved:'auto'}catch(_){parallel.value='auto'}
 const showParallelHint=()=>{const max=globalThis.WFKokoro?.allowedParallel?.(parallel.value);parallelHint.hidden=!Number.isFinite(max)||parallel.value!=='auto'&&Number(parallel.value)<=max;parallelHint.textContent=Number.isFinite(max)?tx('Up to ','До ')+max+tx(' tasks on this device',' задач на устройстве'):'';};
 parallel.onchange=()=>{try{parallelStorage.setItem('wf_audio_parallel',parallel.value)}catch(_){}showParallelHint()};showParallelHint();
 const choices=audioScopeOptions(),modelETA=progressEstimator(),batchETA=progressEstimator(),transferETA=progressEstimator();let coverageInfo=null,transferRun=0;for(const item of choices){const option=document.createElement('option');option.value=item.value;option.textContent=item.label;scope.append(option)}scope.value=choices.find(x=>x.indices?.includes(block))?.value||'priority';
 const scopeWords=()=>{const p=audioPriorityWords(),value=scope.value,ids=choices.find(x=>x.value===value)?.indices;const selected=value==='priority'?p.words:ids?W.filter(w=>ids.some(i=>inBlock(w,i))):value==='selected'?pool():W.filter(w=>w.block>=3||FAV.has(w.id));return prioritizeAudioWords(selected,p.words)};
 const storyScope=()=>scope.value.startsWith('stories-');const scopeUnits=()=>storyScope()?storyGenerationRows(scope.value):scopeWords();const unitTexts=unit=>storyScope()?storyAudioTexts(unit).filter(t=>api?.eligible(t)):missingKokoroTexts([unit]);const unitLabel=()=>storyScope()?tx('stories','историй'):tx('cards','карт.');
 const scopeIdentity=()=>JSON.stringify([scope.value,WFSpeech.settings().kokoroVoice,scopeUnits().map(w=>w.id).sort()]);let currentScopeKey=scopeIdentity();const previousBatch=api?.status().batch;if(previousBatch?.running&&previousBatch.scopeKey){try{const [v]=JSON.parse(previousBatch.scopeKey);if(choices.some(x=>x.value===v))scope.value=v}catch(_){}currentScopeKey=scopeIdentity()}
 const describeScope=()=>{const preview=$('#kokoroPriorityWords').closest('details');if(preview)preview.hidden=storyScope();if(storyScope()){$('#kokoroScopeCount').textContent=tx('Stories: ','Историй: ')+scopeUnits().length;return}const words=scopeWords(),p=audioPriorityWords(),ids=new Set(words.map(w=>w.id)),review=p.review.filter(w=>ids.has(w.id)),next=p.next.filter(w=>ids.has(w.id));$('#kokoroScopeCount').textContent=tx('Cards: ','Карточек: ')+words.length;$('#kokoroPriorityCount').textContent=review.length+' + '+next.length;$('#kokoroPriorityWords').textContent=tx('Review: ','Повторение: ')+(review.map(w=>w.en).join(', ')||'—')+'\n'+tx('Next: ','Следующие: ')+(next.map(w=>w.en).join(', ')||'—')};
 describeScope();
 const paint=()=>{
  if(!ks.isConnected)return;const state=api?.status();

  const installing=!!state?.installing,loading=installing||state?.stage==='loading',actualBatch=state?.batch,batch=actualBatch&&(actualBatch.running||actualBatch.scopeKey===currentScopeKey)?actualBatch:null,working=!!actualBatch?.running||!!state?.transfer;
  const selected=engineSelect.value==='kokoro';paintEngineSource($('#audioEngineSource'),engineSelect.value);installPanel.hidden=!selected&&!installing;voicePanel.hidden=!selected;$('#kokoroGenerationControls').hidden=!selected&&!working;$('#kokoroCoverage').hidden=!!batch;
  generate.disabled=!api||working||installing;generate.hidden=!!actualBatch?.running||(!working&&coverageInfo!==null&&coverageInfo.done===coverageInfo.total);generate.textContent=tx('Generate missing audio','Сгенерировать озвучку');
  scope.disabled=parallel.disabled=working||installing;stopBatch.hidden=!batch?.running;stopBatch.disabled=!!batch?.cancel;batchBar.hidden=!batch;
  batchStatus.hidden=!batch;batchStatus.dataset.state=batch?.running?'loading':batch?.error?'error':batch?.cancel?'partial':'ready';
  batchStatus.title=batch?.error||'';
  if(batch){const cardMode=Number.isInteger(batch.cardsTotal),total=cardMode?batch.cardsTotal:batch.total,done=cardMode?batch.cardsDone:batch.done,created=cardMode?batch.cardsCreated:batch.created;
   batchBar.max=Math.max(1,total);batchBar.value=total?done:1;const pct=total?progressPercent(done,total):100,estimate=batch.running?batchETA(batch.started,batch.done,batch.total):null,elapsed=Math.max(1,((batch.finished||Date.now())-batch.started)/1000),rate=created&&Number.isFinite(elapsed)?' · '+(created*60/elapsed).toFixed(1)+' '+(cardMode?(storyScope()?tx('stories/min','ист./мин'):tx('cards/min','карт/мин')):tx('clips/min','зап./мин')):'';
   batchStatus.textContent=(batch.running?tx('Generating','Генерация'):batch.error?tx('Error','Ошибка'):batch.cancel?tx('Stopped','Остановлено'):tx('✓ Complete','✓ Готово'))+' · '+done+'/'+total+rate+(batch.running?' · '+batch.parallel+'/'+(batch.max??batch.parallel)+' '+tx('tasks','задач'):'')+(batch.running?etaText(estimate):'')+' · '+pct+'%';
  }else batchStatus.textContent='';
  exportPack.disabled=!api||working||installing;importPack.disabled=!api||working||installing;$("#kokoroExportScope").disabled=working||installing;$("#kokoroReplaceAudio").disabled=working||installing;
  download.disabled=!api||loading||working||state?.ready||state?.stage==='generating';cancel.hidden=!installing;bar.hidden=!loading||!Number.isFinite(state?.percent)||['initializing','voice'].includes(state.phase);bar.value=Number.isFinite(state?.percent)?state.percent:0;
  installState.dataset.state=loading?'loading':state?.ready?'ready':state?.stage==='error'?'error':'missing';
  const testing=['initializing','voice'].includes(state?.phase),pct=state?.percent,estimate=loading&&!testing&&Number.isFinite(pct)?modelETA(state.startedAt,pct,100):null;
  installState.textContent=loading?(testing?tx('Testing','Проверка'):Number.isFinite(pct)?tx('Downloading','Загрузка'):tx('Preparing','Подготовка'))+(!testing&&Number.isFinite(pct)?etaText(estimate)+' · '+Math.floor(pct)+'%':''):state?.ready?tx('✓ Installed · 100%','✓ Установлено · 100%'):state?.stage==='error'?tx('Error','Ошибка'):tx('Not installed','Не установлено');
  download.hidden=!!state?.ready||installing;download.textContent=tx('Download · ~110–150 MB','Скачать · ~110–150 МБ');
  ks.hidden=state?.stage!=='error'&&state?.stage!=='uncached';ks.textContent=state?.stage==='error'?state.detail:state?.stage==='uncached'?tx('Cache write failed','Ошибка сохранения'):'';

 };
 const coverage=()=>{const el=$('#kokoroCoverage');if(!el||!api?.cacheKnown?.())return;const words=scopeUnits(),voice=storyScope()?storyVoice():WFSpeech.settings().kokoroVoice,n=words.filter(w=>unitTexts(w).every(t=>api.hasCached(t,voice))).length;coverageInfo={done:n,total:words.length};el.textContent=(n===words.length?'✓ ':'')+tx('Ready: ','Готово: ')+n+'/'+words.length+' '+unitLabel()+' · '+(words.length?progressPercent(n,words.length):100)+'%';el.dataset.state=n===words.length?'ready':'partial';if(!api.status().batch?.running){generate.hidden=n===words.length;const recent=api.status().batch;if(n===words.length&&!(recent?.scopeKey===currentScopeKey&&!recent.cancel&&!recent.error&&recent.done===recent.total)){el.hidden=false;batchStatus.hidden=true;batchBar.hidden=true}}};
 const showTransfer=p=>{if(!packStatus.isConnected)return;const phase=p.stage==='validating'?tx('Checking','Проверка'):p.stage==='importing'?tx('Importing','Импорт'):tx('Exporting','Экспорт');packStatus.dataset.state='loading';packStatus.textContent=phase+(p.parallel?' ×'+p.parallel:'')+' · '+p.done+'/'+p.total+etaText(transferETA(transferRun+':'+p.stage+':'+p.total,p.done,p.total))+' · '+progressPercent(p.done,p.total)+'%'};
 const measure=()=>coverage();
 let unsubscribe;const refresh=()=>{if(!ks.isConnected){unsubscribe?.();return}paint();if(!api?.isBusy?.())measure()};
 unsubscribe=api?.subscribe(refresh);const heartbeat=setInterval(()=>{if(!ks.isConnected){clearInterval(heartbeat);unsubscribe?.();return}if(api?.status().installing||api?.status().batch?.running)paint()},1000);
 engineSelect.oninput=()=>{update();paint();measure()};$('#kokoroVoice').oninput=()=>{update();currentScopeKey=scopeIdentity();coverageInfo=null;paint();measure()};
 download.onclick=async()=>{try{await api.prepare();if(ks.isConnected){engineSelect.value='kokoro';update()}}catch(_){}finally{paint();measure()}};
 scope.onchange=()=>{currentScopeKey=scopeIdentity();coverageInfo=null;describeScope();paint();coverage()};cancel.onclick=()=>api?.cancelPrepare();
 generate.onclick=async()=>{
  WFSpeech.stop();const voice=storyScope()?storyVoice():WFSpeech.settings().kokoroVoice,words=scopeUnits();
  const cardRequirements=words.map(unitTexts),texts=[...new Set(cardRequirements.flat())];if(!texts.length){batchStatus.hidden=false;batchStatus.dataset.state='ready';batchStatus.textContent=tx('✓ Ready','✓ Готово')+' · '+words.length+'/'+words.length+' · 100%';return}
  const install=!api.ready()&&texts.some(text=>!api.hasCached?.(text,voice));if(engineSelect.value!=='kokoro')return;if(!confirm(tx('Generate audio for '+words.length+' '+unitLabel()+'? '+(install?'Download Kokoro (~110–150 MB).':'Keep the app open.'),'Озвучить '+words.length+' '+unitLabel()+'? '+(install?'Скачать Kokoro (~110–150 МБ).':'Не закрывайте приложение.'))))return;
  try{if(install)await api.prepare();await api.generateMissing(texts,voice,parallel.value==='auto'?'auto':Number(parallel.value),cardRequirements,currentScopeKey);if(ks.isConnected){engineSelect.value='kokoro';update();paint()}}catch(e){paint();if(batchStatus.isConnected){batchStatus.hidden=false;batchStatus.dataset.state='error';batchStatus.textContent=tx('Error: ','Ошибка: ')+String(e.message||e)}}finally{measure()}
 };
 stopBatch.onclick=()=>api?.cancelBatch();
 exportPack.onclick=async()=>{transferRun++;const meter=window.WFTaskMeter?.(tx('Audio export','Экспорт аудио'),packStatus);try{WFSpeech.stop();const selection=$('#kokoroExportScope').value,texts=selection==='all'?null:getPracticeStories(selection==='stories-mine'?'mine':selection==='stories-generated'?'generated':'all',true).flatMap(storyAudioTexts);packStatus.textContent=tx('Preparing audio file…','Подготовка файла аудио…');const blob=await api.exportPack(p=>{meter?.update(p.done,p.total);showTransfer(p)},texts);meter?.end();const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='WordSkill-'+(selection==='all'?'audio':selection)+'-'+new Date().toISOString().slice(0,10)+'.wfaudio';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);if(packStatus.isConnected){packStatus.dataset.state='ready';packStatus.textContent=tx('✓ Export ready','✓ Экспорт готов')+' · '+(blob.size/1048576).toFixed(1)+' MB · 100%'}}catch(e){meter?.end(false);if(packStatus.isConnected)packStatus.textContent=tx('Export failed: ','Ошибка экспорта: ')+e.message}};
 importPack.onclick=()=>packFile.click();packFile.onchange=async()=>{const file=packFile.files?.[0];packFile.value='';if(!file)return;const replace=$('#kokoroReplaceAudio').checked;if(replace&&!confirm(tx('Replace matching generated audio? Personal recordings and stories are unchanged.','Заменить совпадающие сгенерированные записи? Истории и личные записи не изменятся.')))return;WFSpeech.stop();transferRun++;try{packStatus.textContent=tx('Checking audio package…','Проверка пакета…');const result=await api.importPack(file,p=>showTransfer(p),replace);if(ks.isConnected){engineSelect.value='kokoro';update();packStatus.dataset.state='ready';packStatus.textContent=tx('✓ Imported','✓ Импортировано')+' · '+tx('New: ','Новых: ')+result.added+' · '+tx('Replaced: ','Заменено: ')+result.replaced+' · 100%'}}catch(e){if(packStatus.isConnected){packStatus.dataset.state='error';packStatus.textContent=tx('Import failed: ','Ошибка импорта: ')+e.message+' · '+tx('Retry same file','Повторите с тем же файлом')}}finally{paint();measure()}};
 paint();measure();api?.verify?.();api?.refreshKeys?.();
 $('#audioSample').onclick=()=>speak(W[0].def);$('#audioClose').onclick=finishSettings;bindSettingsBack();$('#ovl').classList.add('on');
}
const AUTOPLAY_LEVELS=[['off','Off','Выкл.','Nothing plays','Ничего не играет'],['word','Word','Слово','',''],['def','Word → definition','Слово → определение','',''],['ex1','Word → definition → 1st example','Слово → определение → 1-й пример','',''],['wordex','Word → 1st example','Слово → 1-й пример','',''],['all','Everything, one after another','Всё подряд','Word, definition and every example','Слово, определение и все примеры']];
function autoplayLabel(level){const a=AUTOPLAY_LEVELS.find(x=>x[0]===level)||AUTOPLAY_LEVELS[1];return tx(a[1],a[2])}
function autoplaySelect(level){return `<select class="autoplay-select" data-autoplay-select aria-label="${tx('Autoplay','Автоозвучка')}">${AUTOPLAY_LEVELS.map(([v,en,ru])=>`<option value="${v}" ${v===level?'selected':''}>${tx(en,ru)}</option>`).join('')}</select>`}
function bindAutoplaySelect(root,after){const select=root.querySelector('[data-autoplay-select]');if(select)select.onchange=()=>{WFSpeech.configure({autoplayLevel:select.value});after?.(select.value)}}
// A recording follows a stable clip id AND its text. Never import generated
// clips, overwrite a local take, or attach a clip to an edited sentence.
function recordingIndex(){
 const m=new Map();
 for(const w of W){
  m.set('w:'+w.id,w.en.replace(/^to /,''));
  for(const p of definitionParts(w))m.set(p.key,p.text);
  w.ex.forEach((x,i)=>m.set(exampleKey(w,i),x.slice(0,3).join('')));
 }
 return m
}
function recordingText(index,key){
 if(typeof key!=='string'||!key||key.startsWith('kokoro:')||key.startsWith('archive:')||Object.hasOwn(Object.prototype,key))return '';
 if(key.startsWith('story-record:')){
  try{const a=JSON.parse(key.slice(13));return Array.isArray(a)&&typeof a[2]==='string'?a[2]:''}catch{return ''}
 }
 return index.get(key)||''
}
function validVoice(type){return /^audio\/(webm|wav|x-wav|ogg|mp4|mpeg|aac|m4a|x-m4a|opus|3gpp)(;[^\r\n]{1,100})?$/i.test(type)}
async function mergeVoices(rows){
 const index=recordingIndex(),entries=rows.filter(([k,b,text])=>text&&recordingText(index,k)===text&&validVoice(b.type)&&b.size);
 const saved=await WFAudio.addMissing(entries);
 for(const [key,blob] of saved)REC[key]=URL.createObjectURL(blob);
 if(saved.length){updateRecordingCount();syncEditorAudio();if(PTAB==='stories'&&storyList[stI])paintStoryControls()}
 return saved.length
}
async function myVoicePack(){
 const index=recordingIndex(),manifest=[],blobs=[];
 for(const [key,blob] of await WFAudio.all()){
  const text=recordingText(index,key);
  if(!text||!blob.size||!validVoice(blob.type))continue;
  manifest.push([key,blob.type,blob.size,text]);blobs.push(blob)
 }
 if(!blobs.length)return null;
 const header=new Blob([JSON.stringify({format:'WordSkillVoice1',manifest})]);
 if(header.size>32*1024*1024)throw Error('Index > 32 MB');
 const size=new DataView(new ArrayBuffer(4));size.setUint32(0,header.size);
 return {file:new Blob([size.buffer,header,...blobs],{type:'application/octet-stream'}),count:blobs.length}
}
async function unpackVoices(file){
 const bad=()=>{throw Error(tx('Invalid recording pack','Повреждённый пакет записей'))};
 if(file.size<4)bad();
 const len=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
 if(len>32*1024*1024||len+4>file.size)bad();
 let pos=4+len;
 const {format,manifest}=JSON.parse(await file.slice(4,pos).text());
 if(format!=='WordSkillVoice1'||!Array.isArray(manifest))bad();
 const rows=[],seen=new Set();
 for(const [key,type,size,text] of manifest){
  if(typeof key!=='string'||typeof text!=='string'||typeof type!=='string'||!validVoice(type)||!Number.isSafeInteger(size)||size<=0||pos+size>file.size||seen.has(key))bad();
  seen.add(key);rows.push([key,file.slice(pos,pos+size,type),text]);pos+=size
 }
 if(pos!==file.size)bad();
 return {count:await mergeVoices(rows),total:rows.length}
}
function recordingPanel(sh){
 const panel=document.createElement('details');panel.className='sbox';
 panel.innerHTML=`<summary>${tx('My recordings','Мои записи')}</summary><p class="mu">${tx('Cards and stories. Import on a device with the same texts. Existing recordings stay.','Карточки и истории. Сначала перенесите сами тексты. Импорт добавляет только недостающие записи.')}</p>
 <div class="wf-data-actions"><button class="pill" data-in>${tx('Import','Импорт')}</button><button class="pill" data-out>${tx('Export','Экспорт')}</button></div><input hidden type="file" accept=".wfvoice" /><p class="mu" role="status"></p>`;
 sh.querySelector('#micMode').closest('.sbox').after(panel);
 const input=panel.querySelector('input'),status=panel.querySelector('[role=status]');
 async function run(fn){
  const buttons=panel.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);
  status.textContent=tx('Preparing…','Подготовка…');
  try{status.textContent=await fn()}catch(e){status.textContent=e.message}finally{buttons.forEach(b=>b.disabled=false);input.value=''}
 }
 panel.querySelector('[data-out]').onclick=()=>run(async()=>{
  const result=await myVoicePack();if(!result)return tx('No recordings','Нет записей');
  const a=document.createElement('a');a.href=URL.createObjectURL(result.file);a.download='WordSkill-'+new Date().toISOString().slice(0,10)+'.wfvoice';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  return tx('Exported: ','Выгружено записей: ')+result.count
 });
 panel.querySelector('[data-in]').onclick=()=>input.click();
 input.onchange=()=>{if(input.files[0])run(async()=>{const {count,total}=await unpackVoices(input.files[0]);return tx('Added: ','Добавлено: ')+count+tx(' · Skipped: ',' · Пропущено: ')+(total-count)})}
}

const REVIEW_REVEAL_LEVELS=[['off','Off','Выкл.'],['word','Word only','Только слово'],['def','Word → definition','Слово → определение'],['first','Word → 1st example','Слово → 1-й пример'],['random','Word → random example','Слово → случайный пример'],['examples','Word → all examples','Слово → все примеры'],['all','Word → definition → all examples','Озвучить всё']];
function reviewRevealSelect(level){return `<select class="autoplay-select" data-review-reveal-select aria-label="${tx('Review: after answer','Review: после ответа')}">${REVIEW_REVEAL_LEVELS.map(([v,en,ru])=>`<option value="${v}" ${v===level?'selected':''}>${tx(en,ru)}</option>`).join('')}</select>`}
function bindReviewRevealSelect(root){const select=root.querySelector('[data-review-reveal-select]');if(select)select.onchange=()=>WFSpeech.configure({reviewRevealLevel:select.value})}
function shortcutKeys(keys){return `<span class="shortcut-keys">${keys.map((key,i)=>(i?'<small>+</small>':'')+`<kbd>${esc(key)}</kbd>`).join('')}</span>`}
function shortcutsBody(){
 const section=(title,rows)=>`<section class="shortcut-section"><h3>${title}</h3>${rows.map(([label,keys])=>`<div class="shortcut-row"><span>${label}</span>${shortcutKeys(keys)}</div>`).join('')}</section>`;
 return `<p class="mu shortcut-device-note">${tx('For a computer with a physical keyboard.','Для компьютера с физической клавиатурой.')}</p>${section(tx('Answer','Ответ'),[
  [tx('Check answer (no rating)','Проверить ответ (без оценки)'),['Enter']],[tx('Help: next letter','Help · следующая буква'),['Ctrl','Enter']],[tx('Choose an option','Выбрать вариант'),['1–6']]
 ])}<div class="shortcut-grades">${['Easy','Good','Hard','Forgot'].map((name,i)=>`<div>${t('rate'+name)}${shortcutKeys(['Shift',String(i+1)])}</div>`).join('')}</div>${section(tx('Playback','Озвучка'),[
  [tx('Play / stop selected fragment (otherwise next)','Слушать / остановить выбранный фрагмент (иначе следующий)'),['Space']],[tx('Repeat audio','Повторить озвучку'),['Ctrl','Space']],[tx('Record / stop','Записать / остановить'),['Shift','Space']]
 ])}${section(tx('My example sentence','Мой пример предложения'),[
  [tx('Open and focus example','Открыть поле примера'),['Alt','Space']],[tx('Alternative: open example','Альтернатива: открыть пример'),['Alt','M']],[tx('Check / apply correction in example field','Проверить / исправить в поле примера'),['Enter']],[tx('Add example to card','Добавить пример в карточку'),['Ctrl','Enter']],[tx('Listen to my sentence','Прослушать свой пример'),['Shift','Space']],[tx('Continue card audio in My sentence','Продолжить озвучку в поле примера'),['Ctrl','Space']],[tx('New line in example','Новая строка в примере'),['Shift','Enter']],[tx('Close example','Свернуть пример'),['Esc']],[tx('Know / forgot (also in example)','Знаю / не помню (также в примере)'),['← / →']]
 ])}${section(tx('Navigation','Навигация'),[
  [tx('Move between card elements','Перемещение по элементам карточки'),['↑ / ↓']],[tx('Previous card','Предыдущая карточка'),['Ctrl','Z']],[tx('Previous card (alternative)','Предыдущая карточка (альтернатива)'),['Shift','←']],[tx('Know / forgot outside the answer field','Знаю / не помню вне поля ввода'),['← / →']],['Learn / Review / Practice / Blocks',['Alt','1–4']],[tx('Next section','Следующий раздел'),['Alt','Shift','Space']],[tx('Leave the field / close dialog','Выйти из поля / закрыть окно'),['Esc']],[tx('Show shortcuts','Горячие клавиши'),['?']]
 ])}`}
function shortcutHintsEnabled(){try{return globalThis.WFDeviceSettings?.mode==='desktop'&&devicePrefStorage().getItem('wf_shortcut_hints')==='true'}catch(_){return false}}
function shortcutFor(el){
 const own=el.getAttribute('aria-keyshortcuts');if(own)return own.replaceAll('Control','Ctrl').replaceAll('ArrowLeft','←').replaceAll('ArrowRight','→');
 const nav={learn:'Alt+1',review:'Alt+2',free:'Alt+3',blocks:'Alt+4'};if(nav[el.dataset.go])return nav[el.dataset.go];
 if(el.matches('.learn-check,.kbcheck'))return 'Enter';
 if(el.matches('.answer-choice'))return String([...el.parentElement.querySelectorAll('.answer-choice')].indexOf(el)+1);
 if(el.matches('.nx')){const buttons=[...el.closest('.wc').querySelectorAll('.nx')],i=buttons.indexOf(el);return el.closest('#review')?'Shift+'+(i+1):['←','→'][i]||''}
 return '';
}
document.addEventListener('pointerover',e=>{
 if(e.pointerType==='touch')return;const el=e.target.closest?.('button,summary,[aria-keyshortcuts]');if(!el||el.contains(e.relatedTarget))return;const shortcut=shortcutFor(el);if(!shortcut)return;
 const original=el.getAttribute('title');el.dataset.wfOriginalTitle=original??'';el.dataset.wfHadTitle=String(original!==null);
 const label=el.getAttribute('aria-label')||el.textContent.trim()||original?.split(' · ')[0]||'';
 if(shortcutHintsEnabled())el.title=(label?label+' · ':'')+shortcut;else if(original&&/Ctrl|Shift|Alt|Enter|Space|←|→/.test(original))el.title=label;
});
document.addEventListener('pointerout',e=>{const el=e.target.closest?.('[data-wf-had-title]');if(!el||el.contains(e.relatedTarget))return;if(el.dataset.wfHadTitle==='true')el.title=el.dataset.wfOriginalTitle;else el.removeAttribute('title');delete el.dataset.wfOriginalTitle;delete el.dataset.wfHadTitle});
function openShortcuts(){
 SETTINGS_PARENT=settingsSource();SETTINGS_PAGE="shortcuts";leaveCardEditor();applyStudyControls();
 $('#sheet').innerHTML=`${settingsHeading(tx('Keyboard shortcuts (computer)','Горячие клавиши (для компьютера)'),true)}${shortcutsBody()}<button type="button" class="btn" id="shortcutDone">${tx('Done','Готово')}</button>${settingsReturn()}`;
 $('#shortcutDone').onclick=finishSettings;bindSettingsBack();$('#ovl').classList.add('on');$('#settingsBack').focus();
}
function applyStudyControls(){
 document.documentElement.dataset.hints='all';applyLine();applyExampleActionMode();
 for(const p of ['l','r'])$('#'+p+'prev').title=t('prevCard')+' · Ctrl + Z / Shift + ←';
}
function restoreSheet(){const sh=$('#sheet');if(sh.parentElement!==$('#ovl'))$('#ovl').append(sh);sh.classList.remove('card-popover');document.querySelectorAll('[data-edit-card]').forEach(b=>b.setAttribute('aria-expanded','false'))}
function closeSheet(){
 try{$('#stDictate')?.recognizer?.abort()}catch(_){}closeMicTest(); if(DEF_BATCH)stopDefinitionBatch(); if(TRANSLATION_BATCH)stopTranslationBatch();
 if(CARD_EDITOR?.saving||CARD_EDITOR?.audioGenerating)return;
 if(CARD_EDITOR&&!CARD_EDITOR.saved&&[...CARD_EDITOR.audio.values()].some(entry=>entry.generated&&!entry.cacheOnly)&&!confirm(tx('Generated audio is not saved yet. Discard it? Choose Cancel and Save to keep it.','Созданная озвучка ещё не сохранена. Удалить её? Нажмите «Отмена», затем «Сохранить», чтобы оставить аудио.')))return false;
 stopCardRecording();WFSpeech.stop();restoreSheet();if(CARD_EDITOR)for(const entry of CARD_EDITOR.audio.values())URL.revokeObjectURL(entry.url);
 CARD_EDITOR=null;CARD_MENU=null;CARD_SECTION_PARENT='settings';SETTINGS_PAGE='root';SETTINGS_PARENT='close';$('#sheet').classList.remove('card-editor-sheet');$('#ovl').classList.remove('on');scheduleAhead();
}
function finishSettings(){WFSpeech.stop();if(CARD_MENU)openCardMenu(CARD_MENU,true);else closeSheet();SETTINGS_PAGE='root'}
function leaveCardEditor(){captureCardEditor();stopCardRecording();restoreSheet();$('#sheet').classList.remove('card-editor-sheet')}
function openCardMenu(scr,preserve=false){
 if(CARD_EDITOR?.saving)return;clearExampleUndo();clearVoiceUndo();
 if(preserve)leaveCardEditor();else if(closeSheet()===false)return;
 CARD_MENU=scr;CARD_SECTION_PARENT='menu';SETTINGS_PAGE='menu';stopCardRecording();WFSpeech.stop();
 $('#sheet').innerHTML=`<div class="sbox settings-list" role="menu" aria-label="${tx('Card','Карточка')}">
 <button type="button" class="srow link" id="menuEditCard"><span>${t('menuEdit')}</span><span class="v">›</span></button>
 <button type="button" class="srow link" id="menuHiddenWord"><span>${t('menuMask')}</span><span class="v">›</span></button>
 <button type="button" class="srow link" id="menuAudio"><span>${tx('Audio','Озвучка')}</span><span class="v">›</span></button>
 <button type="button" class="srow link" id="menuMicrophone"><span>${tx('Microphone','Микрофон')}</span><span class="v">›</span></button>
 <button type="button" class="srow link" id="menuSettings"><span>${tx('Settings','Настройки')}</span><span class="v">›</span></button></div>`;
 $('#menuEditCard').onclick=()=>{if(CARD_EDITOR?.scr===scr){CARD_EDITOR.menuBackToEditor=false;CARD_EDITOR.backToMenu=true;drawCardEditor()}else openCardEditor(scr)};
 $('#menuHiddenWord').onclick=openMask;$('#menuAudio').onclick=openAudioSettings;$('#menuMicrophone').onclick=openMicSettings;$('#menuSettings').onclick=openSettings;
 const root=$('#'+scr+' .wc');if(!root){closeSheet();return}
 root.append($('#sheet'));$('#sheet').classList.add('card-popover');$('#sheet').scrollTop=0;$('#ovl').classList.remove('on');
 $('#sheet').querySelectorAll('.srow').forEach(b=>b.setAttribute('role','menuitem'));root.querySelector('.card-edit').setAttribute('aria-expanded','true');$('#menuEditCard').focus({preventScroll:true});
}
function redrawCards(){NAV.learn&&NAV.learn.redraw();NAV.review&&NAV.review.redraw();renderFree()}
function saveMask(){try{devicePrefStorage().setItem('wf_mask',MASK);devicePrefStorage().setItem('wf_hide',JSON.stringify(HIDE))}catch(e){}}
function openMask(){
 SETTINGS_PARENT=settingsSource();SETTINGS_PAGE="mask";leaveCardEditor();applyStudyControls();const sh=$('#sheet'),active=document.querySelector('.scr.on')?.id,w=NAV[active]?.cur?.()||W[0],example=w.ex[0];
 const sw=(k,label)=>`<button class="swrow" data-k="${k}" role="switch" aria-checked="${HIDE[k]}"><span>${label}</span><i class="sw2${HIDE[k]?' on':''}"></i></button>`;
 const draw=()=>{
  sh.innerHTML=`${settingsHeading(t('maskTitle'),true)}<div class="mask-preview" aria-live="polite"><p class="mask-caption">${tx('Definition','Определение')}</p><p class="mask-definition">${displayDefinition(w.def)}</p>${example?`<p class="mask-caption">${tx('Example','Пример')}</p><div class="mask-example">${esc(example[0])}${hiddenHTML(esc(example[1]),esc(example[2]))}</div>`:''}</div><div class="mopts">${MASKS.map(m=>`<button class="mopt${m===MASK?' on':''}" data-m="${m}" aria-pressed="${m===MASK}"><span class="mline">${hiddenHTML('attempt','ing',m,' sample')}</span><small>${t('mask_'+m)}</small></button>`).join('')}</div>${sw('suffix',t('hideSuffix'))}${sw('first',t('hideFirst'))}<button class="btn" id="sCancel">${t('maskDone')}</button>${settingsReturn()}`;
  sh.querySelectorAll('.mopt').forEach(b=>b.onclick=()=>{MASK=b.dataset.m;saveMask();draw();redrawCards()});
  sh.querySelectorAll('.swrow').forEach(b=>b.onclick=()=>{HIDE[b.dataset.k]=!HIDE[b.dataset.k];saveMask();draw();redrawCards()});
  $('#sCancel').onclick=finishSettings;bindSettingsBack();
 };
 draw();$('#ovl').classList.add('on');
}


/* ---------- ⋮ menu (Learn / Review): quick Theme / language tray over the back arrow + a dropdown with every setting ---------- */
const MORE_ICON={speaker:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 9a4 4 0 0 1 0 6"/>',eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',kbd:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',chev:'<path d="M6 9l6 6 6-6"/>',play:'<path d="M8 5v14l11-7z"/>',eyeoff:'<path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 8.5 4.5 9.5 7a13 13 0 0 1-2.2 3.3M6.1 6.1A13 13 0 0 0 2.5 12c1 2.5 4.5 7 9.5 7a9.7 9.7 0 0 0 4-.9"/>',mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',gauge:'<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>',timer:'<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2 1.5M9.5 3h5"/>',list:'<path d="M5 6h10M5 12h10M5 18h6M18 14v6l4-3z"/>',lines:'<path d="M4 7h16M4 12h10M4 17h13"/>',letter:'<path d="M9 5h6M12 5v14M9 19h6"/>',user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'};
const mIcon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${MORE_ICON[k]}</svg>`;
const curTheme=()=>document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
function trayHTML(){return `<button type="button" data-tray="theme" aria-label="${tx('Switch theme','Сменить тему')}">${mIcon(curTheme()==='dark'?'moon':'sun')}${tx('Theme','Тема')}</button><button type="button" data-tray="lang" aria-label="${tx('Switch language','Сменить язык')}">${mIcon('globe')}${LANG==='en'?'RU':'EN'}</button>`}
function moreHTML(){
 const prefs=WFSpeech.settings();
 const row=(ic,cls,title,sub,ctrl,col)=>`<div class="mm-row${col?' col':''}"><span class="mm-gi ${cls}">${mIcon(ic)}</span><span class="mm-t"><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span>${ctrl||''}</div>`;
 const sw=(key,ic,cls,title,sub,on)=>`<label class="mm-row"><span class="mm-gi ${cls}">${mIcon(ic)}</span><span class="mm-t"><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span><input type="checkbox" class="swi" data-msw="${key}" ${on?'checked':''}></label>`;
 const seg=(attr,items,sel)=>`<div class="mm-seg" role="group">${items.map(([v,l])=>`<button type="button" data-m="${attr}" data-v="${v}" aria-pressed="${String(sel)===String(v)}">${l}</button>`).join('')}</div>`;
 const audio=`${row('play','c1',tx('Autoplay','Автоозвучка'),tx('Review reads the definition only: the word is hidden before the answer.','Review читает только определение: до ответа слово скрыто.'))}${autoplaySelect(prefs.autoplayLevel)}
  ${row('play','c1',tx('Review: after answer','Review: после ответа'),tx('Also while typing My sentence.','Также при наборе своего предложения.'))}${reviewRevealSelect(prefs.reviewRevealLevel)}
 ${sw('finishReviewClip','speaker','c1',tx('Finish current audio on card change','Доигрывать текущий фрагмент при смене карточки'),tx('Review only · cancel remaining queue','Только Review · остальная очередь отменяется'),prefs.finishReviewClip)}
  ${sw('skipDefinitionWithWord','eyeoff','c1',tx('Skip definition that contains the word','Не читать определение со словом'),tx('Review only, before the answer.','Только в Review, до ответа.'),prefs.skipDefinitionWithWord)}
  ${row('list','c1',tx('Pause between parts','Пауза между частями'),tx('3–5 s for shadowing after definitions, examples and story sentences. Word gap stays short.','3–5 с для повтора после определений, примеров и предложений историй. После слова пауза остаётся короткой.'),seg('gap',[300,600,1000,1500,3000,4000,5000].map(n=>[n,String(n/1000)]),prefs.playAllPauseMs),true)}
  ${row('speaker','c1',tx('Voice when audio is missing','Голос при отсутствии озвучки'),tx('Original recordings stay unchanged.','Готовые записи не изменяются.'),seg('kokoroVoice',[['am_michael',tx('Male','Мужской')],['af_heart',tx('Female','Женский')],['alternate',tx('Male / Female','М / Ж')]],prefs.kokoroVoice),true)}
  ${sw('myVoice','user','c1',tx('Prefer my recording','Предпочитать мою запись'),'',prefs.myVoice)}
  ${row('gauge','c1',tx('Speed','Скорость'),'',seg('speed',[.5,.75,1,1.25,1.5,2].map(n=>[n,n+'×']),prefs.speed),true)}
  ${row('timer','c1',tx('Pause before playback','Пауза перед воспроизведением'),tx('seconds','секунды'),seg('pause',[0,150,300,600].map(n=>[n,String(n/1000)]),prefs.pauseMs),true)}

  ${sw('showRecordButtons','mic','c1',tx('Show record buttons','Показывать кнопки записи'),'',prefs.showRecordButtons)}
  ${row('lines','c1',tx('Line under sentences','Линия под предложением'),'',seg('line',[['full',tx('With labels','С подписями')],['line',tx('Line only','Только линия')],['off',tx('Off','Нет')]],LINE),true)}`;
 const word=`<div class="mm-pv"><small>${tx('Preview','Предпросмотр')}</small>She ${hiddenHTML('attempt','ed')} to persuade her father.</div>
  ${row('eye','c2',tx('Style','Стиль'),'',seg('mask',MASKS.map(m=>[m,t('mask_'+m)]),MASK),true)}
  ${sw('hsuffix','lines','c2',t('hideSuffix'),'',HIDE.suffix)}
  ${sw('hfirst','letter','c2',t('hideFirst'),'',HIDE.first)}`;
 const look=`${row(curTheme()==='dark'?'moon':'sun','c3',tx('Theme','Тема'),'',seg('theme',[['light',tx('Light','Светлая')],['dark',tx('Dark','Тёмная')]],curTheme()),true)}
  ${row('globe','c3',tx('Language','Язык'),'',seg('lang',[['en','English'],['ru','Русский']],LANG),true)}`;
 const acc=(id,ic,cls,title,summary,body)=>{const on=MORE_OPEN===id;return `<section class="mm-sec"><button type="button" class="mm-head" data-acc="${id}" id="mmh-${id}" aria-expanded="${on}" aria-controls="mmb-${id}"><span class="mm-gi ${cls}">${mIcon(ic)}</span><span class="mm-t"><b>${title}</b><small>${summary}</small></span><svg class="mm-chev" viewBox="0 0 24 24" aria-hidden="true" style="${on?'transform:rotate(180deg)':''}">${MORE_ICON.chev}</svg></button><div class="mm-body" id="mmb-${id}" role="region" aria-labelledby="mmh-${id}" ${on?'':'hidden'}>${body}<button type="button" class="mm-collapse" data-collapse="${id}" aria-label="${tx('Collapse','Свернуть')} ${title}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>${tx('Collapse','Свернуть')}</button></div></section>`};
 return acc('audio','speaker','c1',tx('Audio','Озвучка'),tx('Autoplay: ','Автоозвучка: ')+autoplayLabel(prefs.autoplayLevel),audio)
  +acc('word','eye','c2',tx('Hidden word','Скрытое слово'),t('mask_'+MASK)+(HIDE.suffix?' · '+tx('with ending','с окончанием'):''),word)
  +acc('look','sun','c3',tx('Appearance','Вид'),(curTheme()==='dark'?tx('Dark','Тёмная'):tx('Light','Светлая'))+' · '+(LANG==='ru'?'Русский':'English'),look)
  +acc('keys','kbd','c4',tx('Shortcuts (computer)','Горячие клавиши (для компьютера)'),'Enter, 1–6, Shift+1–4, Esc',`<div class="mm-keys">${shortcutsBody()}</div>`);
}
function keepMore(fn){KEEP_MORE=true;try{fn()}finally{KEEP_MORE=false}}
function drawMore(){
 const m=$('#moreMenu');if(!m)return;
 const sc=m.scrollTop,a=document.activeElement;let sel=null;
 if(m.contains(a)){const d=a.dataset;if(d.acc)sel=`[data-acc="${d.acc}"]`;else if(a.hasAttribute('data-autoplay-select'))sel='[data-autoplay-select]';else if(a.hasAttribute('data-review-reveal-select'))sel='[data-review-reveal-select]';else if(d.msw)sel=`[data-msw="${d.msw}"]`;else if(d.m)sel=`[data-m="${d.m}"][data-v="${d.v}"]`}
 m.setAttribute('aria-label',tx('Settings','Настройки'));m.innerHTML=moreHTML();bindMoreAutoplay(m);m.scrollTop=sc;if(sel)m.querySelector(sel)?.focus({preventScroll:true});
 const tray=document.querySelector('.more-tray');if(tray){tray.setAttribute('aria-label',tx('Quick settings','Быстрые настройки'));tray.innerHTML=trayHTML()}
}
function moreClick(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.collapse){const id=b.dataset.collapse;if(MORE_OPEN===id){MORE_OPEN='';drawMore();const h=$('#mmh-'+id),m=$('#moreMenu');if(h&&m){m.scrollTop=Math.max(0,h.offsetTop-2);h.focus({preventScroll:true})}}return}
 if(b.dataset.acc){MORE_OPEN=MORE_OPEN===b.dataset.acc?'':b.dataset.acc;drawMore();const h=$('#mmh-'+b.dataset.acc),m=$('#moreMenu');if(MORE_OPEN&&h&&m)m.scrollTop=Math.max(0,h.offsetTop-2);return}
 if(!b.dataset.m)return;
 const k=b.dataset.m,v=b.dataset.v;
 if(k==='gap')WFSpeech.configure({playAllPauseMs:+v});
 else if(k==='pause')WFSpeech.configure({pauseMs:+v});
 else if(k==='speed')WFSpeech.configure({speed:+v});
 else if(k==='kokoroVoice')WFSpeech.configure({kokoroVoice:v});
 else if(k==='line'){LINE=v;try{devicePrefStorage().setItem('wf_line',LINE)}catch(_){}applyLine()}
 else if(k==='mask'){MASK=v;saveMask();keepMore(redrawCards)}
 else if(k==='theme'){if(curTheme()!==v)keepMore(()=>document.querySelector('.themeToggle').click())}
 else if(k==='lang'){if(LANG!==v)keepMore(()=>document.querySelector('.langToggle').click())}
 drawMore();
}
function bindMoreAutoplay(menu){bindReviewRevealSelect(menu);bindAutoplaySelect(menu,value=>{const label=menu.querySelector('#mmh-audio .mm-t small');if(label)label.textContent=tx('Autoplay: ','Автоозвучка: ')+autoplayLabel(value)})}
function moreChange(e){
 const k=e.target.dataset.msw;if(!k)return;const on=e.target.checked;
 if(k==='hsuffix'||k==='hfirst'){HIDE[k==='hsuffix'?'suffix':'first']=on;saveMask();keepMore(redrawCards)}
 else{WFSpeech.configure({[k]:on});if(k==='showRecordButtons')applyRecordingVisibility()}
 drawMore();
}
function openMore(scr){
 closeMore();stopCardRecording();WFSpeech.stop();MORE=scr;
 const bar=$('#'+scr+' .study-progress'),p=scr[0];
 const tray=document.createElement('div');tray.className='more-tray';tray.setAttribute('role','group');tray.setAttribute('aria-label',tx('Quick settings','Быстрые настройки'));tray.innerHTML=trayHTML();
 const menu=document.createElement('div');menu.className='more-menu';menu.id='moreMenu';menu.setAttribute('role','region');menu.setAttribute('aria-label',tx('Settings','Настройки'));menu.innerHTML=moreHTML();
 bar.append(tray,menu);bindMoreAutoplay(menu);
 tray.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.tray==='theme')keepMore(()=>document.querySelector('.themeToggle').click());else if(b.dataset.tray==='lang')keepMore(()=>document.querySelector('.langToggle').click());drawMore()};
 menu.onclick=moreClick;menu.onchange=moreChange;
 const btn=$('#'+p+'more');btn.classList.add('on');btn.setAttribute('aria-expanded','true');$('#'+p+'prev').toggleAttribute('inert',true);
 menu.style.maxHeight=Math.max(220,innerHeight-bar.getBoundingClientRect().bottom-90)+'px';
}
function closeMore(){
 if(!MORE)return;
 document.querySelectorAll('.more-tray,.more-menu').forEach(x=>x.remove());
 for(const p of ['l','r']){const b=$('#'+p+'more');b.classList.remove('on');b.setAttribute('aria-expanded','false');$('#'+p+'prev').removeAttribute('inert')}
 MORE=null;
}
for(const scr of ['learn','review']){const button=$('#'+scr[0]+'more');button.hidden=true;button.disabled=true;button.onclick=null}
document.querySelectorAll('.langToggle').forEach(b=>b.addEventListener('click',()=>{if(MORE)drawMore()}));

const profileMenu=$('#wfCloud');
function closeProfileMenu(){if(profileMenu?.open)profileMenu.open=false}
document.addEventListener('pointerdown',e=>{if(profileMenu?.open&&!$('#wfSyncPanel').contains(e.target))closeProfileMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&profileMenu?.open){e.preventDefault();closeProfileMenu();$('#wfProfileButton')?.focus()}});
profileMenu?.addEventListener('toggle',()=>{if(!profileMenu.open)window.dispatchEvent(new Event('wf:profile-closed'))});
$('#settingsBtn').onclick=()=>{closeProfileMenu();openSettings()};
$('#silentModeToggle').onclick=()=>{
 const next=!SILENT_MODE;if(!storeJSON(SILENT_KEY,next))return;SILENT_MODE=next;
 if(next){document.querySelectorAll('.wc').forEach(card=>card.studyAudio?.cancelQueue());WFSpeech.stop()}
 paintSilentMode();
};

function fullCopyTexts(){
 const texts=new Set(),add=t=>{if(typeof t==='string'&&t.trim())texts.add(t.trim())};
 for(const w of W){
  add(w.stem);add(w.en);
  for(const p of definitionParts(w)){add(p.text);add(spokenDefinition(p.text))}
  for(const x of w.ex||[])add(x.slice(0,3).join(''));
 }
 for(const s of getPracticeStories('all',true))storyAudioTexts(s).forEach(add);
 Object.values(DRIVE_PHRASES).forEach(add);
 return texts;
}
async function transferProfile(file){
 const status=$('#fullCopyStatus');
 if(restoringBackup||WFBackup.isBusy()||globalThis.WFCloud?.isBusy?.()||globalThis.WFKokoro?.isBusy?.()){
   status.textContent=tx('Wait for sync or audio to finish','Дождитесь завершения синхронизации или озвучки');return;
 }
 if(file&&!confirm(tx('Replace all data in this profile with the contents of the file?','Заменить все данные текущего профиля содержимым файла?')))return;
 const meter=window.WFTaskMeter?.(file?tx('Import','Импорт'):tx('Export','Экспорт'),status);
 const progress=(done,total,stage)=>{
   const label=stage==='read'?tx('Reading data','Чтение данных'):stage==='write'?tx('Writing file','Запись файла'):tx('Checking','Проверка');
   meter?.update(done,total,label);
   status.textContent=done===total&&!stage?(file?tx('Restoring…','Восстановление…'):tx('Saving…','Сохранение…')):'';
 };
 try{
   WFSpeech.stop();stopCardRecording();restoringBackup=true;$('#app').inert=true;
   status.textContent=tx('Preparing…','Подготовка…');
   if(file){
     await WFBackup.importFull(file,progress);
     await window.WFLibrarySync?.reset?.().catch(()=>{});
     meter?.end();status.textContent=tx('Restored. Reloading…','Готово. Перезагрузка…');
     setTimeout(()=>location.reload(),350);return;
   }
   await WFBackup.exportFull(fullCopyTexts(),progress);
   meter?.end();status.textContent=tx('Package ready. Check Downloads.','Пакет готов. Проверьте загрузки.');
 }catch(e){meter?.end(false);status.textContent=tx('Error · ','Ошибка · ')+String(e.message||e)}
 restoringBackup=false;$('#app').inert=false;
}
function renderProfileData(){const h=$('#profileDataHeading');if(!h)return;h.textContent=tx('Data','Данные');
 $('#fullCopyHint').textContent=tx('Full profile · .wfpack — cards, progress, settings, stories, pictures and audio. No login or model downloads.','Полная копия · .wfpack — карточки, прогресс, настройки, истории, картинки и аудио. Без входа в аккаунт и файлов моделей.');
 $('#legacyBackup').textContent=tx('Export JSON without Kokoro','Экспорт JSON без Kokoro');
 $('#importBackupBtn span').textContent=tx('Import','Импорт');$('#importBackupBtn').title=tx('Import backup (replace current profile data)','Импорт копии (замена данных текущего профиля)');$('#exportBackupBtn span').textContent=tx('Export','Экспорт');$('#exportBackupBtn').title=tx('Export backup','Экспорт резервной копии');$('#resetBtn').textContent=tx('Reset progress','Сбросить прогресс');$('#profileSupportHeading').textContent=tx('Developer','Разработчик');$('#profileLegalHeading').textContent=tx('Legal','Правовая информация');$('#profileLicenseLink').textContent=tx('Terms of use ↗','Условия использования ↗');$('#profileNoticesLink').textContent=tx('Third-party notices ↗','Сторонние лицензии ↗');$('#reportProblemLink').textContent=tx('Report a problem ↗','Сообщить о проблеме ↗');$('#supportDeveloper').textContent=tx('Support the developer','Поддержать разработчика');$('#supportNote').textContent=tx('Payment link not configured yet. Reports on GitHub are public; do not include personal data.','Ссылка для перевода пока не настроена. Сообщения на GitHub публичные: не указывайте личные данные.')}
if($('#exportBackupBtn')){
 $('#exportBackupBtn').onclick=()=>transferProfile();
 $('#legacyBackup').onclick=async()=>{const b=$('#legacyBackup');if(b.disabled||restoringBackup||window.WFCloud?.isBusy?.())return;b.disabled=true;const meter=window.WFTaskMeter?.(tx('JSON export','Экспорт JSON'),b);try{await WFBackup.exportBackup(meter?.update);meter?.end();toast(tx('Backup is ready to save','Резервная копия подготовлена к сохранению'))}catch(e){meter?.end(false);toast(tx('Backup failed: ','Не удалось создать копию: ')+e.message)}finally{b.disabled=false}};
 $('#importBackupBtn').onclick=()=>{if(!restoringBackup&&!window.WFCloud?.isBusy?.())$('#backupFileInput').click()};
 $('#backupFileInput').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(file&&!/\.json$/i.test(file.name))return transferProfile(file);if(!file||restoringBackup||window.WFCloud?.isBusy?.()||window.WFKokoro?.isBusy?.())return;const ok=confirm(tx('Restore this backup? Data in the current profile will be replaced.','Восстановить эту копию? Данные текущего профиля будут заменены.'));if(!ok)return;try{WFSpeech.stop();stopCardRecording();restoringBackup=true;$('#app').inert=true;const result=await WFBackup.importBackup(file);await window.WFLibrarySync?.reset?.().catch(()=>{});toast(tx('Backup restored. Reloading…','Копия восстановлена. Перезагрузка…'));setTimeout(()=>location.reload(),350)}catch(err){if(String(err.message||err).startsWith('Restore interrupted.')){toast(tx('Recovery required. Reload without clearing data.','Требуется восстановление. Перезагрузите страницу без очистки данных.'));location.reload();return}restoringBackup=false;$('#app').inert=false;toast(tx('Restore failed: ','Не удалось восстановить: ')+err.message)}};

 $('#resetBtn').onclick=()=>{if(restoringBackup||window.WFCloud?.isBusy?.())return;closeProfileMenu();confirmResetProgress('profile')};
}
// A single back policy for native Android and browser/PWA history.
window.WordFlowUpdateBlocker=()=>{
 if(restoringBackup||VOCAB_DELETING)return tx('Saving data…','Сохраняем данные…');
 if(cardRecorders.size)return tx('Waiting for recording to stop','Ждём окончания записи');
 if($('#ovl').classList.contains('on')||document.querySelector('dialog[open],#sheet.card-popover,.scr.on .example-quick-editing'))return tx('Close the open editor or dialog','Закройте открытое окно или редактор');
 return '';
};
window.WordFlowSaveForUpdate=()=>NAV.learn.save()&&NAV.review.save();
window.WordFlowCanExit=()=>!restoringBackup&&document.documentElement.dataset.keyboardOpen!=='true'&&document.querySelector('.scr.on')?.id==='home'&&!MORE&&!$('#ovl').classList.contains('on')&&!$('#sheet').classList.contains('card-popover')&&!document.querySelector('dialog[open],#wfCloud[open]');
// Reserve both Settings and its child in browser history while the user is still inside them.
window.WordFlowBackDepth=()=>{
 const screen=document.querySelector('.scr.on')?.id;
 let depth=screen&&screen!=='home'?1:0;
 if($('#ovl').classList.contains('on')){
  depth++;
  if(['audio','microphone','mask','shortcuts','reset','language-tools'].includes(SETTINGS_PAGE)&&SETTINGS_PARENT==='settings')depth++;if(SETTINGS_PARENT==='language-engine')depth+=2;
  if(CARD_MENU)depth++;
 }else if($('#sheet').classList.contains('card-popover')||MORE)depth++;
 if(document.querySelector('dialog[open]'))depth++;
 return Math.max(window.WordFlowCanExit()?0:1,depth);
};
window.WordFlowHandleBack=()=>{
 if(document.documentElement.dataset.keyboardOpen==='true'&&document.activeElement?.matches('input,textarea,[contenteditable=true]')){document.activeElement.blur();return true}
 const picker=$('#editorImageSearch');if(picker&&!picker.hidden){picker.closeImagePicker?.();return true}
 const dialog=document.querySelector('dialog[open]');
 if(dialog){const close=dialog.querySelector('#ankiClose');if(close)close.click();else dialog.dispatchEvent(new Event('cancel',{cancelable:true}));return true}
 if($('#ovl').classList.contains('on')){
  if(restoringBackup||CARD_EDITOR?.saving||CARD_EDITOR?.audioGenerating)return true;
  if($('#cardEditorForm')){
   const confirmDelete=$('#cardEditorForm .editor-delete-confirm:not([hidden])');
   if(confirmDelete){confirmDelete.querySelector('[data-cancel-delete]')?.click();return true}
   if(CARD_EDITOR?.backToMenu&&CARD_MENU){CARD_EDITOR.menuBackToEditor=false;openCardMenu(CARD_MENU,true)}else closeSheet();return true;
  }
  if(['audio','microphone','mask','shortcuts','reset','language-tools'].includes(SETTINGS_PAGE)){backFromSettings();return true}
  if($('#settingsDone')&&CARD_MENU){openCardMenu(CARD_MENU,true);return true}
  closeSheet();return true;
 }
 if($('#sheet').classList.contains('card-popover')){
  if(CARD_EDITOR?.menuBackToEditor){CARD_EDITOR.menuBackToEditor=false;drawCardEditor()}else closeSheet();return true
 }
 if(MORE){closeMore();return true}
 if(profileMenu?.open){closeProfileMenu();return true}
 const screen=document.querySelector('.scr.on')?.id;
 if(screen==='free'){if($('#wpanel').classList.contains('on')){closeWord();return true}if(PTAB){$('#practiceBack').click();return true}}
 if(screen==='blocks'){if(VOCAB_DELETING)return true;if(VOCAB_BULK){clearVocabBulk();renderBlocks();return true}const search=$('#bSearch');if(search.value){search.value='';renderSearch();return true}if(VOCAB_BLOCK!==null){closeVocabularyBlock();return true}if(VOCAB_ARCHIVE){VOCAB_ARCHIVE=false;renderBlocks();return true}}
 if(screen==='learn'||screen==='review'){const own=$('.scr.on .own-example[open]');if(own){own.open=false;stopCardRecording();globalThis.WFGrammar?.cancel();return true}}
 if(screen&&screen!=='home'){go('home');return true}
 return !window.WordFlowCanExit();
};
function openWordInfo(w){
 setTimeout(()=>{if(document.querySelector('#sheet .vocab-word-detail'))scheduleAhead(w)},0);
 const sh=$('#sheet');WFSpeech.stop();
 sh.innerHTML=`<div class="vocab-word-detail"><div class="vocab-word-head"><span class="mu">${t('st_'+status(w))} · ${cardSourceHTML(w)}</span><button class="pill" id="sCancel" aria-label="${t('cancel')}">×</button></div><div class="wh"><b>${esc(w.en)}</b><span class="mu">${esc(w.tr)}</span><button class="round o" id="wiPlay" aria-label="${t('defListen')}">${PLAY}</button></div>${cardImageHTML(w)}<h2 class="vocab-translation">${esc(w.ru)}</h2>${definitionParts(w).map((part,i)=>part.text?`<div class="vocab-example"><div><p class="wdef">${displayDefinition(part.text)}</p><p class="mu">${esc(definitionTranslation(w,i))}</p>${definitionCreditHTML(w.definitionCredits?.[i]||(!i?w.definitionCredit:null))}</div><button class="round o" data-wi-def="${i}" aria-label="${t('defListen')} ${i+1}">${PLAY}</button></div>`:'').join('')}${w.ex.map((x,i)=>`<div class="vocab-example"><details><summary>${esc(x[0])}<b>${esc(x[1])}</b>${esc(x[2])}</summary><p class="mu">${esc(String(x[3]||'').replace(/\\*/g,''))}</p></details><button class="round o" data-wi-example="${i}" aria-label="${tx('Play example','Слушать пример')}">${PLAY}</button></div>`).join('')}</div>
 <div class="sbox vocab-word-actions">${status(w)!=='known'?`<button class="srow link" id="wiKnown">${tx('Mark as already known','Отметить как знакомое')}</button>`:''}<button class="srow link" id="wiStudy">${tx('Start learning','Начать изучение')}</button>${!learned(w)?`<button class="srow link" id="learnNext">${NEXT.includes(w.id)?tx('Cancel Next','Отменить Next'):tx('Learn next','Учить следующим')}</button>`:''}<button class="srow link" id="wiFavorite">${FAV.has(w.id)?tx('Remove from My words','Убрать из Моих слов'):tx('Add to My words','Добавить в Мои слова')}</button><button class="srow link" id="wiEdit">${tx('Edit','Редактировать')}</button><button class="srow link danger" id="wiDelete">${tx('Remove word','Удалить слово')}</button></div>`;
 $('#wiPlay').onclick=()=>playFor('w:'+w.id,w.stem);sh.querySelectorAll('[data-wi-def]').forEach(b=>{const p=definitionParts(w)[+b.dataset.wiDef];b.after(definitionStar(w,p.text));b.onclick=()=>playFor(p.key,p.text)});
 sh.querySelectorAll('[data-wi-example]').forEach(b=>{
  if(window.WFReading&&!WFReading.visible(w,+b.dataset.wiExample,null)){b.closest('.vocab-example').remove();return}
  b.after(sentenceStar(w,+b.dataset.wiExample));b.onclick=()=>{const i=+b.dataset.wiExample,x=w.ex[i];playFor(exampleKey(w,i),x.slice(0,3).join(''),x[4])}});
 $('#wiStudy').onclick=()=>openStudyWord(w);$('#wiEdit').onclick=()=>openCardEditor('blocks',w);$('#wiDelete').onclick=async()=>{await deleteWordFromApp(w);if(!W.includes(w))closeSheet()};
 if($('#wiKnown'))$('#wiKnown').onclick=()=>{if(confirm(tx('Mark this word as already known?','Отметить слово как уже знакомое?'))&&deferWord(w))openWordInfo(w)};
 if($('#learnNext'))$('#learnNext').onclick=()=>{toggleNext(w);openWordInfo(w)};
 $('#wiFavorite').onclick=()=>{const next=new Set(FAV);next.has(w.id)?next.delete(w.id):next.add(w.id);if(storeJSON('wf_favorites',[...next])){FAV=next;renderBlocks();renderHome();openWordInfo(w)}};
 $('#sCancel').onclick=closeSheet;$('#ovl').classList.add('on');sh.scrollTop=0;
}
function openStudyWord(w){closeSheet();if(!pool().includes(w)){SEL.add(w.block);storeJSON('wf_blocks',[...SEL]);renderBlocks();renderHome()}NAV.learn.startWith(w);go('learn')}
function searchKey(value){return String(value||'').normalize('NFC').toLowerCase().replace(/ё/g,'е').replace(/[*\u0301]/g,'').trim()}
function renderSearch(){
  const q=searchKey($('#bSearch').value),box=$('#bResults');
  $('#blist').style.display=q?'none':'';
  if(!q){box.innerHTML='';paintVocabBulk();return}
  const names=t('blockNames');
  const russian=/[а-я]/.test(q),results=[];
  for(const w of W){
   if(VOCAB_BLOCK!==null&&!inBlock(w,VOCAB_BLOCK))continue;
   const fields=[w.en,w.stem,w.ru,...(w.syn||[])];
   if(russian)fields.push(...definitionPages(w).map((_,i)=>definitionTranslation(w,i)),...w.ex.map(x=>x[3]));
   let rank=Infinity,snippet=w.ru||'';
   for(const [i,field] of fields.entries()){
    if(!field)continue;
    const value=searchKey(field),at=value.indexOf(q);if(at<0)continue;
    const score=(i<3?0:3)+(value===q?0:at===0?1:2);
    if(score<rank){rank=score;if(russian)snippet=String(field).replace(/[*]/g,'')}
   }
   if(Number.isFinite(rank))results.push({w,rank,snippet});
  }
  if(russian)results.sort((a,b)=>a.rank-b.rank);
  const hits=results.map(r=>r.w);
  if(VOCAB_BULK==='words'){box.innerHTML=hits.length?`<div class="vocab-word-list">${hits.map(vocabularyWordRow).join('')}</div>`:`<p class="mu">${t('noResults')}</p>`;paintVocabBulk();return}
  box.innerHTML=hits.length?hits.map((w,i)=>vocabSwipeHTML(`<div class="search-hit"><button class="row" data-w="${w.id}"><span class="ic">${esc((w.stem[0]||'?').toUpperCase())}</span><span class="t"><b>${esc(w.en)}</b><span class="mu">${esc(results[i].snippet)} · ${esc(names[w.block]||'')}</span></span><span class="pill">${t('st_'+status(w))}</span></button>${!learned(w)?`<button class="pill next-toggle${NEXT.includes(w.id)?' sel':''}" data-next="${w.id}" aria-pressed="${NEXT.includes(w.id)}">${NEXT.includes(w.id)?'✓ Next':'+ Next'}</button>`:''}</div>`,'word',w.id)).join('')
    :`<p class="mu" style="margin:8px 0 12px">${t('noResults')}</p><button class="btn" id="bAddQ">${t('addQ',esc(q))}</button>`;
  const b=$('#bAddQ');if(b)b.onclick=()=>openAddWord(q,VOCAB_BLOCK??2);
}
$('#bSearch').addEventListener('input',()=>{if(VOCAB_BULK&&VOCAB_BLOCK===null&&!$('#bSearch').value.trim()){clearVocabBulk();renderBlocks()}else renderSearch()});
$('#bResults').addEventListener('click',e=>{if(handleVocabBulkClick(e))return;const next=e.target.closest('[data-next]');if(next){const w=W.find(x=>x.id===next.dataset.next);if(w)toggleNext(w);return}const r=e.target.closest('[data-w]');if(!r)return;const w=W.find(x=>x.id===r.dataset.w);if(w)openWordInfo(w)});
let BLOCK_IMAGES={};try{const saved=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_block_images')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))BLOCK_IMAGES=saved}catch(e){}
// Small transparent vector illustrations use the same palette as the word artwork.
function blockArt(i){
 const src=BLOCK_IMAGES[i];if(typeof src==='string'&&src.startsWith('data:image/'))return `<img src="${esc(src).replace(/"/g,'&quot;')}" alt="">`;
 const name=(L.en.blockNames[i]||'').toLowerCase(),hue=(i*47+168)%360;
 let drawing;
 if(i===2)drawing='<path d="m32 5 8 17 19 3-14 14 3 20-16-9-17 9 4-20L5 25l19-3Z" fill="#f4be57"/><path d="m32 15 5 11 12 2" fill="none" stroke="#fff1c7" stroke-width="3"/>';
 else if(/verb|action/.test(name))drawing='<path d="m35 4-22 31h16l-3 25 25-35H35l5-21Z" fill="#62b6a4"/><path d="m33 15-11 16h13" fill="none" stroke="#d7f3e8" stroke-width="3"/>';
 else if(/adject/.test(name))drawing='<path d="m5 24 12-15h30l12 15-27 34Z" fill="#9e93db"/><path d="M5 24h54M17 9l15 49L47 9M17 9l15 15L47 9" fill="none" stroke="#e9e4ff" stroke-width="2.5"/>';
 else if(/travel|journey/.test(name))drawing='<circle cx="32" cy="32" r="25" fill="#8dc8e5"/><path d="M8 32h48M32 7c-17 14-17 36 0 50M32 7c17 14 17 36 0 50M12 18h40M12 46h40" fill="none" stroke="#e7f8ff" stroke-width="2.5"/>';
 else drawing=`<path d="M7 12q13-6 25 2 12-8 25-2v42q-13-6-25 2-12-8-25-2Z" fill="hsl(${hue} 43% 61%)"/><path d="M32 14v42M14 23l11 2M14 31l11 2M39 25l11-2M39 33l11-2" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.5"/><circle cx="51" cy="49" r="10" fill="hsl(${hue} 42% 36%)"/><text x="51" y="53" fill="white" text-anchor="middle" font-size="11" font-family="sans-serif">${i+1}</text>`;
 return `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${drawing}</svg>`;
}
function editBlockImage(i){
 const sh=$('#sheet');sh.innerHTML=`<h2>${tx('Block image','Картинка блока')}</h2><div class="block-image-preview">${blockArt(i)}</div><label>${tx('Upload an image (PNG with transparency works too)','Загрузить картинку (можно PNG без фона)')}<input type="file" id="blockImageFile" accept="image/*"></label><button class="btn g" id="blockImageReset">${tx('Use default','Вернуть стандартную')}</button><button class="btn g" id="sCancel">${t('cancel')}</button>`;
 $('#ovl').classList.add('on');$('#sCancel').onclick=closeSheet;
 const save=src=>{const next={...BLOCK_IMAGES};if(src)next[i]=src;else delete next[i];if(storeJSON('wf_block_images',next)){BLOCK_IMAGES=next;renderBlocks();closeSheet()}};
 $('#blockImageReset').onclick=()=>save(null);
 $('#blockImageFile').onchange=e=>{const file=e.target.files[0];if(!file)return;if(file.size>12*1024*1024){toast(tx('Choose an image under 12 MB','Выберите картинку до 12 МБ'));return;}const reader=new FileReader();reader.onerror=()=>toast(tx('Could not read image','Не удалось прочитать картинку'));reader.onload=()=>{if(!e.target.isConnected)return;const img=new Image();img.onload=()=>{if(!e.target.isConnected)return;const canvas=document.createElement('canvas'),scale=Math.min(1,256/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);save(canvas.toDataURL('image/png'))};img.onerror=()=>toast(tx('Could not read image','Не удалось прочитать картинку'));img.src=reader.result};reader.readAsDataURL(file)};
}
function purgeWordState(w){
 migrateDefinitionFavorites(w,[]);
 const id=w.id,keys=['w:'+id,...definitionRecordingKeys(w),'own-example:'+id,...(w.ex||[]).map((_,i)=>exampleKey(w,i))],recordKeys=[...keys,...keys.map(generatedKey)];
 recordKeys.forEach(key=>{if(REC[key]){URL.revokeObjectURL(REC[key]);delete REC[key]}});WFAudio.remove(recordKeys).catch(()=>{});
 const progress={...PROG};delete progress[id];if(storeJSON(PKEY,progress))PROG=progress;
 NEXT=NEXT.filter(x=>x!==id);storeJSON('wf_next',NEXT);
 FAV.delete(id);storeJSON('wf_favorites',[...FAV]);
 const users={...USERW};delete users[id];if(storeJSON(UKEY,users))USERW=users;
 const examples={...OWN_EX};delete examples[id];if(storeJSON(OWN_EX_KEY,examples))OWN_EX=examples;
 const daily=dailyState();daily.ids=daily.ids.filter(x=>x!==id);storeJSON('wf_daily_learn',daily);
 for(const key of ['wf_session_learn','wf_session_review']){try{const session=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem(key)||'null');if(session?.ids?.includes(id)){if(session.visits)session.visits=session.visits.filter((v,k)=>session.ids[k]!==id);const ids=session.ids.filter(x=>x!==id);session.ids=ids;session.i=Math.min(session.i,Math.max(0,ids.length-1));if(!ids.length)(globalThis.WFProfiles?.storage ?? localStorage).removeItem(key);else storeJSON(key,session)}}catch(_){}}
}
function refreshAfterDelete(){storeJSON('wf_blocks',[...SEL]);renderBlocks();renderHome();NAV.learn.restart();NAV.review.restart();updateRecordingCount()}
async function deleteWordFromApp(w){
 if(!confirm(tx(`Delete “${w.en}” from all decks and remove its progress, examples and recordings?`,`Удалить «${w.en}» из всех колод вместе с прогрессом, примерами и записями?`)))return;
 try{
  const result=await WFImports.deleteWord(w.id);if(result.blocks?.length)for(const b of result.blocks){L.en.blockNames[b.index]='';L.ru.blockNames[b.index]='';SEL.delete(b.index)}
  purgeWordState(w);const at=W.findIndex(x=>x.id===w.id);if(at>=0)W.splice(at,1);
  if(!w.ankiSource&&!w.importBlock){DELETED_WORDS.add(w.id);storeJSON('wf_deleted_words',[...DELETED_WORDS])}
  refreshAfterDelete();toast(tx('Word deleted','Слово удалено'));
 }catch(error){toast(tx('Could not delete this word','Не удалось удалить слово')+': '+error.message)}
}
function deleteImportedBlock(index){return deleteVocabSelection({blocks:[index]})}
function closeVocabularyBlock(){if(VOCAB_DELETING)return;clearVocabBulk();VOCAB_BLOCK=null;VOCAB_SORT='default';$('#bSearch').value='';WFSpeech.stop();renderBlocks();$('main').scrollTop=VOCAB_SCROLL}
function openVocabularyBlock(i){if(VOCAB_DELETING||!t('blockNames')[i])return;clearVocabBulk();VOCAB_SCROLL=$('main').scrollTop;VOCAB_BLOCK=i;VOCAB_SORT='default';$('#bSearch').value='';WFSpeech.stop();renderBlocks();$('main').scrollTop=0}
function clearVocabBulk(){VOCAB_BULK=null;VOCAB_SELECTED.clear()}
function bulkRow(key,name,description,protectedBlock=false,art=''){
 const selected=VOCAB_SELECTED.has(key),disabled=protectedBlock||VOCAB_DELETING;
 return `<button type="button" class="vocab-bulk-row" data-bulk-key="${esc(key)}" aria-pressed="${selected}" ${disabled?'disabled':''}><span class="vocab-bulk-check" aria-hidden="true">${selected?'✓':''}</span>${art?`<span class="vocab-book">${art}</span>`:''}<span class="vocab-category-text"><b>${esc(name)}</b><small class="mu">${esc(description)}${protectedBlock?' · '+tx('Built-in','Встроенная'):''}</small></span></button>`
}
function paintVocabBulk(){
 const active=!!VOCAB_BULK,toggle=$('#vocabBulkToggle'),del=$('#vocabBulkDelete'),section=$('#blocks');
 if(!toggle||!del)return;
 section.classList.toggle('bulk-mode',active);section.classList.toggle('bulk-busy',VOCAB_DELETING);
 toggle.hidden=!active;toggle.textContent=VOCAB_DELETING?tx('Deleting…','Удаление…'):tx('Cancel','Отмена');toggle.disabled=VOCAB_DELETING;toggle.setAttribute('aria-pressed',String(active));
 del.hidden=!active||!VOCAB_SELECTED.size;del.disabled=VOCAB_DELETING;del.title=tx('Delete selected','Удалить выбранное');del.setAttribute('aria-label',del.title);
 const title=$('#blocksTitle');title.textContent=active?tx('Selected: ','Выбрано: ')+VOCAB_SELECTED.size:VOCAB_BLOCK===null?tx('Vocabulary','Словарь'):t('blockNames')[VOCAB_BLOCK]||'';
 $('#bSearch').disabled=VOCAB_DELETING||VOCAB_BULK==='blocks';$('#vocabBack').disabled=VOCAB_DELETING;
}
function handleVocabBulkClick(e){
 if(!VOCAB_BULK)return false;
 const group=e.target.closest('[data-bulk-deck]');if(group){if(VOCAB_DELETING)return true;const keys=group.dataset.bulkDeck.split(',');const all=keys.every(key=>VOCAB_SELECTED.has(key));for(const key of keys)all?VOCAB_SELECTED.delete(key):VOCAB_SELECTED.add(key);renderBlocks();return true}
 const row=e.target.closest('[data-bulk-key]');if(!row||row.disabled||VOCAB_DELETING)return true;
 const key=row.dataset.bulkKey;if(VOCAB_SELECTED.has(key))VOCAB_SELECTED.delete(key);else VOCAB_SELECTED.add(key);
 const selected=VOCAB_SELECTED.has(key);row.setAttribute('aria-pressed',String(selected));row.querySelector('.vocab-bulk-check').textContent=selected?'✓':'';const deck=row.closest('.vocab-deck'),allButton=deck?.querySelector('[data-bulk-deck]');if(allButton){const keys=allButton.dataset.bulkDeck.split(','),n=keys.filter(key=>VOCAB_SELECTED.has(key)).length,all=n===keys.length;allButton.setAttribute('aria-pressed',String(all));allButton.textContent=(all?'✓ '+tx('Deselect all','Снять выбор'):tx('Select all blocks','Выбрать все блоки'))+' · '+n+'/'+keys.length}paintVocabBulk();return true
}
function purgeBulkWordState(words){
 for(const w of words)migrateDefinitionFavorites(w,[]);
 const ids=new Set(words.map(w=>w.id)),keys=words.flatMap(w=>['w:'+w.id,...definitionRecordingKeys(w),'own-example:'+w.id,...(w.ex||[]).map((_,i)=>exampleKey(w,i))]),recordKeys=[...keys,...keys.map(generatedKey)];
 for(const key of recordKeys){if(REC[key]){URL.revokeObjectURL(REC[key]);delete REC[key]}}
 const progress={...PROG},users={...USERW},examples={...OWN_EX};for(const id of ids){delete progress[id];delete users[id];delete examples[id];FAV.delete(id)}
 if(storeJSON(PKEY,progress))PROG=progress;if(storeJSON(UKEY,users))USERW=users;if(storeJSON(OWN_EX_KEY,examples))OWN_EX=examples;
 NEXT=NEXT.filter(id=>!ids.has(id));storeJSON('wf_next',NEXT);storeJSON('wf_favorites',[...FAV]);
 const daily=dailyState();daily.ids=daily.ids.filter(id=>!ids.has(id));storeJSON('wf_daily_learn',daily);
 return WFAudio.remove(recordKeys);
}
async function deleteVocabSelection(explicit=null){
 if(VOCAB_DELETING||(!explicit&&(!VOCAB_BULK||!VOCAB_SELECTED.size)))return;
 const blocks=(explicit?explicit.blocks||[]:VOCAB_BULK==='blocks'?[...VOCAB_SELECTED].map(Number):[]).filter(i=>i>=3&&t('blockNames')[i]);
 const wordIds=explicit?new Set(explicit.words||[]):VOCAB_BULK==='words'?VOCAB_SELECTED:new Set();
 const words=W.filter(w=>cardBlocks(w).every(i=>blocks.includes(i))||wordIds.has(w.id));
 const shared=W.filter(w=>cardBlocks(w).some(i=>blocks.includes(i))&&cardBlocks(w).some(i=>!blocks.includes(i))).length;
 if(!blocks.length&&!words.length)return;
 const count=words.length,bc=blocks.length;
 const question=bc?tx('Delete '+bc+' categories? Shared cards kept: '+shared+'. Cards losing their last deck: '+count+'. Their progress, examples and recordings will be deleted.','Удалить подборки ('+bc+')? Общих карточек сохранится '+shared+'. Карточек без других колод будет удалено '+count+' вместе с прогрессом, примерами и записями.'):tx('Delete '+count+' words from the entire vocabulary, including their progress, examples and recordings?','Удалить слова ('+count+') из всего словаря вместе с прогрессом, примерами и записями?');
 if(!confirm(question))return;
 VOCAB_DELETING=true;WFSpeech.stop();renderBlocks();
 let deleted=false,audioError=false;
 try{
  const result=await WFImports.deleteSelection(words.map(w=>w.id),blocks);deleted=true;
  for(const w of W){
    const moved=result.moved?.get(w.id);if(!moved)continue;
    for(const k of ['block','linkedBlocks','importBlock','ankiDeckName','ankiPart'])w[k]=moved[k];
    if(USERW[w.id])USERW[w.id]=w;
  }
  const ids=new Set(words.map(w=>w.id)),removedBlocks=new Set([...blocks,...(result.blocks||[]).map(b=>b.index)]);
  for(const w of words)if(!w.ankiSource&&!w.importBlock)DELETED_WORDS.add(w.id);
  storeJSON('wf_deleted_words',[...DELETED_WORDS]);
  const audio=purgeBulkWordState(words).catch(()=>{audioError=true});
  for(let i=W.length-1;i>=0;i--)if(ids.has(W[i].id))W.splice(i,1);
  const images={...BLOCK_IMAGES};for(const i of removedBlocks){if(i<3)continue;L.en.blockNames[i]='';L.ru.blockNames[i]='';SEL.delete(i);delete images[i]}
  if(storeJSON('wf_block_images',images))BLOCK_IMAGES=images;
  clearVocabBulk();if(VOCAB_BLOCK!==null&&!t('blockNames')[VOCAB_BLOCK]){VOCAB_BLOCK=null;VOCAB_SORT='default';$('#bSearch').value=''}
  refreshAfterDelete();await audio;
  toast(audioError?tx('Deleted, but some audio could not be removed','Удалено, но часть аудио не удалось очистить'):tx('Deleted: ','Удалено: ')+(bc?bc+' · ':'')+count);
 }catch(e){if(deleted){clearVocabBulk();refreshAfterDelete()}toast(tx('Could not complete deletion: ','Не удалось завершить удаление: ')+e.message)}
 finally{VOCAB_DELETING=false;renderBlocks()}
}
$('#vocabBulkToggle').onclick=()=>{if(VOCAB_DELETING||!VOCAB_BULK)return;clearVocabBulk();renderBlocks()};
$('#vocabBulkDelete').onclick=()=>deleteVocabSelection();
function blockSelection(i){const on=SEL.has(i);return `<button type="button" class="vocab-select vocab-study-check${on?' sel':''}" data-pick="${i}" aria-pressed="${on}" aria-label="${tx('Include in study','Включить в обучение')}" title="${tx('Include in study','Включить в обучение')}">${on?'✓':''}</button>`}
function groupStudySelection(indices){const n=indices.filter(i=>SEL.has(i)).length,all=n===indices.length,partial=n>0&&!all;return `<button type="button" class="vocab-study-check vocab-group-check${all?' sel':''}${partial?' partial':''}" data-study-group="${indices.join(',')}" aria-pressed="${all?'true':partial?'mixed':'false'}" aria-label="${tx('Select all blocks for study','Выбрать все блоки для обучения')}" title="${tx('Select all blocks for study','Выбрать все блоки для обучения')} · ${n}/${indices.length}">${all?'✓':partial?'−':''}</button>`}
function vocabDeleteButton(kind,key){return `<button type="button" class="vocab-swipe-delete" data-swipe-kind="${kind}" data-swipe-key="${esc(String(key)).replace(/"/g,'&quot;')}" tabindex="-1">${tx('Delete','Удалить')}</button>`}
function vocabSwipeHTML(content,kind,key){return `<div class="vocab-swipe">${vocabDeleteButton(kind,key)}<div class="vocab-swipe-content">${content}</div></div>`}

/* Open dictionary definitions: never replace an existing definition in a bulk run. */
let DEF_BATCH=null;
const definitionMissing=w=>!String(w.def||'').trim();
function definitionCreditHTML(credit,hiddenUntilReveal=false){
 if(!credit?.word)return '';
 const link='https://en.wiktionary.org/wiki/'+encodeURIComponent(credit.word);
 return `<small class="definition-credit${hiddenUntilReveal?' hid':''}"><a href="${link}" target="_blank" rel="noopener noreferrer">Wiktionary</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> · <a href="https://freedictionaryapi.com/" target="_blank" rel="noopener noreferrer">FreeDictionaryAPI.com</a></small>`
}
function dictionaryCandidates(data,word){
 const results=[],seen=new Set(),verb=/^to\s+/i.test(word);
 const normalize=v=>String(v||'').replace(/\s+/g,' ').trim();
 const collect=(sense,pos)=>{
  const def=normalize(sense?.definition),tags=Array.isArray(sense?.tags)?sense.tags:[];
  if(def&&def.length<=500&&!/[<>\u0000]/.test(def)&&!tags.some(t=>/^(obsolete|archaic|dated|rare|offensive|vulgar|misspelling|form-of)$/i.test(t))&&!seen.has(def)){
   seen.add(def);results.push({def,pos,ru:(sense.translations||[]).filter(t=>['ru','rus'].includes(t.language?.code)).map(t=>normalize(t.word)).filter(Boolean),credit:{word:normalize(data.word)||word.replace(/^to\s+/i,'').toLowerCase(),provider:'FreeDictionaryAPI.com',license:'CC BY-SA 4.0'}})
  }
  for(const s of sense?.subsenses||[])collect(s,pos)
 };
 for(const entry of data?.entries||[]){const pos=normalize(entry.partOfSpeech);if(verb&&!/verb/i.test(pos))continue;if(entry.language?.code&&!['en','eng'].includes(entry.language.code))continue;for(const s of entry.senses||[])collect(s,pos)}
 return results
}
function dictionaryClearMatch(candidates,translation){
 const normalize=s=>String(s||'').toLowerCase().replace(/ё/g,'е').trim();
 const target=String(translation||'').split(/[,;\/\n]/).map(normalize).filter(Boolean);
 if(target.length){const matches=candidates.filter(c=>c.ru.some(v=>target.includes(normalize(v))));return matches.length===1?matches[0]:null}
 return candidates.length===1?candidates[0]:null
}
async function fetchDefinitions(word,signal){
 const query=String(word||'').replace(/^to\s+/i,'').trim().toLowerCase();
 if(!query||query.length>120||!/[a-z]/i.test(query))return [];
 const ctrl=new AbortController(),abort=()=>ctrl.abort();if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,15000);
 try{
  const response=await fetch('https://freedictionaryapi.com/api/v1/entries/en/'+encodeURIComponent(query)+'?translations=true',{signal:ctrl.signal,credentials:'omit'});
  if(response.status===404)return [];if(response.status===429)throw Error(tx('Dictionary rate limit reached. Try later.','Достигнут лимит словаря. Повторите позже.'));if(!response.ok)throw Error(tx('Dictionary unavailable','Словарь недоступен')+' ('+response.status+')');
  return dictionaryCandidates(await response.json(),word)
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
function definitionChoices(candidates,choose,container){
 container.replaceChildren();for(const candidate of candidates){
  const button=document.createElement('button');button.type='button';button.className='definition-choice';const pos=document.createElement('small');pos.className='mu';pos.textContent=candidate.pos;const def=document.createElement('span');def.textContent=candidate.def;button.append(pos,def);
  if(candidate.ru.length){const ru=document.createElement('small');ru.className='mu';ru.textContent=candidate.ru.slice(0,5).join(', ');button.append(ru)}
  button.onclick=()=>choose(candidate);container.append(button)
 }
}
function stopDefinitionBatch(){if(DEF_BATCH){DEF_BATCH.controller.abort();DEF_BATCH=null;redrawCards();renderBlocks();renderHome()}}
function openDefinitionBatch(words){
 const all=words.filter(definitionMissing);if(!all.length){toast(tx('All definitions are already filled','Все определения уже заполнены'));return}
 const sh=$('#sheet');stopCardRecording();WFSpeech.stop();restoreSheet();
 const batch={words:all.slice(0,100),controller:new AbortController(),i:0,saved:0,skipped:0,auto:false};DEF_BATCH=batch;const estimate=progressEstimator();
 sh.innerHTML=`<h2>${tx('Fill missing definitions','Заполнить определения')}</h2><p class="mu">${tx('Only missing English definitions. Up to 100 words per run; internet required. Existing definitions are never replaced.','Только отсутствующие английские определения. До 100 слов за запуск; нужен интернет. Существующие определения не меняются.')}</p>${definitionCreditHTML({word:'Wiktionary:Main_Page'})}<p class="mu">${tx('Missing: ','Без определения: ')}${all.length}</p><label class="definition-auto"><input type="checkbox" id="defAuto"> ${tx('Automatically fill clear matches (exact Russian translation or a single sense without a translation)','Автозаполнение однозначных вариантов (точное совпадение перевода или единственное значение без перевода)')}</label><button class="btn" id="defStart">${tx('Start','Начать')}</button><p id="defBatchStatus" role="status" class="mu"></p><div id="defBatchWord"></div><div id="defBatchChoices"></div><button type="button" class="btn g" id="defSkip" hidden>${tx('Skip','Пропустить')}</button><button type="button" class="btn g" id="sCancel">${tx('Close','Закрыть')}</button>`;
 $('#ovl').classList.add('on');sh.scrollTop=0;$('#sCancel').onclick=closeSheet;
 const active=()=>DEF_BATCH===batch&&!batch.controller.signal.aborted&&$('#defBatchStatus')?.isConnected;
 const report=(msg,waiting=false)=>{if(active()){$('#defBatchStatus').textContent=msg+' · '+batch.i+'/'+batch.words.length+' · '+tx('Saved: ','Сохранено: ')+batch.saved+' · '+tx('Skipped: ','Пропущено: ')+batch.skipped+(waiting?'':etaText(estimate('definitions',batch.i,batch.words.length)))+' · '+progressPercent(batch.i,batch.words.length)+'%'}};
 const apply=(w,candidate)=>{if(!active()||!W.includes(w)||!definitionMissing(w))return false;const next={...w,def:candidate.def,definitionCredit:candidate.credit};if(!saveUser(next))throw Error(tx('Could not save definition','Не удалось сохранить определение'));Object.assign(w,next);batch.saved++;return true};
 const next=async()=>{
  if(!active())return;$('#defBatchChoices').replaceChildren();$('#defSkip').hidden=true;$('#defBatchWord').replaceChildren();
  while(active()&&batch.i<batch.words.length){
   const w=batch.words[batch.i];if(!W.includes(w)||!definitionMissing(w)){batch.i++;batch.skipped++;continue}
   report(tx('Looking up…','Поиск…'));$('#defBatchWord').textContent=w.en+(w.ru?' · '+w.ru:'');
   try{
    const candidates=await fetchDefinitions(w.en,batch.controller.signal);if(!active())return;
    if(!candidates.length){batch.i++;batch.skipped++;await new Promise(r=>setTimeout(r,300));continue}
    const clear=batch.auto?dictionaryClearMatch(candidates,w.ru):null;
    if(clear){apply(w,clear);batch.i++;await new Promise(r=>setTimeout(r,300));continue}
    report(tx('Choose the correct meaning','Выберите подходящее значение'),true);let chosen=false;
    const finish=candidate=>{if(chosen||!active())return;chosen=true;try{if(candidate)apply(w,candidate);else batch.skipped++;batch.i++;next()}catch(e){report(e.message)}};
    definitionChoices(candidates,finish,$('#defBatchChoices'));$('#defSkip').hidden=false;$('#defSkip').onclick=()=>finish(null);return
   }catch(e){if(active())report(e.message||tx('Lookup failed','Не удалось загрузить'));return}
  }
  if(active()){report(tx('Complete','Готово'));$('#defBatchWord').textContent='';redrawCards();renderHome();renderBlocks()}
 };
 $('#defStart').onclick=()=>{batch.auto=$('#defAuto').checked;$('#defStart').hidden=true;$('#defAuto').disabled=true;next()}
}
function bindInlineDefinition(root,w){
 const box=root.querySelector('.inline-definition');
 const missing=!String(w.def||'').trim();
 root.querySelector('.defrow').classList.toggle('empty-definition',missing);
 if(missing){
  const find=document.createElement('button');
  find.className='pill';find.type='button';find.dataset.addDefinition='';
  find.textContent=tx('Find definition','Найти определение');box.append(find);
 }
 // The translation toolbar is replaced on a meaning change or a new translation.
 root.addEventListener('click',event=>{
  const trigger=event.target.closest('[data-add-definition]');
  if(!trigger||box.querySelector('.inline-definition-form'))return;
  if(!root.classList.contains('open')||root.classList.contains('practicing')||quickExampleSaving)return;
  if(root.querySelector('.word-translation-form,.example-quick-editing,.example-quick-confirm:not([hidden])')){
   toast(tx('Save or cancel your edits first','Сначала сохраните или отмените правки'));return;
  }
  stopCardRecording();root.studyAudio?.cancelQueue();WFSpeech.stop();
  const snapshot=JSON.stringify([w.en,w.def,w.defRu]),card=root.parentElement;
  const panel=document.createElement('div');panel.className='inline-definition-form';
  panel.innerHTML=`<div class="translation-actions"><button type="button" class="pill" data-find-def>${tx('Find definition','Найти определение')}</button><small class="mu">FreeDictionaryAPI</small><button type="button" class="pill" data-translate-def></button></div>
   <small role="status" class="mu"></small><div class="inline-senses"></div>
   <textarea rows="2" lang="en" aria-label="${t('fDef')}" placeholder="${tx('English definition','Определение на английском')}"></textarea>
   <textarea rows="1" lang="ru" aria-label="${tx('Definition translation','Перевод определения')}" placeholder="${tx('Definition translation (optional)','Перевод определения (необязательно)')}"></textarea>
   <div class="translation-actions"><button type="button" class="pill" data-cancel-def>${t('cancel')}</button><button type="button" class="pill" data-save-def>${tx('Save','Сохранить')}</button></div>`;
  trigger.hidden=true;box.append(panel);
  const [en,ru]=panel.querySelectorAll('textarea'),find=panel.querySelector('[data-find-def]'),choices=panel.querySelector('.inline-senses'),status=panel.querySelector('[role=status]');
  const controller=new AbortController();
  let credit=null;
  const current=()=>panel.isConnected&&W.includes(w)&&snapshot===JSON.stringify([w.en,w.def,w.defRu]);
  const close=()=>{controller.abort();panel.remove();trigger.hidden=false;trigger.focus({preventScroll:true})};
  const norm=value=>value.trim().replace(/\s+/g,' ').toLowerCase();
  const duplicate=text=>definitionPages(w).some(d=>norm(d)===norm(text));
  const translate=panel.querySelector('[data-translate-def]');
  draftTranslator(translate,en,ru,status,()=>current()&&!find.disabled,controller.signal);
  panel.querySelector('[data-cancel-def]').onclick=close;
  panel.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close()}};
  find.onclick=async()=>{
   if(find.disabled||translate.disabled)return;
   find.disabled=true;choices.replaceChildren();status.textContent=tx('Looking up…','Поиск…');
   try{
    const results=await fetchDefinitions(w.en,controller.signal);
    if(!current())return;
    const fresh=results.filter(c=>!duplicate(c.def)&&!c.def.includes('||'));
    status.textContent=fresh.length?tx('Choose a meaning, then save','Выберите значение и сохраните'):tx('No new definitions found. Enter one below.','Новых значений нет. Введите своё ниже.');
    definitionChoices(fresh,c=>{
     if(!current())return;
     if(en.value!==c.def)ru.value='';en.value=c.def;credit=c.credit;choices.replaceChildren();status.textContent='';
     choices.innerHTML=definitionCreditHTML(credit);
    },choices);
   }catch(e){if(current())status.textContent=e.message||tx('Dictionary unavailable','Словарь недоступен')}
   finally{find.disabled=false}
  };
  panel.querySelector('[data-save-def]').onclick=()=>{
   if(!current()||root.querySelector('.word-translation-form,.example-quick-editing,.example-quick-confirm:not([hidden])')){
    status.textContent=tx('Check other edits and reopen the definition.','Проверьте другие правки и откройте определение заново.');return;
   }
   const text=clean(en.value),translation=clean(ru.value);
   if(!text||text.includes('||')||translation.includes('||')){status.textContent=tx('Enter one definition without ||','Введите одно определение без ||');en.focus();return}
   if(duplicate(text)){status.textContent=tx('Already in this card','Уже есть в карточке');return}
   const senses=missing?[]:editorSenses(w),next={...w};
   // Preserve the first definition's audio key when switching to multiple meanings.
   if(senses.length===1)next.primaryAudioText=senses[0].text;
   senses.push({text,ru:translation,credit});
   packEditorSenses({draft:next,senses});
   if(!saveUser(next)){status.textContent=tx('Could not save definition','Не удалось сохранить определение');return}
   controller.abort();Object.assign(w,next);
   refreshQuickExampleCards(w);
   card.querySelector('.wc')?.showDefinitionAudio?.(definitionParts(w).at(-1).key);
   toast(t('toastCardSaved'));
  };
  if(missing)find.click();else en.focus({preventScroll:true});
 });
}
function bindDefinitionLookup(ctx){
 const button=$('#editorFindDefinition'),status=$('#editorDefinitionStatus'),choices=$('#editorDefinitionChoices');if(!button)return;
 button.onclick=async()=>{
  const word=$('#eEn').value.trim(),prior=$('#eDef').value;button.disabled=true;choices.replaceChildren();status.textContent=tx('Looking up…','Поиск…');
  const current=()=>CARD_EDITOR===ctx&&button.isConnected&&$('#eEn').value.trim()===word&&$('#eDef').value===prior;
  try{
   const candidates=await fetchDefinitions(word);if(!current())return;status.textContent=candidates.length?tx('Tap to add a definition','Нажмите, чтобы добавить определение'):tx('No definition found','Определение не найдено');
   definitionChoices(candidates,candidate=>{if(current())addEditorSense(ctx,candidate)},choices)
  }catch(e){if(current())status.textContent=e.message||tx('Lookup failed','Не удалось загрузить')}
  finally{if(button.isConnected)button.disabled=false}
 }
}

/* User-triggered English -> Russian translation. No API key; never submit translations to the provider. */
let TRANSLATION_BATCH=null;
// Device-local permission, deliberately excluded from wf_ backups and cloud progress.
const translationConsentKey=()=>'wordskill.mymemory.en-ru.v1.'+(globalThis.WFProfiles?.id||'default');
function translationAllowed(){
 try{return localStorage.getItem(translationConsentKey())==='allow'}catch{return false}
}
const translationCache=new Map();
async function requestTranslation(source,signal){
 const text=String(source||'').trim();
 if(!text)return '';
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 if(translationCache.has(text))return translationCache.get(text);
 const dialogue=text.match(/^\s*A\s*:\s*([\s\S]+?)\s+B\s*:\s*([\s\S]+)$/i);
 if(dialogue){
  const a=await requestTranslation(dialogue[1],signal),b=await requestTranslation(dialogue[2],signal);
  return 'A: '+a+' B: '+b;
 }
 if(new TextEncoder().encode(text).length>500)throw Error(tx('Text is too long for the translator (500 bytes).','Текст слишком длинный для переводчика (500 байт).'));
 const controller=new AbortController(),cancel=()=>controller.abort();
 if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(cancel,10000);
 try{
  const url=new URL('https://api.mymemory.translated.net/get');url.searchParams.set('q',text);url.searchParams.set('langpair','en|ru');
  const res=await fetch(url.href,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error(tx('Translation service unavailable or limited. Try later.','Сервис перевода недоступен или достигнут лимит. Повторите позже.')+' ('+res.status+')');
  const data=await res.json();
  if(Number(data.responseStatus)!==200||data.quotaFinished===true)throw Error(tx('Translation service limit or error. Try later.','Лимит или ошибка сервиса перевода. Повторите позже.'));
  const raw=String(data.responseData?.translatedText||'').trim();
  const result=new DOMParser().parseFromString(raw,'text/html').body.textContent.trim();
  if(!result||!/[а-яё]/i.test(result)||/MYMEMORY WARNING|QUERY LENGTH LIMIT|PLEASE WAIT|DAILY.*LIMIT/i.test(result))throw Error(tx('No usable Russian translation returned.','Не получен подходящий перевод на русский.'));
  if(translationCache.size>=500)translationCache.delete(translationCache.keys().next().value);
  translationCache.set(text,result);return result;
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
function translationConsentOK(){
 if(translationAllowed())return true;
 const ok=confirm(tx('Allow WordSkill to send text you choose to translate to MyMemory? Avoid sensitive text. This profile will remember your choice on this device. You can revoke access in Settings → Language engine.', 'Разрешить WordSkill отправлять выбранный для перевода текст в MyMemory? Не отправляйте конфиденциальные данные. Разрешение сохранится для этого профиля на устройстве. Отозвать его можно в настройках языкового движка.'));
 if(!ok)return false;
 try{localStorage.setItem(translationConsentKey(),'allow')}catch{toast(tx('Permission applies to this request only','Разрешение действует только для этого запроса'))}
 return true;
}

function translationCopyButton(attr){
 const label=tx('Copy English text','Копировать английский текст');
 return `<button type="button" class="pill translation-copy" ${attr} aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg></button>`
}
async function copyTranslationSource(text,status){
 text=String(text||'').trim();if(!text)return;
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);
  else{
   const active=document.activeElement,field=document.createElement('textarea');field.value=text;field.setAttribute('readonly','');field.style.cssText='position:fixed;left:0;top:0;opacity:0;pointer-events:none';document.body.append(field);
   try{field.select();if(!document.execCommand?.('copy'))throw Error('Clipboard unavailable')}finally{field.remove();active?.focus?.({preventScroll:true})}
  }
  if(status?.isConnected)status.textContent=tx('Copied','Скопировано');toast(tx('Copied','Скопировано'));
 }catch(e){if(status?.isConnected)status.textContent=tx('Could not copy text','Не удалось скопировать текст');toast(tx('Could not copy text','Не удалось скопировать текст'))}
}

function translationBusy(button,busy){
 button.disabled=busy;
 button.setAttribute('aria-busy',String(busy));
 button.textContent=busy?tx('Translating…','Переводим…'):tx('Translate','Перевести');
}
function cardTranslationContent(value,available,example=false,word=false,w=null){
 const text=String(value||''),filled=!!text.trim();
 const label=example?tx('Edit example and translation','Править пример и перевод'):word?tx('Edit translation','Править перевод'):tx('Edit definition and translation','Править определение и перевод');
 const del=filled?tx('Delete translation','Удалить перевод'):tx('Delete example','Удалить пример');
 const icon=(cls,title,path)=>`<button type="button" class="pill ${cls}" title="${title}" aria-label="${title}"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></button>`;
 const book=example?icon('study-book',tx('Choose words to learn','Выбрать слова для изучения'),'M12 8Q7 5 2 6.5V20Q7 18.5 12 21Q17 18.5 22 20V11M12 21V8L14 7M19 2V9M15.5 5.5H22.5').replace('<button ','<button aria-pressed="false" '):'';
 const generate=available&&!filled?`<button type="button" class="pill" data-generate-card-translation>${tx('Translate','Перевести')}</button>`:'';
 const add=available&&!example&&!word?`<button type="button" class="pill" data-add-definition title="${tx('Add definition','Добавить определение')}" aria-label="${tx('Add definition','Добавить определение')}">${tx('+ def','+ опр.')}</button>`:'';
 const trash=filled||example?icon('trash-inline-translation',del,'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7'):'';
 return (filled?(word?esc(text):md(esc(translatedTarget(text,w)))):'')+`<div class="translation-actions inline-tools">${generate}${translationCopyButton('data-copy-card-translation')}${icon(word?'edit-word-translation':'edit-inline-translation',label,'m15 5 4 4M4 20l4-.8L20 7l-4-4L4 15z')}${add}${book}</div>${trash}<small class="mu" role="status"></small>`;
}
function cardTranslationTask(w,kind,index){
 const source=kind==='word'?w.en:kind==='definition'?definitionPages(w)[index??0]:w.ex?.[index]?.slice(0,3).join('');
 return {id:w.id,kind,index,source:String(source||'').trim()}
}
function wordTranslationHTML(value,available=true){
 return cardTranslationContent(value,available,false,true);
}
function refreshCardTranslation(task,saved){
 document.querySelectorAll('.wc').forEach(card=>{
  if(card.querySelector('.own-example')?.dataset.ownExample!==task.id)return;
  card.querySelectorAll('[data-card-translation]').forEach(el=>{
   if(el.dataset.cardTranslation!==task.kind||task.kind!=='word'&&Number(el.dataset.translationIndex)!==task.index)return;
   if(el.querySelector('.word-translation-field'))return;
   if(task.kind==='example')el.closest('.ex')?.closeWords?.();
   el.innerHTML=task.kind==='word'?wordTranslationHTML(saved):cardTranslationContent(saved,true,task.kind==='example',false,card.studyWord);
  });
 });
}
function editDefinition(panel,w,task){
 const root=panel.closest('.wc'),index=task.index;
 if(quickExampleSaving||panel.querySelector('[data-generate-card-translation]:disabled')||root.querySelector('.inline-definition-form'))return;
 const before=definitionTranslation(w,index),original=task.source,card=root.parentElement;
 root.studyAudio?.cancelQueue();stopCardRecording();WFSpeech.stop();
 panel.innerHTML=`<div class="word-translation-form edit-definition-form">
  <label>${tx('English definition','Определение на английском')}<textarea class="definition-field" rows="3" lang="en"></textarea></label>
  <label>${tx('Definition translation','Перевод определения')}<textarea class="word-translation-field" rows="2" lang="ru"></textarea></label>
  <small role="status"></small><div class="translation-actions">
   <button type="button" class="pill" data-cancel-ru>${t('cancel')}</button>
   <button type="button" class="pill" data-discard-def hidden>${tx('Discard','Не сохранять')}</button>
   <button type="button" class="pill" data-save-ru>${tx('Save','Сохранить')}</button>
  </div></div>`;
 const form=panel.firstElementChild,[en,ru]=form.querySelectorAll('textarea'),status=form.querySelector('small'),discard=form.querySelector('[data-discard-def]');
 en.value=original;ru.value=before;
 root.classList.add('editing-definition');
 let nextAction=null;
 function close(){
  root.classList.remove('editing-definition');
  panel.innerHTML=cardTranslationContent(definitionTranslation(w,index),true,false,false,w);
 }
 function resume(){nextAction=null;discard.hidden=true;status.textContent=''}
 form.oninput=resume;
 form.leaveEditor=action=>{
  if(en.value===original&&ru.value===before){close();return true}
  status.textContent=tx('Save changes?','Сохранить изменения?');discard.hidden=false;nextAction=action;return false;
 };
 discard.onclick=()=>{close();nextAction?.()};
 form.querySelector('[data-cancel-ru]').onclick=()=>{if(!discard.hidden)resume();else close()};
 const save=async()=>{
  if(quickExampleSaving)return;
  const text=clean(en.value),translation=clean(ru.value);
  if(!text||text.includes('||')||translation.includes('||')){status.textContent=tx('Enter one definition without ||','Введите одно определение без ||');return}
  if(!W.includes(w)||definitionPages(w)[index]!==original||definitionTranslation(w,index)!==before){status.textContent=tx('Card changed. Reopen the definition.','Карточка изменилась. Откройте определение заново.');return}
  if(definitionPages(w).some((v,i)=>i!==index&&v.toLowerCase()===text.toLowerCase())){status.textContent=tx('Already in this card','Уже есть в карточке');return}
  if(text===original&&translation===before){close();nextAction?.();return}
  const senses=editorSenses(w),next={...w},changed=text!==original;
  Object.assign(senses[index],{text,ru:translation});
  packEditorSenses({draft:next,senses});
  const old=definitionParts(w)[index].key,key=definitionParts(next)[index].key;
  const keys=changed?[old,generatedKey(old)]:[];
  if(changed){
   if((keys.some(k=>REC[k])||originalAudioSource(old,original))&&!confirm(tx('Save the new definition and detach the previous audio for this meaning?','Сохранить новое определение и убрать прежнюю озвучку этого значения?')))return;
   const muted=new Set(next.removedOriginalAudio||[]);muted.delete(old);if(old===key)muted.add(key);
   next.removedOriginalAudio=[...muted];
  }
  const previous=USERW,wasInert=document.body.inert;
  if(!saveUser(next)){status.textContent=tx('Could not save changes','Не удалось сохранить изменения');return}
  quickExampleSaving=true;document.body.inert=true;
  try{
   if(keys.length)await WFAudio.putMany([],keys);
  }catch(_){
   if(storeJSON(UKEY,previous))USERW=previous;
   status.textContent=tx('Could not update audio. Try again.','Не удалось обновить аудио. Повторите попытку.');return;
  }finally{quickExampleSaving=false;document.body.inert=wasInert}
  for(const k of keys){if(REC[k])URL.revokeObjectURL(REC[k]);delete REC[k]}
  migrateDefinitionFavorites(w,senses);Object.assign(w,next);root.classList.remove('editing-definition');
  refreshQuickExampleCards(w);card.querySelector('.wc')?.showDefinitionAudio?.(key);
  toast(t('toastCardSaved'));nextAction?.();
 };
 form.querySelector('[data-save-ru]').onclick=save;
 form.onkeydown=e=>{
  e.stopPropagation();if(e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();form.querySelector('[data-cancel-ru]').click()}
  else if(e.key==='Enter'&&e.target.matches('textarea')&&!e.shiftKey){e.preventDefault();save()}
 };
 en.focus();
}
function editWordTranslation(panel,w,task,remove=false){
 if(quickExampleSaving||panel.querySelector('[data-generate-card-translation]:disabled'))return;
 panel.closest('.wc')?.studyAudio?.cancelQueue();WFSpeech.stop();
 const def=task.kind==='definition',index=task.index;
 const read=()=>def?definitionTranslation(w,index):(w.ru||'');
 const render=()=>def?cardTranslationContent(read(),!!task.source,false,false,w):wordTranslationHTML(read());
 const before=read();
 if(remove&&!confirm(tx('Delete only this translation?','Удалить только этот перевод?')))return;
 panel.innerHTML=`<div class="word-translation-form"><textarea class="word-translation-field" rows="2" lang="ru" dir="auto" aria-label="${tx('Word translation','Перевод слова')}"></textarea><div class="translation-actions"><button type="button" class="pill" data-save-ru>${tx('Save','Сохранить')}</button><button type="button" class="pill" data-cancel-ru>${tx('Cancel','Отмена')}</button></div><small role="status" class="serr"></small></div>`;
 const field=panel.querySelector('textarea'),form=field.parentElement;
 if(def)field.setAttribute('aria-label',tx('Definition translation','Перевод определения'));
 const close=()=>{panel.innerHTML=render();panel.querySelector('.edit-word-translation,.edit-inline-translation').focus({preventScroll:true})};
 const save=()=>{
  const value=clean(field.value);
  if(value===before)return close();
  const status=form.querySelector('[role=status]');
  if(quickExampleSaving||!W.includes(w)||read()!==before||cardTranslationTask(w,task.kind,index).source!==task.source){status.textContent=tx('Card changed. Reopen the translation.','Карточка изменилась. Откройте перевод заново.');return}
  if(def&&value.includes('||')){status.textContent=tx('Remove the || separator','Уберите разделитель ||');return}
  if(!remove&&!value&&before&&!confirm(tx('Delete only this translation?','Удалить только этот перевод?')))return;
  const patch=def?{defRu:translatedDefinitions(w,index,value),definitionCredits:w.definitionCredits||definitionPages(w).map((_,i)=>i?null:w.definitionCredit||null)}:{ru:value};
  if(!saveUser({...w,...patch})){status.textContent=tx('Could not save translation.','Не удалось сохранить перевод.');return}
  Object.assign(w,patch);
  refreshCardTranslation(task,value);
  close();
 };
 form.querySelector('[data-save-ru]').onclick=save;
 form.querySelector('[data-cancel-ru]').onclick=close;
 form.onkeydown=e=>{
  e.stopPropagation();
  if(e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();close()}
  else if(e.target===field&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();save()}
 };
 field.value=remove?'':before;if(remove)save();else field.focus();
}
// Share a request across redraws and meaning switches. Opening a row is an
// explicit translation action; restoring the display after editing is not.
const cardTranslationPending=new Map(),autoTranslationDeclined=new Set();
async function generateCardTranslation(panel,w,automatic=false){
 const button=panel?.querySelector('[data-generate-card-translation]');
 if(!button||button.disabled||!panel.classList.contains('show'))return;
 const kind=panel.dataset.cardTranslation,index=Number(panel.dataset.translationIndex),task=cardTranslationTask(w,kind,index);
 if(!task.source||!translationTaskCurrent(task,w)||!W.includes(w))return;
 const profile=translationConsentKey(),key=JSON.stringify([profile,task.id,kind,index,task.source]);
 let request=cardTranslationPending.get(key);
 if(!request){
  if(automatic&&!translationAllowed()&&autoTranslationDeclined.has(profile))return;
  if(!translationConsentOK()){if(automatic)autoTranslationDeclined.add(profile);return}
  autoTranslationDeclined.delete(profile);
  request=(async()=>{
   const value=await requestTranslation(task.source);
   if(translationConsentKey()!==profile||!W.includes(w))return;
   if(!await saveMissingTranslation(task,value)&&translationTaskCurrent(task,w))throw Error(tx('Could not save translation.','Не удалось сохранить перевод.'));
   if(translationConsentKey()!==profile)return;
   const current=W.find(x=>x.id===task.id);if(!current||cardTranslationTask(current,kind,index).source!==task.source)return;
   const saved=kind==='word'?current.ru:kind==='definition'?definitionTranslation(current,index):current.ex?.[index]?.[3];
   if(String(saved||'').trim())refreshCardTranslation(task,saved);
  })();
  cardTranslationPending.set(key,request);
 }
 const status=panel.querySelector('[role=status]');translationBusy(button,true);status.textContent='';
 try{await request}
 catch(error){if(button.isConnected)status.textContent=error.message||tx('Translation failed','Не удалось перевести')}
 finally{
  if(cardTranslationPending.get(key)===request)cardTranslationPending.delete(key);
  if(button.isConnected)translationBusy(button,false);
 }
}
function bindCardTranslations(root,w){
 root.querySelectorAll('[data-card-translation]').forEach(panel=>{
  panel.onclick=async e=>{
   if(!panel.classList.contains('show'))return;
   const kind=panel.dataset.cardTranslation,index=Number(panel.dataset.translationIndex),task=cardTranslationTask(w,kind,index);
   if(e.target.closest('.study-book')){panel.closest('.ex').toggleWords();return}
   if(e.target.closest('.edit-word-translation,.edit-inline-translation,.trash-inline-translation')){
    const remove=!!e.target.closest('.trash-inline-translation');
    if(kind==='example'){
     const row=panel.closest('.ex');
     if(panel.querySelector('[data-generate-card-translation]:disabled'))return;
     row.classList.add('quick-direct');if(remove)row.confirmTranslationDeletion();else row.querySelector('[data-example-action=edit]').click();
    }else if(kind==='definition'&&!remove)editDefinition(panel,w,task);
    else editWordTranslation(panel,w,task,remove);
    return;
   }
   if(e.target.closest('[data-copy-card-translation]')){const text=kind==='definition'?(root.querySelector('.definition-play')?.audioPart?.text||task.source):task.source;await copyTranslationSource(kind==='definition'?spokenDefinition(text):text,panel.querySelector('[role=status]'));return}
   if(e.target.closest('[data-generate-card-translation]'))await generateCardTranslation(panel,w);
  }
 });
}
function editorTranslationHTML(slot){return `<div class="editor-translation-action"><button type="button" class="pill" data-generate-translation="${slot}">${tx('Translate','Перевести')}</button>${translationCopyButton("data-copy-editor-translation")}<span class="mu" role="status" data-translation-status="${slot}"></span></div>`}
function bindEditorTranslations(ctx){
 $('#cardEditorForm').querySelectorAll('[data-generate-translation]').forEach(button=>{
  const slot=button.dataset.generateTranslation,source=slot==='definition'?$('#eDef'):$('#eSent'+slot),target=slot==='definition'?$('#eDefRu'):$('#eSentTr'+slot),status=button.parentElement.querySelector('[role=status]');
  const copy=button.parentElement.querySelector('[data-copy-editor-translation]');if(copy)copy.onclick=()=>copyTranslationSource(source.value,status);
  button.onclick=async()=>{
   if(button.disabled||CARD_EDITOR!==ctx||!button.isConnected||ctx.saving)return;
   const text=source.value.trim(),before=target.value;
   if(!text){status.textContent=tx('Enter English text first.','Сначала введите английский текст.');return}
   if(before.trim()&&!confirm(tx('Replace the existing translation?','Заменить существующий перевод?')))return;
   if(!translationConsentOK())return;
   translationBusy(button,true);status.textContent='';
   const current=()=>CARD_EDITOR===ctx&&button.isConnected&&source.value.trim()===text&&target.value===before&&!ctx.saving;
   try{const value=await requestTranslation(text);if(!current())return;target.value=value;target.dispatchEvent(new Event('input',{bubbles:true}));status.textContent=tx('Ready · Save to apply','Готово · нажмите «Сохранить»')}
   catch(error){if(current())status.textContent=error.message||tx('Translation failed','Не удалось перевести')}
   finally{if(button.isConnected)translationBusy(button,false)}
  }
 });
}
function missingTranslationTasks(words){
 const out=[];
 for(const w of words){
  definitionPages(w).forEach((def,index)=>{if(def&&!definitionTranslation(w,index))out.push({id:w.id,kind:'definition',index,source:def})});
  (w.ex||[]).forEach((row,index)=>{const source=row.slice(0,3).join('').trim();if(source&&!String(row[3]||'').trim())out.push({id:w.id,kind:'example',index,source})});
 }
 return out;
}
function translationTaskCurrent(task,w){
 if(!w)return false;
 if(task.kind==='word')return String(w.en||'').trim()===task.source&&!String(w.ru||'').trim();
 if(task.kind==='definition')return definitionPages(w)[task.index??0]===task.source&&!definitionTranslation(w,task.index??0);
 const row=w.ex?.[task.index];return !!row&&row.slice(0,3).join('').trim()===task.source&&!String(row[3]||'').trim();
}
async function saveMissingTranslation(task,value){
 if(quickExampleSaving)return false;
 const w=W.find(x=>x.id===task.id);if(!translationTaskCurrent(task,w))return false;
 const next={...w};
 if(task.kind==='word')next.ru=value;
 else if(task.kind==='definition')next.defRu=translatedDefinitions(w,task.index??0,value);
 else{next.ex=w.ex.map(x=>x.slice());next.ex[task.index][3]=value}
 if(w.ankiSource&&w.importBlock&&!Object.hasOwn(USERW,w.id)){
  if(!await WFImports.updateTranslation(w.id,{...task,value,placeholder:task.kind==='definition'?String(w.defRu||'').split('||')[task.index??0]?.trim():undefined}))return false;
 }else if(!saveUser(next))throw Error(tx('Could not save translation.','Не удалось сохранить перевод.'));
 if(translationTaskCurrent(task,w)){if(task.kind==='word')w.ru=value;else if(task.kind==='definition')w.defRu=translatedDefinitions(w,task.index??0,value);else w.ex[task.index][3]=value}
 return true;
}
function stopTranslationBatch(){
 const batch=TRANSLATION_BATCH;if(!batch)return;TRANSLATION_BATCH=null;batch.controller.abort();redrawCards();renderBlocks();renderHome();
}
function openTranslationBatch(words,readingOnly=false){
 const byId=new Map(words.map(w=>[w.id,w]));
 const all=missingTranslationTasks(words).filter(task=>!readingOnly||task.kind==='definition'||readingExample(byId.get(task.id),task.index));
 if(!all.length){toast(tx('All translations are already filled','Все переводы уже заполнены'));return}
 stopCardRecording();WFSpeech.stop();restoreSheet();
 const sh=$('#sheet'),batch={tasks:all,controller:new AbortController(),running:false,saved:0,skipped:0,processed:0,chars:0};TRANSLATION_BATCH=batch;const estimate=progressEstimator();
 sh.innerHTML=`<h2>${tx('Translate missing fields','Перевести незаполненные поля')}</h2><p class="mu">${tx('English → Russian · definitions and examples. Local mode downloads a translation model once. Keep this window open. Only online mode sends text to MyMemory. Do not translate sensitive content.','Английский → русский · определения и примеры. Локальный режим один раз загрузит модель перевода. Оставьте окно открытым. Только онлайн-режим отправляет текст в MyMemory. Не переводите конфиденциальные данные.')}</p><p class="mu">${tx('MyMemory only. Limited daily requests. Up to 100 fields / 4,000 characters per run. Completed translations are saved immediately; reopen to continue.','Только для MyMemory действует дневной лимит. До 100 полей / 4000 символов за запуск. Готовые переводы сохраняются сразу; откройте снова для продолжения.')}</p><p id="translationBatchCount" class="mu">${tx('Missing fields: ','Пустых полей: ')}${all.length}</p><progress id="translationBatchProgress" max="${Math.min(100,all.length)}" value="0"></progress><p id="translationBatchStatus" role="status" class="mu"></p><p id="translationBatchText" class="mu"></p><button class="btn" id="translateLocal">${tx('Translate all on device','Перевести всё на устройстве')}</button><button class="btn g" id="translationBatchStart">MyMemory · ${tx('Online','Онлайн')}</button><button type="button" class="btn g" id="sCancel">${tx('Close','Закрыть')}</button>`;
 $('#ovl').classList.add('on');sh.scrollTop=0;$('#sCancel').onclick=closeSheet;
 const active=()=>TRANSLATION_BATCH===batch&&!batch.controller.signal.aborted&&$('#translationBatchStatus')?.isConnected;
 const report=(msg,finished=false)=>{if(active()){const bar=$('#translationBatchProgress'),total=bar.max;bar.value=batch.processed;$('#translationBatchStatus').textContent=msg+' · '+batch.processed+'/'+total+' · '+tx('Saved: ','Сохранено: ')+batch.saved+' · '+tx('Skipped: ','Пропущено: ')+batch.skipped+(finished?'':etaText(estimate('translation',batch.processed,total)))+' · '+progressPercent(batch.processed,total)+'%';$('#translationBatchCount').textContent=tx('Missing fields: ','Пустых полей: ')+(all.length-batch.saved)}};
 $('#translateLocal').onclick=async()=>{
  if(batch.running||!active())return;
  batch.running=true;$('#translateLocal').disabled=true;$('#translationBatchStart').disabled=true;
  $('#translationBatchProgress').max=all.length;$('#sCancel').textContent=tx('Stop / Close','Остановить / закрыть');
  const cache=new Map(),signal=batch.controller.signal;
  let worker;
  try{
   worker=new Worker('language-worker.js',{type:'module'});
   const translate=text=>new Promise((resolve,reject)=>{
    const stop=()=>reject(Error('Stopped'));
    signal.addEventListener('abort',stop,{once:true});
    function finish(fn,value){signal.removeEventListener('abort',stop);fn(value)}
    worker.onerror=()=>finish(reject,Error(tx('Unable to load translator','Не удалось загрузить переводчик')));
    worker.onmessage=({data})=>{
     if(data.type==='progress')report(tx('Loading model','Загрузка модели')+(data.percent?' '+Math.floor(data.percent)+'%':''));
     else if(data.type==='result')finish(resolve,data.value);
     else finish(reject,Error(data.message));
    };
    worker.postMessage({type:'translate',model:'ru',text});
   });
   for(const task of all){
    if(!active())break;
    const w=byId.get(task.id);
    if(translationTaskCurrent(task,w)&&task.source.length<=800){
     $('#translationBatchText').textContent=w.en+' · '+task.source;
     const key=task.kind+'|'+task.source;
     const value=cache.get(key)||await translate(task.source);
     if(!active())break;
     if(/[а-яё]/i.test(value)&&!value.includes('||')&&value.length<=task.source.length*3+45&&
        (task.kind!=='definition'||value.toLowerCase()!==String(w.ru||'').trim().toLowerCase())){
      cache.set(key,value);
      if(await saveMissingTranslation(task,value))batch.saved++;
     }
    }
    batch.processed++;batch.skipped=batch.processed-batch.saved;
    report(tx('Translating…','Переводим…'));
   }
   report(tx('Finished','Готово'),true);
  }catch(e){if(active())report(e.message,true)}
  finally{
   worker?.terminate();
   if(active()){batch.running=false;$('#translationBatchText').textContent='';$('#sCancel').textContent=tx('Close','Закрыть');redrawCards();renderBlocks();renderHome()}
  }
 };
 $('#translationBatchStart').onclick=async()=>{
  if(batch.running||!active())return;
  if(!translationConsentOK())return;
  batch.running=true;$('#translateLocal').disabled=true;$('#translationBatchStart').disabled=true;$('#sCancel').textContent=tx('Stop / Close','Остановить / закрыть');
  try{
   for(const task of batch.tasks){
    if(!active()||batch.processed>=100||batch.chars+task.source.length>4000)break;
    const w=W.find(x=>x.id===task.id);
    if(!translationTaskCurrent(task,w)){batch.skipped++;batch.processed++;continue}
    if(new TextEncoder().encode(task.source).length>500){batch.skipped++;batch.processed++;continue}
    $('#translationBatchText').textContent=w.en+' · '+task.source;report(tx('Translating…','Переводим…'));
    batch.chars+=task.source.length;
    const value=await requestTranslation(task.source,batch.controller.signal);if(!active())return;
    if(await saveMissingTranslation(task,value))batch.saved++;else batch.skipped++;
    batch.processed++;report(tx('Translating…','Переводим…'));
    await new Promise(resolve=>setTimeout(resolve,350));
   }
   report(tx('Run finished. Reopen to continue if needed.','Запуск завершён. Откройте снова, если остались переводы.'),true);
  }catch(error){if(active())report(error.message||tx('Translation stopped','Перевод остановлен'),true)}
  finally{if(active()){batch.running=false;$('#translationBatchText').textContent='';$('#sCancel').textContent=tx('Close','Закрыть');redrawCards();renderBlocks();renderHome()}}
 };
}

function vocabularyDecks(indices){
 const groups=new Map(),standalone=[],firstByBlock=new Map();
 for(const w of W)if(w.ankiSource&&w.importBlock&&!firstByBlock.has(w.block))firstByBlock.set(w.block,w);
 for(const i of indices){
  const name=t('blockNames')[i]||'',word=firstByBlock.get(i),legacy=name.match(/^Anki · (.+?)(?: · (\d+)–(\d+))?$/);
  if(!legacy&&!word?.ankiDeckName){standalone.push(i);continue}
  const deck=legacy?.[1]||word?.ankiDeckName||name,root=deck.split('::')[0].trim()||deck;
  if(!groups.has(root))groups.set(root,[]);groups.get(root).push(i);
 }
 return {standalone,groups};
}
function vocabularyDeckHTML(root,indices){
 const count=W.filter(w=>indices.some(i=>inBlock(w,i))).length,selected=indices.filter(i=>VOCAB_SELECTED.has(String(i))).length,allSelected=selected===indices.length;
 const groupKey=indices.join(','),bulk=VOCAB_BULK==='blocks',label=root.replace(/^(WordFlow - Phrasal verbs) \(100\)$/i,'$1');
 return `<details class="vocab-deck" data-vocab-deck="${groupKey}" ${bulk||VOCAB_DECK_OPEN.has(root)?'open':''}><summary ${bulk?'':'class="vocab-swipe"'}>${bulk?'':vocabDeleteButton('group',groupKey)}<span class="${bulk?'vocab-deck-header':'vocab-swipe-content vocab-deck-header'}"><span class="vocab-deck-icon" aria-hidden="true">▤</span><span class="vocab-category-text"><b>${esc(label)}</b><small class="mu">${indices.length} ${tx('blocks','бл.') } · ${t('words',count)}</small></span><span class="vocab-chevron">›</span>${bulk?'':groupStudySelection(indices)}</span></summary><div class="vocab-deck-body">${bulk?`<button type="button" class="pill vocab-deck-select" data-bulk-deck="${groupKey}" aria-pressed="${allSelected}">${allSelected?'✓ '+tx('Deselect all','Снять выбор'):tx('Select all blocks','Выбрать все блоки')} · ${selected}/${indices.length}</button>`:`<div class="vocab-deck-actions"><button type="button" class="pill" data-deck-definitions="${groupKey}">${tx('Fill missing definitions','Заполнить определения')}</button><button type="button" class="pill" data-deck-translations="${groupKey}">${tx('Translate missing fields','Перевести незаполненные поля')}</button></div>`}<div class="vocab-group">${indices.map(i=>vocabularyCategory(i,true)).join('')}</div></div></details>`
}
// Block progress counts explicitly familiar words from the first Already know,
 // without changing their review schedule or the app-wide mastered threshold.
function vocabularyKnown(w){return !!PROG[w.id]?.deferredUntil||learned(w)}
function vocabularyProgressLabel(done,total){
 if(!total||!done)return '0%';
 if(done>=total)return '100%';
 const percent=done/total*100;
 return percent<1?'<1%':Math.min(99,Math.round(percent))+'%';
}
function vocabularyCategory(i,insideDeck=false){const full=t('blockNames')[i],nm=insideDeck?full.replace(/^Anki · /,'').replace(/^.*?::/,'').replace(/^WordFlow - Phrasal verbs \(100\) · (\d+–\d+)$/i,'$1'):full,ws=W.filter(w=>inBlock(w,i)),kn=ws.filter(vocabularyKnown).length;
 if(VOCAB_BULK==='blocks')return bulkRow(String(i),nm,t('words',ws.length),i<3,blockArt(i));
 const content=`<div class="vocab-category"><button type="button" class="vocab-category-main" data-exp="${i}"><span class="vocab-book">${blockArt(i)}</span><span class="vocab-category-text"><b>${esc(nm)}</b><small class="mu">${t('words',ws.length)}</small></span><span class="mu vocab-percent" title="${tx('Known or learned','Знакомые или выученные')} · ${kn}/${ws.length}">${esc(vocabularyProgressLabel(kn,ws.length))}</span><span class="vocab-chevron">›</span></button>${blockSelection(i)}</div>`;return i>=3?vocabSwipeHTML(content,'block',i):content
}
function vocabularyWordRow(w){if(VOCAB_BULK==='words')return bulkRow(w.id,w.en,w.ru);return vocabSwipeHTML(`<div class="vocab-word-row" data-state="${status(w)}"><button class="vocab-word-main" data-vocab-word="${esc(w.id)}"><small class="mu">${t('st_'+status(w))}</small><b>${esc(w.en)}</b><span>${esc(w.ru)}</span></button><button type="button" class="round o vocab-play" data-vocab-play="${esc(w.id)}" aria-label="${tx('Play word','Озвучить слово')}">${PLAY}</button><div class="vocab-word-quick">${!learned(w)?`<button class="pill next-toggle${NEXT.includes(w.id)?' sel':''}" data-next="${esc(w.id)}" aria-pressed="${NEXT.includes(w.id)}">${NEXT.includes(w.id)?'✓ Next':'+ Next'}</button>`:''}<button class="pill" data-w="${esc(w.id)}">${tx('Learn','Учить')}</button></div></div>`,'word',w.id)}
function renderBlocks(){
 vocabularyDirty=false;
 const names=t('blockNames');if(VOCAB_BLOCK!==null&&!names[VOCAB_BLOCK])VOCAB_BLOCK=null;
 const detail=VOCAB_BLOCK!==null,header=$('#vocabBack'),list=$('#blist');
 header.hidden=!detail;header.setAttribute('aria-label',tx('Back to categories','Назад к подборкам'));$('#vocabAddCategory').textContent=tx('+ Block','+ Блок');$('#blocksTitle').textContent=detail?names[VOCAB_BLOCK]:tx('Vocabulary','Словарь');
 $('#bSearch').placeholder=detail?tx('Search this deck · EN / RU','Поиск в колоде · EN / RU'):tx('Search words · EN / RU','Поиск слов · EN / RU');$('#createBlockBtn').textContent=tx('+ Word','+ Слово');
 const reader=$('#importReadingBtn');if(reader&&window.WFReading){reader.hidden=detail;reader.textContent=tx('Book or subtitles','Книга или субтитры');reader.onclick=WFReading.open}
 $('#vocabAddCategory').hidden=detail;$('#importAnkiBtn').textContent=tx('Import deck (.apkg)','Импорт колоды (.apkg)');
 if(detail){const i=VOCAB_BLOCK,ws=W.filter(w=>inBlock(w,i));
  if(VOCAB_SORT==='az')ws.sort((a,b)=>a.en.localeCompare(b.en,'en'));else if(VOCAB_SORT==='status')ws.sort((a,b)=>['new','next','learning','known'].indexOf(status(a))-['new','next','learning','known'].indexOf(status(b)));
  list.innerHTML=`<div class="sbox vocab-tools"><div class="srow"><span>${tx('Include in Learn / Review','Участвует в Learn / Review')}</span>${blockSelection(i)}</div><button class="srow link" data-block-definitions="${i}">${tx('Fill missing definitions','Заполнить определения')} · ${ws.filter(definitionMissing).length}</button><button class="srow link" data-block-translations="${i}">${tx('Translate missing fields','Перевести незаполненные поля')} · ${missingTranslationTasks(ws).length}</button><button class="srow link" data-block-audio="${i}">${tx('Generate missing audio','Сгенерировать недостающую озвучку')}</button><button class="srow link" data-image="${i}">${tx('Change category image','Изменить картинку подборки')}</button><button class="srow link" data-block-reset="${i}">${tx('Reset category progress','Сбросить прогресс подборки')}</button>${i>=3?`<button class="srow link danger" data-delete-block="${i}">${tx('Delete category','Удалить подборку')}</button>`:''}</div><div class="vocab-list-heading"><span class="mu">${t('words',ws.length)}</span><select id="vocabSort" aria-label="${tx('Sort words','Сортировка слов')}"><option value="default">${tx('Default','По умолчанию')}</option><option value="az">A–Z</option><option value="status">${tx('Status','Статус')}</option></select></div><div class="vocab-word-list">${ws.length?ws.map(vocabularyWordRow).join(''):`<p class="mu">${t('noWordsYet')}</p>`}</div>`;
  $('#vocabSort').value=VOCAB_SORT;$('#vocabSort').onchange=e=>{VOCAB_SORT=e.target.value;renderBlocks()};
 }else{
  const custom=names.map((n,i)=>n&&i>=3?i:-1).filter(i=>i>=0),archive=[0,1].filter(i=>names[i]),{standalone,groups}=vocabularyDecks(custom);
  const audit=duplicateCardReport();
  list.innerHTML=`<div class="vocab-group">${names[2]?vocabularyCategory(2):''}</div>${custom.length?`<h3 class="vocab-group-label">${tx('Collections','Подборки')}</h3>${standalone.length?`<div class="vocab-group">${standalone.map(i=>vocabularyCategory(i)).join('')}</div>`:''}${[...groups].map(([root,indices])=>vocabularyDeckHTML(root,indices)).join('')}`:'<p class="mu vocab-empty">'+tx('Import a deck or add a category.','Импортируйте колоду или создайте подборку.')+'</p>'}<details class="vocab-archive" ${VOCAB_ARCHIVE?'open':''}><summary>${tx('Archive · starter vocabulary','Архив · базовый словарь')} <span class="mu">${archive.filter(i=>SEL.has(i)).length} / ${archive.length} ${tx('selected','выбрано')}</span></summary><div class="vocab-group">${archive.map(i=>vocabularyCategory(i)).join('')}</div></details><p class="mu ui-advanced" style="font-size:12px;margin:6px 0 10px">${tx('Duplicate words: ','Повторяющихся слов: ')}${audit.duplicateWords} · ${tx('extra cards: ','лишних карточек: ')}${audit.extraCards} · ${tx('total: ','всего: ')}${audit.total}</p>`;
  if(!VOCAB_BULK){
   const group=list.querySelector('.vocab-group');
   if(globalThis.WFPlacement){const level=document.createElement('button');level.type='button';level.id='wfLevelBlocks';level.className='pill vocab-level-access';group.after(level)}
   mountTextFavorites(group);
   if(W.some(readingCard)){
    const btn=document.createElement('button');btn.className='pill';btn.id='translateReading';
    btn.textContent=tx('Translate · Harry Potter + The Office','Перевести · Harry Potter + The Office');
    btn.onclick=()=>openTranslationBatch(W.filter(readingCard),true);
    list.append(btn);
   }
  }
  list.querySelectorAll('.vocab-deck').forEach((el,j)=>{const root=[...groups.keys()][j];el.addEventListener('toggle',()=>{if(!el.isConnected||VOCAB_BULK)return;if(el.open)VOCAB_DECK_OPEN.add(root);else VOCAB_DECK_OPEN.delete(root)})});
  list.querySelector('.vocab-archive')?.addEventListener('toggle',e=>{VOCAB_ARCHIVE=e.target.open});
 }
 renderSearch();paintVocabBulk();renderLevelAccess();
}
async function createVocabularyCategory(){
 const sh=$('#sheet');sh.innerHTML=`<h2>${tx('Add category','Создать подборку')}</h2><input id="vocabName" maxlength="80" placeholder="${tx('Category name','Название подборки')}"><p class="serr" id="vocabNameError"></p><div class="two"><button class="btn g" id="sCancel">${t('cancel')}</button><button class="btn" id="vocabSave">${t('save')}</button></div>`;$('#ovl').classList.add('on');$('#sCancel').onclick=closeSheet;$('#vocabName').focus();
 $('#vocabSave').onclick=async()=>{const name=$('#vocabName').value.trim();if(!name||t('blockNames').some(n=>n?.toLowerCase()===name.toLowerCase())){$('#vocabNameError').textContent=tx('Enter a unique name','Введите уникальное название');return}const button=$('#vocabSave');button.disabled=true;try{const b=await WFImports.createBlock(name,Math.max(3,L.en.blockNames.length));L.en.blockNames[b.index]=b.name;L.ru.blockNames[b.index]=b.name;closeSheet();openVocabularyBlock(b.index)}catch(e){if(button.isConnected){button.disabled=false;$('#vocabNameError').textContent=e.message}}};
}
function resetVocabularyBlock(i){const words=W.filter(w=>inBlock(w,i));if(!confirm(tx('Reset learning progress for this category? Words shared with other categories will also be reset. Audio and cards stay.','Сбросить прогресс этой подборки? Общие с другими подборками слова тоже будут сброшены. Карточки и аудио останутся.')))return;const next={...PROG};for(const w of words)delete next[w.id];if(!storeJSON(PKEY,next))return;PROG=next;NAV.learn.restart();NAV.review.restart();renderHome();renderBlocks();toast(t('toastReset'))}
$('#vocabBack').onclick=closeVocabularyBlock;$('#vocabAddCategory').onclick=createVocabularyCategory;
$('#blist').addEventListener('click',e=>{
 if(handleVocabBulkClick(e))return;
 const groupStudy=e.target.closest('[data-study-group]');if(groupStudy){e.preventDefault();e.stopPropagation();toggleStudyBlocks(groupStudy.dataset.studyGroup.split(',').map(Number));return}
 const hit=sel=>e.target.closest(sel),word=id=>W.find(w=>w.id===id);
 let b=hit('[data-deck-definitions]');if(b){const ids=b.dataset.deckDefinitions.split(',').map(Number);openDefinitionBatch(W.filter(w=>ids.some(i=>inBlock(w,i))));return}
 b=hit('[data-deck-translations]');if(b){const ids=b.dataset.deckTranslations.split(',').map(Number);openTranslationBatch(W.filter(w=>ids.some(i=>inBlock(w,i))));return}
 b=hit('[data-block-translations]');if(b){openTranslationBatch(W.filter(w=>inBlock(w,+b.dataset.blockTranslations)));return}
 b=hit('[data-block-definitions]');if(b){openDefinitionBatch(W.filter(w=>inBlock(w,+b.dataset.blockDefinitions)));return}
 b=hit('[data-exp]');if(b){openVocabularyBlock(+b.dataset.exp);return}
 b=hit('[data-vocab-word]');if(b){const w=word(b.dataset.vocabWord);if(w)openWordInfo(w);return}
 b=hit('[data-vocab-play]');if(b){const w=word(b.dataset.vocabPlay);if(w){if(WFSpeech.current()?.key==='w:'+w.id)WFSpeech.stop();else playFor('w:'+w.id,w.stem)}return}
 b=hit('[data-block-audio]');if(b){openAudioSettings(+b.dataset.blockAudio);return}
 b=hit('[data-block-reset]');if(b){resetVocabularyBlock(+b.dataset.blockReset);return}
 b=hit('[data-delete-block]');if(b){deleteImportedBlock(+b.dataset.deleteBlock);return}
 b=hit('[data-next]');if(b){const w=word(b.dataset.next);if(w)toggleNext(w);return}
 b=hit('[data-image]');if(b){editBlockImage(+b.dataset.image);return}
 b=hit('[data-w]');if(b){const w=word(b.dataset.w);if(w)openStudyWord(w)}
});
function toggleStudyBlocks(indices){
 const valid=[...new Set(indices)].filter(i=>Number.isInteger(i)&&!!t('blockNames')[i]);if(!valid.length)return;
 const all=valid.every(i=>SEL.has(i)),next=new Set(SEL);
 for(const i of valid)all?next.delete(i):next.add(i);
 if(!storeJSON('wf_blocks',[...next]))return;SEL=next;
 if(levelPath())setLevelPlan({mode:'blocks'},false);
 renderBlocks();renderHome();NAV.learn.restart();if(reviewSelectedOnly)NAV.review.restart();
}
document.addEventListener('click',e=>{
 const r=e.target.closest('#blist [data-pick]');if(!r)return;toggleStudyBlocks([+r.dataset.pick]);
});
/* Reveal a destructive action with a horizontal swipe; vertical scrolling is untouched. */
let vocabSwipeGesture=null,vocabSwipeClickUntil=0;
function closeVocabSwipe(except=null){document.querySelectorAll('#blocks .vocab-swipe.is-open').forEach(el=>{if(el!==except){el.classList.remove('is-open');el.querySelector(':scope > .vocab-swipe-delete')?.setAttribute('tabindex','-1')}})}
function setVocabSwipe(row,open){closeVocabSwipe(row);row.classList.toggle('is-open',open);row.querySelector(':scope > .vocab-swipe-delete')?.setAttribute('tabindex',open?'0':'-1');row.style.removeProperty('--vocab-swipe-offset')}
const vocabScreen=$('#blocks');
// A long press enters destructive selection, never changes study checkboxes.
let vocabHold=null,vocabHoldSuppress=false,vocabHoldRelease=0;
function vocabHoldTarget(target){
 if(basicInterface()||VOCAB_BULK||VOCAB_DELETING||target.closest('[data-pick],[data-study-group],[data-swipe-kind]'))return null;
 const category=target.closest('.vocab-category-main[data-exp]');
 if(category)return {row:category,kind:'blocks',keys:+category.dataset.exp>=3?[category.dataset.exp]:[]};
 const word=target.closest('.vocab-word-main[data-vocab-word],#bResults .row[data-w]');
 if(word)return {row:word,kind:'words',keys:[word.dataset.vocabWord||word.dataset.w]};
 const summary=target.closest('.vocab-deck > summary');
 if(summary)return {row:summary,kind:'blocks',keys:summary.parentElement.dataset.vocabDeck.split(',')};
 return null;
}
function cancelVocabHold(){if(vocabHold){clearTimeout(vocabHold.timer);vocabHold=null}}
function beginVocabBulk(target){
 if(!target.row.isConnected||!vocabScreen.classList.contains('on')||basicInterface()||VOCAB_BULK||VOCAB_DELETING)return false;
 VOCAB_BULK=target.kind;VOCAB_SELECTED=new Set(target.keys);WFSpeech.stop();closeVocabSwipe();vocabSwipeGesture=null;renderBlocks();return true;
}
vocabScreen.addEventListener('pointerdown',e=>{
 cancelVocabHold();vocabHoldSuppress=false;vocabHoldRelease=0;
 if(e.button!==0||e.isPrimary===false)return;
 const target=vocabHoldTarget(e.target);if(!target)return;
 const hold={...target,id:e.pointerId,x:e.clientX,y:e.clientY};
 hold.timer=setTimeout(()=>{if(vocabHold!==hold)return;vocabHold=null;if(beginVocabBulk(hold))vocabHoldSuppress=true},500);
 vocabHold=hold;
});
document.addEventListener('pointermove',e=>{const h=vocabHold;if(h&&h.id===e.pointerId&&Math.hypot(e.clientX-h.x,e.clientY-h.y)>10)cancelVocabHold()});
function finishVocabHold(e){if(vocabHold?.id===e.pointerId)cancelVocabHold();if(vocabHoldSuppress)vocabHoldRelease=Date.now()+450}
document.addEventListener('pointerup',finishVocabHold);document.addEventListener('pointercancel',finishVocabHold);
window.addEventListener('blur',cancelVocabHold);document.addEventListener('visibilitychange',cancelVocabHold);
vocabScreen.addEventListener('contextmenu',e=>{if(vocabHold||vocabHoldSuppress||vocabHoldTarget(e.target))e.preventDefault()});
vocabScreen.addEventListener('keydown',e=>{if(e.shiftKey&&(e.key==='Enter'||e.key===' ')){const target=vocabHoldTarget(e.target);if(target){e.preventDefault();beginVocabBulk(target)}}});
vocabScreen.addEventListener('click',e=>{if(vocabHoldSuppress&&(!vocabHoldRelease||Date.now()<vocabHoldRelease)){e.preventDefault();e.stopImmediatePropagation();vocabHoldSuppress=false}},true);

vocabScreen.addEventListener('pointerdown',e=>{
 if(basicInterface()||VOCAB_BULK||VOCAB_DELETING||e.button>0||e.target.closest('[data-swipe-kind]'))return;
 const row=e.target.closest('.vocab-swipe');closeVocabSwipe(row);if(!row)return;
 vocabSwipeGesture={row,id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,horizontal:false,wasOpen:row.classList.contains('is-open')};
});
document.addEventListener('pointermove',e=>{
 const g=vocabSwipeGesture;if(!g||g.id!==e.pointerId||!g.row.isConnected)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.horizontal){if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){vocabSwipeGesture=null;return}if(Math.abs(dx)<10||Math.abs(dx)<=Math.abs(dy)*1.25)return;if(dx>0&&!g.wasOpen){vocabSwipeGesture=null;return}g.horizontal=true;g.row.classList.add('is-dragging')}
 g.dx=dx;if(e.cancelable)e.preventDefault();
 g.row.style.setProperty('--vocab-swipe-offset',Math.max(-92,Math.min(0,(g.wasOpen?-92:0)+dx))+'px');
},{passive:false});
function finishVocabSwipe(e,cancel=false){const g=vocabSwipeGesture;if(!g||g.id!==e.pointerId)return;vocabSwipeGesture=null;if(!g.horizontal)return;g.row.classList.remove('is-dragging');setVocabSwipe(g.row,cancel?g.wasOpen:g.wasOpen?g.dx<35:g.dx<-42);vocabSwipeClickUntil=Date.now()+350}
document.addEventListener('pointerup',e=>finishVocabSwipe(e));document.addEventListener('pointercancel',e=>finishVocabSwipe(e,true));
vocabScreen.addEventListener('click',e=>{
 const action=e.target.closest('[data-swipe-kind]');
 if(action){e.preventDefault();e.stopImmediatePropagation();if(VOCAB_DELETING)return;const row=action.closest('.vocab-swipe');if(!row?.classList.contains('is-open'))return;setVocabSwipe(row,false);const key=action.dataset.swipeKey,kind=action.dataset.swipeKind;deleteVocabSelection(kind==='word'?{words:[key]}:{blocks:key.split(',').map(Number)});return}
 if(Date.now()<vocabSwipeClickUntil){e.preventDefault();e.stopImmediatePropagation();return}
 const row=e.target.closest('.vocab-swipe.is-open');if(row){setVocabSwipe(row,false);e.preventDefault();e.stopImmediatePropagation()}
},true);


// Practice history is per profile, separate from the FSRS review log.
function practiceRead(key,fallback){try{const v=JSON.parse((globalThis.WFProfiles?.storage??localStorage).getItem(key)||'null');return v??fallback}catch(_){return fallback}}
function practiceDifficulty(w,stats=practiceRead('wf_drive_difficulty',{})){
 const s=state(w),logs=(s.history||[]).slice(-8),d=stats?.[w.id]||{},attempts=Number(d.attempts)||0,misses=Number(d.misses)||0;
 const ratings=logs.map(l=>Number(l.rating)).filter(r=>r>=1&&r<=4);
 const hard=ratings.filter(r=>r<=2).length,score=ratings.length?hard/ratings.length:null;
 if((attempts>=2&&misses/attempts>=.4)||(ratings.length>=2&&score>=.4)||Number(s.card?.difficulty)>=7.5)return 'hard';
 if((ratings.length>=2&&ratings.every(r=>r>=3)&&Number(s.card?.difficulty)<5.5)||(attempts>=3&&misses===0&&(!ratings.length||score===0)))return 'easy';
 return 'medium';
}
function practiceShuffle(rows){const out=rows.slice();for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
function practiceOrder(rows,mode='smart'){if(mode==='shuffle'||mode==='known')return practiceShuffle(rows);const stats=practiceRead('wf_drive_difficulty',{}),groups={easy:[],medium:[],hard:[]};for(const w of practiceShuffle(rows))groups[practiceDifficulty(w,stats)].push(w);const out=[];while(groups.hard.length||groups.medium.length||groups.easy.length){for(const k of ['hard','medium','hard','medium','easy'])if(groups[k].length)out.push(groups[k].shift())}return out}
const DRIVE_PHRASES={next:'Next word.',correct:'Correct!',example:'For example.',retry:'Not quite. Try again.',synonym:'Close. That is a synonym. Try another word.'};
const drivePrefs={mode:'voice',delay:5,order:'smart',phraseEngine:'current',keepAwake:true,...practiceRead('wf_drive_prefs',{})};
if(!['voice','timer'].includes(drivePrefs.mode))drivePrefs.mode='voice';if(!['smart','shuffle','known'].includes(drivePrefs.order))drivePrefs.order='smart';drivePrefs.delay=Math.max(0,Math.min(60,Number(drivePrefs.delay)||0));if(!['current','kokoro','system'].includes(drivePrefs.phraseEngine))drivePrefs.phraseEngine='current';
const drv={on:false,paused:false,k:0,tries:0,rec:null,words:[],run:0,timer:null,phase:'idle',elapsed:0,waitStarted:0,hadMiss:false,answerMarked:false,resume:null,cardChoice:null};
let drivePhraseBusy=false,drivePhraseCancelled=false,drivePhraseStatus='';
function driveSpoken(part){
 return (part.key.startsWith('d:')?spokenDefinition(part.text):part.text).trim();
}
function driveHasAudio(part){
 const selected=playbackSource(part.key,part.text,part.src);
 if(selected.src&&(!Array.isArray(selected.src)||selected.src.some(Boolean)))return true;
 const text=driveSpoken(part);
 return !!((!selected.skipOriginal&&originalAudioSource(part.key,text))||
   globalThis.WFKokoro?.hasCached?.(text,WFSpeech.settings().kokoroVoice));
}
function driveChoice(w,rng=Math.random){
 const examples=(w.ex||[]).map((x,index)=>({text:x.slice(0,3).join(''),key:exampleKey(w,index),index,src:x[4]})).filter(x=>x.text.trim());
 const ready=new Set(examples.filter(driveHasAudio));
 const pick=list=>list.length?list[Math.min(list.length-1,Math.floor(rng()*list.length))]:null;
 const choices=definitionParts(w).map((definition,page)=>{
  const visible=examples.filter(x=>!window.WFReading||WFReading.visible(w,x.index,page));
  const recorded=visible.filter(x=>ready.has(x));
  // Respect source and sense filters even if another sense has better audio.
  const score=(!driveKnown()&&driveHasAudio(definition)?4:0)+(recorded.length?2:visible.length?1:0);
  return {definition,examples:recorded.length?recorded:visible,score};
 });
 const best=Math.max(...choices.map(x=>x.score));
 const choice=pick(choices.filter(x=>x.score===best));
 return {id:w.id,definition:choice.definition,example:pick(choice.examples)};
}
// Plan only a sliding window. Reuse its exact random choices at playback time.
const drivePlans=new Map(),driveHistory=new Map();
let driveAheadTimer=null,driveAheadToken=0;
function drivePlan(w){
 if(!drivePlans.has(w.id)){
  const old=driveHistory.get(w.id);
  if(old){
   const definition=definitionParts(w)[old.page],x=w.ex?.[old.index];
   if(definition&&(!x||!window.WFReading||WFReading.visible(w,old.index,old.page))){
    drivePlans.set(w.id,{id:w.id,definition,example:x?{text:x.slice(0,3).join(''),key:exampleKey(w,old.index),index:old.index,src:x[4]}:null});
   }
  }
  if(!drivePlans.has(w.id))drivePlans.set(w.id,driveChoice(w));
 }
 return drivePlans.get(w.id);
}
function cancelDriveAhead(clear=false){
 clearTimeout(driveAheadTimer);driveAheadToken++;
 if(clear){drivePlans.clear();driveHistory.clear()}
}
function prepareDriveAhead(){
 cancelDriveAhead();
 const token=driveAheadToken,api=globalThis.WFKokoro;
 const words=drv.words.slice(drv.k,drv.k+11);
 const ids=new Set(words.map(w=>w.id));
 for(const id of drivePlans.keys())if(!ids.has(id))drivePlans.delete(id);
 const voice=WFSpeech.settings().kokoroVoice;
 const valid=()=>token===driveAheadToken&&drv.on&&!drv.paused&&aheadEnabled()&&
  WFSpeech.settings().engine==='kokoro'&&WFSpeech.settings().kokoroVoice===voice;
 if(!api?.get||!valid())return;
 const later=ms=>{if(valid())driveAheadTimer=setTimeout(()=>step().catch(()=>{}),ms)};
 let queue,tries=0;
 async function step(){
  if(!valid())return;
  if(!api.ready?.()||api.cacheKnown?.()===false){
   if(++tries<6)later(800);
   return;
  }
  if(api.isBusy?.()||WFSpeech.current()?.phase==='generating'){later(350);return}
  if(!queue){
   const texts=new Set();
   for(const w of words){
    const choice=drivePlan(w);
    const parts=[driveKnown()?null:choice.definition,{key:'w:'+w.id,text:w.stem},choice.example];
    for(const part of parts)if(part&&!driveHasAudio(part))texts.add(driveSpoken(part));
   }
   queue=[...texts];
  }
  while(queue.length){
   const text=queue.shift();
   if(!text||!api.eligible(text)||api.hasCached(text,voice))continue;
   // Do not pin speculative clips. A foreground request can share this job.
   await api.get(text,voice);
   if(queue.length)later(150);
   return;
  }
 }
 later(80);
}
function driveSetDelay(n){if(!Number.isInteger(n))return;drivePrefs.delay=Math.max(0,Math.min(60,n));storeJSON('wf_drive_prefs',drivePrefs);$('#drvDelay').value=String(drivePrefs.delay);if(drv.phase==='wait')driveScheduleWait();drivePaint()}
function drivePhraseOptions(){const el=$('#drvPhraseEngine');if(!el)return;$('#drvPhraseTitle').textContent=tx('Drive voice prompts','Служебные фразы Drive');$('#drvPhraseLabel').textContent=tx('Voice','Голос');el.options[0].textContent=tx('Current audio settings','Текущие настройки аудио');el.options[2].textContent=tx('System voice','Системный голос');el.value=drivePrefs.phraseEngine;el.disabled=drv.on||drivePhraseBusy;$('#drvPhraseGenerate').textContent=tx('Generate Kokoro','Создать Kokoro');$('#drvPhrasePreview').textContent=tx('Preview','Прослушать');$('#drvPhraseCancel').textContent=tx('Stop','Стоп');$('#drvPhraseCancel').hidden=!drivePhraseBusy;$('#drvPhraseGenerate').disabled=drv.on||drivePhraseBusy||!globalThis.WFKokoro;$('#drvPhrasePreview').disabled=drv.on||drivePhraseBusy;$('#drvPhraseStatus').textContent=drivePhraseStatus}
function drivePhraseAudio(text,options={}){const engine=drivePrefs.phraseEngine;const extra=engine==='system'?{engine:'system',allowGenerate:false,skipOriginal:true}:engine==='kokoro'?{engine:'kokoro',skipOriginal:true}:{};WFSpeech.play(text,{...extra,...options})}
async function driveGeneratePhrases(){const api=globalThis.WFKokoro;if(!api||drv.on||drivePhraseBusy||api.isBusy())return;const texts=Object.values(DRIVE_PHRASES),voice=WFSpeech.settings().kokoroVoice;drivePhraseBusy=true;drivePhraseCancelled=false;drivePhraseStatus=tx('Preparing Kokoro…','Подготовка Kokoro…');drivePaint();WFSpeech.stop();const off=api.subscribe(()=>{const batch=api.status().batch;if(batch?.running){drivePhraseStatus=batch.done+' / '+batch.total+' · '+Math.round(batch.done/Math.max(1,batch.total)*100)+'%';drivePhraseOptions()}});try{if(!api.ready()&&texts.some(t=>!api.hasCached(t,voice)))await api.prepare();if(!drivePhraseCancelled)await api.generateMissing(texts,voice,'auto');drivePhraseStatus=drivePhraseCancelled?tx('Stopped','Остановлено'):tx('Kokoro prompts ready','Фразы Kokoro готовы')+' · '+texts.length}catch(e){drivePhraseStatus=drivePhraseCancelled?tx('Stopped','Остановлено'):String(e.message||e)}finally{off();drivePhraseBusy=false;drivePaint()}}
function drivePreviewPhrases(){if(drv.on||drivePhraseBusy)return;const queue=Object.values(DRIVE_PHRASES);const next=()=>{const text=queue.shift();if(text)drivePhraseAudio(text,{onend:next,onerror:speechError})};next()}
const driveKnown=()=>drivePrefs.order==='known';
function driveEligible(){
 if(driveKnown())return pool().filter(w=>w.stem&&(state(w).deferredUntil||PROG[w.id]?.masteredAt||WFStudy.successCount(PROG[w.id])>=5));
 return pool().filter(w=>state(w).seen&&String(w.def||'').trim())}
function driveSaved(){const s=practiceRead(driveKnown()?'wf_drive_known_session':'wf_drive_session',null);return s&&Array.isArray(s.ids)&&Number.isInteger(s.k)&&s.k>=0&&s.k<s.ids.length?s:null}
function drivePersist(){return storeJSON(driveKnown()?'wf_drive_known_session':'wf_drive_session',{ids:drv.words.map(w=>w.id),k:drv.k})}
function driveAbortRecognition(){const r=drv.rec;drv.rec=null;try{r?.abort()}catch(_){}}
let driveWakeLock=null,driveWakePending=false,driveWaitAudio=null,driveAwakeStatus='',driveTick=null;
function paintDriveAwake(){const el=$('#drvKeepAwake');if(!el)return;el.checked=drivePrefs.keepAwake!==false;$('#drvKeepAwakeLabel').textContent=tx('Keep screen awake during Drive','Не гасить экран в Drive');$('#drvAwakeStatus').textContent=driveAwakeStatus}
async function requestDriveWake(){
 if(!drv.on||drv.paused||drivePrefs.keepAwake===false||document.hidden||driveWakeLock||driveWakePending)return;
 if(!navigator.wakeLock?.request){driveAwakeStatus=tx('Screen wake lock unavailable on this device.','Удержание экрана недоступно на этом устройстве.');paintDriveAwake();return}
 const run=drv.run;driveWakePending=true;
 try{const lock=await navigator.wakeLock.request('screen');if(!drv.on||drv.paused||drv.run!==run||document.hidden||drivePrefs.keepAwake===false){await lock.release();return}driveWakeLock=lock;driveAwakeStatus=tx('Screen stays awake during practice.','Экран не погаснет во время тренировки.');lock.addEventListener('release',()=>{if(driveWakeLock===lock){driveWakeLock=null;driveAwakeStatus='';paintDriveAwake()}},{once:true})}
 catch(_){driveAwakeStatus=tx('Could not keep screen awake.','Не удалось удержать экран включённым.')}
 finally{driveWakePending=false;paintDriveAwake()}
}
function releaseDriveWake(){const lock=driveWakeLock;driveWakeLock=null;driveAwakeStatus='';try{lock?.release()?.catch(()=>{})}catch(_){}paintDriveAwake()}
function driveClearWait(){clearInterval(driveTick);driveTick=null;clearTimeout(drv.timer);drv.timer=null;const clip=driveWaitAudio;driveWaitAudio=null;if(clip){clip.audio.onended=clip.audio.onerror=null;try{clip.audio.pause()}catch(_){}URL.revokeObjectURL(clip.url)}}
function drivePauseWav(ms){
 const rate=8000,n=Math.ceil(ms*rate/1000),buf=new ArrayBuffer(44+n),v=new DataView(buf),bytes=new Uint8Array(buf);
 const tag=(i,s)=>{for(let k=0;k<s.length;k++)bytes[i+k]=s.charCodeAt(k)};
 tag(0,'RIFF');v.setUint32(4,36+n,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate,true);v.setUint16(32,1,true);v.setUint16(34,8,true);tag(36,'data');v.setUint32(40,n,true);bytes.fill(128,44);return new Blob([buf],{type:'audio/wav'})
}
// Keep a single media element across short clips, speech synthesis and thinking gaps.
// The session belongs to Drive only. No microphone or answer text on the lock screen.
let driveMedia=null;
function driveMediaUpdate(){
 const media=driveMedia;
 if(!media)return;
 const {session,audio}=media;
 if(session){
  try{session.playbackState=drv.paused?'paused':'playing'}catch(_){}
  if(media.index!==drv.k&&typeof MediaMetadata==='function'){
   media.index=drv.k;
   try{session.metadata=new MediaMetadata({
    title:'WordSkill · Drive',artist:tx('Card ','Карточка ')+(drv.k+1)+' / '+drv.words.length,
    artwork:[192,512].map(size=>({src:new URL('pwa-icons/icon-'+size+'.png',document.baseURI).href,sizes:size+'x'+size,type:'image/png'}))
   })}catch(_){}
  }
 }
 if(!audio)return;
 if(drv.paused)audio.pause();
 else if(audio.paused)try{audio.play()?.catch(()=>{})}catch(_){}
}
function driveMediaStart(){
 const media=driveMedia={session:navigator.mediaSession,actions:[]};
 if(media.session){
  const handlers={play:()=>drv.paused?driveSetPaused(false):driveRecover(),pause:()=>driveSetPaused(true),
   seekbackward:driveReplay,seekforward:()=>driveSkip(1),
   stop:driveStop,previoustrack:()=>driveSkip(-1),nexttrack:()=>driveSkip(1)};
  for(const [name,handler] of Object.entries(handlers)){
   try{media.session.setActionHandler(name,()=>{if(driveMedia===media&&drv.on)handler()});media.actions.push(name)}catch(_){}
  }
 }
 // Android treats very short speech clips as transient sounds. Bridge the
 // whole session with the same silent WAV used for timed recall.
 try{
  const audio=new Audio();
  media.player=new Audio();
  media.player.preload='auto';
  media.player.onplaying=()=>{
   if(media===driveMedia&&drv.on&&!drv.paused){media.index=null;driveMediaUpdate()}
  };
  media.url=URL.createObjectURL(drivePauseWav(15000));
  media.audio=audio;audio.loop=true;audio.src=media.url;
  audio.onpause=()=>{if(driveMedia===media&&audio.paused&&!drv.paused)driveSetPaused(true)};
  audio.onplay=()=>{if(driveMedia===media&&!audio.paused&&drv.paused)driveSetPaused(false)};
  audio.onplaying=media.player.onplaying;
 }catch(_){}
 driveMediaUpdate();
}
function driveMediaEnd(){
 const media=driveMedia;driveMedia=null;
 if(!media)return;
 const {session,audio,url,actions,player}=media;
 if(player){player.onplaying=player.onended=player.onerror=null;player.pause();player.removeAttribute?.('src');player.load?.()}
 if(audio){audio.onpause=audio.onplay=audio.onplaying=null;audio.pause();audio.removeAttribute?.('src');audio.load?.()}
 if(url)URL.revokeObjectURL(url);
 if(!session)return;
 for(const name of actions)try{session.setActionHandler(name,null)}catch(_){}
 try{session.playbackState='none';session.metadata=null}catch(_){}
}
function driveSkip(delta){
 if(!drv.on)return;
 const index=Math.max(0,drv.k+delta);
 if(index>=drv.words.length){drv.k=index;driveStop();return}
 drv.run++;cancelDriveAhead();driveAbortRecognition();driveClearWait();WFSpeech.stop();
 drv.k=index;drv.tries=0;drv.hadMiss=drv.answerMarked=false;drv.cardChoice=null;
 drv.phase='ready';drv.resume=driveAsk;
 drivePersist();drivePaint();driveMediaUpdate();
 if(drv.paused)driveTranscript(drv.words[index],drivePlan(drv.words[index]),driveKnown());else driveAsk();
}
function driveSetPaused(paused){
 if(!drv.on||drv.paused===paused)return;
 drv.paused=paused;
 if(paused){
  clearTimeout(drv.recovery);cancelDriveAhead();drv.status=$('#dstat').textContent;
  releaseDriveWake();
  if(drv.phase==='wait'){drv.elapsed+=Date.now()-drv.waitStarted;driveClearWait()}
  else if(drv.phase==='listen')driveAbortRecognition();
  else WFSpeech.pause();
  drivePersist();$('#dstat').textContent=tx('Paused','Пауза')+(drv.phase==='wait'?' · '+Math.ceil(Math.max(0,drivePrefs.delay*1000-drv.elapsed)/1000)+' s':'');
 }else{
  $('#dstat').textContent=drv.status||'';if(drv.phase!=='ready')prepareDriveAhead();
  requestDriveWake();
  if(drv.phase==='wait'){drv.waitStarted=Date.now();driveScheduleWait()}
  else if(drv.phase==='listen')driveListen();
  else if(drv.phase==='ready'||!WFSpeech.resume())drv.resume?.();
  else driveRecover();
 }
 driveMediaUpdate();drivePaint();
}
function driveBackgroundWait(){
 if(!drv.on||drv.paused||drv.phase!=='listen')return;
 driveAbortRecognition();driveWait();
}
function driveTranscript(w,choice,answer){
 drv.showingAnswer=answer;
 const page=definitionPages(w).indexOf(choice.definition.text);
 const example=answer?choice.example:null;
 if(answer)$('#ddef').textContent=[w.en,w.ru].filter(Boolean).join(' — ');
 else $('#ddef').innerHTML=displayDefinition(choice.definition.text);
 const sentence=$('#drvSentence'),translation=$('#drvTranslation');
 sentence.textContent=example?.text||'';sentence.hidden=!sentence.textContent;
 translation.textContent=answer?(example&&w.ex[example.index]?.[3]||''):definitionTranslation(w,page);
 translation.hidden=!translation.textContent;
}
function driveReplay(){
 if(!drv.on)return;
 const w=drv.words[drv.k],choice=drivePlan(w),answer=drv.showingAnswer;
 const part=answer?(choice.example||{text:w.stem,key:'w:'+w.id}):choice.definition;
 drv.run++;driveAbortRecognition();driveClearWait();WFSpeech.stop();
 drv.paused=false;drv.interrupted=false;drv.cardChoice=choice;
 requestDriveWake();driveMediaUpdate();drivePaint();prepareDriveAhead();
 $('#dstat').textContent=tx('Replay','Повтор');
 say(part.text,answer?driveNext:()=>drivePrefs.mode==='timer'?driveWait():driveListen(),part.key,part.src);
}
// A media session can remain "playing" while Android has suspended the actual clip.
// Inspect the current utterance, never a later card and never an intentional pause.
function driveRecover(){
 if(!drv.on||drv.paused)return;
 clearTimeout(drv.recovery);
 requestDriveWake();driveMediaUpdate();
 if(drv.phase==='wait'){driveScheduleWait();return}
 if(drv.phase!=='speaking')return;
 const restart=drv.resume,run=drv.run;
 const valid=()=>drv.on&&!drv.paused&&drv.phase==='speaking'&&drv.resume===restart&&drv.run===run;
 const check=(attempt=0)=>{
  if(!valid())return;
  const state=WFSpeech.transport();
  if(state==='generating')return;
  if(drv.interrupted||state==='idle'||state==='interrupted'||state==='paused'){
   drv.interrupted=false;restart();return;
  }
  if(state==='speaking'){
   // Some Android speech engines retain the speaking flag when suspended.
   try{speechSynthesis.resume()}catch(_){}
   const words=WFSpeech.current()?.text?.trim().split(/\s+/).length||1;
   drv.recovery=setTimeout(()=>{if(valid())restart()},Math.max(5000,words*1200));
   return;
  }
  if(state==='loading'){
   if(attempt<3)drv.recovery=setTimeout(()=>check(attempt+1),750);
   else restart();
   return;
  }
  const time=state.currentTime;
  if(state.paused&&!state.ended){
   try{state.play()?.catch(()=>{if(valid()&&state.paused)driveSetPaused(true)})}
   catch(_){driveSetPaused(true);return}
  }
  drv.recovery=setTimeout(()=>{
   if(!valid())return;
   const now=WFSpeech.transport();
   if(now!==state||now.currentTime!==time||now.readyState===undefined)return;
   if(attempt<1)check(attempt+1);else restart();
  },900);
 };
 check();
}
document.addEventListener('visibilitychange',()=>{
 if(!drv.on)return;
 if(document.hidden){clearTimeout(drv.recovery);drivePersist();releaseDriveWake();driveBackgroundWait()}
 else driveRecover();
});
window.addEventListener('pagehide',()=>{
 if(!drv.on)return;
 drv.restore=!drv.paused;driveSetPaused(true);WFSpeech.stop();driveMediaEnd();
});
window.addEventListener('pageshow',()=>{
 if(!drv.on||driveMedia)return;
 driveMediaStart();
 if(drv.restore){drv.restore=false;driveSetPaused(false)}
});
function drivePaint(){
 const labels={drvPrev:tx('Previous card','Предыдущая карточка'),drvNext:tx('Next card','Следующая карточка'),drvReplay:tx('Replay phrase','Повторить фразу')};
 for(const [id,label] of Object.entries(labels)){
  const button=document.getElementById(id);button.title=label;button.setAttribute('aria-label',label);
 }
 $('#drvPrev').disabled=drv.k===0;$('#drvNext').disabled=drv.k>=drv.words.length-1;
 paintDriveAwake();const saved=driveSaved(),p=$('#drvProgress');$('#drvModeLabel').textContent=tx('Mode','Режим');$('#drvDelayLabel').textContent=tx('Answer delay','Пауза до ответа');$('#drvOrderLabel').textContent=tx('Order','Порядок');
 const mode=$('#drvMode'),order=$('#drvOrder'),delay=$('#drvDelay');mode.options[0].textContent=tx('Voice answer','Ответ голосом');mode.options[1].textContent=tx('Think, then reveal','Подумать → ответ');order.options[0].textContent=tx('Medium + hard priority','Приоритет средних и сложных');order.options[1].textContent=tx('Shuffle','Перемешать');if(!order.options[2])order.add(new Option('','known'));
 order.options[2].textContent=tx('Already know','Уже знаю');
 mode.options[0].textContent=driveKnown()?tx('Listen only','Только слушать'):tx('Voice answer','Ответ голосом');
 mode.value=driveKnown()?'voice':drivePrefs.mode;order.value=drivePrefs.order;if(document.activeElement!==delay)delay.value=String(drivePrefs.delay);$('#drvDelayRow').hidden=drivePrefs.mode!=='timer';order.disabled=drv.on;mode.disabled=drv.on||driveKnown();if(driveKnown())$('#drvDelayRow').hidden=true;$('#drvDelayMinus').disabled=drivePrefs.delay<=0;$('#drvDelayPlus').disabled=drivePrefs.delay>=60;$('#drvDelayMinus').setAttribute('aria-label',tx('Decrease delay','Уменьшить паузу'));$('#drvDelayPlus').setAttribute('aria-label',tx('Increase delay','Увеличить паузу'));drivePhraseOptions();$('#drvShuffle').disabled=drv.on;$('#drvShuffle').textContent=tx('New session / shuffle','Новая сессия / перемешать');$('#drvPause').hidden=!drv.on;$('#drvPause').textContent=drv.paused?tx('▶ Resume','▶ Продолжить'):tx('❚❚ Pause','❚❚ Пауза');
 $('#drvBtn').disabled=drivePhraseBusy;$('#drvShuffle').disabled=drv.on||drivePhraseBusy;$('#drvBtn').textContent=drv.on?tx('Stop','Стоп'):saved?tx('Continue','Продолжить'):tx('Start','Начать');p.textContent=drv.on?`${drv.k+1} / ${drv.words.length}`:saved?tx('Saved position: ','Сохранённая позиция: ')+`${saved.k+1} / ${saved.ids.length}`:'';$('#driveHint').textContent=driveKnown()?tx('Word and example · marked known or 5+ successful reviews. No microphone.','Слово и пример · знакомые или от 5 успешных повторений. Без микрофона.'):drivePrefs.mode==='timer'?tx('Listen to the definition, think, then hear the answer. No microphone.','Слушайте определение, подумайте, затем услышите ответ. Без микрофона.'):tx('Say the word, “I don’t know”, or “pass”.','Назовите слово или скажите «I don’t know» / «pass».');
 if(!driveKnown()&&drivePrefs.mode==='voice')$('#driveHint').textContent+=tx(' In the background, answers play after a pause without using the microphone.',' В фоне ответ прозвучит после паузы, микрофон отключится.');
}
function say(text,cb,key,src){
 clearTimeout(drv.recovery);
 const run=drv.run,restart=()=>say(text,cb,key,src);
 drv.interrupted=false;drv.phase='speaking';drv.resume=restart;
 const valid=()=>drv.on&&drv.run===run&&drv.resume===restart;
 const options={player:driveMedia?.player,onend:()=>{if(valid()&&!drv.paused)cb?.()},onerror:()=>{
  if(!valid()||drv.paused)return;
  if(document.hidden){drv.interrupted=true;return}
  driveSetPaused(true);toast(t('toastNoTTS'));
 }};
 if(!key&&Object.values(DRIVE_PHRASES).includes(text))drivePhraseAudio(text,options);else playFor(key,text,src,options)}
function driveStop(){if(!drv.on)return;drivePersist();drv.on=false;drv.paused=false;drv.run++;clearTimeout(drv.recovery);drv.resume=null;drv.restore=false;drv.interrupted=false;cancelDriveAhead(true);driveMediaEnd();driveClearWait();driveAbortRecognition();releaseDriveWake();WFSpeech.stop();drv.phase='idle';$('#drvBox').style.display='none';drivePaint()}
function driveNext(){if(!drv.on)return;drv.k++;drivePersist();if(drv.k>=drv.words.length){driveStop();toast(tx('Practice complete','Практика завершена'));return}drv.tries=0;drv.hadMiss=drv.answerMarked=false;drv.cardChoice=null;driveMediaUpdate();drivePaint();driveAsk()}
function driveMark(w,miss){if(drv.answerMarked||drivePrefs.mode!=='voice')return;drv.answerMarked=true;const stats=practiceRead('wf_drive_difficulty',{}),old=stats[w.id]||{};const recent=Array.isArray(old.recent)?old.recent:[];const results=[...recent,miss?1:0].slice(-20);stats[w.id]={recent:results,attempts:results.length,misses:results.reduce((a,b)=>a+b,0)};storeJSON('wf_drive_difficulty',stats)}
function driveScheduleWait(){
 driveClearWait();if(!drv.on||drv.paused||drv.phase!=='wait')return;
 const remaining=Math.max(0,drivePrefs.delay*1000-drv.elapsed-(Date.now()-drv.waitStarted));
 const paint=()=>{if(drv.on&&!drv.paused&&drv.phase==='wait'){const status=tx('Think · ','Подумайте · ')+Math.ceil(Math.max(0,drivePrefs.delay*1000-drv.elapsed-(Date.now()-drv.waitStarted))/1000)+' s';if($('#dstat').textContent!==status)$('#dstat').textContent=status}};paint();driveTick=setInterval(paint,100);
 const run=drv.run;let done=false;const finish=()=>{if(done||!drv.on||drv.paused||drv.run!==run||drv.phase!=='wait')return;done=true;driveClearWait();driveAnswer(drv.words[drv.k],false,false)};
 drv.timer=setTimeout(finish,remaining);
 if(remaining>0&&typeof URL.createObjectURL==='function'){try{const audio=new Audio(),url=URL.createObjectURL(drivePauseWav(remaining));driveWaitAudio={audio,url};audio.src=url;audio.onended=()=>{if(driveWaitAudio?.audio===audio)finish()};audio.onerror=()=>{};audio.play()?.catch(()=>{})}catch(_){}}
}
function driveWait(){drv.phase='wait';drv.elapsed=0;drv.waitStarted=Date.now();driveScheduleWait()}
function driveAsk(){if(!drv.on)return;const w=drv.words[drv.k];if(!w){driveStop();return}const choice=drivePlan(w);drv.cardChoice=choice;
 driveHistory.set(w.id,{page:definitionPages(w).indexOf(choice.definition.text),index:choice.example?.index});
 prepareDriveAhead();if(driveKnown())return driveAnswer(w,false,false);const p=choice.definition;driveTranscript(w,choice,false);$('#dstat').textContent=t('drvSpeaking');say(DRIVE_PHRASES.next,()=>say(p.text,()=>drivePrefs.mode==='timer'?driveWait():driveListen(),p.key))}
function driveMatches(answer,word){const normalize=v=>String(v||'').toLowerCase().replace(/[^a-z0-9'’]+/g,' ').replace(/[’']/g,'').trim();const a=normalize(answer),w=normalize(word).replace(/^to /,'');return !!w&&(a===w||a==='to '+w||a==='the word is '+w||a==='i think it is '+w)}
function isDrivePass(text){return /^(i dont know|i do not know|dont know|pass)$/.test(text.toLowerCase().replace(/['’]/g,'').replace(/[^a-z\s]/g,' ').replace(/\s+/g,' ').trim())}
function driveAnswer(w,correct,observed=true){if(!drv.on||!w)return;driveClearWait();driveAbortRecognition();if(drivePrefs.mode==='voice'&&observed)driveMark(w,!correct||drv.hadMiss);$('#dstat').textContent=correct?tx('Correct!','Верно!'):tx('Answer','Ответ');const choice=drv.cardChoice?.id===w.id?drv.cardChoice:drivePlan(w),example=choice.example;driveTranscript(w,choice,true);const queue=[...(correct?[{text:DRIVE_PHRASES.correct}]:[]),{text:w.stem,key:'w:'+w.id},...(example?[{text:DRIVE_PHRASES.example},example]:[])];const next=()=>{if(!drv.on)return;const p=queue.shift();if(p)say(p.text,next,p.key,p.src);else driveNext()};next()}
function driveReveal(w){driveAnswer(w,false)}
function driveCorrect(w){driveAnswer(w,true)}
function driveListen(){
 if(!drv.on||drv.paused)return;drv.phase='listen';drv.resume=driveListen;if(document.hidden){driveBackgroundWait();return}const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){driveStop();toast(t('drvNoSpeech'));return}let r;try{r=new R()}catch(_){driveStop();toast(t('drvNoSpeech'));return}r.lang='en-US';r.maxAlternatives=5;r.interimResults=false;drv.rec=r;let handled=false;const w=drv.words[drv.k];
 const bad=(hint=DRIVE_PHRASES.retry,actual=false)=>{if(!drv.on)return;if(actual){drv.hadMiss=true;drv.tries++}else drv.tries++;if(drv.tries>=3)driveAnswer(w,false,drv.hadMiss);else say(hint,driveListen)};
 r.onresult=e=>{if(handled||!drv.on||drv.paused||drv.rec!==r)return;handled=true;const results=Array.from(e.results[0]||[]);driveAbortRecognition();if(results.some(a=>isDrivePass(a.transcript))){driveReveal(w);return}const alts=results.map(a=>a.transcript);if(alts.some(a=>driveMatches(a,w.stem)))driveCorrect(w);else if(alts.some(a=>(w.syn||[]).some(x=>driveMatches(a,x))))bad(DRIVE_PHRASES.synonym,true);else bad(undefined,true)};
 r.onerror=e=>{if(handled||!drv.on||drv.rec!==r)return;handled=true;if(document.hidden){driveBackgroundWait();return}if(['not-allowed','service-not-allowed','audio-capture','network','language-not-supported'].includes(e.error)){driveStop();toast(tx('Speech recognition unavailable: ','Распознавание речи недоступно: ')+e.error);return}driveAbortRecognition();bad()};
 r.onend=()=>{if(!handled&&drv.on&&drv.rec===r){handled=true;drv.rec=null;if(document.hidden){driveBackgroundWait();return}bad()}};$('#dstat').textContent=t('drvListening');try{r.start()}catch(_){driveAbortRecognition();bad()}
}
function driveStart(fresh=false){
 if(drv.on||drivePhraseBusy)return;WFSpeech.stop();if(!driveKnown()&&drivePrefs.mode==='voice'&&!(window.SpeechRecognition||window.webkitSpeechRecognition)){toast(t('drvNoSpeech'));return}
 const eligible=driveEligible(),byId=new Map(eligible.map(w=>[w.id,w])),saved=!fresh&&driveSaved();let remaining=saved?saved.ids.slice(saved.k).map(id=>byId.get(id)).filter(Boolean):[];
 if(remaining.length){const byId=new Map(W.map(w=>[w.id,w])),prior=saved.ids.slice(0,saved.k).map(id=>byId.get(id)).filter(Boolean);drv.words=[...prior,...remaining];drv.k=prior.length}else{drv.words=practiceOrder(eligible,drivePrefs.order);drv.k=0}
 if(!drv.words.length){toast(driveKnown()?tx('No known words or cards with 5+ successful reviews in these blocks.','В выбранных блоках нет знакомых слов или карточек с 5 успешными повторениями.'):tx('Study some words in the selected blocks first.','Сначала изучите слова в выбранных блоках.'));return}drv.on=true;drv.paused=false;drv.run++;drv.tries=0;drv.hadMiss=drv.answerMarked=false;drv.cardChoice=null;drivePersist();$('#drvBox').style.display='block';driveMediaStart();drivePaint();requestDriveWake();driveAsk()
}
$('#drvKeepAwake').onchange=e=>{drivePrefs.keepAwake=e.target.checked;storeJSON('wf_drive_prefs',drivePrefs);if(drivePrefs.keepAwake)requestDriveWake();else releaseDriveWake()};
$('#drvBtn').onclick=()=>drv.on?driveStop():driveStart();
$('#drvShuffle').onclick=()=>{if(driveSaved()&&!confirm(tx('Start a new session instead of continuing?','Начать новую сессию вместо продолжения?')))return;driveStart(true)};
$('#drvMode').onchange=e=>{drivePrefs.mode=e.target.value;storeJSON('wf_drive_prefs',drivePrefs);drivePaint()};
$('#drvOrder').onchange=e=>{drivePrefs.order=e.target.value;storeJSON('wf_drive_prefs',drivePrefs);drivePaint()};
$('#drvDelay').oninput=e=>{const n=Number(e.target.value);if(e.target.value===''||!Number.isInteger(n)||n<0||n>60)return;driveSetDelay(n)};
$('#drvDelayMinus').onclick=()=>driveSetDelay(drivePrefs.delay-1);$('#drvDelayPlus').onclick=()=>driveSetDelay(drivePrefs.delay+1);
$('#drvPhraseEngine').onchange=e=>{drivePrefs.phraseEngine=e.target.value;storeJSON('wf_drive_prefs',drivePrefs);WFSpeech.stop();drivePhraseOptions()};$('#drvPhraseGenerate').onclick=driveGeneratePhrases;$('#drvPhrasePreview').onclick=drivePreviewPhrases;$('#drvPhraseCancel').onclick=()=>{drivePhraseCancelled=true;globalThis.WFKokoro?.cancelBatch();globalThis.WFKokoro?.cancelPrepare?.()};
$('#drvDelay').onchange=()=>{$('#drvDelay').value=String(drivePrefs.delay)};
$('#drvPause').onclick=()=>driveSetPaused(!drv.paused);
$('#drvPrev').onclick=()=>driveSkip(-1);
$('#drvNext').onclick=()=>driveSkip(1);
$('#drvReplay').onclick=driveReplay;
{
 const panel=$('#drvTranscript');let start=null;
 panel.onpointerdown=e=>{
  if(e.isPrimary===false||e.button!==0)return;
  start={x:e.clientX,y:e.clientY,id:e.pointerId};panel.setPointerCapture?.(e.pointerId);
 };
 panel.onpointercancel=()=>{start=null};
 panel.onpointerup=e=>{
  if(!start||start.id!==e.pointerId)return;
  const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;
  if(Math.abs(dx)<48||Math.abs(dx)<Math.abs(dy)*1.6)return;
  $(dx<0?'#drvNext':'#drvPrev').click();
 };
}

/* ---------- short stories ---------- */

let storyPrefs=practiceRead('wf_story_view',{}),storyLastId=typeof storyPrefs.id==='string'?storyPrefs.id:null,storyRead=new Set([].concat(practiceRead('wf_story_read',[])).filter(id=>typeof id==='string')),stI=0,storyFilter=['all','mine','generated','active'].includes(storyPrefs.filter)?storyPrefs.filter:'all',storyQuery='',storyMatch=['all','ready','best','unread','read'].includes(storyPrefs.match)?storyPrefs.match:'all',storyList=[],storyBusy=false,storyEpoch=0,storySelected=-1,storySentences=[],storyCapture=null,storyRecording=false,storyRecordPaused=false,storyPending=false,storyTranscript='',storyRecognition=null,storyDrafts=new Map(),storyAudioMessage='',storyCancelGeneration=null;
function personalStoryRows(){try{const a=JSON.parse((globalThis.WFProfiles?.storage??localStorage).getItem('wf_stories')||'[]');return Array.isArray(a)?a.filter(x=>x&&typeof x.text==='string'):[]}catch(e){return []}}
function appendPersonalStory(text,ids=[],kind='story',translation='',readingTitle=''){
 text=String(text||'').trim();if(!text||text.length>12000)return false;
 const a=personalStoryRows();if(a.some(x=>x.text.trim()===text))return true;
 const id=a.reduce((n,x)=>Math.max(n,Number(x.id)||0),Date.now()-1)+1;return storeJSON('wf_stories',[{id,text,ids:[...new Set(ids)],kind,translation,...(readingTitle?{readingTitle}:{})},...a]);
}
function storyPlain(s){return String(s.text??s.en??'').replace(/\{[^|{}]+\|([^{}]+)\}/g,'$1').trim()}
function storyParts(s){
 const text=storyPlain(s),chunks=[];let rest=text;
 while(rest.length>1300){let at=rest.lastIndexOf(' ',1300);if(at<1)at=1300;chunks.push(rest.slice(0,at));rest=rest.slice(at).trim()}
 if(rest)chunks.push(rest);return chunks;
}
function storyAudioTexts(s){return [...new Set([...storyParts(s),...storySentenceParts(s).map(p=>p.text)])].filter(Boolean)}
function storyGenerationRows(scope){const all=getPracticeStories('all',true);return scope==='stories-ready'?all.filter(storyUnlocked):scope==='stories-mine'?all.filter(s=>s.kind==='mine'):all}
function storyGroupCards(group){
 const words=W.filter(w=>w.ankiDeckName===group.deck||w.linkedBlocks?.some(i=>L.en.blockNames[i]?.replace(/^Anki · /,'').replace(/ · \d+–\d+$/,'')===group.deck)),used=new Set();
 return group.words.map((word,i)=>{
  if(group.guids){const id='anki-'+Array.from(group.guids[i]).map(c=>c.codePointAt(0).toString(16)).join('-');const exact=words.find(w=>w.id===id);if(exact)return exact}
  const match=words.find(w=>!used.has(w.id)&&String(w.stem||w.en).toLowerCase()===word.toLowerCase());
  if(match)used.add(match.id);return match||null;
 });
}
function generatedStoryRows(includeUninstalled=false){
 const initial=STORIES.map((s,i)=>({...s,id:'legacy-'+i,kind:'generated',title:'',ids:[...new Set([...s.en.matchAll(/\{(\w+)\|/g)].map(m=>m[1]))]}));
 for(const [g,group] of (globalThis.WFStoryGroups||[]).entries()){
  const cards=storyGroupCards(group);
  if(!includeUninstalled&&!cards.some(Boolean))continue;
  for(const [i,s] of group.stories.entries())initial.push({...s,id:'group-'+g+'-'+i,kind:'generated',group:group.deck,ids:cards.map(w=>w?.id||null),targets:group.words.slice(),required:Math.ceil(group.words.length*.8)});
 }
 return initial;
}
function getPracticeStories(filter=storyFilter,includeUninstalled=false){
 if(filter==='passages')return window.WFReading?.stories()||[];
 const stems=new Map();
 for(const w of W)if(!stems.has(w.stem?.toLowerCase()))stems.set(w.stem?.toLowerCase(),w.id);
 const active=(window.WFActiveStories||[]).map(([title,targets,text,prompt],i)=>({
  title,targets,text,prompt,id:'speak-'+i,kind:'active',
  ids:targets.map(k=>stems.get(k)).filter(Boolean)
 }));
 if(filter==='active')return active;
 const generated=[...generatedStoryRows(includeUninstalled),...active],mine=personalStoryRows().map(x=>({...x,id:'mine-'+x.id,kind:'mine',title:x.readingTitle|| (x.kind==='example'?tx('My example','Мой пример'):tx('My story','Моя история'))}));
 if(filter==='generated')return generated;if(filter==='mine')return mine;const mixed=[];for(let i=0;i<Math.max(generated.length,mine.length);i++){if(generated[i])mixed.push(generated[i]);if(mine[i])mixed.push(mine[i])}return mixed;
}
function storyInlineHTML(s){
 if(s.en&&!s.text)return esc(s.en).replace(/\{(\w+)\|([^}]+)\}/g,(m,id,sf)=>`<span class="sw" role="button" tabindex="0" data-w="${id}">${sf}</span>`);
 const text=storyPlain(s),words=s.cards||(s.ids||[]).map(id=>W.find(w=>w.id===id)).filter(Boolean);
 const unique=new Map();for(const w of words){const k=w.stem.toLowerCase();if(unique.has(k))unique.set(k,null);else unique.set(k,w)}
 const entries=[...unique].filter(([,w])=>w).sort((a,b)=>b[0].length-a[0].length);if(!entries.length)return esc(text);
 const escaped=entries.map(([key])=>key.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 const pattern=new RegExp('\\b('+escaped.join('|')+')\\b','gi');let out='',at=0;
 for(const m of text.matchAll(pattern)){const w=unique.get(m[0].toLowerCase());out+=esc(text.slice(at,m.index))+`<span class="sw" role="button" tabindex="0" data-w="${esc(w.id).replace(/"/g,'&quot;')}">${esc(m[0])}</span>`;at=m.index+m[0].length}
 return out+esc(text.slice(at));
}
function closeWord(){$('#wpanel').classList.remove('on');document.querySelectorAll('.sw.on').forEach(e=>e.classList.remove('on'))}

function storySentenceParts(s){
 const source=String(s?.text??s?.en??'').trim();
 // Retain original word markers. Mask them when finding sentence boundaries.
 const masked=source.replace(/\{[^|{}]+\|[^{}]+\}/g,m=>'x'.repeat(m.length));
 const result=[];let start=0;
 const boundary=/[.!?]+(?:["'”’])?(?=\s|$)|\n+/g;
 for(const m of masked.matchAll(boundary)){
  const end=m.index+m[0].length,fragment=source.slice(start,end).trim();
  if(fragment)result.push(fragment);start=end;
 }
 const tail=source.slice(start).trim();if(tail)result.push(tail);
 return result.map(fragment=>({text:storyPlain({text:fragment}),html:storyInlineHTML(s.en&&!s.text?{...s,en:fragment}:{...s,text:fragment})})).filter(x=>x.text);
}
function storyHTML(s){storySentences=storySentenceParts(s);return storySentences.map((part,i)=>`<span class="st-sentence" data-story-sentence="${i}" tabindex="0" role="group" aria-label="${tx('Sentence ','Предложение ')}${i+1}">${part.html}</span>`).join(' ')}
const coverageBands=[
 [0,'red','< 80%', 'Red · Many unfamiliar words. Start with a shorter passage.', 'Красный · Много незнакомых слов. Попробуйте отрывок покороче.'],
 [80,'orange','80–84.9%', 'Orange · Expect frequent lookups.', 'Оранжевый · Часто понадобится перевод.'],
 [85,'yellow','85–90.9%', 'Yellow · Try reading with occasional help.', 'Жёлтый · Попробуйте читать с подсказками.'],
 [91,'green','≥ 91%', 'Green · Try reading without looking up every word.', 'Зелёный · Попробуйте читать без постоянного перевода.']
];
function coverageBand(percent){return coverageBands.filter(b=>percent>=b[0]).at(-1)}
function coverageHelp(parent,hits,total,kind='passage',required=0){
 const help=document.createElement('button');
 help.type='button';help.className='coverage-help';help.textContent='?';
 help.setAttribute('aria-label',tx('What does this percentage mean?','Что означает этот процент?'));
 parent.append(help);
 help.onclick=e=>{
  e.preventDefault();e.stopPropagation();
  const sheet=$('#sheet');sheet.replaceChildren();
  const add=(tag,text,cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;sheet.append(el);return el};
  const pct=Number((100*hits/Math.max(1,total)).toFixed(1));
  add('h2',tx('Vocabulary coverage','Покрытие словаря'));
  const score=add('strong',hits+' / '+total+' · '+pct.toFixed(1)+'%','coverage-value');
  score.dataset.band=coverageBand(pct)[1];
  if(kind==='story'){
   add('p',tx('Only target words on cards you have seen count. To open this story you need ','Учитываются только целевые слова, карточки которых вы уже видели. Чтобы открыть историю, нужно ')+required+' / '+total+'.','mu');
  }else{
   add('p',kind==='passage'?tx('Counts words you marked as known, learned or started studying, including Review.','Засчитываются уже знакомые, выученные и начатые слова, включая слова в Review.'):tx('Only learned words with six successful reviews count here.','Здесь учитываются только выученные слова с шестью успешными повторениями.'),'mu');
   add('p',tx('Each occurrence counts. Forms such as run and ran count separately. This estimates vocabulary coverage, not comprehension.','Каждое повторение слова учитывается. Формы run и ran считаются отдельно. Процент показывает охват лексики, а не понимание текста.'),'mu');
  }
  for(const band of coverageBands){
   const line=add('div','','coverage-band');
   const label=document.createElement('b');label.dataset.band=band[1];label.textContent=tx(band[2],band[2].replace('.',','));
   const desc=document.createElement('span');desc.textContent=tx(band[3],band[4]);line.append(label,desc);
  }
  const done=add('button',tx('Got it','Понятно'),'btn');done.type='button';done.onclick=()=>{closeSheet();help.focus({preventScroll:true})};
  $('#ovl').classList.add('on');sheet.scrollTop=0;done.focus({preventScroll:true});
 };
}
function storyKnown(s,byId){if(s?.kind==='passage')return s.ids.length;return (s?.ids||[]).filter(id=>{const w=byId?byId.get(id):W.find(w=>w.id===id);return w&&PROG[w.id]!=null&&state(w).seen}).length}
function storyUnlocked(s,byId){return !!s&&(['active','passage'].includes(s.kind)||s.kind==='mine'||((s.ids||[]).length>0&&storyKnown(s,byId instanceof Map?byId:null)>=(s.required||Math.ceil(s.ids.length*.8))))}
function storyUnknown(s){if(s?.kind==='passage')return [];return [...new Set(s?.ids||[])].map(id=>W.find(w=>w.id===id)).filter(w=>w&&!state(w).seen)}
function searchPracticeStories(){const q=storyQuery.trim().toLowerCase();const byId=new Map(W.map(w=>[w.id,w]));const rows=getPracticeStories().filter(s=>{const hay=q&&[s.title,s.group,...(s.targets||[]),...(s.ids||[]).map(id=>byId.get(id)?.en)].filter(Boolean).join(' ').toLowerCase();return (!q||hay.includes(q))&&(storyMatch!=='ready'||storyUnlocked(s,byId))&&(storyMatch!=='unread'||!storyRead.has(s.id))&&(storyMatch!=='read'||storyRead.has(s.id))});if(storyMatch==='best'){
 const scores=new Map(rows.map(s=>[s,s.kind==='mine'?1:storyKnown(s,byId)/Math.max(1,s.ids?.length||0)]));
 rows.sort((a,b)=>scores.get(b)-scores.get(a));
}return rows}
function queueStoryWords(s){const words=storyUnknown(s).filter(w=>!NEXT.includes(w.id));if(!words.length)return 0;const next=[...NEXT,...words.map(w=>w.id)],selection=new Set(SEL);for(const w of words)if(![...selection].some(i=>inBlock(w,i)))selection.add(w.block);if(!storeJSON('wf_blocks',[...selection])||!storeJSON('wf_next',next))return 0;SEL=selection;NEXT=next;NAV.learn.prioritizeMany(words);renderHome();renderBlocks();return words.length}
function storyTarget(){const s=storyList[stI];if(!storyUnlocked(s))return null;const part=storySelected>=0?storySentences[storySelected]:null;return {s,text:part?.text||storyPlain(s),index:part?storySelected:-1}}
function storyRecordKey(target){return 'story-record:'+JSON.stringify([target.s.id,target.index,target.text])}
function stopStoryRecognition(abort=true){const r=storyRecognition;if(!r)return;if(abort)storyRecognition=null;try{abort?r.abort():r.stop()}catch(_){}}
function cancelStoryRecord(){storyCapture?.cancel();storyCapture=null;stopStoryRecognition();storyPending=storyRecording=storyRecordPaused=false;paintStoryControls()}
let shadowTimer=null;
function stopStoryAudio(){storyEpoch++;clearTimeout(shadowTimer);shadowTimer=null;WFSpeech.stop()}
function paintStoryControls(){
 const listen=$('#stListen'),record=$('#stRecord'),mine=$('#stMine'),correct=$('#stCorrect'),recordPause=$('#stRecordPause');if(!listen||!record||!mine||!correct)return;
 const target=storyTarget(),cur=WFSpeech.current(),playing=cur?.key?.startsWith('story:'),busy=storyPending||storyRecording;
 listen.disabled=!target||busy;listen.textContent=shadowTimer!==null?tx('■ Stop','■ Стоп'):playing&&!cur.paused?tx('❚❚ Pause','❚❚ Пауза'):tx('▶ Listen','▶ Слушать');
 record.disabled=!target||storyPending;record.innerHTML=RECORD_DOT;record.classList.toggle('on',storyRecording);record.setAttribute('aria-pressed',String(storyRecording));record.setAttribute('aria-label',storyRecording?tx('Stop recording','Остановить запись'):tx('Record','Записать'));record.title=record.getAttribute('aria-label');
 mine.hidden=!target||!REC[storyRecordKey(target)];mine.disabled=busy;mine.innerHTML=cur?.key==='story:mine'&&!cur.paused?'❚❚':PLAY;mine.setAttribute('aria-label',tx('Listen to my recording','Слушать свою запись'));
 if(recordPause){recordPause.hidden=!storyRecording;recordPause.textContent=storyRecordPaused?'▶':'❚❚';recordPause.setAttribute('aria-label',storyRecordPaused?tx('Resume recording','Продолжить запись'):tx('Pause recording','Приостановить запись'))}correct.disabled=!target||busy;correct.textContent=tx('Correct','Проверить');
 $('#stView').querySelectorAll('[data-story-sentence]').forEach(el=>{const i=Number(el.dataset.storySentence);el.classList.toggle('selected',i===storySelected);el.classList.toggle('playing',cur?.key==='story:sentence:'+i&&!cur.paused)});
}
// Alternate is a card preference. Stories use one narrator, including individual sentences.
function storyVoice(){return WFSpeech.settings().kokoroVoice==='af_heart'?'story:af_heart':'story:am_michael'}
function storyEngine(){return 'kokoro'}
function playStory(s){
 stopStoryAudio();const run=storyEpoch,gap=WFSpeech.settings().playAllPauseMs;
 const shadow=gap>=3000,parts=shadow?storySentenceParts(s).map(x=>x.text):storyParts(s);let i=0;
 const advance=()=>{
  if(run!==storyEpoch||i>=parts.length)return;
  if(!shadow)return next();
  shadowTimer=setTimeout(()=>{shadowTimer=null;next()},gap);
  paintStoryControls();
 };
 const next=()=>{if(run!==storyEpoch||i>=parts.length)return;WFSpeech.play(parts[i++],{key:'story:full',engine:storyEngine(),storyVoice:storyVoice(),skipOriginal:true,onend:advance,onerror:speechError})};next();
}
function selectStorySentence(index){if(index!==storySelected)clearVoiceUndo('free');storySelected=index;paintStoryControls()}
function toggleStorySentence(index){
 if(storyRecording||storyPending||!storySentences[index])return;
 const key='story:sentence:'+index,cur=WFSpeech.current();
 selectStorySentence(index);
 if(cur?.key===key){cur.paused?WFSpeech.resume():WFSpeech.pause();return}
 stopStoryAudio();WFSpeech.play(storySentences[index].text,{key,engine:storyEngine(),storyVoice:storyVoice(),skipOriginal:true,onerror:speechError});
}
function toggleStoryListen(){
 if(shadowTimer!==null){stopStoryAudio();paintStoryControls();return}
 if(storyRecording||storyPending)return;const s=storyList[stI];if(!storyUnlocked(s))return;
 const cur=WFSpeech.current();
 if(cur?.key==='story:full'||cur?.key==='story:mine'){cur.paused?WFSpeech.resume():WFSpeech.pause();return}
 if(cur?.key?.startsWith('story:sentence:')){cur.paused?WFSpeech.resume():WFSpeech.pause();return}
 selectStorySentence(-1);playStory(s);
}
function toggleStoryRecord(){
 if(storyPending)return;if(storyRecording){storyCapture?.toggle();return}
 const target=storyTarget();if(!target)return;clearVoiceUndo();const key=storyRecordKey(target),storyId=target.s.id,previousDraft=storyDrafts.get(key);
 storyTranscript='';storyPending=true;stopStoryAudio();paintStoryControls();
 const valid=()=>PTAB==='stories'&&document.querySelector('#free.scr.on')&&storyList[stI]?.id===storyId;
 let captured='',recognitionBase='',streamRef=null;
 const recognize=stream=>{
   recognitionBase=captured;
   const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R)return;
   try{const r=new R();storyRecognition=r;r.lang='en-US';r.continuous=true;r.interimResults=false;r.onresult=e=>{if(storyRecognition!==r)return;captured=[recognitionBase,Array.from(e.results||[]).map(x=>x[0]?.transcript||'').join(' ')].filter(Boolean).join(' ').trim()};r.onend=()=>{if(storyRecognition===r)storyRecognition=null};r.onerror=()=>{};try{const track=stream?.getAudioTracks?.()[0];track?r.start(track):r.start()}catch(_){try{r.start()}catch(_){storyRecognition=null}}}catch(_){}
 };
 const capture=recordingController({valid,
  onstart:stream=>{streamRef=stream;storyPending=false;storyRecording=true;storyRecordPaused=false;paintStoryControls();recognize(stream)},
  onidle:session=>{storyRecording=storyRecordPaused=false;storyPending=!!session?.saveRequested&&!session?.cancelled;if(storyPending)stopStoryRecognition(false);else stopStoryRecognition();paintStoryControls()},
  onstop:async blob=>{
   try{await saveVoiceTake(key,blob,{valid:()=>valid()&&!!storyTarget()&&storyRecordKey(storyTarget())===key,afterSave:()=>{storyDrafts.set(key,captured);paintStoryControls()},afterUndo:()=>{if(previousDraft===undefined)storyDrafts.delete(key);else storyDrafts.set(key,previousDraft);paintStoryControls()}})}
   catch(e){if(valid())toast(tx('Could not save recording','Не удалось сохранить запись'))}
   finally{if(storyCapture===capture){storyPending=false;storyCapture=null;stopStoryRecognition();paintStoryControls()}}
  },
  onerror:()=>{if(storyCapture===capture){storyPending=storyRecording=storyRecordPaused=false;storyCapture=null;stopStoryRecognition();paintStoryControls()}toast(t('recNoMic'))}
 });
 storyCapture=capture;const pause=$('#stRecordPause');if(pause)pause.onclick=()=>{if(storyCapture!==capture||!storyRecording)return;try{if(storyRecordPaused){if(!capture.resume())return;storyRecordPaused=false;recognize(streamRef)}else{if(!capture.pause())return;storyRecordPaused=true;stopStoryRecognition()}paintStoryControls()}catch(e){toast(tx('Recording pause unavailable','Пауза записи недоступна'))}};capture.toggle();
}
function playStoryMine(){if(storyRecording||storyPending)return;const target=storyTarget();if(!target)return;const src=REC[storyRecordKey(target)];if(!src)return;const cur=WFSpeech.current();if(cur?.key==='story:mine'){cur.paused?WFSpeech.resume():WFSpeech.pause();return}stopStoryAudio();WFSpeech.play(target.text,{src,recording:true,key:'story:mine',onerror:speechError})}
function openStoryCorrection(){
 const target=storyTarget();if(!target||storyRecording||storyPending)return;stopStoryAudio();restoreSheet();
 const sh=$('#sheet');sh.innerHTML=`<h2>${tx('Correct','Проверка')}</h2><p class="mu">${tx('Reference text','Исходный текст')}</p><p>${esc(target.text)}</p><label for="stCorrectText" class="mu">${tx('What you said or wrote','Ваше произнесённое или написанное предложение')}</label><textarea id="stCorrectText" ${keyboardHintAttrs(true)} rows="4" style="width:100%" maxlength="12000"></textarea><div class="two"><button class="pill" id="stDictate">${tx('Dictate','Продиктовать')}</button><button class="pill" id="stCheck">${tx('Check text','Проверить текст')}</button></div><p class="mu" id="stCheckResult" role="status"></p><button class="btn g" id="stApplyCorrection" hidden>${tx('Apply correction','Принять исправление')}</button><button class="btn" id="sCancel">${tx('Close','Закрыть')}</button><p class="mu">${tx('Limited offline grammar check, not a pronunciation score.','Ограниченная офлайн-проверка грамматики, не оценка произношения.')}</p>`;
 const input=$('#stCorrectText'),result=$('#stCheckResult'),apply=$('#stApplyCorrection'),dictateButton=$('#stDictate');let suggestion=null,sequence=0;
 input.value=storyDrafts.get(storyRecordKey(target))||'';
 const reset=()=>{sequence++;suggestion=null;apply.hidden=true;result.textContent=''};
 input.oninput=reset;dictateButton.onclick=()=>dictate(dictateButton,text=>{if(input.isConnected){input.value=text;reset()}});
 $('#stCheck').onclick=async()=>{const before=input.value.trim(),run=++sequence;if(!before||!globalThis.WFGrammar)return;try{let fallback=false;const after=await WFGrammar.check(before,event=>{if(event.stage==='fallback')fallback=true});if(!input.isConnected||run!==sequence||input.value.trim()!==before)return;suggestion=after!==before?after:null;apply.hidden=suggestion===null;result.textContent=suggestion?tx('Suggested: ','Предлагаемое исправление: ')+suggestion:tx('No common errors found.','Типичных ошибок не найдено.');if(fallback)result.textContent+=tx(' · Basic rules (AI unavailable)',' · Базовые правила (ИИ недоступен)')}catch(e){if(input.isConnected)result.textContent=e?.name==='TimeoutError'?tx('29 s limit reached','Лимит 29 с'):tx('Check failed','Проверка не удалась')}};
 apply.onclick=()=>{if(suggestion!==null){input.value=suggestion;reset()}};

 $('#sCancel').onclick=()=>{try{dictateButton.recognizer?.abort()}catch(_){}closeSheet()};$('#ovl').classList.add('on');
}

async function exportStoryAudio(rows,status){
 const api=globalThis.WFKokoro;if(!api||api.isBusy())return;WFSpeech.stop();
 const meter=window.WFTaskMeter?.(tx('Story audio','Аудио историй'));
 try{status(tx('Preparing story audio…','Подготовка озвучки историй…'));const blob=await api.exportPack(p=>{meter?.update(p.done,p.total);status(tx('Export: ','Экспорт: ')+p.done+'/'+p.total)},rows.flatMap(storyAudioTexts));meter?.end();const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='WordSkill-stories-'+new Date().toISOString().slice(0,10)+'.wfaudio';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);status(tx('Export ready','Экспорт готов')+' · '+(blob.size/1048576).toFixed(1)+' MB')}
 catch(e){meter?.end(false);status(tx('Export failed: ','Ошибка экспорта: ')+String(e.message||e))}
}
async function deleteStoryAudio(row,status){
 const api=globalThis.WFKokoro;if(!row||!api||api.isBusy())return;
 if(!confirm(tx('Delete generated audio for this story in all voices? Identical text elsewhere shares this cache. Story text and your recordings remain.','Удалить сгенерированную озвучку этой истории для всех голосов? Совпадающий текст в других местах использует тот же кеш. Текст истории и личные записи останутся.')))return;
 stopStoryAudio();try{const n=await api.deleteAudio(storyAudioTexts(row));status(tx('Audio clips deleted: ','Удалено аудиозаписей: ')+n)}catch(e){status(tx('Deletion failed: ','Ошибка удаления: ')+String(e.message||e))}
}

function openStorySettings(){
 stopStoryAudio();restoreSheet();const sh=$('#sheet'),s=storyList[stI];
 sh.innerHTML=`<h2>${tx('Short stories settings','Настройки историй')}</h2><label class="mu" for="stFilter">${tx('Stories','Истории')}</label><select id="stFilter"><option value="all">${tx('All stories (mixed)','Все истории (вперемешку)')}</option><option value="generated">${tx('Generated','Готовые истории')}</option><option value="mine">${tx('My stories','Мои истории')}</option></select><label class="mu" for="stPick">${tx('Choose story','Выбрать историю')}</label><select id="stPick"></select><button class="srow link" id="stGenerate">${tx('Generate audio','Создать озвучку')}</button><button class="srow link" id="stGenerateAll">${tx('Generate all story audio','Озвучить все истории')}</button><button class="srow link" id="stCancelGeneration" hidden>${tx('Stop generation','Остановить генерацию')}</button><button class="srow link" id="stExportAudio">${tx('Export this story audio','Экспорт озвучки этой истории')}</button><button class="srow link" id="stDeleteAudio">${tx('Delete generated audio','Удалить озвучку истории')}</button><button class="srow link" id="stAudioSettings">${tx('Audio settings / transfer','Аудио / перенос')}</button><p class="mu" id="stGenerationStatus" role="status"></p><button class="btn" id="sCancel">${tx('Done','Готово')}</button>`;
 $('#sCancel').onclick=closeSheet;$('#ovl').classList.add('on');bindStorySettings();
}
function bindStorySettings(){
 const filter=$('#stFilter'),pick=$('#stPick'),gen=$('#stGenerate'),batch=$('#stGenerateAll'),stop=$('#stCancelGeneration'),status=$('#stGenerationStatus'),audio=$('#stAudioSettings');if(!filter||!pick||!gen)return;
 const s=storyList[stI],api=globalThis.WFKokoro,voice=storyVoice();
 if(!filter.querySelector('[value=active]'))filter.add(new Option(tx('Speak aloud · 20','Скажи вслух · 20'),'active'));
 if(storyFilter==='passages'&&!filter.querySelector('[value=passages]'))filter.add(new Option(tx('Passages','Отрывки'),'passages'));
 filter.value=storyFilter;filter.onchange=()=>{stopStoryAudio();storyFilter=filter.value;storyLastId=null;stI=0;renderStory()};
 const storyIndex=new Map(W.map(w=>[w.id,w]));pick.replaceChildren();storyList.forEach((item,i)=>{const opt=document.createElement('option');opt.value=String(i);opt.textContent=(storyUnlocked(item,storyIndex)?'':'🔒 ')+(item.title||tx('Story ','История ')+(i+1))+(item.kind==='mine'?'':' · '+storyKnown(item)+'/'+item.ids.length);pick.append(opt)});pick.disabled=storyBusy||!storyList.length;pick.value=String(stI);pick.onchange=()=>{stopStoryAudio();stI=Number(pick.value)||0;storyLastId=storyList[stI]?.id;renderStory()};
 filter.disabled=storyBusy;gen.disabled=!storyUnlocked(s)||storyBusy||!api;gen.textContent=s&&api&&storyAudioTexts(s).every(t=>api.hasCached(t,voice))?tx('✓ Audio ready','✓ Озвучка готова'):tx('Generate audio','Создать озвучку');batch.disabled=storyBusy||!api;stop.hidden=!storyBusy;audio.disabled=storyBusy;audio.onclick=()=>openAudioSettings();
 status.textContent=storyAudioMessage;stop.onclick=()=>storyCancelGeneration?.();
 const ex=$('#stExportAudio'),del=$('#stDeleteAudio'),busy=storyBusy||!api||api.isBusy();
 ex.disabled=del.disabled=busy||!s||!api?.hasAnyCached(storyAudioTexts(s));
 const setStatus=msg=>{storyAudioMessage=msg;if(status.isConnected)status.textContent=msg};
 ex.onclick=async()=>{ex.disabled=del.disabled=true;await exportStoryAudio([s],setStatus);if(status.isConnected)bindStorySettings()};
 del.onclick=async()=>{ex.disabled=del.disabled=true;await deleteStoryAudio(s,setStatus);if(status.isConnected)bindStorySettings()};
 const generate=async texts=>{
  if(storyBusy||!api)return;const unsupported=texts.filter(t=>!api.eligible(t)).length;texts=texts.filter(t=>api.eligible(t));if(!texts.length)return;
  if(!confirm(tx('Generate audio on this device? First use may download Kokoro (~110–150 MB).','Создать озвучку? При первом запуске может потребоваться скачать Kokoro (~110–150 МБ).')))return;
  storyBusy=true;stopStoryAudio();let cancelled=false;storyCancelGeneration=()=>{cancelled=true;api.cancelBatch();api.cancelPrepare?.()};const set=msg=>{storyAudioMessage=msg;const el=$('#stGenerationStatus');if(el)el.textContent=msg;const main=$('#stAudioStatus');if(main)main.textContent=storyBusy?msg:''};bindStorySettings();
  const estimate=progressEstimator(),off=api.subscribe(()=>{const b=api.status().batch;if(b)set(b.done+' / '+b.total+' · '+progressPercent(b.done,b.total)+'%'+etaText(estimate(b.started,b.done,b.total)))});
  try{if(!api.ready()&&texts.some(t=>!api.hasCached(t,voice)))await api.prepare();if(!cancelled)await api.generateMissing(texts,voice,'auto');set(cancelled?tx('Stopped','Остановлено'):tx('Audio ready','Озвучка готова')+(unsupported?' · '+unsupported: ''))}
  catch(e){set(cancelled?tx('Stopped','Остановлено'):String(e.message||e))}
  finally{off();storyBusy=false;storyCancelGeneration=null;$('#stAudioStatus').textContent='';bindStorySettings()}
 };
 gen.onclick=()=>{if(storyUnlocked(s))generate(storyAudioTexts(s))};batch.onclick=()=>generate(getPracticeStories(storyFilter,true).flatMap(storyAudioTexts));
}

function renderStory(dir){
 clearVoiceUndo('free'); storyList=searchPracticeStories();const resume=storyLastId?storyList.findIndex(s=>s.id===storyLastId):-1;if(resume>=0)stI=resume;stI=Math.min(Math.max(0,stI),Math.max(0,storyList.length-1));
 storySelected=-1;storySentences=[];const s=storyList[stI],box=$('#stText'),ids=s?.ids||[],known=storyKnown(s);
 const unlocked=storyUnlocked(s);const mark=$('#stMarkRead');mark.hidden=!unlocked;mark.textContent=storyRead.has(s?.id)?tx('✓ Read · mark unread','✓ Прочитано · снять отметку'):tx('Mark as read','Отметить прочитанным');mark.onclick=()=>{if(!s)return;storyRead.has(s.id)?storyRead.delete(s.id):storyRead.add(s.id);storeJSON('wf_story_read',[...storyRead]);renderStory()};if(s){storyLastId=s.id;storeJSON('wf_story_view',{id:s.id,filter:storyFilter,match:storyMatch})}
 $('#storyCoverage').textContent=!s?tx('No stories in this filter','Нет историй в этой подборке'):s.kind==='mine'?tx('Personal text','Личный текст'):'';
 if(s&&ids.length&&!s.prompt&&!s.readingTitle&&!['passage','mine','active'].includes(s.kind)){
  const area=$('#storyCoverage'),required=s.required||Math.ceil(ids.length*.8);
  area.textContent=tx('Familiar learning words: ','Знакомые учебные слова: ')+known+' / '+ids.length+' · ';
  const score=document.createElement('b'),pct=Number((known*100/ids.length).toFixed(1));
  score.textContent=pct.toFixed(1)+'%';score.className='book-score';score.dataset.band=coverageBand(pct)[1];area.append(score);
  coverageHelp(area,known,ids.length,'story',required);
  area.append(tx(' · Opens at ',' · Порог открытия ')+required+'/'+ids.length+(required===Math.ceil(ids.length*.8)?' (80%)':''));
 }
 $('#speakTask')?.remove();box.hidden=false;
 let speak=$('#speakFilter');
 if(!speak){
  speak=document.createElement('button');speak.id='speakFilter';speak.className='pill';
  $('#storyCoverage').before(speak);
  speak.onclick=()=>{
   stopStoryAudio();storyFilter=storyFilter==='active'?'all':'active';
   storyQuery='';storyMatch='all';storyLastId=null;stI=0;renderStory();
  };
 }
 speak.hidden=storyFilter==='passages';speak.disabled=storyBusy||storyRecording||storyPending;
 speak.textContent=storyFilter==='active'?tx('‹ All stories','‹ Все истории'):tx('Speak aloud · 20','Скажи вслух · 20');
 if(s?.prompt){
  const area=$('#storyCoverage'),task=document.createElement('div');
  task.id='speakTask';task.className='book-item';
  area.textContent=s.targets.join(' · ');
  const toggle=document.createElement('button'),question=document.createElement('p');
  toggle.className='pill';toggle.textContent=tx('Hide text and retell','Скрыть текст и пересказать');
  question.textContent=s.prompt;question.hidden=true;
  toggle.onclick=()=>{
   box.hidden=!box.hidden;question.hidden=!box.hidden;
   if(box.hidden){stopStoryAudio();selectStorySentence(-1)}
   $('#stMissingWords').hidden=box.hidden||!storyUnknown(s).length;
   area.textContent=box.hidden?tx('Use the three words from memory.','Вспомните три слова.'):s.targets.join(' · ');
   toggle.textContent=box.hidden?tx('Check the words','Проверить слова'):tx('Hide text and retell','Скрыть текст и пересказать');
  };
  task.append(toggle,question);$('#stView').before(task);
 }
 if(s?.kind==='passage')$('#storyCoverage').textContent=tx('Known or in Review · ','Знакомые или в Review · ')+ids.length;
 else if(s?.readingTitle&&window.WFReading){
  const area=$('#storyCoverage'),b=document.createElement('button');area.textContent=s.readingTitle+' · ';b.className='pill';b.textContent=tx('Check coverage','Рассчитать покрытие');
  b.onclick=()=>{try{const d=WFReading.analyze(s.text,W);const pct=Number((100*d.covered/Math.max(1,d.total)).toFixed(1));b.textContent=tx('Learned','Выучено')+' '+pct.toFixed(1)+'%';b.classList.add('book-score');b.dataset.band=coverageBand(pct)[1];area.querySelector('.coverage-help')?.remove();coverageHelp(area,d.covered,d.total,'learned')}catch(e){b.textContent='—'}};area.append(b);
 }
 const query=$('#stSearch'),mode=$('#stMatch'),queue=$('#stQueueUnknown'),missing=$('#stMissingWords');query.placeholder=tx('Search title or learning word','Поиск по названию или слову');query.setAttribute('aria-label',query.placeholder);query.value=storyQuery;query.oninput=()=>{storyQuery=query.value;storyLastId=null;stI=0;stopStoryAudio();renderStory()};mode.options[0].textContent=tx('All stories','Все истории');mode.options[1].textContent=tx('Ready to read','Доступные');mode.options[2].textContent=tx('Most familiar first','Больше знакомых сначала');mode.options[3].textContent=tx('Unread','Непрочитанные');mode.options[4].textContent=tx('Read','Прочитанные');mode.setAttribute('aria-label',tx('Story availability','Доступность историй'));mode.value=storyMatch;mode.onchange=()=>{storyMatch=mode.value;storyLastId=null;stI=0;stopStoryAudio();renderStory()};query.disabled=mode.disabled=storyBusy||storyRecording||storyPending;const unknown=storyUnknown(s),unqueued=unknown.filter(w=>!NEXT.includes(w.id)),uninstalled=ids.filter(id=>!id||!W.some(w=>w.id===id)).length;queue.hidden=!s||['mine','passage'].includes(s.kind)||!unknown.length;queue.disabled=!unqueued.length||storyBusy||storyRecording||storyPending;queue.textContent=unqueued.length?tx('Learn next · ','Учить следующими · ')+unqueued.length:tx('✓ Added to Next','✓ Добавлено в Next');queue.onclick=()=>{const n=queueStoryWords(s);if(n)toast(tx('Added to Next: ','Добавлено в Next: ')+n);renderStory()};missing.hidden=!s||s.kind==='mine'||(!unknown.length&&!uninstalled);missing.textContent=[unknown.length?tx('New: ','Новые: ')+unknown.map(w=>w.en).join(', '):'',uninstalled?tx('Not imported: ','Не импортировано: ')+uninstalled:''].filter(Boolean).join(' · ');
 $('#stListen').disabled=!unlocked;$('#stTrBtn').disabled=!unlocked||!(s?.ru||s?.translation);$('#stTr').classList.remove('show');$('#stTrBtn').classList.remove('open');
 $('#stHint').hidden=!unlocked;$('#stHint').textContent=tx('Tap a sentence to listen · hold to correct. Tap a highlighted word for its card.','Нажмите предложение для озвучки · удерживайте для проверки. Нажмите выделенное слово для карточки.');
 box.innerHTML=unlocked?storyHTML(s):s?tx('Study more of this story’s learning words to open it.','Познакомьтесь с учебными словами этой истории, чтобы открыть её.'):tx('No matching stories. Change the search or import a relevant deck.','Нет подходящих историй. Измените поиск или импортируйте нужную колоду.');
 box.classList.remove('slide-l','slide-r');if(dir){void box.offsetWidth;box.classList.add(dir>0?'slide-l':'slide-r')}
 $('#stPos').textContent=(storyList.length?stI+1:0)+' / '+storyList.length;$('#stDots').replaceChildren();
 $('#stPrev').disabled=stI===0;$('#stNext').disabled=stI>=storyList.length-1;
 $('#stTr').innerHTML=unlocked?md(esc(s.ru||s.translation||'')):'';
 const title=$('#stStoryName');if(title){title.textContent=s?.title||'';title.hidden=!title.textContent}paintStoryControls();bindStorySettings();
 closeWord();
}
function goStory(d){if(storyRecording||storyPending)return;stopStoryAudio();const n=stI+d;if(n<0||n>=storyList.length)return;stI=n;storyLastId=storyList[n]?.id;renderStory(d)}

function toggleWord(el){
  if(el.classList.contains('on')){closeWord();return}
  const w=W.find(x=>x.id===el.dataset.w);if(!w)return;
  closeWord();el.classList.add('on');
  const p=$('#wpanel');
  p.innerHTML=`<div class="wh"><b>${esc(w.en)}</b><span class="mu">${esc(w.tr)}</span><button class="round o wplay" aria-label="${t('defListen')}">${PLAY}</button><button class="wclose" aria-label="${t('wordClose')}">✕</button></div><p class="wdef">${displayDefinition(w.def)}</p>${starHTML(w)}<button class="pill story-forgot">${tx('I did not remember','Не вспомнил')}</button><div class="trrow"><button class="arrow wtr" aria-label="${t('translation')}">▾</button><span class="mu">${t('translation')}</span></div><div class="trword-box">${esc(w.ru)}</div>`;
  p.classList.add('on');
  p.querySelector('.wplay').onclick=()=>speak(w.en.replace(/^to\s+/,'')+'. '+spokenDefinition(w.def));
  p.querySelector('.wclose').onclick=closeWord;p.querySelector('.story-forgot').onclick=e=>{if(setStatus(w,'forgot','story')){e.target.disabled=true;toast(dueText(w))}};
  p.querySelector('.wtr').onclick=function(){this.classList.toggle('open');p.querySelector('.trword-box').classList.toggle('show')};
  p.scrollIntoView({block:'nearest',behavior:'smooth'});
}

(function(){
 const v=$('#stView');let gesture=null,timer=null,suppress=0;
 const clear=()=>{clearTimeout(timer);timer=null};
 v.addEventListener('pointerdown',e=>{if(e.button>0||storyRecording||storyPending)return;clear();gesture={x:e.clientX,y:e.clientY,id:e.pointerId,index:e.target.closest('[data-story-sentence]')?.dataset.storySentence};if(gesture.index!==undefined)timer=setTimeout(()=>{if(!gesture)return;suppress=Date.now()+1000;selectStorySentence(Number(gesture.index));gesture=null;openStoryCorrection()},550)});
 v.addEventListener('pointermove',e=>{if(gesture&&e.pointerId===gesture.id&&(Math.abs(e.clientX-gesture.x)>10||Math.abs(e.clientY-gesture.y)>10))clear()});
 v.addEventListener('pointerup',e=>{clear();const g=gesture;gesture=null;if(!g||e.pointerId!==g.id)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){suppress=Date.now()+500;goStory(dx<0?1:-1)}});
 v.addEventListener('pointercancel',()=>{clear();gesture=null});
 v.addEventListener('contextmenu',e=>{if(e.target.closest('[data-story-sentence]'))e.preventDefault()});
 v.addEventListener('click',e=>{if(Date.now()<suppress)return;const word=e.target.closest('.sw');if(word){stopStoryAudio();toggleWord(word);return}const el=e.target.closest('[data-story-sentence]');if(el)toggleStorySentence(Number(el.dataset.storySentence))});
 v.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;if(e.target.classList.contains('sw')){e.preventDefault();toggleWord(e.target);return}const el=e.target.closest('[data-story-sentence]');if(el){e.preventDefault();selectStorySentence(Number(el.dataset.storySentence));e.shiftKey?openStoryCorrection():toggleStorySentence(storySelected)}});
 $('#stPrev').onclick=()=>goStory(-1);$('#stNext').onclick=()=>goStory(1);
 $('#stTrBtn').onclick=function(){this.classList.toggle('open');$('#stTr').classList.toggle('show')};
 $('#stListen').onclick=toggleStoryListen;$('#stRecord').onclick=toggleStoryRecord;$('#stMine').onclick=playStoryMine;$('#stCorrect').onclick=openStoryCorrection;$('#stSettings').onclick=()=>{if(!storyRecording&&!storyPending)openStorySettings()};WFSpeech.subscribe(paintStoryControls);
})();


function showTab(k){
 clearVoiceUndo('free');  if(k!=='sentences')stopSentenceDrive();if(k!=='stories'){cancelStoryRecord();if(storyFilter==='passages'){storyFilter='all';storyLastId=null;stI=0}}PTAB=['drive','stories','books','write','sentences'].includes(k)?k:null;stopStoryAudio();stopCardRecording();if(k==='stories')renderStory();if(k==='drive')drivePaint();if(k==='sentences')renderSentencePractice();
  $('#practiceBack').classList.remove('book-back');delete $('#practiceBack').dataset.books;$('#practiceBack').textContent=tx('← Practice','← Практика');
  if(k==='books')window.WFReading?.books();
  $('#pTabs').hidden=!!PTAB;$('#practiceBack').hidden=!PTAB;
  if(k!=='drive'&&typeof driveStop==='function')driveStop();
  for(const [n,sel] of Object.entries({drive:'#drvCard',stories:'#stCard',books:'#bookCard',write:'#writeCard',sentences:'#sentenceCard'})){const el=$(sel);if(el)el.hidden=n!==PTAB}
  document.querySelectorAll('#pTabs button').forEach(b=>{const on=b.dataset.tab===k;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
}
$('#practiceBack').onclick=()=>{
 if(PTAB==='books'&&window.WFReading?.backToShelf?.())return;
 showTab($('#practiceBack').dataset.books?'books':null);
};
$('#pTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)showTab(b.dataset.tab)});
function renderFree(){
  if(PTAB==='books')window.WFReading?.books();if(PTAB==='sentences')renderSentencePractice();
  $('#practiceBack').textContent=PTAB==='books'&&window.WFReading?.backLabel?WFReading.backLabel():$('#practiceBack').dataset.books?tx('← Books','← Книги'):tx('← Practice','← Практика');
  for(const [id,title,desc] of [['drive',tx('Drive mode','Голосовая практика'),tx('Listen and answer aloud','Слушайте и отвечайте вслух')],['sentences',tx('My sentences','Мои предложения'),tx('Review and listen to saved sentences','Повторяйте и слушайте сохранённые предложения')],['stories',tx('Short stories','Короткие истории'),tx('Read stories with familiar words','Читайте истории со знакомыми словами')],['books',tx('Books, Films, TV shows','Книги, фильмы, сериалы'),tx('Passages and vocabulary coverage','Отрывки и процент знакомых слов')],['write',tx('Write a story','Напишите историю'),tx('Use words you have studied','Используйте изученные слова')]])$('#pTabs [data-tab="'+id+'"]').innerHTML=`<span><b>${title}</b><small>${desc}</small></span><span aria-hidden="true">›</span>`;
  $('#freeTitle').textContent=t('freeTitle');$('#freeSub').textContent=t('freeSub');
  $('#driveHint').textContent=tx('Say the word, “I don’t know”, or “pass”.','Назовите слово или скажите «I don’t know» / «pass», чтобы услышать ответ.');$('#audioSettingsBtn').textContent=tx('Audio settings','Настройки озвучки');$('#drvTitle').textContent=t('drvTitle');$('#drvDesc').textContent=t('drvDesc');drivePaint();
  $('#stTitle').textContent=t('stTitle');$('#stTrLbl').textContent=t('trStory');
  $('#stPrev').setAttribute('aria-label',t('stPrev'));$('#stNext').setAttribute('aria-label',t('stNext'));
  renderStory();
}

/* ---------- card creation and editing ---------- */
const clean=v=>v.replace(/[<>]/g,'').trim();
$('#audioSettingsBtn').onclick=openAudioSettings;
/* find the word (any form) in the sentence -> [before, hidden part, after]; *starred* text wins (irregular forms) */
function splitSentence(sent,stem){
  const star=/\*([^*]+)\*/.exec(sent);
  if(star)return [sent.slice(0,star.index),star[1],sent.slice(star.index+star[0].length)];
  const w=typeof stem==='object'?stem:{stem,en:'to '+stem};
  const m=WFStudy.wordMatches(sent,w)[0];if(!m)return null;
  const [root]=wordFormSplit(m[0],w);
  return [sent.slice(0,m.index),root,sent.slice(m.index+root.length)];
}
/* bold the Russian equivalent in the example translation unless the user already used *stars* */
function autoBold(tr,w){
  if(!tr||tr.includes('*'))return tr;
  for(const v of (w.ru||'').split(/[,;]/)){const s=v.trim().toLowerCase();if(s.length<4)continue;
    for(let n=Math.max(4,s.length-3);n>=4;n--){
      const m=new RegExp('(^|[^а-яё])('+s.slice(0,n)+'[а-яё]*)','i').exec(tr);
      if(m){const at=m.index+m[1].length;return tr.slice(0,at)+'*'+m[2]+'*'+tr.slice(at+m[2].length)}
      if(n===4)break}}
  return tr;
}
const exFields=()=>`<label>${t('fSent')}</label><textarea id="aSent" placeholder="${t('fSentPh')}"></textarea>
  <details class="add-more"><summary>${tx('Optional translations','Дополнительные переводы')}</summary><label for="nDefRu">${tx('Definition translation','Перевод определения')}</label><textarea id="nDefRu"></textarea>
  <div class="lblrow"><label for="aTr">${tx('Sentence translation','Перевод предложения')}</label><button type="button" class="pill" id="aBold" title="${t('boldHint')}" aria-label="${t('boldHint')}"><b>B</b></button></div>
  <textarea id="aTr"></textarea></details><div class="expreview" id="aPrev"></div><p class="serr" id="sErr"></p>`;
function wireEx(getW){
  const upd=()=>{const w=getW(),sent=clean($('#aSent').value),tr=clean($('#aTr').value);$('#sErr').textContent='';
    if(!sent){$('#aPrev').innerHTML='';return}
    const sp=w.stem?splitSentence(sent,w.stem):null;
    $('#aPrev').innerHTML=(sp?esc(sp[0])+'<u>'+esc(sp[1])+'</u>'+esc(sp[2]):`<span style="color:var(--wa)">${esc(t('needWordIn',w.stem||'…'))}</span>`)+(tr?'<br>'+md(esc(autoBold(tr,w))):'')};
  ['#aSent','#aTr'].forEach(s=>$(s).addEventListener('input',upd));
  $('#aBold').onclick=()=>{const ta=$('#aTr'),s=ta.selectionStart,e=ta.selectionEnd;if(s===e){$('#sErr').textContent=t('needSel');return}
    ta.setRangeText('*'+ta.value.slice(s,e)+'*',s,e,'end');upd();ta.focus()};
  return upd;
}
const sheetBtns=()=>`<div class="two"><button class="btn g" id="sCancel">${t('cancel')}</button><button class="btn" id="sSave">${t('save')}</button></div>`;
function openAddWord(prefill,block,example=null){
  const sh=$('#sheet'),last=Number.isInteger(block)&&t('blockNames')[block]?block:Math.max(0,t('blockNames').map((n,i)=>n?i:-1).filter(i=>i>=0).at(-1)??0);
  sh.innerHTML=`<h2>${t('addWordTitle')}</h2><label>${t('fWordEn')}</label><input id="nEn" autocomplete="off" autocapitalize="off" spellcheck="false"><label for="nRu">${tx('Word translation','Перевод слова')}</label><input id="nRu" lang="ru"><label>${t('fDef')}</label><textarea id="nDef"></textarea><label>${t('fSyn')}</label><input id="nSyn" autocapitalize="off"><label>${t('fBlock')}</label><select id="nBlock">${t('blockNames').map((n,i)=>n?`<option value="${i}"${i===last?' selected':''}>${esc(n)}</option>`:'').join('')}</select>${exFields()}${sheetBtns()}`;
  if(example){$('#aSent').value=example.text;$('#aTr').value=example.translation}
  sh.scrollTop=0;
  const getW=()=>({stem:clean($('#nEn').value).replace(/^to\s+/i,'').toLowerCase(),ru:$('#nRu').value});
  const upd=wireEx(getW);['#nEn','#nRu'].forEach(s=>$(s).addEventListener('input',upd));
  if(prefill){$(/[а-яё]/i.test(prefill)?'#nRu':'#nEn').value=prefill;upd()}
  $('#sSave').onclick=()=>{
    const en=clean($('#nEn').value),g=getW(),ru=clean($('#nRu').value),sent=clean($('#aSent').value),err=m=>{$('#sErr').textContent=m};
    if(!g.stem||!ru||!sent){err(t('errFill'));return}
    if(W.some(x=>x.stem===g.stem)){err(t('errDup'));return}
    const sp=splitSentence(sent,g.stem);if(!sp){err(t('needWordIn',g.stem));return}
    const w={id:'u'+(window.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),block:+$('#nBlock').value,syn:clean($('#nSyn').value).toLowerCase().split(/\s*,\s*/).filter(Boolean),
      en,tr:'',ru,def:clean($('#nDef').value),defRu:clean($('#nDefRu').value),stem:g.stem,ex:[[sp[0],sp[1],sp[2],autoBold(clean($('#aTr').value),{ru})]]};
    if(example?.source&&example.source!=='base'&&sent===clean(example.text)){
     w.ex[0][4]=null;w.ex[0][5]=w.id+':ex0:wfsource:'+example.source;
    }
    if(!saveUser(w))return;W.push(w);if(w.block===2){FAV.add(w.id);storeJSON('wf_favorites',[...FAV])}
    if(!SEL.has(w.block)){SEL.add(w.block);try{(globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_blocks',JSON.stringify([...SEL]));window.WFCloud?.changed?.('wf_blocks')}catch(e){}toast(t('toastBlockOn',t('blockNames')[w.block]))}
    else toast(t('toastWordAdded'));
    closeSheet();renderHome();renderBlocks();$('#bSearch').value='';renderSearch();
    if(example)toggleNext(w,true);else if(document.querySelector('.scr.on').id==='learn')NAV.learn.append(w);else NAV.learn.restart();
  };
  $('#sCancel').onclick=closeSheet;$('#ovl').classList.add('on');
}
function editorKokoroText(ctx,slot){const index=ctx.examples.findIndex(x=>x.key===slot);return clean(slot==='word'?($('#eEn')?.value??ctx.draft.en).replace(/^to\s+/i,'').toLowerCase():slot==='definition'?spokenDefinition($('#eDef')?.value??ctx.draft.def):($('#eSent'+index)?.value??ctx.examples[index]?.sentence??''))}
function editorAudioHTML(slot){return `<div class="editor-audio" data-editor-audio="${slot}"><button type="button" class="pill" data-editor-kokoro="${slot}">${tx('Generate audio','Создать озвучку')}</button><button type="button" class="pill" data-editor-restore-original="${slot}">${tx('Restore original audio','Восстановить оригинальную озвучку')}</button><span class="editor-audio-state" role="status"></span></div>`}
function editorSensePart(ctx){
 const text=($('#eDef')?.value??ctx.senses[ctx.sense].text).trim();
 return definitionParts(ctx.word).find(p=>p.text===text);
}
function editorAudioKey(ctx,slot){return slot==='word'?'w:'+ctx.word.id:slot==='definition'?(editorSensePart(ctx)?.key||'d:'+ctx.word.id+':sense:'+encodeURIComponent($('#eDef').value)):slot}
function editorOriginalSource(ctx,slot){
 const key=editorAudioKey(ctx,slot),row=ctx.examples.find(x=>x.key===slot),w=ctx.word;
 const text=slot==='word'?w.stem:slot==='definition'?editorSensePart(ctx)?.text||'':row?.original?.slice(0,3).join('')||'';
 return originalAudioSource(key,text,row?.original?.[4]);
}
const editorAudioTextKey=text=>String(text||'').trim().replace(/\s+/g,' ');
function editorPreviousText(ctx,slot){return slot==='word'?ctx.word.stem:slot==='definition'?editorSensePart(ctx)?.text||'':ctx.examples.find(row=>row.key===slot)?.original?.slice(0,3).join('')||''}
function editorTextChanged(ctx,slot){if(slot==='definition')return !editorSensePart(ctx);return editorAudioTextKey(editorPreviousText(ctx,slot))!==editorAudioTextKey(editorKokoroText(ctx,slot))}
function editorStagedAudio(ctx,slot){const entry=ctx.audio.get(slot);return entry&&editorAudioTextKey(entry.text)===editorAudioTextKey(editorKokoroText(ctx,slot))?entry:null}
function editorAudioURL(ctx,slot){const key=editorAudioKey(ctx,slot);const staged=editorStagedAudio(ctx,slot),removed=ctx.removedPersonalAudio.has(key);return (staged&&(staged.generated||!removed)?staged.url:null)||(!editorTextChanged(ctx,slot)?(!removed?REC[key]:null)||(!definitionAudioChanged(key,editorPreviousText(ctx,slot))?(!ctx.restoredOriginalAudio.has(key)?REC[generatedKey(key)]:null)||(!ctx.removedOriginalAudio.has(key)?editorOriginalSource(ctx,slot):null):null):null)}
function syncEditorAudio(){
 const ctx=CARD_EDITOR;if(!ctx||!$('#cardEditorForm'))return;
 const current=WFSpeech.current();
 $('#sheet').querySelectorAll('[data-editor-audio]').forEach(row=>{
  const slot=row.dataset.editorAudio,active=ctx.audioBusy&&ctx.audioSlot===slot;
  const key=editorAudioKey(ctx,slot),changed=editorTextChanged(ctx,slot),restored=ctx.restoredOriginalAudio.has(key),staged=editorStagedAudio(ctx,slot);
  const api=globalThis.WFKokoro,text=editorKokoroText(ctx,slot),cached=!!(api?.hasCached?.(text,WFSpeech.settings().kokoroVoice)||(!changed&&!restored&&!definitionAudioChanged(key,editorPreviousText(ctx,slot))&&REC[generatedKey(key)])||staged?.generated),gen=row.querySelector('[data-editor-kokoro]');
  gen.disabled=ctx.audioBusy||ctx.imagePending||ctx.saving||!text;gen.dataset.generated=String(cached);gen.textContent=active&&ctx.audioGenerating?tx('↻ Generating audio…','↻ Создаём озвучку…'):cached?tx('✓ Generate audio','✓ Создать озвучку'):tx('Generate audio','Создать озвучку');gen.title=tx('First use may require a model download (~110–150 MB).','При первом использовании может понадобиться загрузка модели (~110–150 МБ).');
  const restore=row.querySelector('[data-editor-restore-original]'),original=!changed&&editorOriginalSource(ctx,slot);
  restore.disabled=ctx.audioBusy||ctx.imagePending||ctx.saving||!original||restored||(!ctx.removedOriginalAudio.has(key)&&!REC[generatedKey(key)]&&!staged?.generated);
  row.querySelector('.editor-audio-state').textContent=active?tx('Generating audio…','Создаём озвучку…'):restored?tx('Original restored · Save to apply','Оригинал восстановлен · Сохранить'):staged?.generated?tx('Audio ready · Save to apply','Озвучка готова · Сохранить'):changed?tx('Previous audio detached','Прежняя озвучка отвязана'):cached?tx('✓ Generated audio available','✓ Озвучка доступна'):editorAudioURL(ctx,slot)?tx('Audio saved','Аудио сохранено'):'';

 });
 $('#sheet').querySelectorAll('#cardSettings,#addCardExample,#changeCardImage,#pasteCardImage,#searchCardImage,#removeCardImage,#resetCardImage,[data-delete-example],[data-confirm-delete],#editorImageGo,#editorImageResults button').forEach(button=>button.disabled=!!ctx.audioGenerating||ctx.imagePending||ctx.saving);
 $('#sSave').disabled=ctx.audioBusy||ctx.imagePending||ctx.saving;$('#sSave').textContent=ctx.saving?tx('Saving…','Сохраняем…'):t('save');
}
function stageEditorAudio(ctx,slot,blob,generated=false,cacheOnly=false,text=editorKokoroText(ctx,slot)){
 if(CARD_EDITOR!==ctx)return;
 const previous=ctx.audio.get(slot);if(previous)URL.revokeObjectURL(previous.url);
 if(generated)ctx.restoredOriginalAudio.delete(editorAudioKey(ctx,slot));else ctx.removedPersonalAudio.delete(editorAudioKey(ctx,slot));ctx.audio.set(slot,{blob,url:URL.createObjectURL(blob),generated,cacheOnly,text});syncEditorAudio();
}
function readEditorAudio(file){
 const extension=/\.(mp3|wav|m4a|ogg|webm|aac|flac)$/i.test(file.name||'');
 if(!(file.type.startsWith('audio/')||file.type==='video/webm'||(!file.type&&extension)))throw new Error(tx('Choose an audio file','Выберите аудиофайл'));
 if(!file.size)throw new Error(tx('The audio file is empty','Аудиофайл пуст'));
 if(file.size>20*1024*1024)throw new Error(tx('Choose an audio file smaller than 20 MB','Выберите аудиофайл меньше 20 МБ'));
 return new Blob([file],{type:file.type||'application/octet-stream'});
}

let editorKokoroPromise=null;
function editorKokoro(){
 if(!editorKokoroPromise)editorKokoroPromise=import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm').then(({KokoroTTS})=>KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'wasm'})).catch(e=>{editorKokoroPromise=null;throw e});
 return editorKokoroPromise;
}
const editorDialogueParts=text=>text.match(/^\s*A\s*:\s*([\s\S]+?)\s+B\s*:\s*([\s\S]+)$/i);
async function editorKokoroBlob(tts,text,voice){
 if(voice!=='dialogue')return (await tts.generate(text,{voice})).toBlob();
 const parts=editorDialogueParts(text);if(!parts)throw new Error('Use A: … B: … for dialogue');
 const a=await tts.generate(parts[1],{voice:'af_heart'}),b=await tts.generate(parts[2],{voice:'am_michael'});
 if(!(a.audio instanceof Float32Array)||!(b.audio instanceof Float32Array)||a.sampling_rate!==b.sampling_rate)throw new Error('Unsupported dialogue audio');
 const rate=a.sampling_rate;if(!Number.isFinite(rate)||rate<=0||!a.audio.length||!b.audio.length)throw new Error('Empty dialogue audio');
 const gap=Math.round(rate*.25),length=a.audio.length+gap+b.audio.length;
 const buffer=new ArrayBuffer(44+length*2),view=new DataView(buffer);
 const tag=(at,s)=>{for(let i=0;i<s.length;i++)view.setUint8(at+i,s.charCodeAt(i))};
 tag(0,'RIFF');view.setUint32(4,36+length*2,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);
 view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);tag(36,'data');view.setUint32(40,length*2,true);
 const write=(samples,start)=>{for(let i=0;i<samples.length;i++){const value=Math.max(-1,Math.min(1,samples[i]||0));view.setInt16(44+2*(start+i),Math.round(value*(value<0?32768:32767)),true)}};
 write(a.audio,0);write(b.audio,a.audio.length+gap);
 return new Blob([buffer],{type:'audio/wav'});
}
async function generateEditorKokoro(ctx,row,slot){
 if(CARD_EDITOR!==ctx||ctx.audioBusy||ctx.imagePending||ctx.saving)return;
 captureCardEditor();
 const text=editorKokoroText(ctx,slot);
 if(!text){toast(tx('Enter text first','Сначала введите текст'));return}
 const voice=globalThis.WFKokoro?.voiceFor(text,WFSpeech.settings().kokoroVoice)||WFSpeech.settings().kokoroVoice;
 const api=globalThis.WFKokoro;if(!api){toast(tx('Kokoro is unavailable','Kokoro недоступна'));return}
 const needsInstall=!api.ready()&&!api.hasCached?.(text,voice);if(needsInstall&&!confirm(tx('Generate audio with Kokoro? The first use requires downloading the generator to this device (~110–150 MB).','Озвучить через Kokoro? При первом использовании потребуется загрузка генератора на устройство (~110–150 МБ).')))return;
 stopCardRecording();WFSpeech.stop();ctx.audioBusy=true;ctx.audioGenerating=true;ctx.audioSlot=slot;syncEditorAudio();
 try{
  if(needsInstall)await api.prepare();const blob=await api.get(text,voice,()=>CARD_EDITOR===ctx);if(CARD_EDITOR!==ctx)return;
  if(!blob.size||blob.size>20*1024*1024)throw new Error('Invalid audio size');
  stageEditorAudio(ctx,slot,blob,true,false,text);WFSpeech.configure({engine:'kokoro'});
 }catch(e){if(CARD_EDITOR===ctx)toast(tx('Kokoro could not generate audio. Check internet or upload a file.','Kokoro не смог озвучить текст. Проверьте интернет или загрузите файл.'))}
 finally{if(CARD_EDITOR===ctx){ctx.audioGenerating=false;ctx.audioBusy=false;ctx.audioSlot=null;syncEditorAudio()}}
}

function bindEditorAudio(ctx){
 $('#sheet').querySelectorAll('[data-editor-audio]').forEach(row=>{
  const slot=row.dataset.editorAudio;
  row.querySelector('[data-editor-kokoro]').onclick=()=>generateEditorKokoro(ctx,row,slot);
  row.querySelector('[data-editor-restore-original]').onclick=()=>{
   if(ctx.audioBusy||ctx.imagePending||ctx.saving||editorTextChanged(ctx,slot)||!editorOriginalSource(ctx,slot))return;
   const key=editorAudioKey(ctx,slot),entry=ctx.audio.get(slot);WFSpeech.stop();
   if(entry?.generated){URL.revokeObjectURL(entry.url);ctx.audio.delete(slot)}
   ctx.removedOriginalAudio.delete(key);ctx.restoredOriginalAudio.add(key);syncEditorAudio();
  };
 });$('#cardEditorForm').addEventListener('input',e=>{if(e.target.matches('#eEn,#eDef,.editor-sentence')){if(WFSpeech.current()?.key?.startsWith('editor:'))WFSpeech.stop();syncEditorAudio()}});syncEditorAudio();
}
WFSpeech.subscribe(()=>syncEditorAudio());
globalThis.WFKokoro?.subscribe?.(()=>{syncEditorAudio();refreshLines()});

const newExampleKey=id=>id+':example:'+(window.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));
function editorSenses(w){
 return definitionPages(w).map((text,i)=>({text,originalText:text,ru:definitionTranslation(w,i),credit:w.definitionCredits?.[i]||(!i?w.definitionCredit:null)}));
}
function packEditorSenses(ctx){
 const rows=ctx.senses;
 ctx.draft.def=rows.map(r=>r.text.trim()).join(' || ');
 ctx.draft.defRu=rows.map(r=>r.ru.trim()).join(' || ');
 ctx.draft.definitionCredits=rows.map(r=>r.credit||null);
 ctx.draft.definitionCredit=rows[0].credit||null;
}
function selectEditorSense(ctx,i,focus=false){
 const active=ctx.senses[ctx.sense];
 if(active&&ctx.audio.has('definition'))ctx.audio.set(active,ctx.audio.get('definition'));
 ctx.audio.delete('definition');
 ctx.sense=i;
 const row=ctx.senses[i];
 if(ctx.audio.has(row)){ctx.audio.set('definition',ctx.audio.get(row));ctx.audio.delete(row)}
 packEditorSenses(ctx);
 drawCardEditor();
 if(focus)$('#eDef').focus();
}
function addEditorSense(ctx,candidate){
 if(ctx.audioBusy||ctx.imagePending||ctx.saving)return;
 captureCardEditor();
 const text=candidate?.def?.trim()||'';
 const existing=ctx.senses.findIndex(r=>r.text.trim().toLowerCase()===text.toLowerCase());
 if(existing>=0){selectEditorSense(ctx,existing,true);if(text)toast(tx('Already in this card','Уже есть в карточке'));return}
 const blank=ctx.senses.findIndex(r=>!r.text.trim()&&!r.ru.trim());
 const row={text,ru:'',credit:candidate?.credit};
 if(blank>=0)Object.assign(ctx.senses[blank],row);else ctx.senses.push(row);
 selectEditorSense(ctx,blank>=0?blank:ctx.senses.length-1,!candidate);
}
function bindSenseEditor(ctx){
 for(const [id,delta] of [['sensePrev',-1],['senseNext',1]])$('#'+id).onclick=()=>{
  if(ctx.audioBusy||ctx.imagePending||ctx.saving)return;
  captureCardEditor();selectEditorSense(ctx,ctx.sense+delta);
 };
 $('#senseAdd').onclick=()=>addEditorSense(ctx);
 $('#senseRemove').onclick=()=>{$('#senseConfirm').hidden=false};
 $('#senseCancel').onclick=()=>{$('#senseConfirm').hidden=true};
 $('#senseDelete').onclick=()=>{
  if(ctx.audioBusy||ctx.imagePending||ctx.saving)return;
  captureCardEditor();
  const entry=ctx.audio.get('definition');if(entry)URL.revokeObjectURL(entry.url);
  ctx.audio.delete('definition');ctx.senses.splice(ctx.sense,1);
  if(!ctx.senses.length)ctx.senses.push({text:'',ru:''});
  selectEditorSense(ctx,Math.min(ctx.sense,ctx.senses.length-1));
 };
}
function captureCardEditor(){
 const ctx=CARD_EDITOR;if(!ctx||!$('#cardEditorForm'))return;
 for(const [id,key] of [['eEn','en'],['eTr','tr'],['eRu','ru']])ctx.draft[key]=$('#'+id).value;
 const row=ctx.senses[ctx.sense];row.text=$('#eDef').value;row.ru=$('#eDefRu').value;
 packEditorSenses(ctx);
 ctx.draft.syn=$('#eSyn').value.split(',').map(s=>s.trim()).filter(Boolean);ctx.draft.block=Number($('#eBlock').value);
 ctx.examples.forEach((row,i)=>{row.sentence=$('#eSent'+i).value;row.translation=$('#eSentTr'+i).value});
 ctx.scroll=$('#sheet').scrollTop;
}
function openCardEditor(scr,word=null,focusIndex){
 if(CARD_EDITOR?.audioGenerating||CARD_EDITOR?.saving)return;
 if(CARD_EDITOR&&CARD_EDITOR.scr!==scr&&closeSheet()===false)return;
 const w=word||NAV[scr]?.cur?.();if(!w){toast(t('toastNoCard'));return}
 stopCardRecording();WFSpeech.stop();
 CARD_EDITOR={scr,word:w,backToMenu:$('#sheet').classList.contains('card-popover'),menuBackToEditor:false,draft:{...w,def:irregularDefinitionParts(w.def).visible,syn:[...(w.syn||[])]},examples:w.ex.map((x,i)=>({key:exampleKey(w,i),original:x.slice(),sentence:x.slice(0,3).join(''),translation:x[3]||''})),scroll:0,imageVersion:0,imagePending:false,audio:new Map(),removedPersonalAudio:new Set(),restoredOriginalAudio:new Set(),removedOriginalAudio:new Set(Array.isArray(w.removedOriginalAudio)?w.removedOriginalAudio:[]),audioBusy:false,audioSlot:null,saving:false};
 CARD_EDITOR.senses=editorSenses(CARD_EDITOR.draft);
 const active=document.getElementById(scr)?.querySelector('.wc')?.activeDefinitionKey?.();
 CARD_EDITOR.sense=Math.max(0,definitionParts(w).findIndex(p=>p.key===active));
 drawCardEditor(focusIndex);
}
function drawCardEditor(focusIndex){
 const ctx=CARD_EDITOR;if(!ctx)return;restoreSheet();const sh=$('#sheet');stopCardRecording();WFSpeech.stop();sh.classList.add('card-editor-sheet');
 const trash='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>';
 sh.innerHTML=`<div class="editor-heading"><h2>${t('editTitle')}</h2><button type="button" class="pill" id="cardSettings">‹ ${tx('Menu','Меню')}</button></div>
 <form id="cardEditorForm" class="editor-card" novalidate>
 <div id="editorImage">${cardImageHTML(ctx.draft)||`<div class="editor-image-empty">${tx('Add an illustration','Добавьте картинку')}</div>`}<button type="button" id="changeCardImage" class="editor-image-pick" title="${tx('Choose image','Выбрать картинку')}" aria-label="${tx('Choose image','Выбрать картинку')}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-5 5 6"/><path d="M17 5v6M14 8h6"/></svg></button></div>
 <div class="editor-image-actions"><button type="button" class="pill" id="pasteCardImage" title="Ctrl+V / ⌘V">${tx('Paste photo','Вставить фото')}</button><button type="button" class="pill" id="removeCardImage" ${!cardImage(ctx.draft)?'hidden':''}>${tx('Remove','Убрать')}</button>${WORD_ART[ctx.word.id]?`<button type="button" class="pill" id="resetCardImage">${tx('Original','Исходная')}</button>`:''}</div>
 <div id="editorImageSearch" hidden><div class="editor-image-backdrop" data-image-close></div><section class="editor-image-dialog" role="dialog" aria-modal="true" aria-label="${tx('Choose image','Выбрать картинку')}"><div class="editor-image-dialog-head"><button type="button" class="pill" id="editorImageClose" aria-label="${tx('Close','Закрыть')}">✕</button><span class="mu">${tx('Wikimedia Commons','Wikimedia Commons')}</span><button type="button" class="pill" id="editorImageGallery">${tx('Choose from gallery','Выбрать из галереи')}</button></div><div class="two"><input id="editorImageQuery" aria-label="${tx('Image search query','Запрос для поиска картинки')}" placeholder="${tx('Search images','Поиск картинки')}"><button type="button" class="pill" id="editorImageGo">${tx('Search','Поиск')}</button></div><div class="editor-image-query-hints" id="editorImageHints"></div><p class="mu" id="editorImageSearchStatus" role="status"></p><div class="editor-media-results" id="editorImageResults"></div></section></div><p class="mu" id="editorImageCredit"></p><input type="file" id="cardImageFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden><p class="serr" id="imageError" role="status"></p>
 <div class="editor-word"><input id="eEn" aria-label="${t('fWord')}" placeholder="${t('fWord')}" class="editor-word-input" autocomplete="off" autocapitalize="off" spellcheck="false"><input id="eTr" aria-label="${t('fTr')}" placeholder="${t('fTr')}">${editorAudioHTML("word")}</div>
 <div class="editor-word-translation"><label for="eRu">${tx('Word translation','Перевод слова')}</label><textarea id="eRu" class="editor-translation" rows="2" lang="ru" dir="auto"></textarea></div>
 <div class="editor-definition">
 <div class="sense-tools"><button type="button" class="pill" id="sensePrev" aria-label="${tx('Previous meaning','Предыдущее значение')}" ${ctx.sense?'':'disabled'}>‹</button><strong aria-live="polite">${tx('Meaning','Значение')} ${ctx.sense+1} / ${ctx.senses.length}</strong><button type="button" class="pill" id="senseNext" aria-label="${tx('Next meaning','Следующее значение')}" ${ctx.sense===ctx.senses.length-1?'disabled':''}>›</button><button type="button" class="pill" id="senseRemove" aria-label="${tx('Remove definition','Удалить определение')}">${trash}</button></div>
 <div id="senseConfirm" hidden>${tx('Remove this definition and its translation?','Удалить это определение и его перевод?')}<div class="translation-actions"><button type="button" class="pill" id="senseCancel">${tx('Cancel','Отмена')}</button><button type="button" class="pill" id="senseDelete">${tx('Remove','Удалить')}</button></div></div>
 <textarea id="eDef" aria-label="${t('fDef')}" placeholder="${t('fDef')}" class="editor-definition-input"></textarea><textarea id="eDefRu" aria-label="${tx('Definition translation','Перевод определения')}" placeholder="${tx('Definition translation','Перевод определения')}" class="editor-translation"></textarea>${editorTranslationHTML("definition")}${editorAudioHTML("definition")}<button type="button" class="pill" id="senseAdd">＋ ${tx("Add definition","Добавить определение")}</button><button type="button" class="pill" id="editorFindDefinition">${tx('Find definition','Найти определение')}</button><div id="editorDefinitionStatus" class="mu" role="status">${definitionCreditHTML(ctx.senses[ctx.sense].credit)}</div><div id="editorDefinitionChoices"></div></div>
 <details class="editor-extra"><summary>${tx('Block and synonyms','Блок и синонимы')}</summary><input id="eSyn" aria-label="${t('fSyn')}" placeholder="${t('fSyn')}" autocapitalize="off"><label for="eBlock">${t('fBlock')}</label><select id="eBlock">${t('blockNames').map((n,i)=>`<option value="${i}">${n}</option>`).join('')}</select></details>
 <div class="editor-examples">${ctx.examples.map((row,i)=>`<section class="ex editor-example" data-example-row="${i}"><div class="editor-example-heading"><label for="eSent${i}">${tx('Example','Пример')} ${i+1}</label><button type="button" class="editor-delete" data-delete-example="${i}" aria-label="${tx('Delete example','Удалить пример')} ${i+1}" title="${tx('Delete example','Удалить пример')}">${trash}</button></div><textarea id="eSent${i}" class="editor-sentence" autocapitalize="sentences" spellcheck="false" placeholder="${t('fSentPh')}"></textarea><textarea id="eSentTr${i}" aria-label="${t('translation')}" placeholder="${t('translation')}" class="editor-translation"></textarea>${editorTranslationHTML(i)}${editorAudioHTML(row.key)}<div class="editor-delete-confirm" hidden role="alert"><p>${tx('Delete this example?','Удалить этот пример?')}</p><div class="two"><button type="button" class="pill" data-cancel-delete="${i}">${t('cancel')}</button><button type="button" class="pill danger" data-confirm-delete="${i}">${tx('Delete','Удалить')}</button></div></div></section>`).join('')}</div>
 <button type="button" class="btn g editor-add" id="addCardExample">+ ${t('menuAdd')}</button>
 <details class="editor-extra" id="cardHistoryPanel" hidden><summary>${tx('Text history','История текста')}</summary><div id="cardHistoryEntries"></div></details>
 <div class="editor-footer"><div class="editor-duplicates" id="editorDuplicates" hidden></div><p class="serr" id="sErr" role="alert"></p>${sheetBtns()}</div></form>`;
 for(const [id,key] of [['eEn','en'],['eTr','tr'],['eRu','ru']])$('#'+id).value=ctx.draft[key]||'';
 $('#eDef').value=ctx.senses[ctx.sense].text;$('#eDefRu').value=ctx.senses[ctx.sense].ru;
 bindSenseEditor(ctx);
 $('#eSyn').value=(ctx.draft.syn||[]).join(', ');$('#eBlock').value=ctx.draft.block;
 ctx.examples.forEach((row,i)=>{$('#eSent'+i).value=row.sentence;$('#eSentTr'+i).value=row.translation});
 scheduleTextAreaFit();
 $('#cardEditorForm').onsubmit=e=>{e.preventDefault();saveCardEditor()};$('#sSave').type='submit';$('#sSave').disabled=ctx.imagePending;$('#sCancel').type='button';$('#sCancel').onclick=closeSheet;
 $('#cardSettings').hidden=ctx.scr==='blocks';$('#cardSettings').onclick=()=>{ctx.menuBackToEditor=true;openCardMenu(ctx.scr,true)};bindEditorAudio(ctx);bindDefinitionLookup(ctx);bindEditorTranslations(ctx);
 $('#addCardExample').onclick=()=>{captureCardEditor();ctx.examples.push({key:newExampleKey(ctx.word.id),original:null,sentence:'',translation:''});drawCardEditor(ctx.examples.length-1)};
 sh.querySelectorAll('[data-delete-example]').forEach(b=>b.onclick=()=>{sh.querySelectorAll('.editor-delete-confirm').forEach(el=>el.hidden=true);const row=b.closest('.editor-example');row.querySelector('.editor-delete-confirm').hidden=false;row.querySelector('[data-confirm-delete]').focus({preventScroll:true})});
 sh.querySelectorAll('[data-cancel-delete]').forEach(b=>b.onclick=()=>{const row=b.closest('.editor-example');row.querySelector('.editor-delete-confirm').hidden=true;row.querySelector('[data-delete-example]').focus({preventScroll:true})});
 sh.querySelectorAll('[data-confirm-delete]').forEach(b=>b.onclick=()=>{captureCardEditor();ctx.examples.splice(Number(b.dataset.confirmDelete),1);drawCardEditor()});
 const versions=cardHistoryRead().filter(v=>v.id===ctx.word.id),historyPanel=$('#cardHistoryPanel'),historyList=$('#cardHistoryEntries');
 historyPanel.hidden=!versions.length;
 for(const v of versions){const row=document.createElement('div');row.className='card-history-entry';const title=document.createElement('small');title.textContent=new Date(v.at).toLocaleString()+' · '+(v.source==='sync'?tx('Sync','Синхронизация'):tx('Edit','Правка'));const preview=document.createElement('p');preview.textContent=v.text.en+' — '+v.text.def;const load=document.createElement('button');load.type='button';load.className='pill';load.textContent=tx('Load text','Загрузить текст');load.onclick=()=>{if(ctx.saving||ctx.audioBusy||ctx.imagePending||ctx.audioGenerating)return;if(!confirm(tx('Load this earlier text into the editor? Unsaved text will be replaced; nothing is saved until Save.','Загрузить прежний текст в редактор? Несохранённый текст будет заменён; изменения применятся только после сохранения.')))return;captureCardEditor();const {ex,...fields}=v.text;Object.assign(ctx.draft,fields,{syn:[...fields.syn]});ctx.senses=editorSenses(ctx.draft);ctx.sense=0;const current=new Map(ctx.word.ex.map((x,i)=>[exampleKey(ctx.word,i),x]));ctx.examples=ex.map((x,i)=>({key:x[5]||ctx.word.id+':ex'+i,original:current.get(x[5])?.slice()||null,sentence:x.slice(0,3).join(''),translation:x[3]||''}));for(const entry of ctx.audio.values())if(entry.url)URL.revokeObjectURL(entry.url);ctx.audio.clear();ctx.removedPersonalAudio.clear();ctx.restoredOriginalAudio.clear();drawCardEditor()};row.append(title,preview,load);historyList.append(row)}
 bindEditorImageSearch(ctx);
 $('#removeCardImage').onclick=()=>{captureCardEditor();ctx.imageVersion++;ctx.imagePending=false;ctx.draft.image='';ctx.draft.noSuggestedArt=true;delete ctx.draft.imageCredit;drawCardEditor()};
 if($('#resetCardImage'))$('#resetCardImage').onclick=()=>{captureCardEditor();ctx.imageVersion++;ctx.imagePending=false;delete ctx.draft.image;delete ctx.draft.imageCredit;drawCardEditor()};
 const loadImage=async getFile=>{
  if(CARD_EDITOR!==ctx||ctx.imagePending||ctx.saving||ctx.audioBusy||ctx.audioGenerating)return;
  const version=++ctx.imageVersion;ctx.imagePending=true;syncEditorAudio();$('#imageError').textContent=tx('Loading image…','Загружаем картинку…');if(!$('#editorImageSearch').hidden)$('#editorImageSearchStatus').textContent=$('#imageError').textContent;
  try{const file=await getFile();if(CARD_EDITOR!==ctx||version!==ctx.imageVersion)return;
   const image=await readCardImage(file);if(CARD_EDITOR!==ctx||version!==ctx.imageVersion)return;captureCardEditor();ctx.draft.image=image;delete ctx.draft.imageCredit;ctx.imagePending=false;if($('#cardEditorForm'))drawCardEditor()}
  catch(e){if(CARD_EDITOR===ctx&&version===ctx.imageVersion){ctx.imagePending=false;if($('#cardEditorForm')){syncEditorAudio();$('#imageError').textContent=e.message;if(!$('#editorImageSearch').hidden)$('#editorImageSearchStatus').textContent=e.message}}}
 };
 $('#cardImageFile').onchange=e=>{const f=e.target.files[0];if(f)return loadImage(()=>f)};
 $('#cardEditorForm').pasteImage=file=>loadImage(()=>file);
 $('#pasteCardImage').onclick=()=>loadImage(clipboardCardImage);
 $('#ovl').classList.add('on');sh.scrollTop=ctx.scroll;
 if(Number.isInteger(focusIndex)){const input=$('#eSent'+focusIndex);if(input){input.focus({preventScroll:true});input.closest('.editor-example').scrollIntoView?.({block:'nearest'})}}
}

// Prefer a concrete, photographable scene for common abstract or ambiguous verbs.
function visualImageQuery(word,definition=''){
 const head=String(word||'').trim().replace(/^to\s+/i,'').toLowerCase();
 const scenes={open:'opening door',close:'closing door',merge:'two rivers joining',attempt:'person climbing rock',maintain:'mechanic repairing machine',persuade:'people talking',consider:'person thinking',decide:'person choosing options',avoid:'person avoiding obstacle',improve:'person practicing skill',prepare:'preparing food',discover:'person exploring cave',notice:'person looking binoculars',share:'people sharing food',take:'hand taking object',give:'person giving gift',get:'person receiving parcel',set:'setting table',run:'person running',make:'person making craft',go:'person walking',come:'person arriving',turn:'turning steering wheel',pick:'picking fruit','pick up':'person picking up object','look up':'person looking up dictionary','give up':'person quitting race','figure out':'person solving puzzle','put off':'calendar postponed appointment','carry out':'person working project','find out':'person investigating','take off':'airplane taking off','put on':'person putting on coat','turn on':'hand switching on light','turn off':'hand switching off light'};
 // When the definition indicates a different concrete sense, avoid an unrelated preset.
 if(head==='open'&&/box|container|package/i.test(definition))return 'opening box';
 if(head==='merge'&&/company|business/i.test(definition))return 'business handshake';
 if(head==='run'&&/business|company|manage/i.test(definition))return 'business manager office';
 return Object.hasOwn(scenes,head)?scenes[head]:head;
}
function imageSearchScore(page,term){
 const info=page.imageinfo?.[0]||{},title=String(page.title||'').toLowerCase(),tokens=term.toLowerCase().split(/[^a-z0-9]+/).filter(x=>x.length>2),hits=tokens.filter(x=>title.includes(x)).length;
 const photographic=/\.(jpe?g|webp)$/i.test(title),unhelpful=/\b(map|logo|flag|diagram|chart|stamp|signature|coat of arms|screenshot|document|page scan)\b/i.test(title);
 return hits*5+(photographic?2:0)+(info.width>=640&&info.height>=400?1:0)-(unhelpful?15:0);
}
function bindEditorImageSearch(ctx){
 const panel=$('#editorImageSearch'),query=$('#editorImageQuery'),go=$('#editorImageGo'),results=$('#editorImageResults'),status=$('#editorImageSearchStatus'),toggle=$('#changeCardImage');
 $('#editorImageCredit').textContent=ctx.draft.imageCredit?.title?[ctx.draft.imageCredit.title,ctx.draft.imageCredit.author,ctx.draft.imageCredit.license].filter(Boolean).join(' · '):'';
 const more=document.createElement('button');more.type='button';more.className='btn g editor-image-more';more.textContent=tx('More images','Ещё картинки');more.hidden=true;results.after(more);
 let searchRun=0,continuation=null,activeTerm='',seen=new Set(),busy=false;
 const valid=()=>CARD_EDITOR===ctx&&panel.isConnected;
 const allowedImage=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/i.test(u.hostname)}catch(e){return false}};
 const plainMeta=value=>{const el=document.createElement('template');el.innerHTML=String(value||'');return (el.content.textContent||'').trim().slice(0,180)};
 const licenseOK=license=>/^(public domain|cc0|pdm|cc by(?:-sa)? [1-4](?:\.\d)?(?:\s|$))/i.test(license);
 async function search(append=false){
  if(!valid()||ctx.imagePending||ctx.audioBusy||ctx.saving)return;
  const term=query.value.trim();if(!term)return;
  if(append&&(!continuation||busy||term!==activeTerm))return;
  if(!append){activeTerm=term;continuation=null;seen=new Set();results.replaceChildren()}
  const run=++searchRun;busy=true;go.disabled=true;more.disabled=true;more.hidden=true;
  status.textContent=tx('Searching Openverse…','Поиск в Openverse…');
  const params=new URLSearchParams({q:term,page_size:'20',page:String(append?continuation:1),license:'cc0,pdm,by,by-sa',category:'photograph,illustration',mature:'false'});
  try{
   const response=await fetch('https://api.openverse.org/v1/images/?'+params,{credentials:'omit',referrerPolicy:'no-referrer'});if(!response.ok)throw new Error('Search failed: '+response.status);
   const data=await response.json();if(!valid()||run!==searchRun)return;
   continuation=Array.isArray(data.results)&&data.results.length&&Number(data.page)<Number(data.page_count)?Number(data.page)+1:null;
   const pages=(Array.isArray(data.results)?data.results:[]).filter(r=>r&&!r.mature&&['cc0','pdm','by','by-sa'].includes(r.license)&&(!['by','by-sa'].includes(r.license)||r.creator)&&allowedImage(r.url)).map(r=>({pageid:r.id,title:String(r.title||term),imageinfo:[{url:r.url,thumburl:allowedImage(r.thumbnail)?r.thumbnail:r.url,width:r.width,height:r.height,size:r.filesize,mime:'image/'+(r.filetype||'jpeg'),descriptionurl:allowedImage(r.foreign_landing_url)?r.foreign_landing_url:'',extmetadata:{LicenseShortName:{value:r.license==='pdm'?'Public domain':r.license==='cc0'?'CC0':'CC '+r.license.toUpperCase()+' '+(r.license_version||'4.0')},Artist:{value:String(r.creator||'')}}}]})).sort((a,b)=>imageSearchScore(b,term)-imageSearchScore(a,term));
   for(const page of pages){
    const info=page.imageinfo[0],license=info.extmetadata.LicenseShortName.value,author=plainMeta(info.extmetadata.Artist.value);
    if(!licenseOK(license)||seen.has(page.pageid)||!allowedImage(info.thumburl||info.url))continue;
    if(info.width&&info.height&&Math.max(info.width,info.height)<400)continue;
    seen.add(page.pageid);
    const url=info.thumburl||info.url,button=document.createElement('button'),img=document.createElement('img'),label=document.createElement('small');
    button.type='button';img.src=url;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.alt=page.title.replace(/^File:/,'');label.textContent=img.alt+' · '+license+(info.width?' · '+info.width+'×'+info.height:'');button.append(img,label);
    button.onclick=async()=>{
     if(!valid()||ctx.imagePending||ctx.audioBusy||ctx.saving)return;
     captureCardEditor();const version=++ctx.imageVersion;ctx.imagePending=true;syncEditorAudio();status.textContent=tx('Downloading high-quality image…','Загрузка качественной картинки…');
     try{
      // Prefer a small-enough original; otherwise keep the 1280px rendition.
      const source=allowedImage(info.url)&&info.size>0&&info.size<=12*1024*1024&&Math.max(info.width||0,info.height||0)<=2200?info.url:url;
      let blob;for(const candidate of new Set([source,url,info.url])){if(!allowedImage(candidate))continue;try{const response=await fetch(candidate,{credentials:'omit',referrerPolicy:'no-referrer'});if(response.ok){const b=await response.blob();if(/^image\/(jpeg|png|webp|gif)$/.test(b.type)){blob=b;break}}}catch(_){}}if(!blob)throw new Error('Image source does not permit direct download');const image=await readCardImage(blob);
      if(!valid()||version!==ctx.imageVersion)return;
      captureCardEditor();ctx.draft.image=image;ctx.draft.imageCredit={title:img.alt,author,license,source:info.descriptionurl||''};ctx.imagePending=false;drawCardEditor();
     }catch(e){if(valid()&&version===ctx.imageVersion){ctx.imagePending=false;syncEditorAudio();status.textContent=tx('Could not download image from this provider. Try another result or upload a file.','Не удалось загрузить картинку. Выберите другую или загрузите файл.')}}};
    results.append(button);
   }
   status.textContent=results.childElementCount?tx(results.childElementCount+' images · choose one',results.childElementCount+' картинок · выберите одну'):tx('No suitable images on this page. Try More images or another query.','Нет подходящих картинок на этой странице. Нажмите «Ещё картинки» или измените запрос.');
  }catch(e){if(valid()&&run===searchRun)status.textContent=tx('Openverse unavailable or request limit reached. Try again later.','Поиск недоступен. Проверьте подключение к интернету.')}
  finally{if(valid()&&run===searchRun){busy=false;go.disabled=false;more.disabled=false;more.hidden=!continuation}}
 }
 const close=()=>{if(ctx.imagePending)return false;panel.hidden=true;toggle.focus({preventScroll:true});return true};panel.closeImagePicker=close;
 const open=()=>{
  if(ctx.imagePending||ctx.audioBusy||ctx.saving)return;panel.hidden=false;
  const head=($('#eEn').value||ctx.word.en).trim().replace(/^to\s+/i,''),term=visualImageQuery(head,$('#eDef').value),hints=$('#editorImageHints');
  hints.replaceChildren();for(const candidate of new Set([term,head].filter(Boolean))){const b=document.createElement('button');b.type='button';b.className='pill';b.textContent=candidate;b.onclick=()=>{query.value=candidate;search()};hints.append(b)}
  if(!query.value||query.dataset.headword!==head){query.dataset.headword=head;query.value=term;search()}else if(!results.childElementCount&&!busy)search();
 };
 toggle.onclick=open;$('#editorImage').onclick=e=>{if(!e.target.closest('button,a'))open()};$('#editorImageClose').onclick=close;panel.querySelector('[data-image-close]').onclick=close;$('#editorImageGallery').onclick=()=>$('#cardImageFile').click();
 more.onclick=()=>search(true);go.onclick=()=>search();query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search()}};
}
async function clipboardCardImage(){
  let items;
  try{items=await navigator.clipboard.read()}
  catch{throw new Error(tx('Clipboard unavailable. Try Ctrl+V, ⌘V or choose from gallery.','Нет доступа к буферу. Попробуйте Ctrl+V, ⌘V или выберите фото из галереи.'))}
  for(const item of items){
   const type=item.types.find(t=>['image/png','image/jpeg','image/webp','image/gif'].includes(t));
   if(type)return item.getType(type);
  }
  throw new Error(tx('Copy an image, not its link.','Скопируйте саму картинку, а не ссылку на неё.'));
}
function openStudyImage(root,w,file){
 if(!root.isConnected||!root.closest('.scr.on')||$('#ovl').classList.contains('on'))return;
 if($('#sheet').classList.contains('card-popover'))closeSheet();
 stopCardRecording();root.studyAudio?.cancelQueue();WFSpeech.stop();
 const sh=$('#sheet');
 sh.innerHTML=`<section id="studyImage"><h2>${tx('Card image','Картинка карточки')}</h2>
  <div class="study-image-preview"></div>
  <input hidden type="file" id="studyImageFile" accept="image/png,image/jpeg,image/gif,image/webp">
  <div class="two"><button class="btn g" id="studyPaste">${tx('Paste image','Вставить из буфера')}</button>
  <button class="btn g" id="studyChoose">${tx('Choose file','Выбрать файл')}</button></div>
  <button class="pill" id="studyRemove">${tx('Remove image','Убрать картинку')}</button>
  <p class="mu" role="status"></p>${sheetBtns()}</section>`;
 const box=$('#studyImage'),preview=box.querySelector('.study-image-preview'),status=box.querySelector('[role=status]');
 const input=$('#studyImageFile'),paste=$('#studyPaste'),choose=$('#studyChoose'),remove=$('#studyRemove'),save=$('#sSave');
 let draft=cardImage(w),busy=false,changed=false;
 const active=()=>box.isConnected&&$('#ovl').classList.contains('on')&&root.isConnected;
 function draw(){
  preview.innerHTML=draft?cardImageHTML(changed?{...w,image:draft,imageCredit:null}:w):'';
  if(!draft)preview.textContent=tx('Paste with Ctrl+V or ⌘V, or choose an image.','Вставьте картинку через Ctrl+V, ⌘V или выберите файл.');
  paste.disabled=choose.disabled=remove.disabled=busy;
  remove.hidden=!draft;save.disabled=busy||!changed;
 }
 async function load(get){
  if(busy||!active())return;
  busy=true;status.textContent=tx('Loading image…','Загружаем картинку…');draw();
  try{
   const image=await readCardImage(await get());
   if(!active())return;
   draft=image;changed=true;status.textContent='';
  }catch(e){if(active())status.textContent=e.message}
  finally{busy=false;if(active())draw()}
 }
 box.pasteImage=f=>load(()=>f);
 paste.onclick=()=>load(clipboardCardImage);
 choose.onclick=()=>input.click();
 input.onchange=()=>{const f=input.files[0];input.value='';if(f)box.pasteImage(f)};
 remove.onclick=()=>{draft='';changed=true;status.textContent='';draw()};
 save.onclick=()=>{
  if(!active()||!changed||busy||!W.includes(w))return;
  const next={...w,image:draft,noSuggestedArt:!draft};delete next.imageCredit;
  if(!saveUser(next)){status.textContent=tx('Image could not be saved','Не удалось сохранить картинку');return}
  Object.assign(w,next);delete w.imageCredit;
  document.querySelectorAll('.wc').forEach(card=>{
   if(card.studyWord!==w)return;
   card.querySelector(':scope > .art')?.remove();
   card.querySelector('.card-tools').insertAdjacentHTML('afterend',cardImageHTML(w));
  });
  closeSheet();toast(t('toastCardSaved'));
 };
 $('#sCancel').onclick=closeSheet;$('#ovl').classList.add('on');sh.scrollTop=0;draw();
 if(file)box.pasteImage(file);
}
document.addEventListener('paste',e=>{
 if(e.defaultPrevented||document.querySelector('dialog[open]'))return;
 const modal=$('#ovl').classList.contains('on');
 const form=modal?$('#studyImage')||$('#cardEditorForm'):null;
 const card=!modal&&document.querySelector('.scr.on .wc:not(.leaving)');
 if(!form?.pasteImage&&(modal||!card?.studyWord||e.target.closest?.('input,textarea,[contenteditable=true]')))return;
 const data=e.clipboardData;
 const file=Array.from(data?.files||[]).find(f=>f.type.startsWith('image/'))||
  Array.from(data?.items||[]).find(x=>x.kind==='file'&&x.type.startsWith('image/'))?.getAsFile();
 if(!file)return;
 e.preventDefault();if(form)form.pasteImage(file);else openStudyImage(card,card.studyWord,file);
});
async function readCardImage(file){
 if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type))throw new Error(tx('Choose a JPG, PNG, WebP or GIF image','Выберите картинку JPG, PNG, WebP или GIF'));
 if(file.size>12*1024*1024)throw new Error(tx('Choose an image smaller than 12 MB','Выберите картинку меньше 12 МБ'));
 const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error(tx('Could not read the image','Не удалось прочитать картинку')));r.readAsDataURL(file)});
 const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error(tx('Could not open the image','Не удалось открыть картинку')));image.src=data});
 const scale=Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/webp',.92);
}

function editorDuplicateMatches(w,stem){return W.filter(x=>x.id!==w.id&&String(x.stem||x.en||'').replace(/^to\s+/i,'').trim().toLowerCase()===stem)}
function editorMergeDraft(ctx,other){
 for(const item of editorSenses(other)){
  if(!item.text)continue;
  const match=ctx.senses.find(r=>r.text.toLowerCase()===item.text.toLowerCase());
  if(!match)ctx.senses.push(item);else if(!match.ru)match.ru=item.ru;
 }
 ctx.senses=ctx.senses.filter(r=>r.text||r.ru||ctx.senses.length===1);
 ctx.sense=Math.max(0,Math.min(ctx.sense,ctx.senses.length-1));
 packEditorSenses(ctx);
 for(const k of ['tr','ru'])if(!String(ctx.draft[k]||'').trim()&&other[k])ctx.draft[k]=other[k];
 ctx.draft.syn=[...new Set([...(ctx.draft.syn||[]),...(other.syn||[])])];
 const seen=new Set(ctx.examples.map(x=>clean(x.sentence).toLowerCase()));
 for(const row of other.ex||[]){const sentence=row.slice(0,3).join('');const k=clean(sentence).toLowerCase();if(!k||seen.has(k)||!splitSentence(sentence,clean(ctx.draft.en).replace(/^to\s+/i,'').toLowerCase()))continue;seen.add(k);ctx.examples.push({key:newExampleKey(ctx.word.id),original:null,sentence,translation:row[3]||''})}
}
function showEditorDuplicates(ctx,stem,matches){
 const panel=$('#editorDuplicates'),names=t('blockNames');
 $('#sErr').textContent=tx('Other cards contain this word. Choose how to save.','Это слово есть в других карточках. Выберите способ сохранения.');
 panel.hidden=false;
 panel.innerHTML=`<div class="dup-title">${tx('Matching cards','Совпадающие карточки')} · ${matches.length}</div><div class="dup-list">${matches.map((w,i)=>`<details><summary><b>${esc(w.en)}</b><span>${esc(names[w.block]||'')} · ${esc(t('st_'+status(w)))}</span></summary><p>${esc(w.ru||'')}</p><p>${displayDefinition(w.def||'')}</p>${(w.ex||[]).map(x=>`<p class="mu">${esc(x.slice(0,3).join(''))}</p>`).join('')}<button type="button" class="pill" data-dup-copy="${i}">${tx('Add meanings / examples to this draft','Добавить значения и примеры в текущую')}</button></details>`).join('')}</div><div class="dup-actions"><button type="button" class="pill" id="dupKeep">${tx('Save separately','Сохранить отдельно')}</button><button type="button" class="pill" id="dupSearch">${tx('Find in vocabulary','Найти в словаре')}</button></div><p class="mu">${tx('Copying does not delete cards or transfer progress or audio.','Копирование не удаляет карточки и не переносит прогресс или записи.')}</p>`;
 panel.querySelector('#dupKeep').onclick=()=>{ctx.duplicateApproved=stem;saveCardEditor()};
 panel.querySelectorAll('[data-dup-copy]').forEach(button=>button.onclick=()=>{captureCardEditor();const other=matches[Number(button.dataset.dupCopy)];if(!other)return;editorMergeDraft(ctx,other);drawCardEditor();toast(tx('Content added to draft. Save to keep it.','Содержимое добавлено в черновик. Сохраните изменения.'))});
 panel.querySelector('#dupSearch').onclick=()=>{if(!confirm(tx('Open vocabulary? Unsaved edits in this card will be discarded.','Открыть словарь? Несохранённые изменения этой карточки будут потеряны.')))return;if(closeSheet()===false)return;clearVocabBulk();VOCAB_BLOCK=null;go('blocks');$('#bSearch').value=stem;renderBlocks();renderSearch()};
 panel.scrollIntoView?.({block:'nearest'});
}

async function saveCardEditor(){
 const ctx=CARD_EDITOR;if(!ctx||ctx.imagePending||ctx.audioBusy||ctx.saving)return;captureCardEditor();
 const error=(message,field)=>{$('#sErr').textContent=message;field?.focus();return false};
 const w=ctx.word,en=clean(ctx.draft.en),stem=en.replace(/^to\s+/i,'').toLowerCase();
 if(!stem)return error(t('errFill'),$('#eEn'));
 const seenSenses=new Set();
 for(const [i,row] of ctx.senses.entries()){
  const key=clean(row.text).toLowerCase();
  if(!key&&!row.ru.trim())continue;
  const message=!key?tx('Enter the definition first','Сначала введите определение'):key.includes('||')||row.ru.includes('||')?tx('Use Add definition instead of ||','Разделите значения кнопкой «Добавить определение»'):seenSenses.has(key)?tx('Duplicate definition','Это определение уже есть'):'';
  if(message){selectEditorSense(ctx,i);return error(message,$('#eDef'))}
  seenSenses.add(key);
 }
 const matches=editorDuplicateMatches(w,stem);if(matches.length&&ctx.duplicateApproved!==stem){showEditorDuplicates(ctx,stem,matches);return}$('#editorDuplicates').hidden=true;
 const retained=ctx.senses.filter(row=>clean(row.text));
 const kept=retained.length?retained:[{text:'',ru:''}];
 packEditorSenses({draft:ctx.draft,senses:kept});
 const next={...ctx.draft,en,stem,tr:clean(ctx.draft.tr),ru:clean(ctx.draft.ru),def:clean(ctx.draft.def),defRu:clean(ctx.draft.defRu||''),syn:ctx.draft.syn.map(s=>clean(s).toLowerCase()).filter(Boolean),ex:[]};
 for(const [i,row] of ctx.examples.entries()){
  const sentence=clean(row.sentence),sp=splitSentence(sentence,stem);
  if(!sentence)return error(t('errFill'),$('#eSent'+i));
  if(!sp)return error(t('needWordIn',stem),$('#eSent'+i));
  // Text edits, whitespace changes and A/B formatting never change the example's identity.
  next.ex.push([...sp,autoBold(clean(row.translation),next),editorTextChanged(ctx,row.key)?null:row.original?.[4]||null,row.key]);
 }
 const destinations=new Map([['word','w:'+w.id],...ctx.examples.map((row,i)=>[row.key,exampleKey(next,i)])]);
 const oldParts=definitionParts(w),newParts=definitionParts(next),copies=[],senseEntries=[];
 // Single definitions use d:id, multiple definitions use text-based keys.
 // Migrate the surviving clips in the same transaction that removes obsolete keys.
 const dropped=oldParts.filter(p=>!newParts.some(n=>n.key===p.key&&n.text===p.text)).map(p=>p.key);
 for(const [i,p] of newParts.entries()){
  const old=oldParts.find(o=>o.text===p.text),row=kept[i];
  const staged=ctx.audio.get(row===ctx.senses[ctx.sense]?'definition':row);
  if(old&&old.key!==p.key){
   if(ctx.removedOriginalAudio.has(old.key))ctx.removedOriginalAudio.add(p.key);
   if(REC[old.key])copies.push([old.key,p.key]);
   if(REC[generatedKey(old.key)]&&!ctx.restoredOriginalAudio.has(old.key))copies.push([generatedKey(old.key),generatedKey(p.key)]);
  }
  if(p.text&&staged&&!staged.cacheOnly&&editorAudioTextKey(staged.text)===editorAudioTextKey(spokenDefinition(p.text)))senseEntries.push([staged.generated?generatedKey(p.key):p.key,staged.blob]);
 }
 const changedSlots=[...destinations.keys()].filter(slot=>editorTextChanged(ctx,slot));
 const changedKeys=changedSlots.map(slot=>destinations.get(slot));
 if(oldParts.length===1&&newParts.length===1&&oldParts[0].text!==newParts[0].text)changedKeys.push(oldParts[0].key);
 next.removedOriginalAudio=[...new Set([...ctx.removedOriginalAudio,...changedKeys])].filter(key=>[...destinations.values(),...newParts.map(p=>p.key)].includes(key));
 const entries=[...ctx.audio].filter(([slot,entry])=>destinations.has(slot)&&editorStagedAudio(ctx,slot)===entry&&!entry.cacheOnly&&(entry.generated||!ctx.removedPersonalAudio.has(destinations.get(slot)))).map(([slot,entry])=>[entry.generated?generatedKey(destinations.get(slot)):destinations.get(slot),entry.blob]);
 entries.push(...senseEntries);
 const changedWithAudio=oldParts.some(p=>!newParts.some(n=>n.text===p.text)&&(REC[p.key]||REC[generatedKey(p.key)]||originalAudioSource(p.key,p.text)))||changedSlots.some(slot=>{const key=destinations.get(slot);return editorOriginalSource(ctx,slot)||REC[key]||REC[generatedKey(key)]||ctx.audio.has(slot)});
 const previous=USERW;if(!saveUser(next))return;
 const personalDeletes=[...new Set([...ctx.removedPersonalAudio].filter(key=>[...destinations.values()].includes(key)).concat(dropped,dropped.map(generatedKey),changedKeys,changedKeys.map(generatedKey),[...ctx.restoredOriginalAudio].map(generatedKey)))];
  if(entries.length||personalDeletes.length||copies.length){
  ctx.saving=true;$('#cardEditorForm').inert=true;$('#cardSettings').disabled=true;syncEditorAudio();
  try{
   for(const [from,to] of copies)if(!entries.some(([key])=>key===to)){
    const blob=await WFAudio.get(from);if(!blob)throw Error('Missing recording');entries.push([to,blob]);
   }
   await WFAudio.putMany(entries,personalDeletes);for(const [key] of entries)if(!key.startsWith("kokoro:")&&!copies.some(([,to])=>to===key))window.dispatchEvent(new CustomEvent("wf:voice-save",{detail:key}))
  }catch(e){if(storeJSON(UKEY,previous))USERW=previous;ctx.saving=false;$('#cardEditorForm').inert=false;$('#cardSettings').disabled=false;syncEditorAudio();$('#sErr').textContent=tx('Audio could not be saved. Your draft is still here; try again.','Не удалось сохранить аудио. Черновик сохранён в этом окне — попробуйте ещё раз.');return}
  ctx.saving=false;for(const key of personalDeletes){if(REC[key])URL.revokeObjectURL(REC[key]);delete REC[key]}for(const [key,blob] of entries){if(REC[key])URL.revokeObjectURL(REC[key]);REC[key]=URL.createObjectURL(blob)}
 }
 const keep=new Set(next.ex.map((_,i)=>exampleKey(next,i))),deleted=w.ex.map((_,i)=>exampleKey(w,i)).filter(key=>!keep.has(key)),discard=[...deleted,...deleted.map(generatedKey)];
 if(!Object.hasOwn(next,'image'))delete w.image;
 if(!Object.hasOwn(next,'imageCredit'))delete w.imageCredit;
 migrateDefinitionFavorites(w,kept);Object.assign(w,next);ctx.saved=true;closeSheet();redrawCards();renderHome();renderBlocks();renderSearch();toast(changedWithAudio?tx('Saved. Audio for changed text was detached.','Сохранено. Озвучка изменённого текста отвязана.'):t('toastCardSaved'));
 for(const key of discard){if(REC[key]){URL.revokeObjectURL(REC[key]);delete REC[key]}}
 updateRecordingCount();if(discard.length)WFAudio.remove(discard).catch(()=>{});
}
$('#createBlockBtn').onclick=()=>openAddWord(undefined,VOCAB_BLOCK??2);
document.addEventListener('click',e=>{if(MORE&&!KEEP_MORE&&!e.composedPath().some(n=>n.classList?.contains('more-menu')||n.classList?.contains('more-tray')||n.classList?.contains('moreBtn')))closeMore();const edit=e.target.closest('[data-edit-card]');if(edit){const scr=edit.closest('.scr.on')?.id;if(!['learn','review'].includes(scr))return;closeMore();if(document.querySelector('#sheet.card-popover')&&CARD_MENU===scr){closeSheet();return}stopCardRecording();WFSpeech.stop();if(CARD_EDITOR?.scr===scr&&$('#ovl').classList.contains('on'))openCardMenu(scr,true);else openCardMenu(scr);return}if(document.querySelector('#sheet.card-popover')&&!e.composedPath().includes($('#sheet')))closeSheet()});
$('#ovl').addEventListener('click',e=>{if(e.target.id==='ovl')closeSheet()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&($('#ovl').classList.contains('on')||$('#sheet').classList.contains('card-popover'))){e.preventDefault();window.WordFlowHandleBack();applyStudyControls()}});

function applyLang(){
  applyStudyControls();
  document.documentElement.lang=LANG;globalThis.WFProfiles?.render?.();globalThis.WFCloud?.render?.();globalThis.WFPWA?.render?.();renderProfileData();
  document.querySelectorAll('.langToggle').forEach(b=>b.textContent=LANG==='en'?'RU':'EN');
  paintThemeControls();
  $('#lprev').setAttribute('aria-label',t('prevCard'));$('#rprev').setAttribute('aria-label',t('prevCard'));for(const p of ['l','r'])$('#'+p+'more').setAttribute('aria-label',tx('Quick settings and audio','Быстрые настройки и озвучка'));buildNav();renderHome();renderBlocks();renderFree();
  NAV.learn&&NAV.learn.redraw&&NAV.learn.redraw();
  NAV.review&&NAV.review.redraw&&NAV.review.redraw();
}
document.querySelectorAll('.langToggle').forEach(b=>b.onclick=()=>{LANG=LANG==='en'?'ru':'en';try{(globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_lang',LANG)}catch(e){}applyLang()});

go('home');applyLang();
initLocalFeatures();


function starHTML(w,inline=false){return `<button type="button" class="favorite" data-favorite="${w.id}" aria-pressed="${FAV.has(w.id)}" aria-label="${tx('My words','Мои слова')}">${inline?favoriteIcon:FAV.has(w.id)?'★':'☆'}</button>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-favorite]');if(!b)return;e.stopPropagation();const id=b.dataset.favorite,next=new Set(FAV);next.has(id)?next.delete(id):next.add(id);if(!storeJSON('wf_favorites',[...next]))return;FAV=next;document.querySelectorAll('[data-favorite]').forEach(el=>{const on=FAV.has(el.dataset.favorite);if(!el.querySelector('svg'))el.textContent=on?'★':'☆';el.setAttribute('aria-pressed',on)});renderHome();renderBlocks()});
function formatDue(s){return WFStudy.intervalLabel(s.due,LANG==='ru'?'ru-RU':'en-US')}
function dueText(w){const s=state(w);if(s.masteredAt)return tx('Learned · no more reviews','Выучено · повторений больше не будет');if(s.learnPending)return tx('In Learn','На изучении');return !s.seen?tx('New word','Новое слово'):tx('Next review: ','Следующее повторение: ')+new Date(s.due).toLocaleDateString(LANG==='ru'?'ru-RU':'en-GB',{day:'numeric',month:'long',year:'numeric'})+' · '+formatDue(s)}
function updateRecordingCount(){$('#cnt').textContent=Object.keys(REC).filter(k=>!k.endsWith(':c')&&!k.startsWith('kokoro:')&&!k.startsWith('archive:library:')).length;refreshLines()}
function initLocalFeatures(){
 try{const theme=JSON.parse(devicePrefStorage().getItem('wf_theme'));if(theme==='dark'||theme==='light')document.documentElement.dataset.theme=theme}catch(e){}
 L.en.emptyReview='No reviews due now. Words return on their scheduled dates.';L.ru.emptyReview='Сейчас нет слов к повторению. Они появятся в назначенный день.';
 WFAudio.all({activeOnly:true}).then(rows=>{for(const [key,blob] of rows)registerRecording(key,blob);updateRecordingCount();syncEditorAudio();aheadLoaded=true;scheduleAhead();}).catch(()=>toast(tx('Audio storage is unavailable on this device','Хранилище аудио недоступно на этом устройстве')));
 initWriting();showTab(PTAB);
}

/* Writing practice is local and finite; word detection is not a grammar grade. */
function initWriting(){
 const box=document.createElement('div');box.className='card write-card';box.id='writeCard';$('#free').append(box);
 let draft={text:'',ids:[]},archive=[],writeRun=0,writeSuggestion=null,writeAudioBusy=false,writeAudioCancel=false,writeAudioStatus='';let difficulty=practiceRead('wf_write_difficulty','mixed'),usedOrder=practiceRead('wf_write_word_order',[]);if(!['easy','medium','hard','mixed','mediumhard'].includes(difficulty))difficulty='mixed';if(!Array.isArray(usedOrder))usedOrder=[];
 try{const d=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_story_draft'));if(d&&typeof d.text==='string'&&Array.isArray(d.ids))draft=d;const a=JSON.parse((globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_stories'));if(Array.isArray(a))archive=a}catch(e){}
 if(!usedOrder.length&&draft.ids.length){usedOrder=[...new Set(draft.ids)];storeJSON('wf_write_word_order',usedOrder)}
 function eligible(){return pool().filter(w=>state(w).seen)}
 function select(){const stats=practiceRead('wf_drive_difficulty',{}),words=eligible().filter(w=>{const d=practiceDifficulty(w,stats);return difficulty==='mixed'||difficulty==='mediumhard'&&d!=='easy'||d===difficulty});const last=new Map(usedOrder.map((id,i)=>[id,i]));const picked=practiceShuffle(words).sort((a,b)=>(last.get(a.id)??-1)-(last.get(b.id)??-1)).slice(0,6).map(w=>w.id);usedOrder=[...usedOrder.filter(id=>!picked.includes(id)),...picked].slice(-10000);storeJSON('wf_write_word_order',usedOrder);return picked}
 function persist(){const ok=storeJSON('wf_story_draft',draft);$('#writeSaved').textContent=ok?tx('Saved on this device · no cloud sync','Сохранено на устройстве · без синхронизации'):tx('Not saved — keep this page open','Не сохранено — не закрывайте страницу');return ok}
 function usedIds(){const text=draft.text.toLowerCase();return draft.ids.filter(id=>{const w=W.find(w=>w.id===id);return w&&WFStudy.containsWord(text,w)})}
 function paint(){const used=usedIds(),remaining=draft.ids.filter(id=>!used.includes(id));const label=id=>esc(W.find(w=>w.id===id)?.stem||id);
 const available=eligible().filter(w=>{const d=practiceDifficulty(w);return difficulty==='mixed'||difficulty==='mediumhard'&&d!=='easy'||d===difficulty});$('#writeAvailable').textContent=tx('Available for practice: ','Доступно для практики: ')+available.length;
 $('#writeWords').innerHTML=remaining.slice(0,3).map(id=>`<span class="pill">${label(id)}</span>`).join('');
 $('#writeUsed').innerHTML=used.length?tx('Used: ','Использовано: ')+used.map(id=>label(id)+`<span class="cnt" title="${tx('times in your text','раз в вашем тексте')}">${WFStudy.countWord(draft.text,W.find(w=>w.id===id))}</span>`).join(', '):'';
 $('#writeProgress').textContent=draft.ids.length?`${used.length} / ${draft.ids.length} · `+tx('Word matches only; meaning and grammar are not checked.','Проверяется наличие слов, а не смысл и грамматика.'):(W.some(w=>state(w).seen)?tx('No words for this difficulty in the selected blocks. Change difficulty or blocks.','Нет слов выбранной сложности в этих блоках. Измените сложность или блоки.'):tx('Learn some words first, then return here.','Сначала познакомьтесь со словами, затем вернитесь сюда.'));
 $('#writeFinish').disabled=!draft.text.trim();
 }
 async function generateWriteAudio(rows){const api=globalThis.WFKokoro;if(!api||writeAudioBusy||api.isBusy())return;const voice=storyVoice(),raw=[...new Set(rows.flatMap(storyAudioTexts))],texts=raw.filter(t=>api.eligible(t));if(!texts.length){writeAudioStatus=tx('No English audio to generate','Нет английского текста для озвучки');paintWriteAudio();return}if(!api.ready()&&texts.some(t=>!api.hasCached(t,voice))&&!confirm(tx('Download Kokoro (~110–150 MB) and generate story audio?','Скачать Kokoro (~110–150 МБ) и озвучить истории?')))return;writeAudioBusy=true;writeAudioCancel=false;writeAudioStatus=tx('Preparing Kokoro…','Подготовка Kokoro…');paintWriteAudio();WFSpeech.stop();const estimate=progressEstimator(),off=api.subscribe(()=>{const b=api.status().batch;if(b){writeAudioStatus=b.done+' / '+b.total+' · '+progressPercent(b.done,b.total)+'%'+etaText(estimate(b.started,b.done,b.total));paintWriteAudio()}});try{if(!api.ready()&&texts.some(t=>!api.hasCached(t,voice)))await api.prepare();if(!writeAudioCancel)await api.generateMissing(texts,voice,'auto');writeAudioStatus=writeAudioCancel?tx('Stopped · completed audio saved','Остановлено · готовое аудио сохранено'):tx('Audio ready','Озвучка готова')+' · '+texts.length+(raw.length>texts.length?' · '+tx('Skipped: ','Пропущено: ')+(raw.length-texts.length):'')}catch(e){writeAudioStatus=writeAudioCancel?tx('Stopped','Остановлено'):String(e.message||e)}finally{off();writeAudioBusy=false;paintWriteAudio()}}
 function paintWriteAudio(){const api=globalThis.WFKokoro,voice=storyVoice();const status=$('#writeAudioStatus');if(!status)return;status.textContent=writeAudioStatus;$('#writeAudioAll').disabled=writeAudioBusy||!api||!personalStoryRows().length;$('#writeAudioStop').hidden=!writeAudioBusy;box.querySelectorAll('[data-write-transfer]').forEach(b=>{const row=personalStoryRows().find(s=>String(s.id)===b.dataset.writeTransfer);b.disabled=writeAudioBusy||!row||!api||api.isBusy()||!api.hasAnyCached(storyAudioTexts(row))});box.querySelectorAll('[data-write-audio]').forEach(b=>{const row=personalStoryRows().find(s=>String(s.id)===b.dataset.writeAudio);const ready=row&&api&&storyAudioTexts(row).every(t=>api.hasCached(t,voice));b.disabled=writeAudioBusy||!api;b.textContent=ready?tx('✓ Audio ready','✓ Озвучка готова'):tx('Generate Kokoro','Озвучить Kokoro')})}
 function draw(){writeRun++;writeSuggestion=null;box.innerHTML=`<h2 style="margin-top:0">${tx('Write a story','Напиши историю')}</h2><p class="mu">${tx('Use the suggested words. New words appear as you write; up to 6 per story.','Используйте предложенные слова. По мере написания появляются следующие; до 6 слов на историю.')}</p><label class="write-difficulty"><span>${tx('Word difficulty','Сложность слов')}</span><select id="writeDifficulty">${[['mixed','Mixed','Вперемешку'],['mediumhard','Medium + hard','Средние + сложные'],['easy','Easy','Лёгкие'],['medium','Medium','Средние'],['hard','Hard','Сложные']].map(([v,en,ru])=>`<option value="${v}" ${v===difficulty?'selected':''}>${tx(en,ru)}</option>`).join('')}</select></label><p class="mu" id="writeAvailable"></p><div class="write-words" id="writeWords"></div><label for="writeText" class="mu">${tx('Your story','Ваша история')}</label><textarea id="writeText" ${keyboardHintAttrs(true)}></textarea><p class="write-used" id="writeUsed"></p><p class="mu" id="writeProgress"></p><p class="write-status" id="writeSaved"></p><button class="pill" id="writeCheck" type="button">${tx('Check text','Проверить текст')}</button><button class="pill" id="writeApply" type="button" hidden>${tx('Apply correction','Принять исправление')}</button><p class="mu" id="writeCheckStatus" role="status"></p><div class="two"><button class="btn g" id="writeNew">${tx('New task','Новое задание')}</button><button class="btn" id="writeFinish">${tx('Save story','Сохранить историю')}</button></div><div class="write-audio-tools"><button type="button" class="pill" id="writeAudioAll">${tx('Generate all stories · Kokoro','Озвучить все истории · Kokoro')}</button><button type="button" class="pill" id="writeAudioStop" hidden>${tx('Stop','Стоп')}</button></div><p class="mu" id="writeAudioStatus" role="status"></p><div id="writeArchive"></div>`;
 $('#writeText').value=draft.text;
 $('#writeDifficulty').onchange=e=>{difficulty=e.target.value;storeJSON('wf_write_difficulty',difficulty);if(!draft.text.trim()){draft.ids=select();persist();paint()}else toast(tx('Difficulty applies to the next task.','Сложность применится к следующему заданию.'))};
 $('#writeText').oninput=()=>{draft.text=$('#writeText').value;writeRun++;writeSuggestion=null;$('#writeApply').hidden=true;$('#writeCheckStatus').textContent='';persist();paint()};
 $('#writeCheck').onclick=async()=>{const text=draft.text.trim(),run=++writeRun,el=$('#writeCheckStatus');if(!text||!globalThis.WFGrammar)return;try{let fallback=false;const result=await WFGrammar.check(text,event=>{if(event.stage==='fallback')fallback=true});if(run!==writeRun||!el.isConnected||draft.text.trim()!==text)return;writeSuggestion=result===text?null:result;$('#writeApply').hidden=!writeSuggestion;el.textContent=writeSuggestion?tx('Suggested: ','Предлагаемое исправление: ')+result:tx('No correction suggested. Review the text yourself.','Исправлений не предложено. Проверьте текст самостоятельно.');if(fallback)el.textContent+=tx(' · Basic rules (AI unavailable)',' · Базовые правила (ИИ недоступен)')}catch(e){if(el.isConnected)el.textContent=e?.name==='TimeoutError'?tx('29 s limit reached','Лимит 29 с'):tx('Check failed','Проверка не удалась')}};
 $('#writeApply').onclick=()=>{if(writeSuggestion===null)return;$('#writeText').value=writeSuggestion;$('#writeText').dispatchEvent(new Event('input'))};
 $('#writeNew').onclick=()=>{if(draft.text.trim()&&!confirm(tx('Replace this draft? Saved stories will remain.','Заменить этот черновик? Сохранённые истории останутся.')))return;draft={text:'',ids:select()};persist();draw()};
 $('#writeFinish').onclick=()=>{const used=usedIds();if(!draft.text.trim())return;if(writeSuggestion!==null&&!confirm(tx('Save without accepting the correction?','Сохранить без принятия исправления?')))return;if(!appendPersonalStory(draft.text,used))return;archive=personalStoryRows();draft={text:'',ids:select()};persist();draw();toast(tx('Story saved in My stories','История сохранена в Моих историях'))};
 const ar=$('#writeArchive');archive=personalStoryRows();archive.forEach(item=>{const d=document.createElement('details'),head=document.createElement('summary'),body=document.createElement('p');head.textContent=new Date(item.id).toLocaleString(LANG==='ru'?'ru-RU':'en-US');body.textContent=item.text;body.style.whiteSpace='pre-wrap';const gen=document.createElement('button'),listen=document.createElement('button');gen.type=listen.type='button';gen.className=listen.className='pill';gen.dataset.writeAudio=String(item.id);gen.onclick=()=>generateWriteAudio([item]);listen.textContent=tx('▶ Listen · Kokoro','▶ Слушать · Kokoro');listen.onclick=()=>{if(writeAudioBusy)return;const cur=WFSpeech.current();if(cur?.key==='story:full'){cur.paused?WFSpeech.resume():WFSpeech.pause();return}playStory(item)};const ex=document.createElement('button'),del=document.createElement('button');ex.type=del.type='button';ex.className=del.className='pill';ex.dataset.writeTransfer=del.dataset.writeTransfer=String(item.id);ex.textContent=tx('Export audio','Экспорт озвучки');del.textContent=tx('Delete audio','Удалить озвучку');const status=msg=>{writeAudioStatus=msg;paintWriteAudio()};ex.onclick=async()=>{if(writeAudioBusy)return;ex.disabled=del.disabled=true;await exportStoryAudio([item],status);paintWriteAudio()};del.onclick=async()=>{if(writeAudioBusy)return;ex.disabled=del.disabled=true;await deleteStoryAudio(item,status);paintWriteAudio()};d.append(head,body,gen,listen,ex,del);ar.append(d)});$('#writeAudioAll').onclick=()=>generateWriteAudio(personalStoryRows());$('#writeAudioStop').onclick=()=>{writeAudioCancel=true;globalThis.WFKokoro?.cancelBatch();globalThis.WFKokoro?.cancelPrepare?.()};paint();paintWriteAudio();
 }
 function refresh(){const rows=personalStoryRows(),changed=JSON.stringify(rows)!==JSON.stringify(archive);archive=rows;if(!draft.text.trim()&&!draft.ids.length){draft.ids=select();if(draft.ids.length)persist()}if(changed)draw();else{paint();paintWriteAudio()}}
 draw();refresh();document.addEventListener('wf:practice',refresh);document.querySelectorAll('.langToggle').forEach(b=>b.addEventListener('click',draw));
}

for(const id of ['lprev','rprev']){$('#'+id).title=tx('Previous card · Ctrl + Z / Shift + ←','Предыдущая карточка · Ctrl + Z / Shift + ←');$('#'+id).setAttribute('aria-keyshortcuts','Control+Z Shift+ArrowLeft')}






window.WFReading?.restoreSources?.();
