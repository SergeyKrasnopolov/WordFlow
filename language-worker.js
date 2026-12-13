/* Optional local inference. No speech or text is uploaded to an inference service. */
const MODELS={tiny:{repo:'onnx-community/whisper-tiny.en',task:'automatic-speech-recognition'},base:{repo:'onnx-community/whisper-base.en',task:'automatic-speech-recognition'},grammar:{repo:'Xenova/flan-t5-small',task:'text2text-generation'}};
const RUNTIME='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';
let pipe=null,loaded=null,busy=false;
self.onmessage=async({data:d})=>{
 if(busy)return;busy=true;const send=(type,extra={})=>self.postMessage({id:d.id,type,...extra});
 try{
  const m=MODELS[d.model];if(!m)throw Error('Unknown model');
  if(loaded!==d.model){
   if(pipe)await pipe.dispose();pipe=null;loaded=null;
   send('progress',{detail:'Loading runtime'});
   if(d.type==='prepare'&&navigator.onLine!==false){
    // Establish the denominator before model downloads, not one file at a time.
    try{
     const response=await fetch('https://huggingface.co/api/models/'+m.repo+'/tree/main/onnx',{signal:AbortSignal.timeout(6000)});
     if(response.ok){const rows=await response.json(),wanted=['onnx/encoder_model_quantized.onnx','onnx/decoder_model_merged_quantized.onnx'],files=rows.filter(x=>wanted.includes(x.path)&&Number.isFinite(x.size)&&x.size>0);
      if(files.length===wanted.length)send('progress',{event:'manifest',files:files.map(x=>({file:x.path,total:x.size}))});
     }
    }catch(_){}
   }
   const {pipeline,env}=await import(RUNTIME);
   env.allowLocalModels=false;env.useBrowserCache=true;
   env.backends.onnx.wasm.numThreads=self.crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'?Math.max(1,Math.min(4,Math.floor((navigator.hardwareConcurrency||2)/2))):1;
   pipe=await pipeline(m.task,m.repo,{device:'wasm',dtype:'q8',progress_callback:p=>send('progress',{detail:String(p.file||p.status||''),file:p.file,event:p.status,loaded:p.loaded,total:p.total,percent:p.progress})});
   loaded=d.model;
  }
  if(d.type==='prepare'){
   send('progress',{detail:'Testing model',event:'testing'});
   if(d.model==='grammar'){const r=await pipe('Correct the grammar of this English sentence: She go to school.',{max_new_tokens:32,do_sample:false});if(!r?.[0]?.generated_text?.trim())throw Error('Model test returned no text')}
   else{await pipe(new Float32Array(16000),{max_new_tokens:8})}
   send('result',{value:true});
  }else if(d.type==='speech'&&d.model!=='grammar'){
   if(!(d.samples instanceof Float32Array)||!d.samples.length||d.samples.length>16000*60)throw Error('Invalid recording length');
   const r=await pipe(d.samples,{chunk_length_s:25,stride_length_s:4,return_timestamps:false});
   send('result',{value:String(r.text||'').trim()});
  }else if(d.type==='grammar'&&d.model==='grammar'){
   const t=String(d.text||'');if(!t.trim()||t.length>300)throw Error('Use 1–300 characters per segment');
   const r=await pipe('Correct only grammar and spelling in this English sentence. Preserve its meaning: '+t,{max_new_tokens:160,do_sample:false,num_beams:1});
   const v=String(r?.[0]?.generated_text||'').trim();if(!v||v.length>Math.max(600,t.length*2))throw Error('Invalid correction');
   send('result',{value:v});
  }else throw Error('Unsupported request');
 }catch(e){send('error',{message:String(e.message||e).slice(0,250)})}finally{busy=false}
};
