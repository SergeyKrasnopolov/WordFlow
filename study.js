/* FSRS-6 via vendored ts-fsrs 5.4.2. State and actual answer logs persist together. */
(function(root){
 const F=typeof module!=='undefined'&&module.exports?require('./vendor/ts-fsrs.js'):root.FSRS;
 const DAY=86400000,MIGRATION_TIME=Date.now();
 const parameters={request_retention:0.9,enable_fuzz:false,enable_short_term:true,learning_steps:['1m','10m'],relearning_steps:['10m']};
 const scheduler=F.fsrs(parameters);
 const serialize=v=>JSON.parse(JSON.stringify(v));
 function read(value){
  if(value&&value.version===2&&value.card){
   // Old Learn ratings were not genuine reviews. Reset only cards with exclusively Learn logs.
   if(!value.deferredUntil&&!value.introducedAt&&value.history?.length&&value.history.every(log=>log.source==='learn')){
    const at=Number(value.last)||new Date(value.history[0].review).getTime()||MIGRATION_TIME;
    return read({...value,introducedAt:at,legacyLearnHistory:value.history,history:[],card:serialize(F.createEmptyCard(new Date(at)))});
   }
   const card=F.TypeConvert.card(value.card);
   return {...value,card,due:card.due.getTime(),last:card.last_review?.getTime()||0};
  }
  const old=value&&typeof value==='object'?value:{};
  const seen=value==='known'||value==='learning'||!!old.seen;
  const stage=Math.max(0,Math.min(6,Number(old.stage)||(value==='known'?1:0)));
  const last=Number(old.last)||MIGRATION_TIME;
  const interval=[0.5,1,3,7,14,30,30][stage];
  const due=Number(old.due)>0?Number(old.due):stage===6?last+interval*DAY:0;
  const card=F.createEmptyCard(new Date(due));
  if(seen){
   // Only an aggregate exists for legacy cards: bootstrap memory, never invent logs.
   Object.assign(card,{state:stage>0?F.State.Review:F.State.Learning,stability:interval,difficulty:5,
    scheduled_days:Math.max(0,(due-last)/DAY),last_review:new Date(last),learning_steps:stage>0?0:1});
  }
  return {version:2,algorithm:'FSRS-6',seen,due,last:seen?last:0,card,history:[],...(seen?{migration:{from:'six-stage',stage,at:MIGRATION_TIME}}:{})};
 }
 function deferKnown(value,now=Date.now()){
  const s=read(value),due=new Date(now),day=due.getDate();
  due.setDate(1);due.setMonth(due.getMonth()+6);
  const lastDay=new Date(due.getFullYear(),due.getMonth()+1,0).getDate();
  due.setDate(Math.min(day,lastDay));
  const card=F.createEmptyCard(new Date(now));card.due=due;
  const {learnPending,learnHard,deferredUntil,...rest}=s;
  const knownCount=(s.knownCount||s.deferredUntil)?2:1;
  return {...rest,seen:true,knownCount,...(knownCount===2?{masteredAt:now}:{deferredUntil:due.getTime()}),
   card:serialize(card),due:due.getTime(),last:now};
 }
 function introduce(value,now=Date.now()){
  const s=read(value);
  if(s.seen&&!s.deferredUntil)return s;
  const {deferredUntil,...rest}=s;
  // Introduction alone never modifies FSRS memory or counts as a successful review.
  const card=F.createEmptyCard(new Date(now));
  return {...rest,seen:true,introducedAt:now,card:serialize(card),due:now,last:0};
 }
 function rate(value,rating,now=Date.now(),options={}){
  const s=read(value),source=options.source||(rating==='learn'?'learn':'review');
  if(rating==='learn'||source==='learn')return introduce(s,now);
  const grades={again:F.Rating.Again,forgot:F.Rating.Again,hard:F.Rating.Hard,good:F.Rating.Good,easy:F.Rating.Easy};
  if(!grades[rating]||s.masteredAt||(s.learnPending&&source!=='recall'))return s;
  if(s.seen&&s.due>now&&!['story','manual','recall'].includes(options.source))return s;
  if(!s.seen&&!['review','manual','story'].includes(source))return s;
  // Story exposure before the first actual review cannot initialize FSRS memory.
  if(source==='story'&&s.card.state===F.State.New&&!s.deferredUntil)return introduce(s,now);
  const baseCard=s.deferredUntil?F.createEmptyCard(new Date(now)):(s.seen?s.card:F.createEmptyCard(new Date(now)));
  const result=scheduler.next(baseCard,new Date(now),grades[rating]);
  const {deferredUntil,...rest}=s;
  return {...rest,seen:true,card:serialize(result.card),due:result.card.due.getTime(),last:now,
   history:[...(s.history||[]),{...serialize(result.log),source,scheduler:'ts-fsrs@5.4.2'}]};
 }
 // Only the first unsuccessful recall affects scheduling. The preview has no grade.
 function learnStep(value,action,now=Date.now()){
  const s=read(value);
  if(s.masteredAt){
   if(action!=='again')return s;
   // An explicit choice to restart from the dictionary reopens a retired word.
   const {masteredAt,knownCount,...rest}=s;
   return {...rest,learnPending:true,learnHard:false,introducedAt:now};
  }
  if(!s.learnPending){
   if(action==='familiar')return deferKnown(s,now);
   if(action!=='again')return s;
   return {...introduce(s,now),learnPending:true,learnHard:false};
  }
  if(action==='again'){
   if(s.learnHard)return s;
   return {...rate(s,'hard',now,{source:'recall'}),learnHard:true};
  }
  if(action!=='learn')return s;
  const {learnPending,learnHard,...graded}=rate(s,'good',now,{source:'recall'});
  return graded;
 }
 // A review correction replaces the last event, never adds a second review.
 function reviewStamp(value){
  const s=read(value),h=s.history||[],log=h.at(-1),card=serialize(s.card);
  return JSON.stringify([s.last,s.due,h.length,log?.review,log?.rating,log?.source,Object.keys(card).sort().map(k=>[k,card[k]])]);
 }
 function reviewRecord(before,after){
  const s=read(before),a=read(after);
  const deferred=!!(a.masteredAt||a.deferredUntil)&&after.last>0;
  if((a.history||[]).length!==(s.history||[]).length+(deferred?0:1))return null;
  const {history,...base}=serialize(s);
  return {base,stamp:reviewStamp(a),...(deferred?{deferredAt:after.last}:{})};
 }
 function reviewBase(value,record){
  if(!record?.base||typeof record.stamp!=='string'||reviewStamp(value)!==record.stamp)return null;
  const h=read(value).history||[];
  if(record.deferredAt&&(value.deferredUntil||value.masteredAt))return {...record.base,history:h};
  if(!h.length)return null;
  return {...record.base,history:h.slice(0,-1)};
 }
 function dayLabel(timestamp,locale='en-US',now=Date.now()){
  const date=new Date(timestamp),today=new Date(now),tomorrow=new Date(now);tomorrow.setDate(tomorrow.getDate()+1);
  const key=d=>[d.getFullYear(),d.getMonth(),d.getDate()].join('-');
  const ru=locale.startsWith('ru');
  if(timestamp<=now||key(date)===key(today))return ru?'Сегодня':'Today';
  if(key(date)===key(tomorrow))return ru?'Завтра':'Tomorrow';
  return date.toLocaleDateString(locale,{day:'numeric',month:'short',...(date.getFullYear()!==today.getFullYear()?{year:'numeric'}:{})});
 }
 function intervalLabel(timestamp,locale='en-US',now=Date.now()){
  const delta=timestamp-now,ru=locale.startsWith('ru');if(delta<=0)return ru?'Сейчас':'Now';
  const from=new Date(now),to=new Date(timestamp);
  const days=Math.round((Date.UTC(to.getFullYear(),to.getMonth(),to.getDate())-Date.UTC(from.getFullYear(),from.getMonth(),from.getDate()))/DAY);
  const plural=(n,forms)=>forms[new Intl.PluralRules(locale).select(n)==='one'?0:new Intl.PluralRules(locale).select(n)==='few'?1:2];
  const units=(n,en,forms)=>ru?'Через '+n+' '+plural(n,forms):'In '+n+' '+en+(n===1?'':'s');
  if(days===0){if(delta<3600000)return units(Math.max(1,Math.ceil(delta/60000)),'minute',['минуту','минуты','минут']);return units(Math.ceil(delta/3600000),'hour',['час','часа','часов'])}
  if(days===1)return ru?'Завтра':'Tomorrow';if(days===2)return ru?'Послезавтра':'Day after tomorrow';
  if(days<30)return units(days,'day',['день','дня','дней']);
  if(days<365){const n=Math.round(days/30.4375*10)/10;return ru?'Через '+n+' '+(Number.isInteger(n)?plural(n,['месяц','месяца','месяцев']):'месяца'):'In '+n+' month'+(n===1?'':'s')}
  const n=Math.round(days/365.25*10)/10;return ru?'Через '+(n===1?'год':n+' '+(Number.isInteger(n)?plural(n,['год','года','лет']):'года')):'In '+n+' year'+(n===1?'':'s');
 }
 function wordForms(w){
  const stem=w.stem.toLowerCase(),forms=new Set([stem,...(w.forms||[])]);
  if(/^to\s/i.test(w.en)){
   forms.add(stem+'s');forms.add(stem+'ed');forms.add(stem+'ing');
   if(stem.endsWith('e')){forms.add(stem+'d');forms.add(stem.slice(0,-1)+'ing')}
   if(/[^aeiou]y$/.test(stem)){forms.add(stem.slice(0,-1)+'ies');forms.add(stem.slice(0,-1)+'ied')}
  }
  return [...forms];
 }
 const escapeRx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 function containsWord(text,w){
  return wordForms(w).some(form=>new RegExp('(^|[^a-z])'+escapeRx(form.toLowerCase())+'(?=$|[^a-z])','i').test(text));
 }
 /* how many times the word occurs in the text, in any of its forms */
 function countWord(text,w){
  const alt=wordForms(w).map(f=>escapeRx(f.toLowerCase())).sort((a,b)=>b.length-a.length).join('|');
  return (String(text).match(new RegExp('(^|[^a-z])(?:'+alt+')(?=$|[^a-z])','gi'))||[]).length;
 }
 function successCount(value){return (read(value).history||[]).filter(log=>log.rating>=F.Rating.Good&&['review','manual','recall'].includes(log.source)).length}
 const api={learnStep,successCount,read,rate,reviewRecord,reviewBase,introduce,deferKnown,containsWord,countWord,dayLabel,intervalLabel,parameters,isDue:(v,now=Date.now())=>{const s=read(v);return s.seen&&!s.learnPending&&!s.masteredAt&&s.due<=now},isEstablished:v=>{const s=read(v);return s.seen&&s.card.state===F.State.Review}};
 root.WFStudy=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
