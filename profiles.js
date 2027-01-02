/* Local profile namespaces. The original profile keeps its original database names and keys. */
(function(root){
 'use strict';
 const REGISTRY='wordflow.profiles.v1',DEFAULT='default',PREFIX='wordflow.profile.data.';
 const validId=id=>typeof id==='string'&&(id===DEFAULT||/^p-[a-z0-9-]{8,80}$/.test(id));
 const validKey=key=>typeof key==='string'&&key.startsWith('wf_');
 const nameValue=value=>typeof value==='string'?value.trim().slice(0,40):'';
 function createRegistry(raw,makeId=()=> 'p-'+(root.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))){
  function read(){
   let state;try{state=JSON.parse(raw.getItem(REGISTRY)||'null')}catch(_){}
   const list=[{id:DEFAULT,name:''}],seen=new Set([DEFAULT]);
   for(const p of Array.isArray(state?.profiles)?state.profiles:[]){
    if(!p||!validId(p.id))continue;
    if(p.id===DEFAULT){list[0].name=nameValue(p.name);continue}
    const name=nameValue(p.name);if(!name||seen.has(p.id))continue;
    seen.add(p.id);list.push({id:p.id,name});
   }
   return {profiles:list,active:seen.has(state?.active)?state.active:DEFAULT};
  }
  function write(state){raw.setItem(REGISTRY,JSON.stringify(state))}
  function select(id){const state=read();if(!state.profiles.some(p=>p.id===id))throw new Error('Unknown profile');state.active=id;write(state);return id}
  function create(name){name=nameValue(name);if(!name)throw new Error('Profile name required');const state=read();if(state.profiles.length>=20)throw new Error('Profile limit reached');
   if(state.profiles.some(p=>p.name.toLowerCase()===name.toLowerCase()))throw new Error('Name already exists');
   const id=makeId();if(id===DEFAULT||!validId(id)||state.profiles.some(p=>p.id===id))throw new Error('Could not generate profile ID');
   state.profiles.push({id,name});state.active=id;write(state);return id;
  }
  function rename(id,name){name=nameValue(name);if(!name)throw new Error('Profile name required');const state=read(),profile=state.profiles.find(p=>p.id===id);if(!profile)throw new Error('Unknown profile');if(state.profiles.some(p=>p.id!==id&&p.name.toLowerCase()===name.toLowerCase()))throw new Error('Name already exists');profile.name=name;write(state)}
  return {read,select,create,rename};
 }
 function scopeStorage(raw,id){
  if(!validId(id))throw new Error('Invalid profile');
  const prefix=id===DEFAULT?'':PREFIX+id+':';
  const real=key=>prefix+key;
  function keys(){const result=[];for(let i=0;i<raw.length;i++){const k=raw.key(i);if(typeof k!=='string')continue;if(prefix&&!k.startsWith(prefix))continue;const logical=k.slice(prefix.length);if(validKey(logical))result.push(logical)}return result}
  return {get length(){return keys().length},key:i=>keys()[i]??null,getItem:key=>validKey(key)?raw.getItem(real(key)):null,setItem:(key,value)=>{if(!validKey(key))throw new Error('Invalid WordFlow data key');raw.setItem(real(key),String(value))},removeItem:key=>{if(validKey(key))raw.removeItem(real(key))},clear:()=>{for(const key of keys())raw.removeItem(real(key))}};
 }
 function databaseName(id,base){if(!validId(id))throw new Error('Invalid profile');return id===DEFAULT?base:base+'--'+id}
 function init(raw){
  const registry=createRegistry(raw),id=registry.read().active;
  // Freeze scope for the lifetime of the page, including any late recording or pagehide write.
  return {id,storage:scopeStorage(raw,id),dbName:base=>databaseName(id,base),registry};
 }
 const DEVICE_KEY='wordflow.device.mode.v1';
 const DEVICE_PREFS=new Set(['wf_audio_settings','wf_silent_mode','wf_audio_parallel','wf_language_engine_v1','wf_navigation_style','wf_own_example_visibility','wf_own_example_modes','wf_keyboard_hints','wf_visual_answer_feedback','wf_help_mode','wf_example_actions','wf_highlight_word','wf_line','wf_microphone_settings','wf_mask','wf_hide','wf_answer_mode','wf_theme','wf_shortcut_hints']);
 function detectDevice(nav={},fine=false){if(nav.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent||'')||(/Mac/i.test(nav.platform||'')&&nav.maxTouchPoints>1))return 'phone';return fine||!(nav.maxTouchPoints>0)?'desktop':'phone'}
 function deviceSettings(raw,profile,detected){
  let choice='auto';try{const saved=raw.getItem(DEVICE_KEY);if(['auto','desktop','phone'].includes(saved))choice=saved}catch(_){}
  const mode=choice==='auto'?detected:choice;
  const key=k=>DEVICE_PREFS.has(k)?'wf_device_'+mode+'_'+k.slice(3):k;
  const storage={getItem(k){const scoped=profile.getItem(key(k));if(scoped!==null&&scoped!==undefined)return scoped;if(!DEVICE_PREFS.has(k))return null;const legacy=profile.getItem(k)??(k==='wf_language_engine_v1'?raw.getItem(k):null);return legacy},setItem(k,v){profile.setItem(key(k),v)},removeItem(k){profile.removeItem(key(k))}};
  return {choice,mode,detected,storage,isPreference:k=>DEVICE_PREFS.has(k),setMode(value){if(!['auto','desktop','phone'].includes(value))throw Error('Invalid device mode');raw.setItem(DEVICE_KEY,value)}};
 }
 if(typeof module!=='undefined')module.exports={createRegistry,scopeStorage,databaseName,init,detectDevice,deviceSettings};
 if(typeof document==='undefined')return;
 let raw;try{raw=root.localStorage}catch(_){return}
 const api=init(raw);root.WFProfiles=api;
 root.WFDeviceSettings=deviceSettings(raw,api.storage,detectDevice(root.navigator,root.matchMedia?.('(any-pointer: fine)')?.matches===true));
 const el=document.getElementById('wfProfiles');if(!el)return;
 const label=el.querySelector('label'),select=el.querySelector('select'),create=el.querySelector('.wf-profile-create'),rename=el.querySelector('.wf-profile-rename'),status=el.querySelector('[role=status]');
 const tr=(en,ru)=>document.documentElement.lang==='ru'?ru:en;
 function report(en,ru){status.textContent=tr(en,ru)}
 function render(){
  label.textContent=tr('Active profile','Активный профиль');create.textContent=tr('+ New profile','+ Новый профиль');rename.textContent=tr('Rename','Имя');select.setAttribute('aria-label',tr('Switch profile','Переключить профиль'));
  select.replaceChildren();
  for(const p of api.registry.read().profiles){const option=document.createElement('option');option.value=p.id;option.textContent=p.name||tr('Main profile','Основной профиль');select.append(option)}
  select.value=api.id;
 }
 function reload(){select.disabled=create.disabled=rename.disabled=true;report('Switching profile…','Переключение профиля…');root.WFGrammar?.cancel();root.location.reload()}
 select.onchange=()=>{try{api.registry.select(select.value);reload()}catch(_){render();report('Unable to switch profile','Не удалось переключить профиль')}};
 create.onclick=()=>{const name=root.prompt(tr('Name for the new local profile','Имя нового локального профиля'));if(name===null||!name.trim())return;
  try{api.registry.create(name);reload()}catch(_){report('Could not create profile. Use a unique name and check storage.','Не удалось создать профиль. Проверьте имя и доступное место.')}};
 rename.onclick=()=>{const p=api.registry.read().profiles.find(p=>p.id===api.id);const name=root.prompt(tr('Profile name','Имя профиля'),p?.name||tr('Main profile','Основной профиль'));if(name===null||!name.trim())return;
  try{api.registry.rename(api.id,name);render();root.dispatchEvent(new Event('wf:profile-renamed'));report('Name saved','Имя сохранено')}catch(_){report('Could not save name','Не удалось сохранить имя')}};
 api.render=render;render();
})(typeof globalThis!=='undefined'?globalThis:this);
