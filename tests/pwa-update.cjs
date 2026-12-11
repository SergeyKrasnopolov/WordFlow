const assert=require('node:assert/strict');
const {canAutoUpdate,createUpdateOffer,autoNoticeReady}=require('../pwa.js');
const safe={enabled:true,ready:true,home:true,busy:false,visible:true,online:true,waiting:true,reloading:false};
assert.equal(canAutoUpdate(safe),true);
for(const key of ['enabled','ready','home','visible','online','waiting'])assert.equal(canAutoUpdate({...safe,[key]:false}),false,key);
for(const key of ['busy','reloading'])assert.equal(canAutoUpdate({...safe,[key]:true}),false,key);
console.log('PASS: auto-update only at safe Home');

const offer=createUpdateOffer(),first={},second={};
assert.equal(offer.visible,false);
offer.observe(first);assert.equal(offer.visible,true);
offer.skip();assert.equal(offer.visible,false);
offer.observe(first);assert.equal(offer.visible,false,'Same release stays dismissed in this visit');
offer.observe(second);assert.equal(offer.visible,true,'New release is offered after skip');
offer.accept();assert.equal(offer.accepted,true);
offer.skip();assert.equal(offer.accepted,false,'Skip cancels a queued manual update');
offer.clear();assert.equal(offer.visible,true);
offer.accept();offer.observe(null);assert.equal(offer.accepted,false);
const relaunched=createUpdateOffer();relaunched.observe(first);assert.equal(relaunched.visible,true);
console.log('PASS: update offer, session skip, newer release, deferred acceptance');

assert.equal(autoNoticeReady({auto:true,visible:true,elapsed:3999}),false);
assert.equal(autoNoticeReady({auto:true,visible:true,elapsed:4000}),true);
assert.equal(autoNoticeReady({auto:true,visible:false,elapsed:5000}),false);
assert.equal(autoNoticeReady({auto:false,visible:true,elapsed:5000}),false);
console.log('PASS: auto-update notice grace period and dismissed release');
