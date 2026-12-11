/* Browser/PWA hardware Back: reserve history guards for internal navigation.
   Re-arm as needed, never trap the root Home screen. */
(function(root){
 // Keyboard detection uses viewport loss AND an editable focus. A focus alone
 // (e.g. desktop hardware keyboard) must never hide navigation.
 function keyboardVisible({height,baseline,scale=1,editable,wasOpen}){
  return Math.abs(scale-1)<.05&&baseline-height>Math.max(100,baseline*.16)&&!!(editable||wasOpen);
 }
 function keyboardLayoutCap({height,offsetTop=0,layoutHeight}){
  const bottom=Math.ceil(height+Math.max(0,offsetTop));
  return layoutHeight-bottom>2?bottom:null;
 }
 function installViewport(win,doc){
  const root=doc.documentElement;if(!root?.dataset)return null;
  const vv=win.visualViewport;let baseline=0,width=0,open=false;
  const update=()=>{
   const height=vv?.height||win.innerHeight,w=win.innerWidth||vv?.width||0,scale=vv?.scale||1;
   if(!height||Math.abs(scale-1)>=.05)return;
   if(!baseline||Math.abs(w-width)>80){baseline=height;width=w;open=false}
   const el=doc.activeElement,editable=!!el?.matches?.('textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=password],input[type=number],input[type=url],input[type=tel],[contenteditable=true]');
   if(!open&&height>baseline)baseline=height;
   const next=keyboardVisible({height,baseline,scale,editable,wasOpen:open});
   if(next!==open){open=next;root.dataset.keyboardOpen=String(open);win.dispatchEvent(new Event('wf:keyboard'))}
   // The visual viewport may be panned upward to reveal a textarea. Its
   // height alone is not the bottom coordinate of the visible content.
   const cap=keyboardLayoutCap({height,offsetTop:vv?.offsetTop||0,layoutHeight:root.clientHeight||win.innerHeight||height});
   if(open&&cap!==null)root.style.setProperty('--wf-keyboard-viewport',cap+'px');else root.style.removeProperty('--wf-keyboard-viewport');
  };
  root.dataset.keyboardOpen='false';update();
  win.addEventListener('resize',update);vv?.addEventListener('resize',update);vv?.addEventListener('scroll',update);doc.addEventListener('focusin',update);doc.addEventListener('focusout',update);
  return {update,disconnect(){win.removeEventListener('resize',update);vv?.removeEventListener('resize',update);vv?.removeEventListener('scroll',update);doc.removeEventListener('focusin',update);doc.removeEventListener('focusout',update)}};
 }
 function install(win,doc){
  installViewport(win,doc);
  if(win.Capacitor?.isNativePlatform?.()||!win.history?.pushState||typeof win.WordFlowHandleBack!=='function')return null;
  const history=win.history,marker='wordflowBackGuard';
  // Older releases stored a boolean guard. Keep those history entries usable.
  const readDepth=state=>state?.[marker]===true?1:Number.isSafeInteger(state?.[marker])?Math.max(0,state[marker]):0;
  let depth=readDepth(history.state);
  function wanted(){
   if(win.WordFlowCanExit?.()!==false)return 0;
   const n=win.WordFlowBackDepth?.();return Number.isSafeInteger(n)?Math.max(1,Math.min(8,n)):1;
  }
  function sync(){
   const target=wanted();
   // Reserve nested entries when the user opens a screen, not just after a
   // popstate. Chrome can skip history entries pushed without user activation.
   while(depth<target){
    try{history.pushState({...history.state,[marker]:depth+1},'');depth++}catch(_){break}
   }
  }
  function pop(event){
   const previous=depth;depth=readDepth(event.state);
   if(depth>=previous){sync();return}
   if(win.WordFlowHandleBack()){sync();return}
   // UI buttons may already have returned to Home. Discard unused guards
   // in the same gesture rather than making the user press Back repeatedly.
   if(win.WordFlowCanExit?.()){
    if(depth>0&&typeof history.go==='function')history.go(-depth-1);
    else history.back();
   }
  }
  win.addEventListener('popstate',pop);
  win.addEventListener('pageshow',sync);win.addEventListener('wf:keyboard',sync);
  doc.addEventListener('click',sync);
  doc.addEventListener('keydown',sync);
  const observer=typeof win.MutationObserver==='function'?new win.MutationObserver(sync):null;
  observer?.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open']});
  sync();
  return {sync,pop,disconnect:()=>{observer?.disconnect();win.removeEventListener('popstate',pop);win.removeEventListener('pageshow',sync);win.removeEventListener('wf:keyboard',sync);doc.removeEventListener('click',sync);doc.removeEventListener('keydown',sync)}};
 }
 root.WFNavigation={install,installViewport,keyboardVisible,keyboardLayoutCap};
 if(typeof module!=='undefined')module.exports={install,installViewport,keyboardVisible,keyboardLayoutCap};
})(typeof globalThis!=='undefined'?globalThis:this);
