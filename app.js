const $=s=>document.querySelector(s);
function esc(s){return s.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}
function md(s){return s.replace(/\*(.+?)\*/g,'<b>$1</b>')}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');setTimeout(()=>e.classList.remove('on'),1800)}
let saved=[];
function go(id){document.querySelectorAll('.scr').forEach(s=>s.classList.toggle('on',s.id===id));document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===id));$('main').scrollTop=0}
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g)go(g.dataset.go)});
$('#theme').onclick=()=>{const r=document.documentElement;const dark=(r.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'))==='dark';r.dataset.theme=dark?'light':'dark'};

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
  <p class="def">${w.def}</p>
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

  root.querySelector('.trword').onclick=function(){this.classList.toggle('open');root.querySelector('.trword-box').classList.toggle('show')};
  root.querySelectorAll('.trex').forEach(b=>b.onclick=function(){this.classList.toggle('open');this.closest('.ex').querySelector('.ex-tr').classList.toggle('show')});

  const kbinput=root.querySelector('.kbinput'),kbfield=root.querySelector('.kbfield'),mic=root.querySelector('.mic'),
        kbmsg=root.querySelector('.kbmsg'),helphint=root.querySelector('.helphint'),attemptsEl=root.querySelector('.attempts'),
        kbcheck=root.querySelector('.kbcheck'),helpbtn=root.querySelector('.helpbtn'),showbtn=root.querySelector('.showbtn');

  kbinput.addEventListener('input',()=>{
    const g=kbinput.value.trim();
    kbfield.classList.toggle('short',g.length>0&&g.length<target.length);
    helphint.style.opacity=0;
  });
  kbinput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();doCheck()}});
  mic.onclick=()=>dictate(mic,tr=>{kbinput.value=tr.trim();kbinput.dispatchEvent(new Event('input'))});

  let helpTimer;
  helpbtn.onclick=()=>{
    const g=kbinput.value.trim().toLowerCase();
    let p=0;while(p<g.length&&p<target.length&&g[p]===target[p])p++;
    let html;
    if(g&&g===target)html=`<span style="color:var(--ok)">${t('helpDone')}</span>`;
    else if(g.length<=p)html=`<span style="color:var(--mu)">${t('helpProgress')(esc(target.slice(p,p+1)))}</span>`;
    else html=`${esc(g.slice(0,p))}<u style="color:var(--bad);text-decoration-color:var(--bad)">${esc(g.slice(p))}</u>`;
    helphint.innerHTML=html;helphint.style.opacity=1;
    clearTimeout(helpTimer);helpTimer=setTimeout(()=>{helphint.style.opacity=0},1100);
  };

  function lock(){kbinput.disabled=true;mic.disabled=true;kbcheck.disabled=true;helpbtn.disabled=true;showbtn.disabled=true}

  function doCheck(){
    if(done)return;
    const g=kbinput.value.trim().toLowerCase();
    if(!g){kbmsg.style.color='var(--mu)';kbmsg.textContent=t('msgEnter');return}
    if(g===target){kbmsg.style.color='var(--ok)';kbmsg.textContent=t('msgCorrect');done=true;lock();setTimeout(()=>reveal(root,w),350);return}
    attempts--;attemptsEl.textContent=t('attempts',Math.max(attempts,0));
    if(g.length<target.length){kbfield.classList.add('short');kbmsg.style.color='var(--wa)';kbmsg.textContent=t('msgShort');}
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
 NAV[screenId]={redraw:draw};
 draw();
}
deck('#lsteps','#lcard','learn','learn');deck('#rsteps','#rcard','review','review');

document.addEventListener('keydown',e=>{
  const tag=(document.activeElement.tagName||'').toLowerCase();
  if(tag==='input'||tag==='textarea')return;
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
  $('#theme').textContent=t('theme');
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

let cur=0;
function renderFree(){
  $('#freeSub').textContent=t('freeSub');$('#yourSentenceLabel').textContent=t('yourSentence');
  $('#ftext').placeholder=t('textPlaceholder');$('#fsave').textContent=t('saveExample');
  $('#mySentencesHeading').textContent=t('mySentences');
  const names=t('blockNames'); // unused here, kept for symmetry
  $('#fchips').innerHTML=W.map((w,i)=>`<button class="${i===cur?'on':''}" data-i="${i}">${w.en.replace('to ','')}</button>`).join('');
  fw();
  renderSavedList();
}
function fw(){const w=W[cur];$('#fword').textContent=w.en;$('#ftr').textContent=w.tr+' · '+w.ru;$('#ftext').value='';recorder($('#frec'),t('recordLabel'),null)}
document.addEventListener('click',e=>{const b=e.target.closest('#fchips button');if(!b)return;cur=+b.dataset.i;document.querySelectorAll('#fchips button').forEach(x=>x.classList.toggle('on',x===b));fw()});
function renderSavedList(){
  const mine=saved.filter(x=>typeof x==='string');
  $('#fsaved').innerHTML= mine.length? mine.map(x=>`<div class="ex"><div class="exhead"><button class="round o sp" data-t="${x.replace(/"/g,'')}">${PLAY}</button><div class="ex-text">${x.replace(/</g,'&lt;')}</div></div></div>`).join('')
    : `<p class="mu" id="emptyMy">${t('emptyMy')}</p>`;
  $('#fsaved').querySelectorAll('.sp').forEach(b=>b.onclick=()=>speak(b.dataset.t));
}
$('#fsave').onclick=()=>{const val=$('#ftext').value.trim();if(!val){toast(t('toastNeedText'));return}
 saved.push(val);$('#cnt').textContent=saved.length;renderSavedList();$('#ftext').value='';toast(t('toastSaved'));};

function applyLang(){
  document.documentElement.lang=LANG;
  $('#langBtn').textContent=LANG==='en'?'RU':'EN';
  buildNav();renderHome();renderBlocks();renderFree();
  NAV.learn&&NAV.learn.redraw&&NAV.learn.redraw();
  NAV.review&&NAV.review.redraw&&NAV.review.redraw();
}
$('#langBtn').onclick=()=>{LANG=LANG==='en'?'ru':'en';try{localStorage.setItem('wf_lang',LANG)}catch(e){}applyLang()};

go('home');applyLang();
