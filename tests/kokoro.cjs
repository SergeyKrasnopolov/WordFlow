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
