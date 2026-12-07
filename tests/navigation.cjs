const assert=require('node:assert/strict');
const {install}=require('../navigation.js');
let level=3,pushed=0,exits=0;
const win={history:{state:null,pushState(state){this.state=state;pushed++},back(){exits++}},WordFlowCanExit:()=>level===0,WordFlowHandleBack:()=>{if(level>0){level--;return true}return false},addEventListener(){},removeEventListener(){}};
const doc={addEventListener(){},removeEventListener(){},body:{}};
const guard=install(win,doc);
assert.equal(pushed,1);
function back(){win.history.state=null;guard.pop({state:null})}
back();assert.equal(level,2);assert.equal(pushed,2);
back();assert.equal(level,1);assert.equal(pushed,3);
back();assert.equal(level,0);assert.equal(pushed,3);assert.equal(exits,0);
level=1;guard.sync();assert.equal(pushed,4);
level=0;back();assert.equal(exits,1);
assert.equal(install({...win,Capacitor:{isNativePlatform:()=>true}},doc),null);
console.log('PASS: browser history guard walks internal steps, releases at Home, and skips native Android');
