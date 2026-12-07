/* Lazy-loaded, pinned inference runtime. This worker performs inference locally. */
let engine=null,active=false;
self.onmessage=async({data})=>{
 const {id,text}=data;
 if(active){self.postMessage({id,type:'error',message:'Another check is running.'});return}
 active=true;
 const progress=(stage,percent)=>self.postMessage({id,type:'progress',stage,percent});
 try{
  if(!engine){
   progress('loading');
   const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1');
   env.allowLocalModels=false;env.useBrowserCache=true;
   env.backends.onnx.wasm.numThreads=1;
   engine=await pipeline('text2text-generation','Xenova/grammar-synthesis-small',{
    device:'wasm',dtype:'q8',revision:'573e5a3',
    progress_callback:e=>{if(e.status==='progress')progress('download',Math.round(e.progress||0))}
   });
  }
  progress('checking');
  const result=await engine(text,{max_new_tokens:128,num_beams:1,do_sample:false});
  const suggestion=result?.[0]?.generated_text?.trim();
  if(!suggestion||suggestion.length>600)throw new Error('The model did not return a usable suggestion.');
  self.postMessage({id,type:'result',text:suggestion});
 }catch(error){engine=null;self.postMessage({id,type:'error',message:String(error?.message||error).slice(0,300)})}
 finally{active=false}
};
