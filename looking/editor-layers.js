// A browser Back from the workbench should reveal the trial (or the
// collection) underneath, without rebuilding either or losing its draft.
(() => {
  "use strict";
  const stack=[];
  let serial=0;
  function show(dialog,finish) {
    if(dialog.open)return;
    const layer={dialog,finish,url:location.href,id:++serial,parent:history.state?.editor};
    history.pushState({...history.state,editor:layer.id},"");
    stack.push(layer);
    dialog.showModal();
    dialog.scrollTop=0;
  }
  // Start navigation at dismissal time. A deferred close event could
  // otherwise call back() after the visitor has already followed a link.
  function dismiss(dialog,after) {
    const layer=stack.at(-1);
    if(layer?.dialog===dialog && location.href===layer.url && history.state?.editor===layer.id){
      if(layer.closing)return;
      layer.closing=true;
      layer.after=after;
      history.back();
    }else{
      if(layer?.dialog===dialog)stack.pop();
      dialog.close();
      after?.();
    }
  }
  addEventListener("cancel",event=>{
    if(event.target!==stack.at(-1)?.dialog || !event.cancelable)return;
    event.preventDefault();
    dismiss(event.target);
  },true);
  addEventListener("popstate",event=>{
    const layer=stack.at(-1);
    if(!layer)return;
    if(location.href!==layer.url){
      for(const item of stack.splice(0).reverse())item.dialog.close();
      return;
    }
    if(event.state?.editor!==layer.parent)return;
    event.stopImmediatePropagation();
    stack.pop();
    layer.dialog.close();
    layer.finish?.();
    layer.after?.();
  },true);
  window.MuseumEditorLayers=Object.freeze({show,dismiss});
})();
