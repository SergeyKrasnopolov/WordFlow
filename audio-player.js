/* One cancellable playback channel for bundled clips, personal recordings and TTS. */
const WFSpeech=(()=>{
 let serial=0,active=null,voice=null;
 function chooseVoice(){
  try{const voices=speechSynthesis.getVoices().filter(v=>/^en[-_]/i.test(v.lang));
   const score=v=>(/^en[-_]US$/i.test(v.lang)?100:0)+(/natural|neural|online/i.test(v.name)?30:0)+(/samantha|aria|jenny|ava|google/i.test(v.name)?10:0);
   voice=voices.sort((a,b)=>score(b)-score(a))[0]||null;
  }catch(e){}
 }
 function stop(){serial++;if(active){active.onended=active.onerror=null;active.pause();active=null}try{speechSynthesis.cancel()}catch(e){}}
 function play(text,{src,onend,onerror,recording=false}={}){
  stop();const ticket=serial;let finished=false,fallingBack=false;
  const finish=err=>{if(ticket!==serial||finished)return;finished=true;active=null;if(err)onerror?.(err);else onend?.()};
  const fallback=()=>{if(ticket!==serial||finished||fallingBack)return;fallingBack=true;
   if(active){active.onended=active.onerror=null;active.pause();active=null}
   if(recording){finish(new Error('Recording unavailable'));return}
   try{chooseVoice();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=1;u.pitch=1;if(voice)u.voice=voice;u.onend=()=>finish();u.onerror=e=>finish(e);speechSynthesis.speak(u)}catch(e){finish(e)}
  };
  const bundled=typeof AUDIO_CLIPS!=='undefined'?AUDIO_CLIPS[text]:null;
  const url=recording?src:(bundled||src);
  if(!url){fallback();return}
  try{active=new Audio(url);active.playbackRate=1;active.onended=()=>finish();active.onerror=fallback;const promise=active.play();if(promise)promise.catch(fallback)}catch(e){fallback()}
 }
 chooseVoice();try{speechSynthesis.addEventListener('voiceschanged',chooseVoice)}catch(e){}
 return {play,stop};
})();
