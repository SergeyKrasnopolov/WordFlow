/* One cancellable channel for bundled voices, browser speech and personal recordings. */
const WFSpeech=(()=>{
 let serial=0,active=null,current=null,generatedURL=null,pendingResume=null,systemSpeaking=false;let realClip=false,nextSystemFemale=true;const listeners=new Set(),finishListeners=new Set();
 const announce=()=>{for(const fn of listeners)fn(current)};
 const LEVELS=['off','word','def','ex1','wordex','all'];   // autoplay: nothing · word · word+definition · +1st example · everything
 const REVIEW_LEVELS=['off','word','def','first','random','examples','all'];
 const defaults={engine:'system',kokoroVoice:'am_michael',speed:1,pauseMs:300,myVoice:false,learnDefinition:false,autoplay:true,showRecordButtons:true,skipDefinitionWithWord:false,playAllPauseMs:600};let prefs={...defaults};
 function normalize(p){const level=LEVELS.includes(p.autoplayLevel)?p.autoplayLevel:(p.autoplay===false?'off':(p.learnDefinition===true?'def':'word'));   // older saved settings only had autoplay + learnDefinition
  return {engine:p.engine==='kokoro'?'kokoro':'system',kokoroVoice:['af_heart','alternate'].includes(p.kokoroVoice)?p.kokoroVoice:'am_michael',showRecordButtons:p.showRecordButtons!==false,autoplayLevel:level,reviewRevealLevel:REVIEW_LEVELS.includes(p.reviewRevealLevel)?p.reviewRevealLevel:(level==='off'?'off':'word'),finishReviewClip:p.finishReviewClip===true,autoplay:level!=='off',learnDefinition:level==='def'||level==='ex1'||level==='all',myVoice:p.myVoice===true,speed:Number.isFinite(+p.speed)?Math.max(.5,Math.min(2,+p.speed)):1,pauseMs:[0,150,300,600].includes(+p.pauseMs)?+p.pauseMs:300,skipDefinitionWithWord:p.skipDefinitionWithWord===true,wordGapMs:[0,300,500,600,1000,1500,2500].includes(+p.playAllPauseMs)?+p.playAllPauseMs:
   [0,300,500,600,1000,1500,2500].includes(+p.wordGapMs)?+p.wordGapMs:600,
   playAllPauseMs:[0,300,500,600,1000,1500,2500,3000,4000,5000].includes(+p.playAllPauseMs)?+p.playAllPauseMs:600}}
 try{prefs=normalize({...defaults,...JSON.parse((globalThis.WFDeviceSettings?.storage ?? globalThis.WFProfiles?.storage ?? localStorage).getItem('wf_audio_settings')||'{}')})}catch(e){}
 function configure(p){stop();const merged={...prefs,...p};if(!('autoplayLevel' in p)&&('autoplay' in p||'learnDefinition' in p))delete merged.autoplayLevel;prefs=normalize(merged);try{(globalThis.WFDeviceSettings?.storage ?? globalThis.WFProfiles?.storage ?? localStorage).setItem('wf_audio_settings',JSON.stringify(prefs))}catch(e){}return {...prefs}}
 function stop(){serial++;finishListeners.clear();pendingResume=null;systemSpeaking=false;current=null;announce();if(active){active.onended=active.onerror=null;active.pause();active=null}try{speechSynthesis.cancel()}catch(e){}if(generatedURL){URL.revokeObjectURL(generatedURL);generatedURL=null}}
 // Actual silent audio opens the output route before the spoken clip starts.
 function silence(ms){const n=Math.round(22050*ms/1000)*2,b=new ArrayBuffer(44+n),v=new DataView(b);const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};str(0,'RIFF');v.setUint32(4,36+n,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,22050,true);v.setUint32(28,44100,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n,true);return 'data:audio/wav;base64,'+btoa(String.fromCharCode(...new Uint8Array(b)))}
 function pause(){if(!current||current.paused)return false;current.paused=true;if(active)active.pause();if(systemSpeaking)try{speechSynthesis.pause()}catch(_){}announce();return true}
 function resume(){if(!current?.paused)return false;current.paused=false;announce();const next=pendingResume;pendingResume=null;if(next)next();else if(active){const item=current;active.play()?.catch(()=>{if(item===current&&!item.paused)stop()})}else if(systemSpeaking)try{speechSynthesis.resume()}catch(_){}return true}
 function play(text,{src,onend,onerror,recording=false,preferSrc=false,allowGenerate=true,skipOriginal=false,key=null,lead,engine,storyVoice,player=null,lang="en-US"}={}){
  stop();realClip=false;current={key,text,recording};announce();const ticket=serial,p={...prefs,...(storyVoice?{kokoroVoice:storyVoice}:{}),...(['kokoro','system'].includes(engine)?{engine}: {})};let finished=false,fallingBack=false,useGenerated=false,kokoroRequested=false;
  const valid=()=>ticket===serial&&!finished;const defer=fn=>{if(!valid())return true;if(current.paused){pendingResume=fn;return true}return false};
  const finish=err=>{if(!valid())return;const callbacks=[...finishListeners];finishListeners.clear();finished=true;pendingResume=null;systemSpeaking=false;active=null;if(generatedURL){URL.revokeObjectURL(generatedURL);generatedURL=null}current=null;announce();try{if(err)onerror?.(err);else onend?.()}finally{if(serial===ticket&&!current)for(const cb of callbacks)cb()}};
  const fallback=()=>{if(defer(fallback)||fallingBack)return;fallingBack=true;realClip=false;
   if(active){active.onended=active.onerror=null;active.pause();active=null}
   if(recording){finish(new Error('Recording unavailable'));return}
   if(kokoroRequested){finish(new Error('Kokoro audio could not be played'));return}
   if(p.engine==='kokoro'&&allowGenerate){fallingBack=false;requestKokoro();return}
   try{const voices=speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===lang.toLowerCase().split(/[-_]/)[0]);const male=/\b(david|mark|daniel|alex|aaron|guy|george|james|thomas|ryan)\b/i;
    const female=/\b(female|zira|samantha|karen|moira|tessa|susan|jenny|aria|jane|emma|olivia|sara|amy|joanna)\b/i;
    const score=v=>(v.lang.toLowerCase().replace('_','-')===lang.toLowerCase()?10:0)+(/natural|neural|online/i.test(v.name)?5:0);
    const ordered=voices.sort((a,b)=>score(b)-score(a)),dialogue=!storyVoice&&String(text).match(/^\s*A\s*:\s*([\s\S]+?)\s+B\s*:\s*([\s\S]+)$/i);
    const turns=dialogue?[dialogue[1],dialogue[2]]:[text];
    const maleVoice=ordered.find(v=>/\bmale\b/i.test(v.name)||male.test(v.name)),otherVoice=ordered.find(v=>female.test(v.name))||ordered.find(v=>v!==maleVoice);
    const wantFemale=storyVoice==='story:af_heart'||p.kokoroVoice==='af_heart'||(p.kokoroVoice==='alternate'&&nextSystemFemale);
    if(!dialogue&&p.kokoroVoice==='alternate')nextSystemFemale=!nextSystemFemale;
    const speakTurn=i=>{if(defer(()=>speakTurn(i)))return;try{
      const u=new SpeechSynthesisUtterance(turns[i]);u.lang=lang;u.rate=p.speed;u.pitch=1;
      u.voice=(dialogue?(i===0?otherVoice:maleVoice):(wantFemale?otherVoice:maleVoice))||ordered[0]||null;
      u.onend=()=>{if(!valid())return;if(i+1<turns.length)speakTurn(i+1);else finish()};u.onerror=e=>finish(e);systemSpeaking=true;speechSynthesis.speak(u)
    }catch(e){finish(e)}};speakTurn(0)
   }catch(e){finish(e)}
  };
  const originalClip=skipOriginal?null:(typeof AUDIO_CLIPS!=='undefined'&&AUDIO_CLIPS[text])||(typeof AUDIO_MALE_CLIPS!=='undefined'&&AUDIO_MALE_CLIPS[text])||null;
  const imported=typeof WFImports!=='undefined'&&WFImports.isMedia(src);
  const dialogue=/^\s*A\s*:[\s\S]+?\s+B\s*:/i.test(text);
  // A legacy Anki dialogue may only have its first sound. Preserve its file in storage,
  // but use complete text speech rather than pretending that the single file has both turns.
  const legacyPartial=dialogue&&imported&&!recording&&!preferSrc;
  const sequence=Array.isArray(src)?src:null;
  let url=legacyPartial?null:recording||imported||preferSrc?src:(src||originalClip);
  let position=0;
  const nextClip=()=>{if(!valid())return;if(!sequence||++position>=sequence.length){finish();return}resolveClip(sequence[position],begin)};
  function resolveClip(ref,callback){
   if(typeof WFImports!=='undefined'&&WFImports.isMedia(ref)){WFImports.mediaURL(ref).then(resolved=>{if(valid()){url=resolved;callback()}}).catch(fallback)}
   else{url=ref;callback()}
  }
  const begin=()=>{if(defer(begin))return;if(!url){fallback();return}
   try{if(!active)active=player||new Audio();active.src=url;realClip=true;active.playbackRate=p.speed;active.preservesPitch=true;active.onended=()=>sequence&&!useGenerated?nextClip():finish();active.onerror=fallback;active.play()?.catch(fallback)}catch(e){fallback()}
  };
  const pause=lead===undefined?p.pauseMs:lead;   // parts after the first one of a sequence use lead:0, the pause between them comes from playAllPauseMs
  const start=()=>{if(defer(start))return;if(pause){try{realClip=false;if(player){active=player;active.playbackRate=1;active.src=silence(pause)}else active=new Audio(silence(pause));active.onended=begin;active.onerror=begin;active.play()?.catch(begin)}catch(e){begin()}}else begin();};
  const ordinary=()=>{if(!valid())return;if(sequence?.length)resolveClip(sequence[0],start);else if(imported&&!legacyPartial)resolveClip(src,start);else start()};
  const kokoro=globalThis.WFKokoro;
  // Existing imported, bundled, uploaded, generated or personal audio takes priority.
  const hasSavedAudio=!!originalClip||(Array.isArray(src)?src.some(Boolean):!!src);
  const missing=!hasSavedAudio||legacyPartial;
  const playGenerated=blob=>{if(!valid())return;current.phase='playing';announce();generatedURL=URL.createObjectURL(blob);url=generatedURL;useGenerated=true;start()};
  function requestKokoro(){
   if(!valid())return;kokoroRequested=true;
   if(!kokoro?.eligible(text)){finish(new Error('Kokoro: generator unavailable or unsupported text'));return}
   current.phase='generating';announce();
   // Wait for the worker rather than silently switching voice after ten seconds.
   kokoro.get(text,p.kokoroVoice,valid).then(playGenerated).catch(e=>finish(new Error('Kokoro: '+(e.message||e))));
  }
  if(!recording&&allowGenerate&&missing&&p.engine==='kokoro'){requestKokoro()}
  else if(!recording&&allowGenerate&&missing&&p.engine==='system'&&kokoro?.getCached&&kokoro.eligible(text)){
   kokoro.getCached(text,p.kokoroVoice).then(blob=>{if(!valid())return;if(blob){kokoroRequested=true;playGenerated(blob)}else ordinary()}).catch(ordinary);
  }else ordinary();
 }
 /* 0..1 while a real clip plays (not during the lead-in pause or speech synthesis), otherwise null */
 function progress(){try{return active&&realClip&&Number.isFinite(active.duration)&&active.duration>0?Math.min(1,active.currentTime/active.duration):null}catch(e){return null}}
 function transport(){
  if(!current)return 'idle';
  if(current.paused)return 'paused';
  if(current.phase==='generating')return 'generating';
  if(active)return active;
  if(systemSpeaking)return speechSynthesis.paused||speechSynthesis.speaking===false?'interrupted':'speaking';
  return 'loading';
 }
 return {play,stop,pause,resume,progress,transport,isPlaying:()=>!!current&&!current.paused&&current.phase!=='generating'&&(realClip||systemSpeaking),whenFinished:(expected,callback)=>{if(current!==expected||!expected)return false;finishListeners.add(callback);return true},current:()=>current,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},settings:()=>({...prefs}),configure};
})();



