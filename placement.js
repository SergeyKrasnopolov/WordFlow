/* Original diagnostic prompts; level labels are matched against the separately
   licensed CEFR-J / Octanove profile. Not a standardized certification test. */
(function(root){
 const LEVELS=['A1','A2','B1','B2','C1','C2'];
 const raw=`A1|apple|n|a round fruit with seeds inside|яблоко|She ate a red ___ for lunch.
A1|chair|n|a seat for one person|стул|Pull up a ___ and sit down.
A1|milk|n|a white drink produced by cows|молоко|He pours ___ over his cereal.
A1|teacher|n|someone who helps students learn|учитель|Our ___ explains the lesson.
A1|window|n|glass opening that lets light into a room|окно|Open the ___ to let in some air.
A1|bread|n|food made by baking flour and water|хлеб|Cut two slices of ___ for a sandwich.
A1|family|n|parents, children and other close relatives|семья|I live with my ___: my parents and sister.
A1|money|n|what people use to pay for things|деньги|I need to save ___ to buy a bike.
A1|happy|a|feeling pleased or joyful|счастливый|She was so ___ to see her best friend again.
A1|careful|a|taking care to avoid mistakes or danger|осторожный|Be ___ with that sharp knife.
A1|healthy|a|in good physical condition|здоровый|Exercise keeps your body ___.
A1|busy|a|having a lot to do|занятый|I'm too ___ with work to talk right now.
A1|arrive|v|get to a place|прибывать|The train will ___ at six.
A1|borrow|v|take something temporarily and give it back later|брать взаймы|Can I ___ your pen and return it later?
A1|choose|v|pick one thing from several possibilities|выбирать|You can ___ either the red shirt or the blue one.
A1|forget|v|fail to remember|забывать|Don't ___ your keys when you leave.
A1|carry|v|hold something while moving it|нести|Can you ___ this heavy bag upstairs?
A1|describe|v|say what something is like|описывать|Please ___ the person you saw.
A2|decide|v|make a choice after thinking|решать|We need to ___ which hotel to book.
A2|invite|v|ask someone to come to an event|приглашать|Let's ___ our neighbours to dinner.
A2|explain|v|make something easier to understand|объяснять|Could you ___ how this machine works?
A2|improve|v|make something better|улучшать|Daily practice can ___ your pronunciation.
A2|prepare|v|get something ready in advance|подготавливать|I'll ___ the documents before the meeting.
A2|avoid|v|stay away from something or prevent doing it|избегать|Take a different route to ___ the traffic.
A2|prevent|v|stop something from happening|предотвращать|A helmet can help ___ serious head injuries.
A2|replace|v|put a new thing in the place of an old one|заменять|We must ___ the broken glass with a new one.
A2|anxious|a|worried about what may happen|тревожный|He felt ___ while waiting for the exam results.
A2|confident|a|sure of your abilities|уверенный|After practising, she felt ___ about speaking in public.
A2|grateful|a|thankful for someone's help|благодарный|I'm really ___ for everything you've done for me.
A2|suitable|a|right for a specific purpose or situation|подходящий|These boots are ___ for walking in snow.
A2|noisy|a|making a lot of sound|шумный|The street is too ___ to sleep with the window open.
A2|cheap|a|costing little money|дешёвый|This jacket was surprisingly ___; it cost only five euros.
A2|evidence|n|information that helps show whether something is true|доказательство|The detective collected ___ from the room.
A2|consequence|n|a result of a particular action|последствие|Losing the contract was a direct ___ of missing the deadline.
A2|repair|v|fix something damaged or broken|ремонтировать|He can ___ the bicycle's broken chain.
A2|complain|v|say that you are unhappy about something|жаловаться|Customers often ___ when deliveries are late.
B1|maintain|v|keep something at the same standard or condition|поддерживать|It's important to ___ a healthy balance between work and rest.
B1|persuade|v|get someone to agree or act by giving reasons|убеждать|I tried to ___ her to join our team.
B1|reduce|v|make an amount smaller|сокращать|We plan to ___ energy use by half.
B1|attend|v|be present at an event|посещать|All staff must ___ tomorrow's meeting.
B1|protect|v|keep someone or something safe from harm|защищать|Wear gloves to ___ your hands from the cold.
B1|afford|v|have enough money or resources for something|позволить себе|I can't ___ such an expensive apartment.
B1|expand|v|become or make something larger|расширять|The company hopes to ___ into new markets.
B1|negotiate|v|discuss something to reach an agreement|вести переговоры|Both sides will ___ the terms of the contract.
B1|obtain|v|get something, often through an effort or process|получать|You must ___ a permit before building here.
B1|reliable|a|able to be trusted to work or act as expected|надёжный|We need a ___ car that won't break down.
B1|curious|a|wanting to know or learn more|любопытный|The child was ___ about how the robot worked.
B1|frequent|a|happening often|частый|There are ___ delays on this route.
B1|honest|a|truthful and not trying to deceive|честный|Please be ___ about what really happened.
B1|efficient|a|working well without wasting time or resources|эффективный|This heating system is more ___ and uses less fuel.
B1|accurate|a|correct and without mistakes|точный|We need ___ measurements before cutting the steel.
B1|complex|a|made of many interconnected parts and difficult to understand|сложный|The engine has a ___ system of sensors and valves.
B1|substantial|a|large in amount or importance|существенный|The changes led to a ___ reduction in costs.
B1|inevitable|a|certain to happen and impossible to avoid|неизбежный|Some delays are ___ when the weather is this bad.
B2|flexible|a|able to change easily to suit new conditions|гибкий|We need a ___ schedule because the shifts change often.
B2|relevant|a|directly connected with the subject being discussed|относящийся к делу|Please include only information that is ___ to the question.
B2|consistent|a|remaining the same in quality or behaviour over time|последовательный|Her performance has been ___ throughout the season.
B2|reluctant|a|unwilling or hesitant to do something|неохотный|He was ___ to sign without reading the terms.
B2|comprehensive|a|covering nearly every important part of a subject|всесторонний|The report provides a ___ review of the entire project.
B2|ambiguous|a|having more than one possible meaning|двусмысленный|The instructions were ___, so we asked what they meant.
B2|coherent|a|logical, clear and well connected|связный|She presented a ___ argument with a clear conclusion.
B2|justify|v|give good reasons to defend a decision or action|обосновывать|Can you ___ spending so much on one tool?
B2|evaluate|v|judge the quality, value or effectiveness of something|оценивать|We need to ___ the test results before deciding.
B2|assess|v|make a judgment about the level or seriousness of something|оценивать|An engineer will ___ the risk of structural failure.
B2|sustain|v|keep something going for a period of time|поддерживать длительно|The team cannot ___ this pace for months.
B2|facilitate|v|make a process easier to carry out|содействовать|The new software will ___ collaboration between teams.
B2|impose|v|force a rule or requirement on others|навязывать|The council may ___ a fine for illegal parking.
B2|implement|v|put a plan or decision into practice|внедрять|We will ___ the new safety procedure next week.
B2|outcome|n|the final result of a process or event|итог|We don't yet know the ___ of the experiment.
B2|incentive|n|something that encourages someone to act|стимул|A bonus is an ___ to meet the deadline.
B2|implication|n|a possible effect or meaning that follows from something|следствие|One ___ of the new rule is that repairs may take longer.
B2|hesitation|n|a pause caused by uncertainty or unwillingness|колебание|After a moment of ___, she agreed to speak.
C1|plausible|a|seeming reasonable enough to be believed|правдоподобный|His explanation sounds ___, although we still need proof.
C1|inherent|a|existing as a natural and unavoidable part of something|присущий|There are risks ___ in every new construction method.
C1|profound|a|very deep or significant in effect or understanding|глубокий|The discovery had a ___ influence on her research.
C1|elusive|a|difficult to find, achieve or understand|неуловимый|A permanent solution remains ___ despite years of work.
C1|resilient|a|able to recover after difficulties or damage|стойкий|The community proved ___ after the flood.
C1|voracious|a|having a very strong appetite or desire|ненасытный|She is a ___ reader who finishes several books a week.
C1|sedentary|a|involving little physical activity|малоподвижный|A ___ lifestyle means spending most of the day sitting.
C1|ingenious|a|inventive and unusually clever|изобретательный|The mechanic devised an ___ solution using spare parts.
C1|compel|v|force someone to do something|принуждать|The law may ___ companies to disclose the information.
C1|resent|v|feel bitter or angry about something considered unfair|возмущаться|She began to ___ being given all the extra work.
C1|detest|v|dislike something intensely|ненавидеть|I absolutely ___ cruelty to animals.
C1|alleviate|v|make suffering or a problem less severe|облегчать|The changes should ___ pressure on the emergency service.
C1|oversee|v|supervise work or a process|осуществлять надзор|A senior engineer will ___ the installation.
C1|squander|v|waste something valuable through careless use|растрачивать|Don't ___ the opportunity to finish your education.
C1|scrutiny|n|very close and careful examination|тщательная проверка|The financial records came under intense ___.
C1|endorsement|n|an expression of formal or public approval|одобрение|Her public ___ of the proposal helped it gain support.
C1|alignment|n|the state of being correctly positioned or in agreement|выравнивание|Check the ___ of the two shafts before tightening the bolts.
C1|demise|n|the end or death of something or someone|гибель|Rising costs contributed to the company's eventual ___.
C2|meticulous|a|extremely careful about every small detail|скрупулёзный|His ___ inspection uncovered even the smallest defects.
C2|unequivocal|a|clear and allowing no doubt or alternative interpretation|недвусмысленный|She gave an ___ refusal that left no room for argument.
C2|incongruous|a|strange because it does not fit the surroundings|неуместный|A modern glass tower looked ___ among the medieval houses.
C2|tenacious|a|determined to continue despite obstacles|упорный|The ___ researcher kept working after repeated failures.
C2|taciturn|a|habitually speaking very little|молчаливый|Usually ___, he answered every question with one word.
C2|ostensible|a|presented as true but possibly not the real reason|мнимый|His ___ reason for leaving was a headache, but he wanted to avoid the discussion.
C2|magnanimous|a|generous and forgiving toward a rival or opponent|великодушный|The winner was ___ and praised her defeated rival.
C2|ephemeral|a|lasting for a very short time|мимолётный|The flower's beauty was ___; it faded by evening.
C2|diminish|v|make or become smaller or less important|уменьшать|The noise will gradually ___ as the train moves away.
C2|reconcile|v|restore friendly relations or make things agree|примирять|We hope to ___ the two sides after their long dispute.
C2|vindicate|v|show that someone was right or not to blame|оправдывать|The new evidence helped ___ the scientist's disputed claim.
C2|exude|v|give off or seem to radiate something|излучать|She seems to ___ confidence whenever she speaks.
C2|detract|v|reduce the value or enjoyment of something|умалять|A few minor errors do not ___ from the book's overall quality.
C2|abhor|v|feel intense hatred or disgust for something|питать отвращение|I ___ any deliberate cruelty.
C2|qualm|n|a feeling of doubt about whether something is right|сомнение|He had no ___ about admitting his mistake.
C2|innuendo|n|an indirect remark suggesting something offensive or unpleasant|намёк|The column relied on gossip and ___ rather than facts.
C2|treachery|n|betrayal of trust, often involving deception|предательство|The betrayal of his closest friend was an act of ___.
C2|equilibrium|n|a state in which opposing forces are balanced|равновесие|The system returns to ___ once the forces are equal.`;
 const items=raw.split('\n').map(line=>{const [level,word,pos,def,ru,context]=line.split('|');return {level:LEVELS.indexOf(level),word,pos,def,ru,context}});
 const reference=root.WFLevelData||(typeof module!=='undefined'?require('./cefr-data.js'):{});
 const norm=x=>String(x||'').trim().toLowerCase().replace(/^to\s+/,'').replace(/’/g,"'").replace(/\s+/g,' ');
 const index=x=>LEVELS.indexOf(String(x||'').trim().toUpperCase());
 function levelOf(w){
  for(const key of ['cefr','cefrLevel','level']){const i=index(w[key]);if(i>=0)return i}
  const word=norm(w.stem||w.en),row=Object.hasOwn(reference,word)?reference[word]:null;if(!row)return -1;
  return /^to\s/i.test(w.en)&&Number.isInteger(row[1])?row[1]:row[0];
 }
 function shuffle(list,rng){const a=list.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
 const types=['recognize','context','recall','recognize','context','recall','context','recall','recognize','recall'];
 function makeTest(rng=Math.random){
  const decks=LEVELS.map((_,i)=>shuffle(items.filter(x=>x.level===i),rng));
  const results=[];let band=0,questions=8,cursor=0,cached=null;
  function next(){
   if(band>=LEVELS.length)return null;if(cached)return cached;
   const item=decks[band][cursor],type=types[cursor%types.length];
   if(!item)return null;
   const similar={assess:['evaluate','justify'],evaluate:['assess'],justify:['assess'],prevent:['avoid'],avoid:['prevent'],explain:['describe'],describe:['explain'],persuade:['convince'],coherent:['consistent'],consistent:['coherent']};
   const eligible=x=>x.word!==item.word&&x.pos===item.pos&&!(similar[item.word]||[]).includes(x.word);
   const local=shuffle(items.filter(x=>x.level===band&&eligible(x)),rng);
   const alternatives=local.concat(shuffle(items.filter(x=>x.level!==band&&eligible(x)),rng)).slice(0,3);
   return cached={item,type,options:type==='recall'?[]:shuffle([item,...alternatives],rng)};
  }
  function submit(value){
   const q=next();if(!q)return;
   results.push({level:band,type:q.type,correct:norm(value)===q.item.word});cached=null;cursor++;
   if(cursor===questions){
    const sample=results.filter(a=>a.level===band),rate=sample.filter(a=>a.correct).length/sample.length;
    // Refine uncertain bands with two extra questions, not all users need sixty.
    if(questions===8&&rate>=.375&&rate<=.875){questions=10;return}
    band++;cursor=0;questions=8;
   }
  }
  // Each test uses distinct sampled words; questions are stable until answered.
  return {next,submit,results,done:()=>band>=LEVELS.length};
 }
 const counts=LEVELS.map((_,i)=>Object.values(reference).filter(x=>x[0]===i).length);
 function report(results){
  const bands=LEVELS.map((level,i)=>{
   const a=results.filter(x=>x.level===i),pass=a.filter(x=>x.type!=='recall'),active=a.filter(x=>x.type==='recall');
   const correct=x=>x.filter(y=>y.correct).length;return {level,n:a.length,pass:pass.length,passCorrect:correct(pass),active:active.length,activeCorrect:correct(active),score:a.length?correct(a)/a.length:null}
  });
  let recommended=0;for(let i=0;i<bands.length;i++){if(bands[i].score==null||bands[i].score<.75){recommended=i;break}recommended=Math.min(5,i+1)}
  // Very rough estimates within the reference list, not the entire English lexicon.
  // Correct four-choice guessing and use conservative Wilson bounds per stratum.
  function estimate(nKey,cKey,guess){
   let low=0,high=0,center=0;for(let i=0;i<bands.length;i++){const n=bands[i][nKey],k=bands[i][cKey],size=counts[i];if(!n){high+=size;continue}
    const p=k/n,z=1.96,d=1+z*z/n,m=(p+z*z/(2*n))/d,r=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)/d;
    const fix=v=>Math.max(0,Math.min(1,(v-guess)/(1-guess)));
    low+=size*fix(m-r);high+=size*fix(m+r);center+=size*fix(p);
   }return {low:Math.floor(low/100)*100,high:Math.min(counts.reduce((a,b)=>a+b,0),Math.ceil(high/100)*100),center:Math.round(center/100)*100};
  }
  const passive=estimate('pass','passCorrect',.25),active=estimate('active','activeCorrect',0);
  passive.center=Math.max(passive.center,active.center);passive.high=Math.max(passive.high,active.high);
  return {recommended,bands,passive,active,total:counts.reduce((a,b)=>a+b,0),questions:results.length};
 }
 function order(words,target,lowerPercent=10){
  const current=[],lower=[],unclassified=[],higher=[];
  for(const w of words){const level=levelOf(w);(level===target?current:level<0?unclassified:level<target?lower:higher).push(w)}
  const out=[];let a=0,b=0;
  while(a<current.length||(out.length>0&&b<lower.length&&Math.floor((out.length+1)*lowerPercent/100)>b)){
   // A cumulative quota yields 9 current + 1 lower at the default setting.
   const lowerDue=Math.floor((out.length+1)*lowerPercent/100)>b;
   if(b<lower.length&&lowerDue)out.push(lower[b++]);else if(a<current.length)out.push(current[a++]);else break;
  }
  return {words:out,current:current.length,lower:lower.length,unclassified:unclassified.length,higher:higher.length};
 }
 const api={LEVELS,items,levelOf,makeTest,report,order,counts,referenceSize:counts.reduce((a,b)=>a+b,0)};
 root.WFPlacement=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
