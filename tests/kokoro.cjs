const assert=require('node:assert/strict');
const {voiceFor,cacheKey,eligible,MAX_BYTES}=require('../kokoro-local.js');
assert.equal(voiceFor('Hello','af_heart'),'af_heart');
assert.equal(voiceFor('Hello','af_bella'),'am_michael');
assert.equal(voiceFor('A: Hello. B: Hi.','am_michael'),'dialogue');
assert.equal(cacheKey('A: Hello. B: Hi.','af_heart'),cacheKey('A: Hello. B: Hi.','am_michael'));
assert.notEqual(cacheKey('Hello','af_heart'),cacheKey('Hello','am_michael'));
assert.notEqual(cacheKey('Hello','af_heart'),cacheKey('Hello!','af_heart'));
assert.equal(eligible('Hello there'),true);assert.equal(eligible('Привет'),false);assert.equal(eligible(''),false);assert.equal(MAX_BYTES,256*1024*1024);
console.log('PASS: Kokoro voice selection, text-sensitive cache keys and cache bound');

const {cacheInventory}=require('../kokoro-local.js');
const urls=['https://huggingface.co/example/resolve/main/onnx/model_quantized.onnx','https://huggingface.co/example/resolve/main/voices/am_michael.bin','https://huggingface.co/example/resolve/main/voices/af_heart.bin'];
assert.equal(cacheInventory(urls).complete,true);
assert.equal(cacheInventory(urls.slice(0,2)).complete,false);
assert.equal(cacheInventory([]).complete,false);
assert.equal(cacheInventory([urls[0].replace('model_quantized','model_fp16'),...urls.slice(1)]).complete,false);
console.log('PASS: offline model and both voices must be present in cache');

const {cacheKeys,alternateVoice,makePack,parsePack}=require('../kokoro-local.js');
assert.equal(voiceFor('Hello','alternate'),'alternate');assert.equal(voiceFor('A: Hi. B: Bye.','alternate'),'dialogue');
assert.equal(alternateVoice(null),'af_heart');assert.equal(alternateVoice('am_michael'),'am_michael');
assert.equal(cacheKeys('Hello','alternate')[0],cacheKey('Hello','alternate'));
assert(cacheKeys('Hello','am_michael').includes(cacheKey('Hello','alternate')));
(async()=>{
 const wav=new Blob([Buffer.from('RIFF0000WAVEdata')],{type:'audio/wav'});
 const key=cacheKey('Hello','alternate'),pack=await makePack([[key,{blob:wav}]]);
 const rows=await parsePack(pack);assert.equal(rows.length,1);assert.equal(rows[0][0],key);assert.equal(rows[0][1].pinned,true);assert.equal(await rows[0][1].blob.text(),await wav.text());
 await assert.rejects(parsePack(new Blob(['bad'])));await assert.rejects(parsePack(pack.slice(0,pack.size-1)));await assert.rejects(makePack([[key,{blob:wav}],[key,{blob:wav}]]));
 console.log('PASS: alternate voice cache lookup and audio-only package round trip/validation');
})().catch(e=>{console.error(e);process.exitCode=1});

/* Check the bounded scheduler, including stopping without abandoning active jobs. */
(async()=>{
 const {runParallel,parallelLimit}=require('../kokoro-local.js');
 assert.equal(parallelLimit(6),6);assert.equal(parallelLimit(99),2);
 let running=0,peak=0;const done=[];
 await runParallel(Array.from({length:15},(_,i)=>i),6,async(i)=>{running++;peak=Math.max(peak,running);await Promise.resolve();done.push(i);running--});
 assert.equal(peak,6);assert.equal(done.length,15);assert.equal(new Set(done).size,15);
 let stop=false,started=0,finished=0;
 await runParallel(Array.from({length:12},(_,i)=>i),3,async()=>{started++;await Promise.resolve();stop=true;finished++},()=>stop);
 assert.equal(started,3);assert.equal(finished,3);
 let settled=0;await assert.rejects(runParallel([0,1,2,3],2,async i=>{await Promise.resolve();settled++;if(i===0)throw Error('test failure')}),/test failure/);assert(settled>=2);
 console.log('PASS: bounded six-task scheduler, cancellation, failure drain');
})().catch(e=>{console.error(e);process.exitCode=1});

/* Card progress counts whole cards, not clips, including shared text. */
{
 const {createCardProgress}=require('../kokoro-local.js');
 const p=createCardProgress([['word','definition','example'],['definition','example2'],[],['word','word']]);
 assert.deepEqual(p.snapshot(),{cardsTotal:4,cardsDone:1,cardsCreated:0});
 p.complete('word',true);assert.equal(p.snapshot().cardsDone,2);
 p.complete('definition');assert.equal(p.snapshot().cardsDone,2);
 p.complete('example',true);assert.equal(p.snapshot().cardsDone,3);
 p.complete('example2');p.complete('example2',true);
 assert.deepEqual(p.snapshot(),{cardsTotal:4,cardsDone:4,cardsCreated:2});
 console.log('PASS: complete cards, cached clips, shared text, duplicate events');
}

