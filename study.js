/* Deterministic six-stage scheduler. Successful due reviews, not clicks, advance. */
(function(root){
 const DAY=86400000, RETRY=600000, DELAYS=[1,3,7,14,30];
 function read(value){
  if(value==='known')return {stage:1,due:0,seen:true,last:0};
  if(value==='learning')return {stage:0,due:0,seen:true,last:0};
  if(!value||typeof value!=='object')return {stage:0,due:0,seen:false,last:0};
  return {stage:Math.max(0,Math.min(6,Number(value.stage)||0)),due:Math.max(0,Number(value.due)||0),seen:!!value.seen,last:Number(value.last)||0};
 }
 function rate(value,rating,now=Date.now()){
  const s=read(value);
  if(rating==='learn')return s.seen?s:{stage:0,due:now+RETRY,seen:true,last:now};
  if(rating==='forgot')return {stage:Math.max(0,s.stage-1),due:now+RETRY,seen:true,last:now};
  if(!s.seen||s.stage===6||s.due>now)return s;
  if(rating==='hard')return {...s,due:now+Math.min(DAY,Math.max(RETRY,(DELAYS[Math.max(0,s.stage-1)]||1)*DAY/2)),last:now};
  if(!['good','easy'].includes(rating))return s;
  const stage=s.stage+1;
  return {stage,due:stage===6?0:now+DELAYS[stage-1]*DAY*(rating==='easy'?1.5:1),seen:true,last:now};
 }
 function containsWord(text,w){
  const stem=w.stem.toLowerCase(),forms=new Set([stem,...(w.forms||[])]);
  if(/^to\s/i.test(w.en)){
   forms.add(stem+'s');forms.add(stem+'ed');forms.add(stem+'ing');
   if(stem.endsWith('e')){forms.add(stem+'d');forms.add(stem.slice(0,-1)+'ing')}
   if(/[^aeiou]y$/.test(stem)){forms.add(stem.slice(0,-1)+'ies');forms.add(stem.slice(0,-1)+'ied')}
  }
  const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return [...forms].some(form=>new RegExp('(^|[^a-z])'+escape(form.toLowerCase())+'(?=$|[^a-z])','i').test(text));
 }
 const api={read,rate,containsWord,isDue:(v,now=Date.now())=>{const s=read(v);return s.seen&&s.stage<6&&s.due<=now}};
 root.WFStudy=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
