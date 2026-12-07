const assert=require('node:assert/strict'),S=require('../study.js'),F=require('../vendor/ts-fsrs.js');
const now=new Date('2026-10-05T12:00:00Z').getTime(),core=F.fsrs(S.parameters);
let s=S.rate(null,'learn',now),reference=core.next(F.createEmptyCard(new Date(now)),new Date(now),F.Rating.Good).card;
assert.equal(s.due,reference.due.getTime());assert.equal(s.card.stability,reference.stability);
assert.equal(S.isDue(s,now),false);assert.equal(S.rate(s,'good',now).history.length,1);
for(let k=0;k<8;k++){
 const t=s.due+(k===3?5*86400000:0);
 reference=core.next(S.read(s).card,new Date(t),F.Rating.Good).card;
 s=S.rate(JSON.parse(JSON.stringify(s)),'good',t);
 assert.equal(s.due,reference.due.getTime());assert.equal(s.card.stability,reference.stability);
 assert(s.due>t);assert(S.isDue(s,s.due));
}
assert.equal(s.history.length,9);assert(s.card.reps>6);assert(s.due>now);
const good=S.rate(s,'good',s.due),forgot=S.rate(s,'forgot',s.due);assert(forgot.due<good.due);assert(forgot.card.stability<good.card.stability);
const story=S.rate(s,'forgot',s.last+1000,{source:'story'});assert.equal(story.history.at(-1).source,'story');assert.equal(story.history.at(-1).rating,F.Rating.Again);
const old={stage:6,seen:true,last:now,due:0},m=S.read(old);assert(m.seen);assert(m.due>now);assert.equal(m.history.length,0);assert(S.isDue(m,m.due));assert.deepEqual(old,{stage:6,seen:true,last:now,due:0});
assert.equal(S.read('known').seen,true);assert.equal(S.read('learning').seen,true);assert.equal(S.read(null).seen,false);
const today=new Date(2026,9,5,23,50).getTime(),tomorrow=new Date(2026,9,6,0,10).getTime();
assert.equal(S.dayLabel(today,'ru-RU',today),'Сегодня');assert.equal(S.dayLabel(tomorrow,'ru-RU',today),'Завтра');assert.equal(S.dayLabel(today-86400000,'en-US',today),'Today');assert(!/\d:\d/.test(S.dayLabel(today+5*86400000,'ru-RU',today)));
console.log('PASS: FSRS reference outcomes, delayed answers, serialisation, six-review continuation, legacy migration, story lapse, day-only dates');

const early=S.rate(s,'good',s.last+1000,{source:'manual'});assert.equal(early.history.length,s.history.length+1);assert.equal(early.history.at(-1).source,'manual');
const base=new Date(2026,9,8,8).getTime();
for(const [delta,label] of [[60000,'Через 1 минуту'],[6*60000,'Через 6 минут'],[2*3600000,'Через 2 часа'],[86400000,'Завтра'],[2*86400000,'Послезавтра'],[5*86400000,'Через 5 дней'],[36*86400000,'Через 1.2 месяца'],[45*86400000,'Через 1.5 месяца'],[365*86400000,'Через год']])assert.equal(S.intervalLabel(base+delta,'ru-RU',base),label);
assert.equal(S.intervalLabel(base-1,'en-US',base),'Now');

assert.equal(S.successCount(s),8);assert.equal(S.successCount(S.rate(null,'learn',now)),0);

// An already-familiar card can enter FSRS immediately when the user changes their mind.
const familiar=S.deferKnown(null,now);const restarted=S.rate(familiar,'learn',now,{source:'manual'});assert.equal(restarted.deferredUntil,undefined);assert.equal(restarted.history.length,1);assert(restarted.due<familiar.due);
