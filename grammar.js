/* Instant offline English checks and text diff. No model or inference API. */
(function(root){
 const tokens=s=>String(s).match(/\s+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s]/gu)||[];
 function diff(before,after){
  const a=tokens(before),b=tokens(after),dp=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i][j]=a[i]===b[j]?dp[i+1][j+1]+1:Math.max(dp[i+1][j],dp[i][j+1]);
  const out=[];let i=0,j=0;
  function push(kind,text){const last=out.at(-1);if(last?.kind===kind)last.text+=text;else out.push({kind,text})}
  while(i<a.length||j<b.length){
   if(i<a.length&&j<b.length&&a[i]===b[j]){push('same',a[i++]);j++}
   else if(i<a.length&&(j===b.length||dp[i+1][j]>=dp[i][j+1]))push('delete',a[i++]);
   else push('insert',b[j++]);
  }
  return out;
 }
 /* Conservative local grammar rules; no downloads or external dependencies. */
 const verbs={go:['goes','going','gone'],do:['does','doing','done'],have:['has','having','had'],make:['makes','making','made'],take:['takes','taking','taken'],get:['gets','getting','gotten'],come:['comes','coming','come'],see:['sees','seeing','seen'],write:['writes','writing','written'],read:['reads','reading','read'],learn:['learns','learning','learned'],work:['works','working','worked'],live:['lives','living','lived'],move:['moves','moving','moved'],study:['studies','studying','studied'],try:['tries','trying','tried'],use:['uses','using','used'],play:['plays','playing','played'],speak:['speaks','speaking','spoken'],think:['thinks','thinking','thought'],want:['wants','wanting','wanted'],need:['needs','needing','needed'],like:['likes','liking','liked'],know:['knows','knowing','known'],understand:['understands','understanding','understood'],finish:['finishes','finishing','finished'],start:['starts','starting','started'],improve:['improves','improving','improved'],consider:['considers','considering','considered'],build:['builds','building','built'],buy:['buys','buying','bought'],eat:['eats','eating','eaten'],drink:['drinks','drinking','drunk'],run:['runs','running','run'],swim:['swims','swimming','swum'],drive:['drives','driving','driven'],help:['helps','helping','helped'],attempt:['attempts','attempting','attempted'],visit:['visits','visiting','visited'],travel:['travels','traveling','traveled'],watch:['watches','watching','watched'],enjoy:['enjoys','enjoying','enjoyed'],avoid:['avoids','avoiding','avoided'],keep:['keeps','keeping','kept'],miss:['misses','missing','missed'],meet:['meets','meeting','met'],change:['changes','changing','changed'],develop:['develops','developing','developed'],create:['creates','creating','created'],receive:['receives','receiving','received'],save:['saves','saving','saved'],lose:['loses','losing','lost'],find:['finds','finding','found'],feel:['feels','feeling','felt'],sleep:['sleeps','sleeping','slept'],listen:['listens','listening','listened'],choose:['chooses','choosing','chosen'],leave:['leaves','leaving','left'],become:['becomes','becoming','become'],apply:['applies','applying','applied'],agree:['agrees','agreeing','agreed'],prefer:['prefers','preferring','preferred'],earn:['earns','earning','earned'],open:['opens','opening','opened'],close:['closes','closing','closed'],pay:['pays','paying','paid'],say:['says','saying','said'],tell:['tells','telling','told'],give:['gives','giving','given'],send:['sends','sending','sent'],put:['puts','putting','put'],stop:['stops','stopping','stopped'],wait:['waits','waiting','waited'],continue:['continues','continuing','continued'],explain:['explains','explaining','explained'],check:['checks','checking','checked'],correct:['corrects','correcting','corrected'],record:['records','recording','recorded']};
 const alternatives=Object.keys(verbs).join('|'),third=Object.fromEntries(Object.entries(verbs).map(([v,f])=>[f[0],v]));
 const caseLike=(s,value)=>s===s.toUpperCase()?value.toUpperCase():/^[A-Z]/.test(s)?value[0].toUpperCase()+value.slice(1):value;
 function fastCheck(input,onRule=()=>{}){
  let s=String(input).trim();
  if(!s||s.length>300)throw new Error('Use 1–300 characters.');
  // Avoid rewriting quotations, code, speaker labels and mixed-language text.
  if(/["“”«»<>]|[\u0400-\u04ff]|https?:\/\/|(?:^|\n)\s*[A-Z]\s*:/i.test(s))return s;
  {const before=s;
  s=s.replace(/\bi\b/g,'I').replace(/[ \t]{2,}/g,' ').replace(/[ \t]+([,.!?;:])/g,'$1');
  if(before!==s)onRule({id:"capitalization",en:"Capitalization and spacing.",ru:"Заглавные буквы и пробелы.",before,after:s});}
  {const before=s;
  s=s.replace(/(^|[.!?]\s+)([a-z])/g,(_,p,c)=>p+c.toUpperCase());
  if(before!==s)onRule({id:"capitalization",en:"Start a sentence with a capital letter.",ru:"Начинайте предложение с заглавной буквы.",before,after:s});}
  const start='(^|[.!?;]\\s+)';
  {const before=s;
  s=s.replace(new RegExp(start+'(I|you|we|they|he|she|it)\\s+(am|is|are|was|were)\\b','gi'),(all,p,subject,aux)=>{
   const sub=subject.toLowerCase(),a=aux.toLowerCase(),past=a==='was'||a==='were';
   const fixed=past?(['you','we','they'].includes(sub)?'were':'was'):sub==='i'?'am':['he','she','it'].includes(sub)?'is':'are';
   // "If I were..." and other subjunctive clauses are not matched at clause start.
   if(a==='were'&&['i','he','she','it'].includes(sub)&&/\b(?:if|wish|suppose|were)\b/i.test(s.slice(0,Math.max(0,s.indexOf(all)))))return all;
   return p+subject+' '+caseLike(aux,fixed);
  });
  if(before!==s)onRule({id:"agreement",en:"Use the form of be that agrees with the subject.",ru:"Форма be должна согласовываться с подлежащим.",before,after:s});}
  {const before=s;
  s=s.replace(new RegExp(start+'(I|you|we|they)\\s+(has|does)\\b','gi'),(_,p,sub,v)=>p+sub+' '+caseLike(v,v.toLowerCase()==='has'?'have':'do'));
  if(before!==s)onRule({id:"agreement",en:"Use have/do with I, you, we and they.",ru:"С I, you, we, they используются have/do.",before,after:s});}
  {const before=s;
  s=s.replace(new RegExp(start+'(he|she|it)\\s+('+alternatives+')\\b(?!\\s*[-:])','gi'),(_,p,sub,v)=>p+sub+' '+caseLike(v,verbs[v.toLowerCase()][0]));
  if(before!==s)onRule({id:"third-person",en:"In the present simple, he/she/it usually requires -s or -es.",ru:"В Present Simple с he/she/it глагол обычно получает -s или -es.",before,after:s});}
  const thirdAlternatives=Object.keys(third).join('|');
  {const before=s;
  s=s.replace(new RegExp('\\b(can|could|will|would|should|must|might|may|did|does|do)(\\s+(?:not\\s+)?|n[’\\\']t\\s+)('+thirdAlternatives+')\\b','gi'),(_,aux,space,v)=>aux+space+caseLike(v,third[v.toLowerCase()]));
  if(before!==s)onRule({id:"base-form",en:"Use the base verb after a modal or do/does/did.",ru:"После модального глагола или do/does/did нужна начальная форма.",before,after:s});}
  const past={went:'go',saw:'see',made:'make',took:'take',came:'come',wrote:'write',had:'have',was:'be',were:'be',got:'get',ate:'eat',drank:'drink',said:'say',told:'tell',gave:'give',sent:'send',bought:'buy',found:'find',thought:'think'};
  {const before=s;
  s=s.replace(new RegExp("\\b(did|didn't|didn’t)\\s+("+Object.keys(past).join('|')+")\\b",'gi'),(_,aux,v)=>aux+' '+caseLike(v,past[v.toLowerCase()]));
  if(before!==s)onRule({id:"base-form",en:"After did, use the base verb, not the past form.",ru:"После did нужна начальная форма, а не прошедшая.",before,after:s});}
  // Only relatively unambiguous bare verb forms after have/has/had; avoid noun phrases.
  {const before=s;
  s=s.replace(new RegExp(start+'(I|you|we|they|he|she|it)\\s+(have|has|had)\\s+(finish|write|see|speak|understand|learn|improve|develop|create|receive|choose|become|consider|explain|agree|buy|eat|drink|give|send|tell|find|lose|go|take|make)\\b','gi'),(_,p,sub,aux,v)=>p+sub+' '+aux+' '+caseLike(v,verbs[v.toLowerCase()][2]));
  if(before!==s)onRule({id:"participle",en:"Use the past participle (V3) in perfect forms.",ru:"В перфектных временах нужна третья форма (V3).",before,after:s});}
  {const before=s;
  s=s.replace(new RegExp('\\b(consider(?:s|ed|ing)?|enjoy(?:s|ed|ing)?|avoid(?:s|ed|ing)?)\\s+to\\s+('+alternatives+')\\b','gi'),(_,v,b)=>v+' '+caseLike(b,verbs[b.toLowerCase()][1]));
  if(before!==s)onRule({id:"gerund",en:"Consider, enjoy and avoid normally take an -ing form.",ru:"После consider, enjoy и avoid обычно используется форма -ing.",before,after:s});}
  {const before=s;
  s=s.replace(new RegExp('\\b(can|could|will|would|should|must|might|may)\\s+to\\s+('+alternatives+'|be)\\b','gi'),(_,aux,v)=>aux+' '+v);
  if(before!==s)onRule({id:"modal",en:"Do not use to after these modal verbs.",ru:"После этих модальных глаголов to не используется.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(I|you|we|they|he|she|it)\s+(?:am|is|are)\s+agree\b/gi,(_,sub)=>sub+' '+(['he','she','it'].includes(sub.toLowerCase())?'agrees':'agree'));
  if(before!==s)onRule({id:"agree",en:"Agree is a verb; an extra be is not needed.",ru:"Agree — глагол; лишний be не нужен.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(listen(?:s|ed|ing)?)\s+(music|the radio|the podcast|the song|the audio)\b/gi,(_,v,n)=>v+' to '+n);
  if(before!==s)onRule({id:"preposition",en:"Listen takes to before its object.",ru:"Перед дополнением listen требует to.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(much)\s+(people|things|words|books|questions|mistakes)\b/gi,(_,v,n)=>caseLike(v,'many')+' '+n);
  if(before!==s)onRule({id:"countable",en:"Use many with plural countable nouns.",ru:"С исчисляемыми существительными во множественном числе используйте many.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(many)\s+(money|information|advice|water|furniture)\b/gi,(_,v,n)=>caseLike(v,'much')+' '+n);
  if(before!==s)onRule({id:"uncountable",en:"Use much with these uncountable nouns.",ru:"С этими неисчисляемыми существительными используйте much.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(a)\s+(apple|orange|egg|umbrella|idea|hour|honest|engineer|interesting|important|example|opportunity|answer|exercise|airport|English)\b/gi,(_,a,n)=>caseLike(a,'an')+' '+n);
  if(before!==s)onRule({id:"article",en:"Use an before a vowel sound.",ru:"Перед гласным звуком используется an.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(an)\s+(university|unicorn|uniform|user|useful|European|one)\b/gi,(_,a,n)=>caseLike(a,'a')+' '+n);
  if(before!==s)onRule({id:"article",en:"Use a before a consonant sound.",ru:"Перед согласным звуком используется a.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(get|gets|getting|earn|earns|earning|have|has|having|want|wants|wanting)\s+(better|higher|lower|good|great)\s+(salary|job|opportunity)\b/gi,(_,v,a,n)=>v+' a '+a+' '+n);
  if(before!==s)onRule({id:"article",en:"A singular countable noun needs an article here.",ru:"Здесь исчисляемому существительному в единственном числе нужен артикль.",before,after:s});}

  // High-confidence agreement errors in simple clauses, including negatives.
  {const before=s;
  s=s.replace(/\b(he|she|it)\s+(don't|don’t|do not)\b/gi,(_,subject,aux)=>subject+' '+caseLike(aux,aux.toLowerCase()==='do not'?'does not':aux.includes('’')?'doesn’t':"doesn't"));
  if(before!==s)onRule({id:"agreement",en:"He/she/it takes does not, not do not.",ru:"С he/she/it используется does not, а не do not.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(I|you|we|they)\s+(doesn't|doesn’t|does not)\b/gi,(_,subject,aux)=>subject+' '+caseLike(aux,aux.toLowerCase()==='does not'?'do not':aux.includes('’')?'don’t':"don't"));
  if(before!==s)onRule({id:"agreement",en:"I/you/we/they take do not.",ru:"С I/you/we/they используется do not.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(he|she|it)\s+(haven't|haven’t|have not)\b/gi,(_,subject,aux)=>subject+' '+caseLike(aux,aux.toLowerCase()==='have not'?'has not':aux.includes('’')?'hasn’t':"hasn't"));
  if(before!==s)onRule({id:"agreement",en:"He/she/it takes has, not have.",ru:"С he/she/it используется has, а не have.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(I|you|we|they)\s+(hasn't|hasn’t|has not)\b/gi,(_,subject,aux)=>subject+' '+caseLike(aux,aux.toLowerCase()==='has not'?'have not':aux.includes('’')?'haven’t':"haven't"));
  if(before!==s)onRule({id:"agreement",en:"I/you/we/they take have, not has.",ru:"С I/you/we/they используется have, а не has.",before,after:s});}
  // Adjectives and names of countries must not be blindly inflected.
  {const before=s;
  s=s.replace(/\b(in|to|from|across|through|around)\s+(USA|UK|United States|United Kingdom)\b/g,(_,prep,country)=>prep+' the '+country);
  if(before!==s)onRule({id:"article",en:"These country names take the.",ru:"Перед этими названиями стран используется the.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(can|could|will|would|should|must|might|may)\s+(am|is|are|was|were)\b/gi,(_,aux,v)=>aux+' '+caseLike(v,'be'));
  if(before!==s)onRule({id:"modal",en:"After a modal verb, use be.",ru:"После модального глагола используйте be.",before,after:s});}
  {const before=s;
  s=s.replace(/\b(he|she|it)\s+(don't|don’t|doesn't|doesn’t|does not)\s+(has|does|goes)\b/gi,(_,sub,aux,v)=>sub+' '+aux+' '+caseLike(v,third[v.toLowerCase()]));
  if(before!==s)onRule({id:"base-form",en:"After do/does not, use the base verb.",ru:"После do/does not нужна начальная форма глагола.",before,after:s});}

  return s;
 }
 function check(text,onProgress=()=>{}){return Promise.resolve().then(()=>{onProgress({stage:'checking'});return root.WFLanguageEngine?root.WFLanguageEngine.grammar(text,fastCheck,onProgress):fastCheck(text)})}
 function explain(before,after){const notes=[];try{const result=fastCheck(before,n=>notes.push(n));if(result===after&&notes.length)return notes.map(n=>({en:n.en,ru:n.ru,before:n.before,after:n.after}))}catch(_){}return []}
 const api={diff,check,fastCheck,explain,cancel:()=>root.WFLanguageEngine?.cancelGrammar?.()};root.WFGrammar=api;
 if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
