const $=s=>document.querySelector(s);
function esc(s){return s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
function md(s){return s.replace(/\*(.+?)\*/g,'<b>$1</b>')}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');setTimeout(()=>e.classList.remove('on'),1800)}
let saved=[];
/* progress: word status new -> learning (swiped left / "show again") -> known (swiped right / "got it") */
const PKEY='wf_progress';
let PROG={};try{PROG=JSON.parse(localStorage.getItem(PKEY)||'{}')}catch(e){}
const status=w=>PROG[w.id]||'new';
/* user changes (edited cards, added examples, added words) are kept in localStorage */
const UKEY='wf_user_words';
let USERW={};try{USERW=JSON.parse(localStorage.getItem(UKEY)||'{}')}catch(e){}
function saveUser(w){USERW[w.id]=JSON.parse(JSON.stringify(w,(k,v)=>typeof v==='string'&&v.startsWith('data:')?undefined:v));try{localStorage.setItem(UKEY,JSON.stringify(USERW))}catch(e){}}
Object.values(USERW).forEach(u=>{const i=W.findIndex(x=>x.id===u.id);
  if(i>=0){const o=W[i];u.ex=u.ex.map(x=>{const orig=o.ex.find(y=>y[0]+y[1]+y[2]===x[0]+x[1]+x[2]);const r=x.slice(0,4);if(orig&&orig[4])r[4]=orig[4];return r});W[i]=u}
  else W.push(u)});
let OPEN=new Set();   // expanded blocks on the Blocks screen
let SEL=new Set();try{const a=JSON.parse(localStorage.getItem('wf_blocks')||'null');if(Array.isArray(a))SEL=new Set(a.filter(i=>i>=0&&i<t('blockNames').length))}catch(e){}
if(!SEL.size)SEL=new Set(t('blockNames').map((_,i)=>i));
const MASKS=['blur','bar','blank','first','dots'];
let MASK='blur';try{const m=localStorage.getItem('wf_mask');if(MASKS.includes(m))MASK=m}catch(e){}
const pool=()=>W.filter(w=>SEL.has(w.block));          // words of the selected blocks
const queueFor=mode=>pool().filter(w=>mode==='learn'?status(w)==='new':status(w)!=='new');
function setStatus(w,s){PROG[w.id]=s;try{localStorage.setItem(PKEY,JSON.stringify(PROG))}catch(e){}renderHome();renderBlocks()}
function go(id){if(id!=='free'&&typeof driveStop==='function')driveStop();document.querySelectorAll('.scr').forEach(s=>s.classList.toggle('on',s.id===id));document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===id));if((id==='learn'||id==='review')&&NAV[id]&&NAV[id].restart)NAV[id].restart();$('main').scrollTop=0}
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)go(g.dataset.go)});
document.querySelectorAll('.themeToggle').forEach(b=>b.onclick=()=>{const r=document.documentElement;const dark=(r.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark';r.dataset.theme=dark?'light':'dark'});

let VOICE=null;
function pickVoice(){try{const vs=speechSynthesis.getVoices().filter(v=>/^en[-_]/i.test(v.lang));
  for(const p of [/natural|neural|online/i,/google.*us|samantha|aria|jenny|ava|allison/i,/en[-_]us/i]){const v=vs.find(v=>p.test(v.name+' '+v.lang));if(v){VOICE=v;return}}
  VOICE=vs[0]||null}catch(e){}}
try{speechSynthesis.onvoiceschanged=pickVoice;pickVoice()}catch(e){}
function speak(text){try{const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.9;if(VOICE)u.voice=VOICE;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){toast(t('toastNoTTS'))}}
const PLAY='<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
const MIC='<svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 003-3V6a3 3 0 00-6 0v5a3 3 0 003 3z"/><path d="M6 11a6 6 0 0012 0M12 19v3" stroke="currentColor" stroke-width="2" fill="none"/></svg>';

function dictate(btn,onText){
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!R){toast(t('toastNoSpeech'));return}
  const r=new R();r.lang='en-US';r.interimResults=false;
  r.onresult=e=>onText(e.results[0][0].transcript);
  r.onerror=()=>{btn.classList.remove('on');toast(t('toastNoRecognize'))};
  r.onend=()=>btn.classList.remove('on');
  btn.classList.add('on');r.start();
}

function recorder(box,label,onSave){
  box.innerHTML=`<div class="voice"><h3>${label}</h3><div class="vrow"><button class="rec" aria-label="record"><i></i></button><span class="mu st">${t('recPressSpeak')}</span></div><div class="mine" style="display:none"><button class="round o pl" aria-label="listen">${PLAY}</button><span class="mu" style="flex:1">${t('recSavedMsg')}</span><button class="pill sv">${t('saveExample')}</button><button class="pill dl">✕</button></div></div>`;
  const rec=box.querySelector('.rec'),st=box.querySelector('.st'),mine=box.querySelector('.mine');let mr,ch=[],url=null;
  rec.onclick=async()=>{
    if(mr&&mr.state==='recording'){mr.stop();return}
    try{const s=await navigator.mediaDevices.getUserMedia({audio:true});mr=new MediaRecorder(s);ch=[];
      mr.ondataavailable=e=>ch.push(e.data);
      mr.onstop=()=>{s.getTracks().forEach(tr=>tr.stop());url=URL.createObjectURL(new Blob(ch));rec.classList.remove('on');st.textContent=t('recDoneListen');mine.style.display='flex'};
      mr.start();rec.classList.add('on');st.textContent=t('recRecording');mine.style.display='none'
    }catch(e){st.textContent=t('recNoMic')}
  };
  box.querySelector('.pl').onclick=()=>url&&new Audio(url).play();
  box.querySelector('.dl').onclick=()=>{url=null;mine.style.display='none';st.textContent=t('recDeleted')};
  box.querySelector('.sv').onclick=()=>{onSave&&onSave(url);mine.style.display='none';st.textContent=t('recSavedMsg');toast(t('toastRecSaved'))};
}

const REC={};
function playFor(key,text,src){const choice=REC[key+':c']||'orig';if(choice==='mine'&&REC[key])new Audio(REC[key]).play();else if(src){new Audio(src).play().catch(()=>speak(text))}else speak(text)}
function voiceRow(container,key,text,src){
  container.innerHTML=`<div class="exvoice"><button class="round o vplay" aria-label="listen">${PLAY}</button><button class="vrec" aria-label="record"><i></i></button><div class="vchoice" style="display:${REC[key]?'flex':'none'}"><button class="pill vc" data-c="orig">${t('chOrig')}</button><button class="pill vc" data-c="mine">${t('chMine')}</button></div></div>`;
  const play=container.querySelector('.vplay'),rec=container.querySelector('.vrec'),ch=container.querySelector('.vchoice');
  function markChoice(){ch.querySelectorAll('.vc').forEach(b=>b.classList.toggle('sel',b.dataset.c===(REC[key+':c']||'orig')))}
  markChoice();play.onclick=()=>playFor(key,text,src);
  let mr,chunks=[];
  rec.onclick=async()=>{
    if(mr&&mr.state==='recording'){mr.stop();return}
    try{const s=await navigator.mediaDevices.getUserMedia({audio:true});mr=new MediaRecorder(s);chunks=[];
      mr.ondataavailable=e=>chunks.push(e.data);
      mr.onstop=()=>{s.getTracks().forEach(tr=>tr.stop());REC[key]=URL.createObjectURL(new Blob(chunks));REC[key+':c']='mine';rec.classList.remove('on');ch.style.display='flex';markChoice();saved.push(1);$('#cnt').textContent=saved.length;toast(t('toastRecSaved'))};
      mr.start();rec.classList.add('on');
    }catch(e){toast(t('toastNoMic'))}
  };
  ch.onclick=e=>{const b=e.target.closest('.vc');if(!b)return;REC[key+':c']=b.dataset.c;markChoice()};
}

/* the hidden word: real text (.rt) plus a mask (.mt) - CSS shows one of them depending on the style (m-blur / m-bar / m-blank / m-first / m-dots) */
function maskSpan(s,mode=MASK,extra=''){const f=(s[0]||'').replace(/"/g,'&quot;')+'_'.repeat(Math.max(0,s.length-1));
  return `<span class="blur m-${mode}${extra}"><span class="rt">${s}</span><span class="mt" aria-hidden="true" data-b="${'_'.repeat(s.length)}" data-f="${f}"></span></span>`}
function applyMask(){document.querySelectorAll('.blur:not(.sample)').forEach(el=>{el.className=el.className.replace(/\bm-\w+/,'m-'+MASK)})}
function exampleHTML(x,idx){
 return `<div class="ex" data-idx="${idx}">
   <div class="exhead"><button class="arrow trex" aria-label="translation">▾</button><div class="ex-text">${x[0]}${maskSpan(x[1])}${x[2]}</div></div>
   <div class="ex-tr">${md(x[3])}</div>
   <div class="ex-audio hid"></div>
 </div>`;
}

function cardHTML(w,mode){
 const ex=w.ex.map((x,i)=>exampleHTML(x,i)).join('');
 // the word block: at the top while learning (it is the point of the card), at the bottom in Review (it is the revealed answer)
 const wordBlock=`<div class="hid wordblock"><div class="big">${w.en}</div><p class="mu">${w.tr}</p><p class="mu" style="margin:8px 0 4px;font-size:13px">${t('pronCap')}</p><div class="rbox"></div></div>`;
 return `<div class="card wc"><p class="tags">${t('blockNames')[w.block]}</p>
  ${mode==='learn'?wordBlock:''}
  <div class="art"><svg viewBox="0 0 64 64"><path d="M8 54l18-26 10 12 8-10 12 24z"/><circle cx="46" cy="14" r="5"/></svg></div>
  <div class="defrow"><button class="round o defplay" aria-label="${t('defListen')}">${PLAY}</button><p class="def">${w.def}</p></div>
  <div class="trrow"><button class="arrow trword" aria-label="translation">▾</button><span class="mu">${t('translation')}</span></div>
  <div class="trword-box">${w.ru}</div>
  ${ex}
  <div class="entry closedonly">
    <div class="kbfield"><input type="text" class="kbinput" placeholder="${t('enterPlaceholder')}" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="mic" aria-label="dictate">${MIC}</button></div>
    <div class="entryrow"><button class="pill helpbtn">${t('helpBtn')}</button><span class="mu attempts">${t('attempts',3)}</span></div>
    <p class="kbmsg"></p><p class="helphint"></p>
    <div class="two"><button class="btn g showbtn">${t('showWord')}</button><button class="btn kbcheck">${t('check')}</button></div>
  </div>
  <div class="hint"><span>${t(mode==='learn'?'hintLL':'hintL')}</span><span>${t(mode==='learn'?'hintRL':'hintR')}</span></div>
  <div class="hid" style="margin-top:14px">${mode==='learn'?'':wordBlock}
  ${mode==='learn'?`<div class="two"><button class="btn nx">${t('rateKnow')}</button><button class="btn g nx">${t('rateShowMore')}</button></div>`:`<div class="four"><button class="nx">${t('rateEasy')}</button><button class="nx">${t('rateGood')}</button><button class="nx">${t('rateHard')}</button><button class="nx">${t('rateForgot')}</button></div>`}</div>
  <div class="stamp stampL">${t('rateKnow')}</div><div class="stamp stampR">${t(mode==='learn'?'rateShowMore':'rateForgot')}</div></div>`;
}

function attachSwipe(el,onLeft,onRight){
  let sx=0,dx=0,dragging=false;
  const stL=el.querySelector('.stampL'),stR=el.querySelector('.stampR');
  const from=e=>e.touches?e.touches[0].clientX:e.clientX;
  function start(e){dragging=true;sx=from(e);el.style.transition='none'}
  function move(e){if(!dragging)return;dx=from(e)-sx;el.style.transform=`translateX(${dx}px) rotate(${dx/24}deg)`;stL.style.opacity=Math.max(0,-dx/70);stR.style.opacity=Math.max(0,dx/70)}
  function end(){if(!dragging)return;dragging=false;el.style.transition='transform .25s';
    if(dx>90){el.style.transform='translateX(650px) rotate(20deg)';setTimeout(onRight,160)}
    else if(dx<-90){el.style.transform='translateX(-650px) rotate(-20deg)';setTimeout(onLeft,160)}
    else{el.style.transform='';stL.style.opacity=0;stR.style.opacity=0}
    dx=0}
  el.addEventListener('pointerdown',start);el.addEventListener('pointermove',move);
  el.addEventListener('pointerup',end);el.addEventListener('pointerleave',end);
}

const NAV={};
function deck(steps,box,mode,screenId){
 let i=0,queue=queueFor(mode);
 const prevBtn=$(screenId==='learn'?'#lprev':'#rprev');
 prevBtn.onclick=()=>{if(i>0){i--;draw()}};
 function advance(msg,st){const cur=queue[i];if(st==='again')queue.push(cur);else if(st)setStatus(cur,st);if(msg)toast(msg);i++;draw()}
 function restart(){queue=queueFor(mode);i=0;draw()}
 function reveal(root,w){
   root.classList.add('open');
   voiceRow(root.querySelector('.rbox'),'w:'+w.en,w.en.replace('to ',''));
   root.querySelectorAll('.ex').forEach((exEl,idx)=>{
     const slot=exEl.querySelector('.ex-audio');slot.classList.add('open');
     slot.innerHTML=`<p class="ex-audio-cap">${t('exAudioCap')}</p><div class="vv"></div>`;
     const x=w.ex[idx];
     voiceRow(slot.querySelector('.vv'),w.en+':ex'+idx,x[0]+x[1]+x[2],x[4]);
   });
 }
 function draw(){prevBtn.disabled=i===0;$(steps).innerHTML=queue.map((_,k)=>`<i class="${k<i?'d':''}"></i>`).join('');
  if(i>=queue.length){const empty=!queue.length;$(box).innerHTML=`<div class="card" style="text-align:center"><h1>${t(empty?'emptyTitle':'doneTitle')}</h1><p class="mu" style="margin:8px 0 16px">${empty?t(mode==='learn'?'emptyLearn':'emptyReview'):t('doneSub')}</p><button class="btn" data-go="home">${t('toHome')}</button></div>`;NAV[screenId].left=NAV[screenId].right=null;return}
  const w=queue[i];const target=w.stem.toLowerCase();let attempts=3,done=false;
  const isVerb=/^to\s/i.test(w.en);
  const forms=isVerb?[target,'to '+target]:[target];
  const synForms=(w.syn||[]).flatMap(s=>isVerb?[s.toLowerCase(),'to '+s.toLowerCase()]:[s.toLowerCase()]);   // near-synonyms: "close", not wrong
  const isSyn=g=>synForms.includes(g);   // verbs: "attempt" and "to attempt" are both right
  const isOk=g=>forms.includes(g),pre=g=>forms.some(f=>f.startsWith(g)),refFor=g=>forms.find(f=>f.startsWith(g))||target;
  const norm=()=>kbinput.value.trim().toLowerCase().replace(/\s+/g,' ');
  const vis=c=>c===' '?'␣':esc(c);
  const c=$(box);c.innerHTML=cardHTML(w,mode);const root=c.firstElementChild;

  root.querySelector('.defplay').onclick=()=>speak(w.def);
  root.querySelector('.trword').onclick=function(){this.classList.toggle('open');root.querySelector('.trword-box').classList.toggle('show')};
  root.querySelectorAll('.trex').forEach(b=>b.onclick=function(){this.classList.toggle('open');this.closest('.ex').querySelector('.ex-tr').classList.toggle('show')});

  const kbinput=root.querySelector('.kbinput'),kbfield=root.querySelector('.kbfield'),mic=root.querySelector('.mic'),
        kbmsg=root.querySelector('.kbmsg'),helphint=root.querySelector('.helphint'),attemptsEl=root.querySelector('.attempts'),
        kbcheck=root.querySelector('.kbcheck'),helpbtn=root.querySelector('.helpbtn'),showbtn=root.querySelector('.showbtn');

  let helpOn=false;
  function paint(){const g=norm();kbfield.classList.remove('short','bad','ok','near','empty');
    if(!g)return;kbfield.classList.add(isOk(g)?'ok':isSyn(g)?'near':pre(g)?'short':'bad')}
  function shake(){kbfield.classList.remove('shake');void kbfield.offsetWidth;kbfield.classList.add('shake','empty');setTimeout(()=>kbfield.classList.remove('empty'),900)}
  function renderHelp(reveal){   // reveal = Help was just pressed: show the next letter; while typing it stays hidden
    const g=norm();const R=refFor(g);const okPrefix=R.startsWith(g);let h='';
    for(let k=0;k<Math.max(g.length,R.length);k++){
      if(k<g.length)h+=`<span style="color:var(--${g[k]===R[k]?'ok':'bad'})">${vis(g[k])}</span>`;
      else if(reveal&&k===g.length&&okPrefix)h+=`<span style="color:var(--wa);text-decoration:underline">${vis(R[k])}</span>`;
      else h+='<span style="color:var(--mu)">·</span>';
    }
    helphint.innerHTML=h+` <span class="mu" style="letter-spacing:0;font-size:13px;font-weight:400">${R.length} ${t('letters')}</span>`;helphint.style.opacity=1;
    if(!g){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgEmpty')}
    else if(isOk(g)){kbmsg.style.color='var(--ok)';kbmsg.textContent=t('helpDone')}
    else if(isSyn(g)){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgSyn',g,target[0])}
    else if(pre(g)){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgShortN',g.length,R.length)}
    else{kbmsg.style.color='var(--bad)';kbmsg.textContent=t('msgWrong')}
  }
  kbinput.addEventListener('input',()=>{paint();kbmsg.textContent='';if(helpOn)renderHelp(false);else helphint.style.opacity=0});
  kbinput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();doCheck()}});
  mic.onclick=()=>dictate(mic,tr=>{kbinput.value=tr.trim();kbinput.dispatchEvent(new Event('input'))});

  helpbtn.onclick=()=>{helpOn=true;if(!kbinput.value.trim())shake();renderHelp(true)};

  function lock(){kbinput.disabled=true;mic.disabled=true;kbcheck.disabled=true;helpbtn.disabled=true;showbtn.disabled=true}

  function doCheck(){
    if(done)return;
    const g=norm();
    if(!g){shake();kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgEmpty');return}
    if(isOk(g)){paint();kbmsg.style.color='var(--ok)';kbmsg.textContent=t('msgCorrect');done=true;lock();setTimeout(()=>reveal(root,w),350);return}
    if(isSyn(g)){paint();kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgSyn',g,target[0]);return}   // a synonym costs no attempt
    shake();attempts--;attemptsEl.textContent=t('attempts',Math.max(attempts,0));
    if(g.length<refFor(g).length){kbfield.classList.add('short');kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgShortN',g.length,refFor(g).length);}
    else{kbmsg.style.color='var(--bad)';kbmsg.textContent=t('msgWrong');}
    if(attempts<=0){done=true;kbmsg.style.color='var(--mu)';kbmsg.textContent=t('msgOut');lock();setTimeout(()=>reveal(root,w),500)}
  }
  kbcheck.onclick=doCheck;
  showbtn.onclick=()=>{done=true;lock();reveal(root,w)};

  // Learn = first look (word is shown at once); Got it -> Review as "learning". Review = recall; only a recalled word becomes "known".
  const map=mode==='learn'?['learning','again']:['known','known','learning','learning'];
  root.querySelectorAll('.nx').forEach((b,k)=>b.onclick=()=>advance(null,map[k]));
  if(mode==='learn'){NAV[screenId].left=()=>advance(t('learnGotToast'),'learning');NAV[screenId].right=()=>advance(t('learnAgainToast'),'again')}
  else{NAV[screenId].left=()=>advance(t('swipeKnowToast'),'known');NAV[screenId].right=()=>advance(t('swipeDontToast'),'learning')}
  if(mode==='learn')reveal(root,w);
  attachSwipe(root,NAV[screenId].left,NAV[screenId].right);
 }
 function append(w){if(mode==='learn'&&!queue.includes(w)&&status(w)==='new'&&SEL.has(w.block)){queue.push(w);draw()}}
 NAV[screenId]={redraw:draw,restart,append,cur:()=>queue[i]};
 draw();
}
deck('#lsteps','#lcard','learn','learn');deck('#rsteps','#rcard','review','review');

document.addEventListener('keydown',e=>{
  const tag=(document.activeElement.tagName||'').toLowerCase();
  if($('#ovl').classList.contains('on'))return;
  if((tag==='input'||tag==='textarea')&&document.activeElement.value)return;
  const scr=document.querySelector('.scr.on').id;
  if(scr==='free'){if(e.key==='ArrowLeft')goStory(-1);else if(e.key==='ArrowRight')goStory(1)}
  if((scr==='learn'||scr==='review')&&NAV[scr]){
    if(e.key==='ArrowLeft'){e.preventDefault();NAV[scr].left&&NAV[scr].left()}
    else if(e.key==='ArrowRight'){e.preventDefault();NAV[scr].right&&NAV[scr].right()}
  }
});

/* ---------- chrome (re-rendered on language switch) ---------- */
function buildNav(){
  $('#nav').innerHTML=[['home',t('navHome')],['blocks',t('navBlocks')],['learn',t('navLearn')],['review',t('navReview')],['free',t('navFree')]]
    .map(([k,label])=>`<button data-go="${k}"><svg viewBox="0 0 24 24">${ICON[k]}</svg>${label}</button>`).join('');
  const activeId=document.querySelector('.scr.on').id;
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===activeId));
}
function counts(){return{nNew:queueFor('learn').length,nRev:queueFor('review').length,known:pool().filter(w=>status(w)==='known').length}}
function renderHome(){
  const c=counts(),rev=c.nRev>0,n=rev?c.nRev:c.nNew;
  $('#hiText').textContent=t('hi');
  $('#dateText').textContent=t('today')+' '+new Date().toLocaleDateString(LANG==='ru'?'ru-RU':'en-US',{day:'numeric',month:'long'});
  $('#dueLabel').textContent=t(rev?'dueLabel':'heroNew');$('#dueCount').textContent=t('words',n);$('#estimateLabel').textContent=t('estimate',Math.max(1,Math.round(n*0.7)));
  const hb=$('#startReviewBtn');hb.textContent=t(rev?'startReview':'startLearn');hb.dataset.go=rev?'review':'learn';
  $('#modesHeading').textContent=t('modes');
  $('#tileLearn').textContent=t('tileLearn');$('#tileReview').textContent=t('tileReview');
  $('#tileBlocks').textContent=t('tileBlocks');$('#tileFree').textContent=t('tileFree');
  $('#nLearn').textContent=c.nNew;$('#nReview').textContent=c.nRev;$('#nBlocks').textContent=SEL.size;
  $('#progressHeading').textContent=t('progress');$('#wordsLearnedLabel').textContent=t('wordsLearned');$('#ownExLabel').textContent=t('ownEx');
  const tot=pool().length;$('#learnedFrac').textContent=c.known+' / '+tot;$('#learnedBar').style.width=(tot?c.known/tot*100:0)+'%';$('#resetBtn').textContent=t('resetProgress');
  $('#ltitle').textContent=t('newWords');$('#rtitle').textContent=t('reviewTitle');
}
$('#resetBtn').onclick=()=>{PROG={};try{localStorage.removeItem(PKEY)}catch(e){}renderHome();renderBlocks();NAV.learn.restart();NAV.review.restart();toast(t('toastReset'))};
function openWordInfo(w){
  const sh=$('#sheet');
  sh.innerHTML=`<div class="wh"><b>${esc(w.en)}</b><span class="mu">${esc(w.tr)}</span><button class="round o" id="wiPlay" aria-label="${t('defListen')}">${PLAY}</button></div><p class="wdef" style="margin:10px 0 0">${esc(w.def)}</p><p class="mu" style="margin:8px 0 0">${esc(w.ru)} · ${t('blockNames')[w.block]} · ${t('st_'+status(w))}</p>${(w.syn&&w.syn.length)?`<p class="mu" style="margin:6px 0 0">${t('synLbl')}: ${esc(w.syn.join(', '))}</p>`:''}<button class="btn g" id="sCancel" style="margin-top:14px">${t('cancel')}</button>`;
  $('#wiPlay').onclick=()=>speak(w.stem);$('#sCancel').onclick=closeSheet;$('#ovl').classList.add('on');
}
function renderSearch(){
  const q=$('#bSearch').value.trim().toLowerCase(),box=$('#bResults');
  $('#blist').style.display=q?'none':'';
  if(!q){box.innerHTML='';return}
  const names=t('blockNames');
  const hits=W.filter(w=>[w.en,w.stem,w.ru,(w.syn||[]).join(' ')].join(' ').toLowerCase().includes(q));
  box.innerHTML=hits.length?hits.map(w=>`<button class="row" data-w="${w.id}"><span class="ic">${esc((w.stem[0]||'?').toUpperCase())}</span><span class="t"><b>${esc(w.en)}</b><span class="mu">${esc(w.ru)} · ${names[w.block]}</span></span><span class="pill">${t('st_'+status(w))}</span></button>`).join('')
    :`<p class="mu" style="margin:8px 0 12px">${t('noResults')}</p><button class="btn" id="bAddQ">${t('addQ',esc(q))}</button>`;
  const b=$('#bAddQ');if(b)b.onclick=()=>openAddWord(q);
}
$('#bSearch').addEventListener('input',renderSearch);
$('#bResults').addEventListener('click',e=>{const r=e.target.closest('[data-w]');if(!r)return;const w=W.find(x=>x.id===r.dataset.w);if(w)openWordInfo(w)});
function renderBlocks(){
  $('#bSearch').placeholder=t('searchPh');
  $('#blocksTitle').textContent=t('blocksTitle');$('#blocksSub').textContent=t('blocksSub');$('#createBlockBtn').textContent=t('addWordBtn');
  $('#blist').innerHTML=t('blockNames').map((nm,i)=>{const ws=W.filter(w=>w.block===i),kn=ws.filter(w=>status(w)==='known').length,on=SEL.has(i),open=OPEN.has(i);
    const words=ws.length?ws.map(w=>`<button class="wrow" data-w="${w.id}"><b>${esc(w.en)}</b><span class="mu">${esc(w.ru)}</span><span class="pill">${t('st_'+status(w))}</span></button>`).join(''):`<p class="mu">${t('noWordsYet')}</p>`;
    return `<div class="bblock"><div class="brow"><button class="row" data-pick="${i}" aria-pressed="${on}"><span class="ic">${nm[0]}</span><span class="t"><b>${nm}</b><span class="mu">${t('words',ws.length)} · ${t('learnedN',kn)}</span><div class="bar" style="height:5px"><i style="width:${ws.length?kn/ws.length*100:0}%"></i></div></span><span class="pill ${on?'sel':''}">${on?t('chosen'):t('choose')}</span></button><button class="arrow bexp${open?' open':''}" data-exp="${i}" aria-expanded="${open}" aria-label="${t('showWords')}">▾</button></div>${open?`<div class="bwords">${words}</div>`:''}</div>`}).join('');
  renderSearch();
}
$('#blist').addEventListener('click',e=>{
  const x=e.target.closest('[data-exp]');if(x){const i=+x.dataset.exp;OPEN.has(i)?OPEN.delete(i):OPEN.add(i);renderBlocks();return}
  const r=e.target.closest('[data-w]');if(r){const w=W.find(v=>v.id===r.dataset.w);if(w)openWordInfo(w)}
});
document.addEventListener('click',e=>{
  const r=e.target.closest('#blist [data-pick]');if(!r)return;const i=+r.dataset.pick;
  if(SEL.has(i)){if(SEL.size===1){toast(t('toastKeepOne'));return}SEL.delete(i)}else SEL.add(i);
  try{localStorage.setItem('wf_blocks',JSON.stringify([...SEL]))}catch(e){}
  renderBlocks();renderHome();
});

const drv={on:false,k:0,tries:0,rec:null};
function say(text,cb){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.95;if(VOICE)u.voice=VOICE;u.onend=cb;u.onerror=cb;speechSynthesis.speak(u)}catch(e){cb&&cb()}}
function driveStop(){if(!drv.on)return;drv.on=false;try{drv.rec&&drv.rec.abort()}catch(e){}try{speechSynthesis.cancel()}catch(e){}
  $('#drvBox').style.display='none';$('#drvBtn').textContent=t('drvStart')}
function driveNext(){drv.k=(drv.k+1)%pool().length;drv.tries=0;driveAsk()}
function driveAsk(){if(!drv.on)return;const dw=pool()[drv.k];$('#ddef').textContent=dw.def;$('#dstat').textContent=t('drvSpeaking');say(dw.def,driveListen)}
function driveListen(){
  if(!drv.on)return;
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  const r=new R();r.lang='en-US';r.maxAlternatives=5;r.interimResults=false;drv.rec=r;let handled=false;
  const w=pool()[drv.k];
  const bad=()=>{if(!drv.on)return;drv.tries++;
    if(drv.tries>=3)say('The word is '+w.en+'. Next one.',driveNext);else say('Not quite. Try again.',driveListen)};
  r.onresult=e=>{handled=true;const alts=[...e.results[0]].map(a=>a.transcript.toLowerCase().replace(/[^a-z\s]/g,''));
    const syn=(w.syn||[]).map(s=>s.toLowerCase());
    if(alts.some(a=>a.split(/\s+/).includes(w.stem)))say('Correct!',driveNext);
    else if(alts.some(a=>a.split(/\s+/).some(x=>syn.includes(x))))say('Close. That is a synonym. Try another word.',driveListen);
    else bad()};
  r.onerror=e=>{if(handled)return;handled=true;if(e.error==='not-allowed'){driveStop();toast(t('toastNoMic'));return}bad()};
  r.onend=()=>{if(!handled){handled=true;bad()}};
  $('#dstat').textContent=t('drvListening');
  try{r.start()}catch(e){bad()}
}
$('#drvBtn').onclick=()=>{
  if(drv.on){driveStop();return}
  if(!(window.SpeechRecognition||window.webkitSpeechRecognition)){toast(t('drvNoSpeech'));return}
  drv.on=true;drv.k=0;drv.tries=0;$('#drvBox').style.display='block';$('#drvBtn').textContent=t('drvStop');driveAsk();
};

/* ---------- short stories ---------- */
let stI=0;
const storyHTML=s=>s.en.replace(/\{(\w+)\|([^}]+)\}/g,(m,id,sf)=>`<span class="sw" role="button" tabindex="0" data-w="${id}">${sf}</span>`);
function closeWord(){$('#wpanel').classList.remove('on');document.querySelectorAll('.sw.on').forEach(e=>e.classList.remove('on'))}
function renderStory(dir){
  const s=STORIES[stI],box=$('#stText');
  box.innerHTML=storyHTML(s);
  box.classList.remove('slide-l','slide-r');if(dir){void box.offsetWidth;box.classList.add(dir>0?'slide-l':'slide-r')}
  $('#stPos').textContent=(stI+1)+' / '+STORIES.length;
  $('#stDots').innerHTML=STORIES.map((_,k)=>`<i class="${k===stI?'on':''}"></i>`).join('');
  $('#stPrev').disabled=stI===0;$('#stNext').disabled=stI===STORIES.length-1;
  $('#stTr').innerHTML=md(s.ru);
  closeWord();
}
function goStory(d){const n=stI+d;if(n<0||n>=STORIES.length)return;stI=n;renderStory(d)}
function toggleWord(el){
  if(el.classList.contains('on')){closeWord();return}
  const w=W.find(x=>x.id===el.dataset.w);if(!w)return;
  closeWord();el.classList.add('on');
  const p=$('#wpanel');
  p.innerHTML=`<div class="wh"><b>${esc(w.en)}</b><span class="mu">${esc(w.tr)}</span><button class="round o wplay" aria-label="${t('defListen')}">${PLAY}</button><button class="wclose" aria-label="${t('wordClose')}">✕</button></div><p class="wdef">${esc(w.def)}</p><div class="trrow"><button class="arrow wtr" aria-label="${t('translation')}">▾</button><span class="mu">${t('translation')}</span></div><div class="trword-box">${esc(w.ru)}</div>`;
  p.classList.add('on');
  p.querySelector('.wplay').onclick=()=>speak(w.en.replace(/^to\s+/,'')+'. '+w.def);
  p.querySelector('.wclose').onclick=closeWord;
  p.querySelector('.wtr').onclick=function(){this.classList.toggle('open');p.querySelector('.trword-box').classList.toggle('show')};
  p.scrollIntoView({block:'nearest',behavior:'smooth'});
}
(function(){
  const v=$('#stView');let sx=0,sy=0,tracking=false,swiped=false;
  v.addEventListener('pointerdown',e=>{tracking=true;swiped=false;sx=e.clientX;sy=e.clientY});
  v.addEventListener('pointerup',e=>{if(!tracking)return;tracking=false;const dx=e.clientX-sx,dy=e.clientY-sy;
    if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){swiped=true;goStory(dx<0?1:-1)}});
  v.addEventListener('pointercancel',()=>{tracking=false});
  v.addEventListener('click',e=>{if(swiped){swiped=false;return}const el=e.target.closest('.sw');if(el)toggleWord(el)});
  v.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('sw')){e.preventDefault();toggleWord(e.target)}});
  $('#stPrev').onclick=()=>goStory(-1);$('#stNext').onclick=()=>goStory(1);
  $('#stTrBtn').onclick=function(){this.classList.toggle('open');$('#stTr').classList.toggle('show')};
})();
function renderFree(){
  $('#freeTitle').textContent=t('freeTitle');$('#freeSub').textContent=t('freeSub');
  $('#drvTitle').textContent=t('drvTitle');$('#drvDesc').textContent=t('drvDesc');$('#drvBtn').textContent=drv.on?t('drvStop'):t('drvStart');
  $('#stTitle').textContent=t('stTitle');$('#stHint').textContent=t('stHint');$('#stTrLbl').textContent=t('trStory');
  $('#stPrev').setAttribute('aria-label',t('stPrev'));$('#stNext').setAttribute('aria-label',t('stNext'));
  renderStory();
}

