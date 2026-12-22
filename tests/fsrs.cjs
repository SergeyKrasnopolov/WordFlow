const assert=require('node:assert/strict'),S=require('../study.js'),F=require('../vendor/ts-fsrs.js');
const now=new Date('2026-10-05T12:00:00Z').getTime(),core=F.fsrs(S.parameters);
let s=S.rate(null,'learn',now),reference=F.createEmptyCard(new Date(now));
assert.equal(s.due,now);assert.equal(s.card.stability,reference.stability);
assert.equal(s.card.reps,0);assert.equal(s.history.length,0);assert(S.isDue(s,now));
assert.equal(S.rate(s,'learn',now+1000,{source:'learn'}).card.reps,0);
assert.equal(S.rate(s,'again',now+1000,{source:'learn'}).history.length,0);
for(const [rating,grade] of [['forgot',F.Rating.Again],['hard',F.Rating.Hard],['good',F.Rating.Good],['easy',F.Rating.Easy]]){
 const t=now+86400000,actual=S.rate(s,rating,t,{source:'review'}),expected=core.next(F.createEmptyCard(new Date(now)),new Date(t),grade).card;
 assert.equal(actual.due,expected.due.getTime());assert.equal(actual.card.stability,expected.stability);assert.equal(actual.card.reps,1);assert.equal(actual.history.length,1);
}
for(let k=0;k<8;k++){
 const t=s.due+(k===3?5*86400000:0);
 reference=core.next(S.read(s).card,new Date(t),F.Rating.Good).card;
 s=S.rate(JSON.parse(JSON.stringify(s)),'good',t);
 assert.equal(s.due,reference.due.getTime());assert.equal(s.card.stability,reference.stability);
 assert(s.due>t);assert(S.isDue(s,s.due));
}
assert.equal(s.history.length,8);assert(s.card.reps>6);assert(s.due>now);
const reviewed=S.rate(s,'learn',s.due,{source:'learn'});assert.equal(reviewed.due,s.due);assert.equal(reviewed.card.reps,s.card.reps);
const oldIntro=core.next(F.createEmptyCard(new Date(now)),new Date(now),F.Rating.Good);
const legacy={version:2,seen:true,card:JSON.parse(JSON.stringify(oldIntro.card)),history:[{...oldIntro.log,source:'learn'}],last:now};
const converted=S.read(legacy);assert.equal(converted.card.reps,0);assert.equal(converted.history.length,0);assert.equal(converted.due,now);assert.equal(converted.legacyLearnHistory.length,1);
const oldReviewed={...legacy,card:s.card,history:[...legacy.history,...s.history]};assert.equal(S.read(oldReviewed).card.reps,s.card.reps);
const firstReviewTime=s.due,originalRating=S.rate(s,'easy',firstReviewTime),record=S.reviewRecord(s,originalRating);
assert(record);const restored=S.reviewBase(JSON.parse(JSON.stringify(originalRating)),JSON.parse(JSON.stringify(record)));
assert(restored);assert.equal(restored.history.length,s.history.length);
const replacement=S.rate(restored,'forgot',firstReviewTime+1000),expectedReplacement=S.rate(s,'forgot',firstReviewTime+1000);
assert.deepEqual(JSON.parse(JSON.stringify(replacement)),JSON.parse(JSON.stringify(expectedReplacement)));
assert.equal(replacement.card.reps,originalRating.card.reps);assert.equal(replacement.history.length,originalRating.history.length);
assert.equal(S.reviewBase(S.rate(originalRating,'good',originalRating.due),record),null);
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
const familiar=S.deferKnown(null,now);const restarted=S.rate(familiar,'learn',now,{source:'manual'});assert.equal(restarted.deferredUntil,undefined);assert.equal(restarted.history.length,0);assert.equal(restarted.card.reps,0);assert.equal(restarted.due,now);assert(restarted.due<familiar.due);
{
 const preview=S.learnStep(null,'again',now);
 assert(!S.isDue(preview,now+100*86400000));assert.equal(preview.history.length,0);
 const direct=S.learnStep(preview,'learn',now+1000);
 assert.equal(direct.card.reps,1);assert.equal(S.successCount(direct),1);
 assert(S.isDue(direct,direct.due));assert.deepEqual(direct.history.map(h=>h.rating),[3]);
 let repeated=preview;
 for(let i=1;i<=10;i++)repeated=S.learnStep(JSON.parse(JSON.stringify(repeated)),'again',now+i*86400000);
 assert.equal(repeated.card.reps,1);assert.equal(repeated.history.length,1);
 assert.equal(repeated.last,now+86400000);assert(!S.isDue(repeated,now+12*86400000));
 const done=S.learnStep(repeated,'learn',now+12*86400000);
 assert.deepEqual(done.history.map(h=>h.rating),[2,3]);assert.equal(S.successCount(done),1);
 const first=S.learnStep(null,'familiar',now),second=S.deferKnown(first,first.due);
 assert(second.masteredAt);assert(!S.isDue(second,now+5000*86400000));
 assert(!S.reviewBase(second,S.reviewRecord(first,second)).masteredAt);
}
