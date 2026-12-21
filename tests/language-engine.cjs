const assert=require('node:assert/strict');
const {clean,chunks,models,validCorrection}=require('../language-engine.js');
assert.deepEqual(clean(null),{speech:'browser',grammar:'rules'});
assert.deepEqual(clean({speech:'base',grammar:'grammar'}),{speech:'browser',grammar:'grammar'});
assert.deepEqual(clean({speech:'unknown',grammar:'unknown'}),clean(null));
assert.equal(Object.keys(models).length,4);assert.equal(clean({grammar:'gec'}).grammar,'gec');assert.equal(validCorrection('I have 3 cats.','I have 5 cats.'),false);assert.equal(validCorrection("I don't like it.",'I like it.'),false);
for(const s of ['I like English.','  Hello.  How are you?  ','This is a sentence. '.repeat(60),'x'.repeat(650),'A long paragraph\n'+('test '.repeat(200))]){
 const parts=chunks(s);assert.equal(parts.join(''),s);assert(parts.every(p=>p.length<=300));
}
assert.throws(()=>chunks(''));assert.throws(()=>chunks('x'.repeat(12001)));
console.log('PASS: engine defaults, model choices, long-text segment boundaries and preservation');
const sample='To cut down on means to reduce something or value of something';
for(const bad of ['—','-','No','Correct.','No correction needed.','something','I like bananas.','To reduce something.'])assert.equal(validCorrection(sample,bad),false,bad);
assert(validCorrection(sample,'To cut down on something means to reduce the amount of something.'));
assert(validCorrection('She go to school.','She goes to school.'));
assert(validCorrection('I has a car.','I have a car.'));


/* Simulate download progress and cached files without network or a real model. */
(async()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const source=fs.readFileSync(path.join(__dirname,'../language-engine.js'),'utf8');
 const storage=new Map(),urls=[];let worker;
 class FakeWorker{
  constructor(){worker=this}
  postMessage(message){this.message=message}
  terminate(){}
  emit(value){this.onmessage({data:{id:this.message.id,...value}})}
 }
 const caches={keys:async()=>['transformers-cache'],open:async()=>({keys:async()=>urls.map(url=>({url}))})};
 const create=()=>{const context={document:{baseURI:'https://example.test/'},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},caches,Worker:FakeWorker,URL,setTimeout:()=>1,clearTimeout:()=>{}};vm.runInNewContext(source,context);return context.WFLanguageEngine};
 const api=create();await api.verifyCache();
 const task=api.prepare('tiny');
 worker.emit({type:'progress',event:'manifest',files:[{file:'onnx/encoder.onnx',total:100},{file:'onnx/decoder.onnx',total:300}]});
 worker.emit({type:'progress',file:'onnx/encoder.onnx',event:'progress',loaded:50,total:100,percent:50});
 assert.equal(api.modelStatus('tiny').transferPercent,13);assert.equal(api.modelStatus('base').active,false);
 worker.emit({type:'progress',file:'onnx/decoder.onnx',event:'progress',loaded:50,total:300,percent:16.7});
 assert.equal(api.modelStatus('tiny').transferPercent,25);
 for(const file of ['onnx/encoder.onnx','onnx/decoder.onnx']){worker.emit({type:'progress',file,event:'done'});urls.push('https://huggingface.co/onnx-community/whisper-tiny.en/resolve/main/'+file)}
 worker.emit({type:'result',value:true});await task;await api.verifyCache();assert.equal(api.modelStatus('tiny').ready,true);
 const firstWorker=worker;await api.prepare('tiny');assert.equal(worker,firstWorker);
 const reopened=create();await reopened.verifyCache();assert.equal(reopened.modelStatus('tiny').ready,true);
 urls.pop();await reopened.verifyCache();assert.equal(reopened.modelStatus('tiny').ready,false);assert.equal(reopened.modelStatus('tiny').percent,25);
 const selected=create();selected.configure({grammar:'grammar'});
 let fallback=null;const correction=selected.grammar('She go to school.',t=>t.replace('She go','She goes'),e=>{fallback=e});
 worker.emit({type:'error',message:'Model unavailable'});assert.equal(await correction,'She goes to school.');assert.equal(fallback.stage,'fallback');assert.equal(fallback.reason,'Model unavailable');
 fallback=null;const success=selected.grammar('She go to school.',()=>{throw Error('Unexpected rules fallback')},e=>{fallback=e});
 worker.emit({type:'result',value:'She goes to school.'});assert.equal(await success,'She goes to school.');assert.equal(fallback,null);
 fallback=null;const unsafe=selected.grammar('She go to school.',()=> 'She goes to school.',e=>{fallback=e});worker.emit({type:'result',value:'—'});assert.equal(await unsafe,'She goes to school.');assert.equal(fallback.reason,'Unsafe grammar correction rejected');
 selected.configure({grammar:'gec'});fallback=null;assert.equal(await selected.grammar('She go to school.',t=>t.replace('She go','She goes'),e=>fallback=e),'She goes to school.');assert.match(fallback.reason,/Install GEC/);const install=selected.prepare('gec');assert.equal(worker.message.model,'gec');worker.emit({type:'result',value:true});await install;const gec=selected.grammar('She go to school.',()=>{throw Error('unexpected fallback')});assert.equal(worker.message.model,'gec');worker.emit({type:'result',value:'She goes to school.'});assert.equal(await gec,'She goes to school.');
 selected.configure({grammar:'rules'});assert.equal(await selected.grammar('She go.',()=> 'She goes.'),'She goes.');
 console.log('PASS: grammar model result, explicit failure fallback, offline rules');
 console.log('PASS: independent weighted download progress, installation persistence and partial cache detection');
})().catch(e=>{console.error(e);process.exitCode=1});
