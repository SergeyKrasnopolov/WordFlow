/* Browser/PWA hardware Back: add one history guard while inside WordFlow.
   Re-arm after each internal return, never trap the root Home screen. */
(function(root){
 function install(win,doc){
  if(win.Capacitor?.isNativePlatform?.()||!win.history?.pushState||typeof win.WordFlowHandleBack!=='function')return null;
  const history=win.history,marker='wordflowBackGuard';
  let armed=history.state?.[marker]===true;
  function sync(){
   if(armed||win.WordFlowCanExit?.()!==false)return;
   try{history.pushState({...history.state,[marker]:true},'');armed=true}catch(_){}
  }
  function pop(event){
   const had=armed;armed=event.state?.[marker]===true;
   if(armed)return;
   if(!had){sync();return}
   if(win.WordFlowHandleBack()){sync();return}
   // A manually selected Home may still have the single guard entry.
   // Consume it, then let the browser navigate normally out of WordFlow.
   if(win.WordFlowCanExit?.())history.back();
  }
  win.addEventListener('popstate',pop);
  win.addEventListener('pageshow',sync);
  doc.addEventListener('click',sync);
  doc.addEventListener('keydown',sync);
  const observer=typeof win.MutationObserver==='function'?new win.MutationObserver(sync):null;
  observer?.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open']});
  sync();
  return {sync,pop,disconnect:()=>{observer?.disconnect();win.removeEventListener('popstate',pop);win.removeEventListener('pageshow',sync);doc.removeEventListener('click',sync);doc.removeEventListener('keydown',sync)}};
 }
 root.WFNavigation={install};
 if(typeof module!=='undefined')module.exports={install};
})(typeof globalThis!=='undefined'?globalThis:this);
