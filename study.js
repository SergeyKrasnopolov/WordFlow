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
 // Inflection, not arbitrary prefixes: keep unrelated words such as "reliable" and
 // "unreliable" separate. Irregular families also support multiword verbs.
 const irregularGroups=('be am is are was were been being;have has had having;do does did done doing;go goes went gone going;'+
 'get gets got gotten getting;make made;take took taken;come came;become became;run ran;see saw seen;'+
 'say said;tell told;think thought;know knew known;find found;give gave given;write wrote written;read read;'+
 'eat ate eaten;drink drank drunk;drive drove driven;ride rode ridden;fly flew flown;swim swam swum;'+
 'begin began begun;break broke broken;bring brought;buy bought;catch caught;choose chose chosen;'+
 'cut cut;draw drew drawn;fall fell fallen;feel felt;fight fought;forget forgot forgotten;forgive forgave forgiven;'+
 'freeze froze frozen;grow grew grown;hear heard;hide hid hidden;hit hit;hold held;keep kept;leave left;'+
 'lend lent;let let;lose lost;meet met;pay paid;put put;rise rose risen;ring rang rung;sell sold;send sent;'+
 'set set;shake shook shaken;shine shone;shoot shot;show showed shown;sing sang sung;sit sat;sleep slept;'+
 'speak spoke spoken;spend spent;stand stood;steal stole stolen;stick stuck;strike struck stricken;'+
 'swear swore sworn;teach taught;tear tore torn;throw threw thrown;understand understood;wake woke woken;wear wore worn;win won;'+
 'lie lay lain lying;lay laid laying;lead led;mean meant;deal dealt;feed fed;bleed bled;hang hung;seek sought;'+
 'bite bit bitten;blow blew blown;build built;burn burnt burned;dream dreamt dreamed;learn learnt learned;'+
 'smell smelt smelled;spell spelt spelled;spill spilt spilled;spoil spoilt spoiled;split split;spread spread;'+
 'shut shut; hurt hurt;cost cost;quit quit;beat beat beaten; bend bent; bind bound; bear bore borne born;'+
 'sweep swept;weep wept;dig dug;dive dove dived;light lit lighted;mistake mistook mistaken;overcome overcame overcome;'+
 'arise arose arisen;awake awoke awoken;forbid forbade forbidden;withdraw withdrew withdrawn;'+
 'sink sank sunk;spring sprang sprung;sting stung;stink stank stunk;stride strode stridden;swing swung;'+
 'wind wound;grind ground;flee fled;creep crept;kneel knelt;leap leapt leaped;prove proved proven;'+
 'broadcast broadcast;burst burst;cast cast;fit fit fitted;upset upset;bet bet;bid bid;reset reset;'+
 'shrink shrank shrunk;slide slid;spin spun;split split;spit spat spit;swear swore sworn;thrust thrust;'+
 'child children;person people;man men;woman women;mouse mice;tooth teeth;foot feet;goose geese;ox oxen').split(';').map(s=>s.trim().split(/\s+/));
 const normalizeForm=s=>String(s||'').trim().toLowerCase().replace(/^to\s+/,'').replace(/’/g,"'").replace(/\s+/g,' ');
 function wordForms(w){
  const stem=normalizeForm(w.stem||w.en),forms=new Set([stem,...(Array.isArray(w.forms)?w.forms.map(normalizeForm):[])]);
  if(!stem)return [];
  const [head,...tail]=stem.split(' '),suffix=tail.length?' '+tail.join(' '):'';
  const add=v=>forms.add(v+suffix);
  // A bare word can also be another lemma (found, saw, left). Only expand
  // the irregular family of a base form, or an explicitly labelled V2/V3 card.
  const labelled=/\(V[23]\)\s+of\s+([a-z]+)/i.exec(w.def||'')?.[1]?.toLowerCase();
  const family=irregularGroups.find(g=>g[0]===(labelled||head));
  if(family)family.forEach(add);
  const base=family?.[0]||head;
  if(/^[a-z]+$/.test(base)){
   add(/[^aeiou]y$/.test(base)?base.slice(0,-1)+'ies':/(s|x|z|ch|sh|o)$/.test(base)?base+'es':base+'s');
   const verb=/^to\s/i.test(w.en)||!w.en||!tail.length;
   if(verb){
    const double=/[^aeiou][aeiou][^aeiouwxy]$/.test(base)&&((base.match(/[aeiou]+/g)||[]).length===1||/^(admit|commit|permit|occur|refer|prefer|regret|begin|forget|transfer|control|submit|equip|format|stop|plan)$/.test(base));
    if(!family)add(/[^aeiou]y$/.test(base)?base.slice(0,-1)+'ied':base.endsWith('e')?base+'d':double?base+base.at(-1)+'ed':base+'ed');
    add(base.endsWith('ie')?base.slice(0,-2)+'ying':/[^e]e$/.test(base)&&!/(ee|oe|ye)$/.test(base)?base.slice(0,-1)+'ing':double?base+base.at(-1)+'ing':base+'ing');
   }
  }
  return [...forms].filter(Boolean);
 }
 const escapeRx=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 function wordMatches(text,w){
  const alt=wordForms(w).sort((a,b)=>b.length-a.length).map(s=>escapeRx(s).replace(/ /g,'\\s+').replace(/'/g,"['’]")).join('|');
  return alt?[...String(text).matchAll(new RegExp("(?<![A-Za-z])(?:"+alt+")(?![A-Za-z])",'gi'))]:[];
 }
 function containsWord(text,w){return wordMatches(text,w).length>0}
 function countWord(text,w){return wordMatches(text,w).length}
 function successCount(value){return (read(value).history||[]).filter(log=>log.rating>=F.Rating.Good&&['review','manual','recall'].includes(log.source)).length}
 const api={learnStep,successCount,read,rate,reviewRecord,reviewBase,introduce,deferKnown,wordForms,wordMatches,containsWord,countWord,dayLabel,intervalLabel,parameters,isDue:(v,now=Date.now())=>{const s=read(v);return s.seen&&!s.learnPending&&!s.masteredAt&&s.due<=now},isEstablished:v=>{const s=read(v);return s.seen&&s.card.state===F.State.Review}};
 root.WFStudy=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
