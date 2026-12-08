const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..');let spoken=[],players=[],ended=0,failed=0;
class Audio{constructor(src){this.src=src;players.push(this)}play(){return Promise.resolve()}pause(){this.paused=true}}
const c={btoa:s=>Buffer.from(s,"binary").toString("base64"),localStorage:{getItem:()=>null,setItem(){}},Audio,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},speechSynthesis:{getVoices:()=>[{lang:'en-US',name:'Natural English'}],cancel(){},speak(u){spoken.push(u)},addEventListener(){}}};vm.createContext(c);
for(const f of ['data.js','audio-clips.js','audio-male-clips.js','audio-player.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);
const run=s=>vm.runInContext(s,c);c.done=()=>ended++;c.fail=()=>failed++;
run('WFSpeech.configure({pauseMs:0})');
const words=run('W'),clips=run('AUDIO_CLIPS');
for(const w of words){for(const t of [w.en,w.stem,w.def,...w.ex.map(x=>x.slice(0,3).join(''))]){assert(clips[t],t);assert(fs.statSync(path.join(root,clips[t])).size>1000)}}
run('WFSpeech.play(W[0].def,{onend:done,onerror:fail})');const first=players.at(-1);assert.equal(first.src,clips[words[0].def]);
const oldEnd=first.onended;run('WFSpeech.play(W[1].def,{onend:done})');assert(first.paused);oldEnd();assert.equal(ended,0);players.at(-1).onended();assert.equal(ended,1);
run('WFSpeech.play("An edited definition",{onend:done})');assert.equal(spoken.at(-1).text,'An edited definition');assert.equal(spoken.at(-1).rate,1);
run('WFSpeech.play(W[0].def)');players.at(-1).onerror();assert.equal(spoken.at(-1).text,words[0].def);
const before=spoken.length;run('WFSpeech.play("personal",{src:"blob:my-recording",recording:true,onerror:fail})');assert.equal(players.at(-1).src,'blob:my-recording');players.at(-1).onerror();assert.equal(spoken.length,before);assert.equal(failed,1);
const male=run('AUDIO_MALE_CLIPS');for(const text of Object.keys(male))assert(fs.statSync(path.join(root,male[text])).size>1000);
run('WFSpeech.configure({kokoroVoice:"am_michael",speed:.85,pauseMs:300});WFSpeech.play(W[0].def,{onend:done})');
const warm=players.at(-1);assert.match(warm.src,/^data:audio\/wav/);warm.onended();assert.equal(warm.src,clips[words[0].def]);assert.equal(warm.playbackRate,.85);assert.equal(warm.preservesPitch,true);
run('WFSpeech.play(W[1].def)');const canceled=players.at(-1),delayed=canceled.onended;run('WFSpeech.stop()');delayed();assert.match(canceled.src,/^data:audio\/wav/);assert(canceled.paused);
run('WFSpeech.configure({speed:2,myVoice:true,pauseMs:0});WFSpeech.play(W[0].def)');assert.equal(players.at(-1).playbackRate,2);run('WFSpeech.configure({speed:.5});WFSpeech.play(W[0].def)');assert.equal(players.at(-1).playbackRate,.5);
run('WFSpeech.configure({pauseMs:0});WFSpeech.play("A: The food is good. B: I agree.",{src:["blob:a","blob:b"],onend:done})');
const beforeSequence=ended;assert.equal(players.at(-1).src,'blob:a');players.at(-1).onended();assert.equal(players.at(-1).src,'blob:b');assert.equal(ended,beforeSequence);players.at(-1).onended();assert.equal(ended,beforeSequence+1);
run('WFSpeech.play("A: The food is good. B: I agree.",{onend:done})');assert.equal(spoken.at(-1).text,'The food is good.');spoken.at(-1).onend();assert.equal(spoken.at(-1).text,'I agree.');spoken.at(-1).onend();
c.WFImports={isMedia:v=>typeof v==='string'&&v.startsWith('wfmedia:'),mediaURL:async()=> 'blob:only-first'};
run('WFSpeech.play("A: The food is good. B: I agree.",{src:"wfmedia:legacy",onend:done})');assert.equal(spoken.at(-1).text,'The food is good.');spoken.at(-1).onend();assert.equal(spoken.at(-1).text,'I agree.');spoken.at(-1).onend();
run('WFSpeech.play(W[0].def,{skipOriginal:true})');assert.equal(spoken.at(-1).text,words[0].def);
run('WFSpeech.stop()');console.log('PASS: all starter clips present, exact-text fallback, one playback channel, cancellation and personal recordings');

(async()=>{
 let generations=0;
 c.setTimeout=setTimeout;c.clearTimeout=clearTimeout;c.URL={createObjectURL:()=> 'blob:kokoro',revokeObjectURL(){}};
 c.WFKokoro={ready:()=>true,eligible:()=>true,get:async()=>{generations++;return {size:42}}};
 run('WFSpeech.configure({engine:"kokoro",voice:"original",pauseMs:0});WFSpeech.play(W[0].def)');
 assert.equal(generations,0);assert.equal(players.at(-1).src,clips[words[0].def]);
 run('WFSpeech.play("Imported text",{src:"wfmedia:sample"})');assert.equal(generations,0);await Promise.resolve();
 run('WFSpeech.play("Existing generated",{src:"blob:generated",preferSrc:true})');assert.equal(generations,0);assert.equal(players.at(-1).src,'blob:generated');
 run('WFSpeech.play("Personal",{src:"blob:mine",recording:true})');assert.equal(generations,0);
 run('WFSpeech.play("Original requested",{allowGenerate:false})');assert.equal(generations,0);
 run('WFSpeech.configure({kokoroVoice:"alternate"});WFSpeech.play("New text without audio")');assert.equal(run('WFSpeech.settings().kokoroVoice'),'alternate');assert.equal(generations,1);await new Promise(r=>setImmediate(r));assert.equal(players.at(-1).src,'blob:kokoro');
 run('WFSpeech.stop()');
 const spokenBefore=spoken.length;let resolveSlow;c.WFKokoro.get=()=>new Promise(r=>resolveSlow=r);
 run('WFSpeech.play("Slow Kokoro sentence")');assert.equal(run('WFSpeech.current().phase'),'generating');assert.equal(spoken.length,spokenBefore);resolveSlow({size:42});await new Promise(r=>setImmediate(r));assert.equal(players.at(-1).src,'blob:kokoro');
 c.WFKokoro.get=async()=>{throw Error('model missing')};run('WFSpeech.play("Missing generator",{onerror:fail})');await new Promise(r=>setImmediate(r));assert.equal(spoken.length,spokenBefore,'never silently switch to system speech');assert.equal(run('WFSpeech.current()'),null);
 c.WFKokoro.get=async()=>({size:42});run('WFSpeech.play("Unreadable original",{src:"broken:audio"})');players.at(-1).onerror();await new Promise(r=>setImmediate(r));assert.equal(players.at(-1).src,'blob:kokoro');assert.equal(spoken.length,spokenBefore);
 run('WFSpeech.stop()');console.log('PASS: Kokoro only generates when saved audio is absent or unreadable; no silent fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
