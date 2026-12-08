/* Inference and audio compression run off the UI thread. */
let engine=null,loading=null;
const MODEL='onnx-community/Kokoro-82M-v1.0-ONNX';
const RUNTIME='https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
const MUXER='https://cdn.jsdelivr.net/npm/webm-muxer@5.1.4/+esm';
const voices=['am_michael','af_heart'];
async function load(progress){
 if(engine)return engine;
 if(!loading)loading=(async()=>{
  progress('loading','',null,'runtime');
  const {KokoroTTS}=await import(RUNTIME);
  progress('loading','',null,'model');
  engine=await KokoroTTS.from_pretrained(MODEL,{dtype:'q8',device:'wasm',progress_callback:e=>{
   if(/model_quantized\.onnx$/.test(e.file||'')){
    if(e.status==='progress')progress('loading',e.file,Number.isFinite(e.progress)?e.progress:null,'model');
    else if(e.status==='done')progress('loading',e.file,100,'initializing');
   }
  }});
  progress('loading','',100,'initializing');
  return engine
 })().catch(e=>{loading=null;throw e});
 return loading
}
function wav(samples,rate){
 const b=new ArrayBuffer(44+samples.length*2),v=new DataView(b),tag=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 tag(0,'RIFF');v.setUint32(4,b.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++){const x=Math.max(-1,Math.min(1,samples[i]||0));v.setInt16(44+2*i,Math.round(x*(x<0?32768:32767)),true)}
 return new Blob([b],{type:'audio/wav'})
}
async function encode(samples,rate,opusAllowed){
 // Chromium WebCodecs + WebM Opus; retain a compatible PCM fallback.
 if(!opusAllowed||typeof AudioEncoder==='undefined'||typeof AudioData==='undefined')return wav(samples,rate);
 let encoder;try{
  const config={codec:'opus',sampleRate:rate,numberOfChannels:1,bitrate:48000};
  if(!(await AudioEncoder.isConfigSupported(config)).supported)return wav(samples,rate);
  const {Muxer,ArrayBufferTarget}=await import(MUXER),target=new ArrayBufferTarget();
  const muxer=new Muxer({target,audio:{codec:'A_OPUS',sampleRate:rate,numberOfChannels:1},firstTimestampBehavior:'offset'});
  let failure=null;encoder=new AudioEncoder({output:(chunk,meta)=>{try{muxer.addAudioChunk(chunk,meta)}catch(e){failure=e}},error:e=>{failure=e}});
  encoder.configure(config);
  const step=Math.round(rate*.02);
  for(let i=0;i<samples.length;i+=step){const data=new AudioData({format:'f32',sampleRate:rate,numberOfFrames:Math.min(step,samples.length-i),numberOfChannels:1,timestamp:Math.round(i/rate*1e6),data:samples.slice(i,i+step)});try{encoder.encode(data)}finally{data.close()}if(encoder.encodeQueueSize>48)await encoder.flush()}
  await encoder.flush();if(failure)throw failure;muxer.finalize();return new Blob([target.buffer],{type:'audio/webm;codecs=opus'})
 }catch(_){return wav(samples,rate)}finally{try{encoder?.close()}catch(_){}}
}
async function generate(tts,text,voice){
 const parts=voice==='dialogue'?text.match(/^\s*A\s*:\s*([\s\S]+?)\s+B\s*:\s*([\s\S]+)$/i):null;
 if(!parts)return tts.generate(text,{voice:voices.includes(voice)?voice:voices[0]});
 const a=await tts.generate(parts[1],{voice:'af_heart'}),b=await tts.generate(parts[2],{voice:'am_michael'});
 if(a.sampling_rate!==b.sampling_rate)throw Error('Dialogue sample rate mismatch');
 const gap=Math.round(a.sampling_rate*.25),audio=new Float32Array(a.audio.length+gap+b.audio.length);audio.set(a.audio);audio.set(b.audio,a.audio.length+gap);
 return {audio,sampling_rate:a.sampling_rate}
}
let active=false;
self.onmessage=async({data})=>{
 const {id,type,text,voice,opusAllowed}=data;
 const progress=(stage,detail='',percent=null,phase='')=>self.postMessage({id,type:'progress',stage,detail,percent,phase});
 if(active){self.postMessage({id,type:'error',message:'Kokoro busy'});return}active=true;
 try{
  const tts=await load(progress);
  if(type==='prepare'){
   for(const v of voices){progress('loading',v==='am_michael'?'Michael':'Heart',100,'voice');const sample=await tts.generate('Hello.',{voice:v});if(!sample.audio?.length)throw Error('Voice test failed: '+v)}
   if(typeof AudioEncoder!=='undefined')try{await import(MUXER)}catch(_){}
   self.postMessage({id,type:'result',blob:null});return
  }
  if(type!=='generate')throw Error('Unknown request');
  progress('generating');const output=await generate(tts,text,voice);
  if(!output.audio?.length||!output.sampling_rate)throw Error('Empty audio');
  const blob=await encode(output.audio,output.sampling_rate,opusAllowed);
  self.postMessage({id,type:'result',blob})
 }catch(e){self.postMessage({id,type:'error',message:String(e.message||e).slice(0,200)})}
 finally{active=false}
};
