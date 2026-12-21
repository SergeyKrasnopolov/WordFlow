const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {Worker}=require('node:worker_threads'),{once}=require('node:events');
const {JSDOM}=require('jsdom');
const code=fs.readFileSync(require.resolve('../reading.js'),'utf8');
(async()=>{
 const dom=new JSDOM('',{runScripts:'outside-only',url:'https://test.invalid/'});
 dom.window.learned=w=>w.seen;
 vm.runInContext(code,dom.getInternalVMContext());
 const worker=new Worker(`
  const {parentPort}=require('node:worker_threads');
  global.self={postMessage:r=>parentPort.postMessage(r)};
  ${code}
  parentPort.on('message',data=>self.onmessage({data}));
 `,{eval:true});
 async function ask(data){worker.postMessage(data);return (await once(worker,'message'))[0]}
 try{
  const raw="She's ready to run. I run every day! ".repeat(2500);
  const local=dom.window.WFReading.analyze(raw,[{stem:'to run',seen:true}]);
  const {result}=await ask({kind:'analysis',raw,cards:[['run',true]]});
  assert.deepEqual(result,JSON.parse(JSON.stringify(local)));
  assert.equal(result.covered,5000);
  const book=await ask({kind:'book',name:'Demo',sections:[{text:raw,label:'Chapter'}]});
  assert.equal(book.result.parts.map(p=>p.text).join(' '),local.parts.map(p=>p.text).join(' '));
  assert.equal((await ask({kind:'analysis',raw:'123',cards:[]})).invalid,true);
  console.log('PASS: worker frequency, coverage, examples, passage boundaries and invalid input');
 }finally{await worker.terminate();dom.window.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
