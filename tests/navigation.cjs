const assert=require('node:assert/strict');
const {install,installViewport,keyboardVisible,keyboardLayoutCap}=require('../navigation.js');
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

assert.equal(keyboardVisible({height:500,baseline:800,editable:true}),true);
assert.equal(keyboardVisible({height:800,baseline:800,editable:true}),false);
assert.equal(keyboardVisible({height:720,baseline:800,editable:true}),false);
assert.equal(keyboardVisible({height:500,baseline:800,editable:false}),false);
assert.equal(keyboardVisible({height:500,baseline:800,editable:false,wasOpen:true}),true);
assert.equal(keyboardVisible({height:500,baseline:800,editable:true,scale:1.5}),false);
let focused=false;const root={dataset:{},style:{setProperty(){},removeProperty(){}}};
const viewport={height:800,width:400,scale:1,addEventListener(){},removeEventListener(){}};
const viewWin={visualViewport:viewport,innerWidth:400,addEventListener(){},removeEventListener(){},dispatchEvent(){}};
const viewDoc={documentElement:root,activeElement:{matches:()=>focused},addEventListener(){},removeEventListener(){}};
const watcher=installViewport(viewWin,viewDoc);
focused=true;watcher.update();assert.equal(root.dataset.keyboardOpen,'false');
viewport.height=480;watcher.update();assert.equal(root.dataset.keyboardOpen,'true');
focused=false;watcher.update();assert.equal(root.dataset.keyboardOpen,'true');
viewport.height=800;watcher.update();assert.equal(root.dataset.keyboardOpen,'false');watcher.disconnect();
console.log('PASS: keyboard viewport detection ignores focus-only and pinch zoom');

 // A focused textarea can pan the visual viewport even without a layout resize.
 assert.equal(keyboardLayoutCap({height:500,offsetTop:250,layoutHeight:800}),750);
 assert.equal(keyboardLayoutCap({height:500,offsetTop:300,layoutHeight:800}),null);
 assert.equal(keyboardLayoutCap({height:500,offsetTop:0,layoutHeight:500}),null);
 assert.equal(keyboardLayoutCap({height:500,offsetTop:0,layoutHeight:800}),500);
 let capValue=null;root.clientHeight=800;root.style.setProperty=(k,v)=>{capValue=v};root.style.removeProperty=()=>{capValue=null};
 focused=true;const pan=installViewport(viewWin,viewDoc);
 viewport.height=500;viewport.offsetTop=0;pan.update();assert.equal(capValue,'500px');
 viewport.offsetTop=250;pan.update();assert.equal(capValue,'750px');
 root.clientHeight=500;viewport.offsetTop=0;pan.update();assert.equal(capValue,null);
 viewport.height=800;root.clientHeight=800;pan.update();assert.equal(root.dataset.keyboardOpen,'false');assert.equal(capValue,null);pan.disconnect();
 console.log('PASS: panned and resized keyboard viewports use the correct content bottom');