(async()=>{if(!globalThis.crypto?.subtle)return;const wav=new Blob([Buffer.from('RIFF0000WAVEdata')],{type:'audio/wav'}),pack=await makePack([[cacheKey('Check','am_michael'),{blob:wav}]]);let progress;await parsePack(pack,p=>progress=p);assert.equal(progress.done,1);const corrupted=new Uint8Array(await pack.arrayBuffer());corrupted[corrupted.length-1]^=1;await assert.rejects(parsePack(new Blob([corrupted])),/checksum mismatch/);console.log('PASS: audio payload checksum and validation progress')})().catch(e=>{console.error(e);process.exitCode=1});

{const {autoParallelCap,createAutoTuner}=require('../kokoro-local.js');assert.equal(autoParallelCap(8,2),1);assert.equal(autoParallelCap(8,8),4);const t=createAutoTuner(4);assert.equal(t.sample(100,10),1);assert.equal(t.sample(100,10),2);assert.equal(t.sample(150,10),3);assert.equal(t.sample(140,10),2);assert.equal(t.sample(20,10),2);assert.equal(t.sample(20,10),1);assert.equal(t.reduce(),1);console.log('PASS: auto mode benchmarks throughput and reduces load');}

{const {autoParallelCap,createAutoTuner,parallelLimit}=require('../kokoro-local.js');assert.equal(parallelLimit(16),16);assert.equal(autoParallelCap(16,8,true),16);assert.equal(autoParallelCap(16,4,true),4);assert.equal(autoParallelCap(16,8,false),4);assert.equal(autoParallelCap(8,undefined,true),8);const t=createAutoTuner(16);for(let i=0;i<8;i++)t.sample(100*2**i,10);assert.equal(t.limit,16);assert.equal(t.reduce(),1);console.log('PASS: desktop hardware limits and adaptive ramp to 16');}

{const {batchConcurrency,createAutoTuner}=require('../kokoro-local.js');assert.deepEqual(batchConcurrency(16,16,true),{auto:false,start:16});assert.deepEqual(batchConcurrency(12,8,true),{auto:false,start:8});assert.deepEqual(batchConcurrency('auto',16,true),{auto:true,start:4});assert.equal(createAutoTuner(16,4).limit,4);console.log('PASS: manual high concurrency starts directly, Auto starts with multiple workers');}

/* Story-only packages retain all cached voice variants and exclude unrelated text. */
(async()=>{const {filterAudioRows,keyInTexts,audioTextSet}=require('../kokoro-local.js');const wav=new Blob([Buffer.from('RIFF0000WAVEdata')],{type:'audio/wav'}),rows=['af_heart','am_michael','alternate'].map(v=>[cacheKey('Story sentence.',v),{blob:wav}]);rows.push([cacheKey('Unrelated card.','am_michael'),{blob:wav}]);const selected=filterAudioRows(rows,[' Story sentence. ','Story sentence.']);assert.equal(selected.length,3);assert.equal(filterAudioRows(rows,null).length,4);assert.equal(filterAudioRows(rows,[]).length,0);assert(!keyInTexts(rows[3][0],audioTextSet(['Story sentence.'])));const roundTrip=await parsePack(await makePack(selected));assert.deepEqual(roundTrip.map(r=>r[0]),selected.map(r=>r[0]));console.log('PASS: story-only package preserves all voice variants and excludes unrelated cards')})().catch(e=>{console.error(e);process.exitCode=1});

(async()=>{
 const k=require('../kokoro-local.js');
 assert.deepEqual(k.cacheKeys('Hello.','story:am_michael'),[k.cacheKey('Hello.','am_michael')]);
 assert.equal(k.voiceFor('A: Hi! B: Bye!','story:af_heart'),'af_heart');
 const blob=new Blob(['RIFF0000WAVEdata'],{type:'audio/wav'});
 const pack=await k.makePack(Array.from({length:600},(_,i)=>[k.cacheKey('Word '+i,'am_michael'),{blob}]));
 let reads=0,last;
 const file={size:pack.size,slice:(...args)=>{const b=pack.slice(...args);const read=b.arrayBuffer.bind(b);b.arrayBuffer=()=>{reads++;return read()};return b}};
 assert.equal((await k.parsePack(file,p=>last=p)).length,600);
 assert(reads<10);assert.equal(last.done,600);assert(last.parallel>0);
 console.log('PASS: strict story narrator and batched audio reads');
})().catch(e=>{console.error(e);process.exitCode=1});