/* ---------- card menu (3 dots) ---------- */
const clean=v=>v.replace(/[<>]/g,'').trim();
function closeSheet(){$('#ovl').classList.remove('on')}
function redrawCards(){NAV.learn&&NAV.learn.redraw();NAV.review&&NAV.review.redraw();renderFree()}
function openMask(){
  const sh=$('#sheet');
  sh.innerHTML=`<h2>${t('maskTitle')}</h2><div class="mopts">${MASKS.map(m=>`<button class="mopt${m===MASK?' on':''}" data-m="${m}">${maskSpan('attempt',m,' sample')}<span>${t('mask_'+m)}</span></button>`).join('')}</div><button class="btn g" id="sCancel">${t('cancel')}</button>`;
  sh.querySelectorAll('.mopt').forEach(b=>b.onclick=()=>{MASK=b.dataset.m;try{localStorage.setItem('wf_mask',MASK)}catch(e){}applyMask();closeSheet()});
  $('#sCancel').onclick=closeSheet;$('#ovl').classList.add('on');
}
/* find the word (any form) in the sentence -> [before, hidden part, after]; *starred* text wins (irregular forms) */
function splitSentence(sent,stem){
  const star=/\*([^*]+)\*/.exec(sent);
  if(star)return [sent.slice(0,star.index),star[1],sent.slice(star.index+star[0].length)];
  const rx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  let m=new RegExp('\\b'+rx(stem),'i').exec(sent);                         // attempt -> attempted
  if(m)return [sent.slice(0,m.index),m[0],sent.slice(m.index+m[0].length)];
  const root=stem.replace(/[ey]$/i,'');                                      // persuade -> persuading
  if(root.length>=3&&root!==stem){m=new RegExp('\\b'+rx(root),'i').exec(sent);                // hide the root only, the ending stays visible
    if(m)return [sent.slice(0,m.index),m[0],sent.slice(m.index+m[0].length)]}
  return null;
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
  <div class="lblrow"><label>${t('fSentTr')}</label><button type="button" class="pill" id="aBold" title="${t('boldHint')}" aria-label="${t('boldHint')}"><b>B</b></button></div>
  <textarea id="aTr"></textarea><div class="expreview" id="aPrev"></div><p class="serr" id="sErr"></p>`;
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
function openAddWord(prefill){
  const sh=$('#sheet'),last=t('blockNames').length-1;
  sh.innerHTML=`<h2>${t('addWordTitle')}</h2><label>${t('fWordEn')}</label><input id="nEn" autocomplete="off" autocapitalize="off" spellcheck="false"><label>${t('fTr')}</label><input id="nTr"><label>${t('fRu')}</label><input id="nRu"><label>${t('fDef')}</label><textarea id="nDef"></textarea><label>${t('fSyn')}</label><input id="nSyn" autocapitalize="off"><label>${t('fBlock')}</label><select id="nBlock">${t('blockNames').map((n,i)=>`<option value="${i}"${i===last?' selected':''}>${n}</option>`).join('')}</select>${exFields()}${sheetBtns()}`;
  const getW=()=>({stem:clean($('#nEn').value).replace(/^to\s+/i,'').toLowerCase(),ru:$('#nRu').value});
  const upd=wireEx(getW);['#nEn','#nRu'].forEach(s=>$(s).addEventListener('input',upd));
  if(prefill){$(/[а-яё]/i.test(prefill)?'#nRu':'#nEn').value=prefill;upd()}
  $('#sSave').onclick=()=>{
    const en=clean($('#nEn').value),g=getW(),ru=clean($('#nRu').value),sent=clean($('#aSent').value),err=m=>{$('#sErr').textContent=m};
    if(!g.stem||!ru||!sent){err(t('errFill'));return}
    if(W.some(x=>x.stem===g.stem)){err(t('errDup'));return}
    const sp=splitSentence(sent,g.stem);if(!sp){err(t('needWordIn',g.stem));return}
    const w={id:'u'+Date.now().toString(36),block:+$('#nBlock').value,syn:clean($('#nSyn').value).toLowerCase().split(/\s*,\s*/).filter(Boolean),
      en,tr:clean($('#nTr').value),ru,def:clean($('#nDef').value),stem:g.stem,ex:[[sp[0],sp[1],sp[2],autoBold(clean($('#aTr').value),{ru})]]};
    W.push(w);saveUser(w);
    if(!SEL.has(w.block)){SEL.add(w.block);try{localStorage.setItem('wf_blocks',JSON.stringify([...SEL]))}catch(e){}toast(t('toastBlockOn',t('blockNames')[w.block]))}
    else toast(t('toastWordAdded'));
    closeSheet();renderHome();renderBlocks();$('#bSearch').value='';renderSearch();
    if(document.querySelector('.scr.on').id==='learn')NAV.learn.append(w);else NAV.learn.restart();
  };
  $('#sCancel').onclick=closeSheet;$('#ovl').classList.add('on');
}
function openSheet(kind,scr){
  if(kind==='mask'){openMask();return}
  const w=NAV[scr]&&NAV[scr].cur?NAV[scr].cur():null;
  if(!w){toast(t('toastNoCard'));return}
  const sh=$('#sheet');
  if(kind==='edit'){
    sh.innerHTML=`<h2>${t('editTitle')}</h2><label>${t('fWord')}</label><input id="eEn"><label>${t('fTr')}</label><input id="eTr"><label>${t('fRu')}</label><input id="eRu"><label>${t('fDef')}</label><textarea id="eDef"></textarea>${sheetBtns()}`;
    $('#eEn').value=w.en;$('#eTr').value=w.tr;$('#eRu').value=w.ru;$('#eDef').value=w.def;
    $('#sSave').onclick=()=>{
      const en=clean($('#eEn').value);if(!en){$('#eEn').focus();return}
      w.en=en;w.stem=en.replace(/^to\s+/i,'').toLowerCase();w.tr=clean($('#eTr').value);w.ru=clean($('#eRu').value);w.def=clean($('#eDef').value);
      saveUser(w);closeSheet();redrawCards();toast(t('toastCardSaved'));
    };
  }else{
    sh.innerHTML=`<h2>${t('addTitle')}</h2><p class="mu">${esc(w.en)}</p>${exFields()}${sheetBtns()}`;
    wireEx(()=>w);
    $('#sSave').onclick=()=>{
      const sent=clean($('#aSent').value);if(!sent){$('#sErr').textContent=t('errFill');$('#aSent').focus();return}
      const sp=splitSentence(sent,w.stem);if(!sp){$('#sErr').textContent=t('needWordIn',w.stem);return}
      w.ex.push([sp[0],sp[1],sp[2],autoBold(clean($('#aTr').value),w)]);
      saveUser(w);closeSheet();redrawCards();toast(t('toastExAdded'));
    };
  }
  $('#sCancel').onclick=closeSheet;
  $('#ovl').classList.add('on');
}
$('#createBlockBtn').onclick=()=>openAddWord();
[['l','learn'],['r','review']].forEach(([p,scr])=>{
  $('#'+p+'more').onclick=e=>{e.stopPropagation();$('#'+p+'menu').classList.toggle('on')};
  $('#'+p+'miEdit').onclick=()=>openSheet('edit',scr);
  $('#'+p+'miAdd').onclick=()=>openSheet('add',scr);
  $('#'+p+'miMask').onclick=()=>openSheet('mask',scr);
});
document.addEventListener('click',()=>document.querySelectorAll('.menu').forEach(m=>m.classList.remove('on')));
$('#ovl').addEventListener('click',e=>{if(e.target.id==='ovl')closeSheet()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});

function applyLang(){
  document.documentElement.lang=LANG;
  document.querySelectorAll('.langToggle').forEach(b=>b.textContent=LANG==='en'?'RU':'EN');
  document.querySelectorAll('.themeToggle').forEach(b=>b.textContent=t('theme'));
  $('#lprev').setAttribute('aria-label',t('prevCard'));$('#rprev').setAttribute('aria-label',t('prevCard'));buildNav();['lmiEdit','rmiEdit'].forEach(id=>$('#'+id).textContent=t('menuEdit'));['lmiAdd','rmiAdd'].forEach(id=>$('#'+id).textContent=t('menuAdd'));['lmiMask','rmiMask'].forEach(id=>$('#'+id).textContent=t('menuMask'));renderHome();renderBlocks();renderFree();
  NAV.learn&&NAV.learn.redraw&&NAV.learn.redraw();
  NAV.review&&NAV.review.redraw&&NAV.review.redraw();
}
document.querySelectorAll('.langToggle').forEach(b=>b.onclick=()=>{LANG=LANG==='en'?'ru':'en';try{localStorage.setItem('wf_lang',LANG)}catch(e){}applyLang()});

go('home');applyLang();
