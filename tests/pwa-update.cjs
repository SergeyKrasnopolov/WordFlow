const assert=require('node:assert/strict');
const {canAutoUpdate}=require('../pwa.js');
const safe={enabled:true,ready:true,home:true,busy:false,visible:true,online:true,waiting:true,reloading:false};
assert.equal(canAutoUpdate(safe),true);
for(const key of ['enabled','ready','home','visible','online','waiting'])assert.equal(canAutoUpdate({...safe,[key]:false}),false,key);
for(const key of ['busy','reloading'])assert.equal(canAutoUpdate({...safe,[key]:true}),false,key);
console.log('PASS: auto-update only at safe Home');
