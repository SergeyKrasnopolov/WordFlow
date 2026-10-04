const $=s=>document.querySelector(s);
function esc(s){return s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
function md(s){return s.replace(/\*(.+?)\*/g,'<b>$1</b>')}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');setTimeout(()=>e.classList.remove('on'),1800)}
let saved=[];
function go(id){if(id!=='free'&&typeof driveStop==='function')driveStop();document.querySelectorAll('.scr').forEach(s=>s.classList.toggle('on',s.id===id));document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===id));$('main').scrollTop=0}
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)go(g.dataset.go)});
document.querySelectorAll('.themeToggle').forEach(b=>b.onclick=()=>{const r=document.documentElement;const dark=(r.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark';r.dataset.theme=dark?'light':'dark'});

function speak(text){try{const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.9;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){toast(t('toastNoTTS'))}}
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
function playFor(key,text){const choice=REC[key+':c']||'orig';if(choice==='mine'&&REC[key])new Audio(REC[key]).play();else speak(text)}
function voiceRow(container,key,text){
  container.innerHTML=`<div class="exvoice"><button class="round o vplay" aria-label="listen">${PLAY}</button><button class="vrec" aria-label="record"><i></i></button><div class="vchoice" style="display:${REC[key]?'flex':'none'}"><button class="pill vc" data-c="orig">${t('chOrig')}</button><button class="pill vc" data-c="mine">${t('chMine')}</button></div></div>`;
  const play=container.querySelector('.vplay'),rec=container.querySelector('.vrec'),ch=container.querySelector('.vchoice');
  function markChoice(){ch.querySelectorAll('.vc').forEach(b=>b.classList.toggle('sel',b.dataset.c===(REC[key+':c']||'orig')))}
  markChoice();play.onclick=()=>playFor(key,text);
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

function exampleHTML(x,idx){
 return `<div class="ex" data-idx="${idx}">
   <div class="exhead"><button class="arrow trex" aria-label="translation">▾</button><div class="ex-text">${x[0]}<span class="blur">${x[1]}</span>${x[2]}</div></div>
   <div class="ex-tr">${md(x[3])}</div>
   <div class="ex-audio hid"></div>
 </div>`;
}

function cardHTML(w,mode){
 const ex=w.ex.map((x,i)=>exampleHTML(x,i)).join('');
 return `<div class="card wc"><p class="tags">${t('tags')}</p>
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
  <div class="hint"><span>${t('hintL')}</span><span>${t('hintR')}</span></div>
  <div class="hid" style="margin-top:14px"><div style="display:flex;align-items:center;gap:12px"><div style="flex:1"><div class="big">${w.en}</div><p class="mu">${w.tr}</p></div></div>
  <p class="mu" style="margin:10px 0 4px;font-size:13px">${t('pronCap')}</p>
  <div class="rbox"></div>
  ${mode==='learn'?`<div class="two"><button class="btn g nx">${t('rateShowMore')}</button><button class="btn nx">${t('rateKnow')}</button></div>`:`<div class="four"><button class="nx">${t('rateForgot')}</button><button class="nx">${t('rateHard')}</button><button class="nx">${t('rateGood')}</button><button class="nx">${t('rateEasy')}</button></div>`}</div>
  <div class="stamp stampL">${t('rateForgot')}</div><div class="stamp stampR">${t('rateKnow')}</div></div>`;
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
 function advance(msg){if(msg)toast(msg);i++;draw()}
 let i=0;
 function reveal(root,w){
   root.classList.add('open');
   voiceRow(root.querySelector('.rbox'),'w:'+w.en,w.en.replace('to ',''));
   root.querySelectorAll('.ex').forEach((exEl,idx)=>{
     const slot=exEl.querySelector('.ex-audio');slot.classList.add('open');
     slot.innerHTML=`<p class="ex-audio-cap">${t('exAudioCap')}</p><div class="vv"></div>`;
     const x=w.ex[idx];
     voiceRow(slot.querySelector('.vv'),w.en+':ex'+idx,x[0]+x[1]+x[2]);
   });
 }
 function draw(){$(steps).innerHTML=W.map((_,k)=>`<i class="${k<i?'d':''}"></i>`).join('');
  if(i>=W.length){$(box).innerHTML=`<div class="card" style="text-align:center"><h1>${t('doneTitle')}</h1><p class="mu" style="margin:8px 0 16px">${t('doneSub')}</p><button class="btn" data-go="home">${t('toHome')}</button></div>`;return}
  const w=W[i];const target=w.stem.toLowerCase();let attempts=3,done=false;
  const c=$(box);c.innerHTML=cardHTML(w,mode);const root=c.firstElementChild;

  root.querySelector('.defplay').onclick=()=>speak(w.def);
  root.querySelector('.trword').onclick=function(){this.classList.toggle('open');root.querySelector('.trword-box').classList.toggle('show')};
  root.querySelectorAll('.trex').forEach(b=>b.onclick=function(){this.classList.toggle('open');this.closest('.ex').querySelector('.ex-tr').classList.toggle('show')});

  const kbinput=root.querySelector('.kbinput'),kbfield=root.querySelector('.kbfield'),mic=root.querySelector('.mic'),
        kbmsg=root.querySelector('.kbmsg'),helphint=root.querySelector('.helphint'),attemptsEl=root.querySelector('.attempts'),
        kbcheck=root.querySelector('.kbcheck'),helpbtn=root.querySelector('.helpbtn'),showbtn=root.querySelector('.showbtn');

  let helpOn=false;
  function paint(){const g=kbinput.value.trim().toLowerCase();kbfield.classList.remove('short','bad','ok','empty');
    if(!g)return;kbfield.classList.add(g===target?'ok':target.startsWith(g)?'short':'bad')}
  function shake(){kbfield.classList.remove('shake');void kbfield.offsetWidth;kbfield.classList.add('shake','empty');setTimeout(()=>kbfield.classList.remove('empty'),900)}
  function renderHelp(){
    const g=kbinput.value.trim().toLowerCase();const okPrefix=target.startsWith(g);let h='';
    for(let k=0;k<Math.max(g.length,target.length);k++){
      if(k<g.length)h+=`<span style="color:var(--${g[k]===target[k]?'ok':'bad'})">${esc(g[k])}</span>`;
      else if(k===g.length&&okPrefix)h+=`<span style="color:var(--wa);text-decoration:underline">${esc(target[k])}</span>`;
      else h+='<span style="color:var(--mu)">·</span>';
    }
    helphint.innerHTML=h+` <span class="mu" style="letter-spacing:0;font-size:13px;font-weight:400">${target.length} ${t('letters')}</span>`;helphint.style.opacity=1;
    if(!g){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgEmpty')}
    else if(g===target){kbmsg.style.color='var(--ok)';kbmsg.textContent=t('helpDone')}
    else if(target.startsWith(g)){kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgShortN',g.length,target.length)}
    else{kbmsg.style.color='var(--bad)';kbmsg.textContent=t('msgWrong')}
  }
  kbinput.addEventListener('input',()=>{paint();kbmsg.textContent='';if(helpOn)renderHelp();else helphint.style.opacity=0});
  kbinput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();doCheck()}});
  mic.onclick=()=>dictate(mic,tr=>{kbinput.value=tr.trim();kbinput.dispatchEvent(new Event('input'))});

  helpbtn.onclick=()=>{helpOn=true;if(!kbinput.value.trim())shake();renderHelp()};

  function lock(){kbinput.disabled=true;mic.disabled=true;kbcheck.disabled=true;helpbtn.disabled=true;showbtn.disabled=true}

  function doCheck(){
    if(done)return;
    const g=kbinput.value.trim().toLowerCase();
    if(!g){shake();kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgEmpty');return}
    if(g===target){paint();kbmsg.style.color='var(--ok)';kbmsg.textContent=t('msgCorrect');done=true;lock();setTimeout(()=>reveal(root,w),350);return}
    shake();attempts--;attemptsEl.textContent=t('attempts',Math.max(attempts,0));
    if(g.length<target.length){kbfield.classList.add('short');kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgShortN',g.length,target.length);}
    else{kbmsg.style.color='var(--bad)';kbmsg.textContent=t('msgWrong');}
    if(attempts<=0){done=true;kbmsg.style.color='var(--mu)';kbmsg.textContent=t('msgOut');lock();setTimeout(()=>reveal(root,w),500)}
  }
  kbcheck.onclick=doCheck;
  showbtn.onclick=()=>{done=true;lock();reveal(root,w)};

  root.querySelectorAll('.nx').forEach(b=>b.onclick=()=>advance());
  NAV[screenId].left=()=>advance(t('swipeLeftToast'));
  NAV[screenId].right=()=>advance(t('swipeRightToast'));
  attachSwipe(root,NAV[screenId].left,NAV[screenId].right);
 }
 NAV[screenId]={redraw:draw,cur:()=>i};
 draw();
}
deck('#lsteps','#lcard','learn','learn');deck('#rsteps','#rcard','review','review');

document.addEventListener('keydown',e=>{
  const tag=(document.activeElement.tagName||'').toLowerCase();
  if($('#ovl').classList.contains('on'))return;
  if((tag==='input'||tag==='textarea')&&document.activeElement.value)return;
  const scr=document.querySelector('.scr.on').id;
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
function renderHome(){
  $('#hiText').textContent=t('hi');
  $('#dateText').textContent=t('today')+' '+new Date().toLocaleDateString(LANG==='ru'?'ru-RU':'en-US',{day:'numeric',month:'long'});
  $('#dueLabel').textContent=t('dueLabel');$('#dueCount').textContent=t('words',62);$('#estimateLabel').textContent=t('estimate');
  $('#startReviewBtn').textContent=t('startReview');$('#modesHeading').textContent=t('modes');
  $('#tileLearn').textContent=t('tileLearn');$('#tileReview').textContent=t('tileReview');
  $('#tileBlocks').textContent=t('tileBlocks');$('#tileFree').textContent=t('tileFree');
  $('#progressHeading').textContent=t('progress');$('#wordsLearnedLabel').textContent=t('wordsLearned');$('#ownExLabel').textContent=t('ownEx');
  $('#ltitle').textContent=t('newWords');$('#rtitle').textContent=t('reviewTitle');$('#rbadge').textContent=t('wordsBadge',62);
}
const BLOCK_STATS=[[120,64],[18,7],[900,210]];
function renderBlocks(){
  $('#blocksTitle').textContent=t('blocksTitle');$('#blocksSub').textContent=t('blocksSub');$('#createBlockBtn').textContent=t('createBlock');
  const names=t('blockNames');
  $('#blist').innerHTML=BLOCK_STATS.map((b,i)=>`<button class="row" data-pick="${i}"><span class="ic">${names[i][0]}</span><span class="t"><b>${names[i]}</b><span class="mu">${t('words',b[0])} · ${t('learnedN',b[1])}</span><div class="bar" style="height:5px"><i style="width:${b[1]/b[0]*100}%"></i></div></span><span class="pill ${i==0?'sel':''}">${i==0?t('chosen'):t('choose')}</span></button>`).join('');
}
$('#blist').addEventListener?null:null;
document.addEventListener('click',e=>{
  const r=e.target.closest('#blist [data-pick]');if(!r)return;
  const names=t('blockNames');
  document.querySelectorAll('#blist .pill').forEach((p,i)=>{p.className='pill'+(i==r.dataset.pick?' sel':'');p.textContent=i==r.dataset.pick?t('chosen'):t('choose')});
  toast(t('blockSel',names[r.dataset.pick]));
});

const LEARNED=38,MIN_STORY=50;
const drv={on:false,k:0,tries:0,rec:null};
function say(text,cb){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.95;u.onend=cb;u.onerror=cb;speechSynthesis.speak(u)}catch(e){cb&&cb()}}
function driveStop(){if(!drv.on)return;drv.on=false;try{drv.rec&&drv.rec.abort()}catch(e){}try{speechSynthesis.cancel()}catch(e){}
  $('#drvBox').style.display='none';$('#drvBtn').textContent=t('drvStart')}
function driveNext(){drv.k=(drv.k+1)%W.length;drv.tries=0;driveAsk()}
function driveAsk(){if(!drv.on)return;$('#ddef').textContent=W[drv.k].def;$('#dstat').textContent=t('drvSpeaking');say(W[drv.k].def,driveListen)}
function driveListen(){
  if(!drv.on)return;
  const R=window.SpeechRecognition||window.webkitSpeechRecognition;
  const r=new R();r.lang='en-US';r.maxAlternatives=5;r.interimResults=false;drv.rec=r;let handled=false;
  const w=W[drv.k];
  const bad=()=>{if(!drv.on)return;drv.tries++;
    if(drv.tries>=3)say('The word is '+w.en+'. Next one.',driveNext);else say('Not quite. Try again.',driveListen)};
  r.onresult=e=>{handled=true;const alts=[...e.results[0]].map(a=>a.transcript.toLowerCase().replace(/[^a-z\s]/g,''));
    if(alts.some(a=>a.split(/\s+/).includes(w.stem)))say('Correct!',driveNext);else bad()};
  r.onerror=e=>{if(handled)return;handled=true;if(e.error==='not-allowed'){driveStop();toast(t('toastNoMic'));return}bad()};
  r.onend=()=>{if(!handled){handled=true;bad()}};
  $('#dstat').textContent=t('drvListening');
  try{r.start()}catch(e){bad()}
}
$('#drvBtn').onclick=()=>{
  if(drv.on){driveStop();return}
  if(!(window.SpeechRecognition||window.webkitSpeechRecognition)){toast(t('drvNoSpeech'));return}
  drv.on=true;drv.tries=0;$('#drvBox').style.display='block';$('#drvBtn').textContent=t('drvStop');driveAsk();
};
$('#stBtn').onclick=()=>toast(t('stSoon'));
function renderFree(){
  $('#freeTitle').textContent=t('freeTitle');$('#freeSub').textContent=t('freeSub');
  $('#drvTitle').textContent=t('drvTitle');$('#drvDesc').textContent=t('drvDesc');$('#drvBtn').textContent=drv.on?t('drvStop'):t('drvStart');
  $('#stTitle').textContent=t('stTitle');$('#stDesc').textContent=t('stDesc');
  $('#stBar').style.width=Math.min(100,LEARNED/MIN_STORY*100)+'%';$('#stCnt').textContent=t('stCnt',LEARNED,MIN_STORY);
  const open=LEARNED>=MIN_STORY;$('#stBtn').textContent=open?t('stOpen'):'🔒 '+t('stLocked');$('#stBtn').disabled=!open;
}

/* ---------- card menu (3 dots) ---------- */
const clean=v=>v.replace(/[<>]/g,'').trim();
function closeSheet(){$('#ovl').classList.remove('on')}
function redrawCards(){NAV.learn&&NAV.learn.redraw();NAV.review&&NAV.review.redraw();renderFree()}
function openSheet(kind){
  const k=NAV.learn&&NAV.learn.cur?NAV.learn.cur():0;const w=W[k];
  if(!w){toast(t('toastNoCard'));return}
  const sh=$('#sheet');
  if(kind==='edit'){
    sh.innerHTML=`<h2>${t('editTitle')}</h2><label>${t('fWord')}</label><input id="eEn"><label>${t('fTr')}</label><input id="eTr"><label>${t('fRu')}</label><input id="eRu"><label>${t('fDef')}</label><textarea id="eDef"></textarea><div class="two"><button class="btn g" id="sCancel">${t('cancel')}</button><button class="btn" id="sSave">${t('save')}</button></div>`;
    $('#eEn').value=w.en;$('#eTr').value=w.tr;$('#eRu').value=w.ru;$('#eDef').value=w.def;
    $('#sSave').onclick=()=>{
      const en=clean($('#eEn').value);if(!en){$('#eEn').focus();return}
      w.en=en;w.stem=en.replace(/^to\s+/i,'').toLowerCase();w.tr=clean($('#eTr').value);w.ru=clean($('#eRu').value);w.def=clean($('#eDef').value);
      closeSheet();redrawCards();toast(t('toastCardSaved'));
    };
  }else{
    sh.innerHTML=`<h2>${t('addTitle')}</h2><p class="mu">${esc(w.en)}</p><label>${t('fSent')}</label><textarea id="aSent"></textarea><label>${t('fSentTr')}</label><textarea id="aTr"></textarea><div class="two"><button class="btn g" id="sCancel">${t('cancel')}</button><button class="btn" id="sSave">${t('save')}</button></div>`;
    $('#sSave').onclick=()=>{
      const sent=clean($('#aSent').value);if(!sent){$('#aSent').focus();return}
      const m=new RegExp(w.stem.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i').exec(sent);
      if(!m){toast(t('needWordIn',w.stem));return}
      w.ex.push([sent.slice(0,m.index),m[0],sent.slice(m.index+m[0].length),clean($('#aTr').value)]);
      closeSheet();redrawCards();toast(t('toastExAdded'));
    };
  }
  $('#sCancel').onclick=closeSheet;
  $('#ovl').classList.add('on');
}
$('#lmore').onclick=e=>{e.stopPropagation();$('#lmenu').classList.toggle('on')};
document.addEventListener('click',()=>$('#lmenu').classList.remove('on'));
$('#miEdit').onclick=()=>openSheet('edit');
$('#miAdd').onclick=()=>openSheet('add');
$('#ovl').addEventListener('click',e=>{if(e.target.id==='ovl')closeSheet()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});

function applyLang(){
  document.documentElement.lang=LANG;
  document.querySelectorAll('.langToggle').forEach(b=>b.textContent=LANG==='en'?'RU':'EN');
  document.querySelectorAll('.themeToggle').forEach(b=>b.textContent=t('theme'));
  buildNav();$('#miEdit').textContent=t('menuEdit');$('#miAdd').textContent=t('menuAdd');renderHome();renderBlocks();renderFree();
  NAV.learn&&NAV.learn.redraw&&NAV.learn.redraw();
  NAV.review&&NAV.review.redraw&&NAV.review.redraw();
}
document.querySelectorAll('.langToggle').forEach(b=>b.onclick=()=>{LANG=LANG==='en'?'ru':'en';try{localStorage.setItem('wf_lang',LANG)}catch(e){}applyLang()});

go('home');applyLang();
