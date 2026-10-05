const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');let spoken=[],players=[],ended=0,failed=0;
class Audio{constructor(src){this.src=src;players.push(this)}play(){return Promise.resolve()}pause(){this.paused=true}}
const c={Audio,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},speechSynthesis:{getVoices:()=>[{lang:'en-US',name:'Natural English'}],cancel(){},speak(u){spoken.push(u)},addEventListener(){}}};vm.createContext(c);
for(const f of ['data.js','audio-clips.js','audio-player.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);
const run=s=>vm.runInContext(s,c);c.done=()=>ended++;c.fail=()=>failed++;
const words=run('W'),clips=run('AUDIO_CLIPS');
for(const w of words){for(const t of [w.en,w.stem,w.def,...w.ex.map(x=>x.slice(0,3).join(''))]){assert(clips[t],t);assert(fs.statSync(path.join(root,clips[t])).size>1000)}}
run('WFSpeech.play(W[0].def,{onend:done,onerror:fail})');const first=players.at(-1);assert.equal(first.src,clips[words[0].def]);
const oldEnd=first.onended;run('WFSpeech.play(W[1].def,{onend:done})');assert(first.paused);oldEnd();assert.equal(ended,0);players.at(-1).onended();assert.equal(ended,1);
run('WFSpeech.play("An edited definition",{onend:done})');assert.equal(spoken.at(-1).text,'An edited definition');assert.equal(spoken.at(-1).rate,1);
run('WFSpeech.play(W[0].def)');players.at(-1).onerror();assert.equal(spoken.at(-1).text,words[0].def);
const before=spoken.length;run('WFSpeech.play("personal",{src:"blob:my-recording",recording:true,onerror:fail})');assert.equal(players.at(-1).src,'blob:my-recording');players.at(-1).onerror();assert.equal(spoken.length,before);assert.equal(failed,1);
run('WFSpeech.stop()');console.log('PASS: all starter clips present, exact-text fallback, one playback channel, cancellation and personal recordings');
