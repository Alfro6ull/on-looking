// A trial is a separate draft. Only explicit save/apply actions change the user's palettes.
(() => {
  "use strict";
  const {printer,scenes,inkOrder} = window.MuseumPrints;
  const lib = window.MuseumInspiration;
  const folder = window.MuseumPaletteFolder;
  const layers = window.MuseumEditorLayers;
  const {esc} = folder;
  function dialog(className, label, html) {
    const element=document.createElement("dialog");
    element.className=className;
    element.setAttribute("aria-labelledby",label);
    element.innerHTML=html;
    document.body.append(element);
    return element;
  }
  const modal=dialog("print-studio","print-heading",`<div class="studio-sheet">
    <header class="studio-head"><h2 id="print-heading">作品试色</h2>
      <button type="button" data-share-print>复制分享链接</button>
      <button type="button" class="studio-close" data-dismiss aria-label="关闭作品试色" autofocus>×</button>
      <div class="studio-status" role="status"></div>
    </header>
    <div class="studio-layout">
      <section class="studio-stage">
        <div class="studio-plate"><canvas class="studio-picture" role="img"></canvas></div>
        <div role="group" aria-label="作品类型" class="scene-picker">
          ${Object.entries(scenes).map(([s,title]) => `<button data-scene="${s}">${title}</button>`).join("")}
        </div>
      </section>
      <section class="studio-right">
        <div class="studio-origin">
          <div class="studio-selector"></div>
          <button type="button" data-source-print aria-haspopup="dialog">查看来源 <span aria-hidden="true">→</span></button>
        </div>
        <div class="studio-ratios" role="group" aria-label="一键更换比例"></div>
        <div class="studio-swatches" role="group" aria-label="选择要调整的颜色"></div>
        <div class="studio-adjust">
          <div class="studio-color"><i></i><code></code><output for="ink-amount"></output>
            <button type="button" data-swap aria-pressed="false">互换两色</button>
          </div>
          <div class="studio-slider">
            <button data-step="-1" aria-label="减少一个百分点">−</button>
            <input type="range" id="ink-amount" min="1" step="1" aria-describedby="print-instruction">
            <button data-step="1" aria-label="增加一个百分点">＋</button>
          </div>
          <p id="print-instruction"></p>
        </div>
        <div class="studio-footer">
          <div class="studio-actions">
            <button type="button" data-mix-print>继续搭配</button>
            <button type="button" data-save-print aria-describedby="print-feedback">保存这版配色</button>
          </div>
          <div class="studio-feedback">
            <span id="print-feedback" role="status" aria-atomic="true"></span>
            <button type="button" data-view-print hidden>查看配色</button>
            <button type="button" data-copy-print hidden>复制色值与比例</button>
          </div>
        </div>
      </section>
    </div>
  </div>`);
  // A separate layer lets Back and Escape reveal the exact trial underneath.
  const source=dialog("studio-source","print-source-title",`
    <header class="studio-head"><h2 id="print-source-title">取色来源</h2>
      <button type="button" data-close-source autofocus>返回试色</button></header>
    <figure><div class="source-photo"><img alt=""><i hidden aria-hidden="true"></i></div>
      <figcaption><h3></h3><p></p><small></small></figcaption>
    </figure>`);
  const confirmMix=dialog("studio-replace","replace-title",`
    <h2 id="replace-title">替换已选颜色？</h2><p id="replace-info"></p>
    <div class="studio-actions"><button type="button" data-cancel-mix autofocus>取消</button>
    <button type="button" data-confirm-mix>确认替换</button></div>`);
  confirmMix.setAttribute("aria-describedby","replace-info");
  const q = s => modal.querySelector(s);
  const canvas = q(".studio-picture"), slider = q("#ink-amount");
  const swatches = q(".studio-swatches");
  let state, press, frame;
  const {sum,weights,distribute,resize}=window.MuseumRatios;

  function start(choices,index,scene) {
    if (modal.open) return;
    if (!press) press = printer(canvas);
    state = {choices,index,scene:Object.hasOwn(scenes,scene)?scene:"garden",drafts:new Map()};
    q(".studio-status").replaceChildren();
    select(index);
    layers.show(modal,clearPrintLink);
    sizeStrip();
    q(".studio-layout").scrollTop=0;
    q(".studio-right").scrollTop=0;
  }
  function select(index) {
    state.index=index;
    const item=state.choices[index];
    if (!state.drafts.has(index)) state.drafts.set(index,{
      colors:item.colors.map(c=>({...c})), active:item.active ?? 0, saved:item.fromSaved
    });
    const draft=state.drafts.get(index);
    const colors=state.colors=draft.colors;
    const n=colors.length;
    const p=folder.info(colors[0].photoKey);
    const names=state.choices.map((opt,i)=>`<option value="${i}" ${i===index?"selected":""}>${esc(opt.title)} · ${lib.label(opt) || opt.source || ""}</option>`);
    const heading=item.fromSaved || item.apply || item.shared ? item.title || p.name : p.name;
    q(".studio-selector").innerHTML=`<h3>${esc(heading)}</h3>`+
      (state.choices.length>1?`<select aria-label="切换配色方案" data-version>${names.join("")}</select>`:"");
    swatches.style.setProperty("--columns",n<=5?n:n<=8?Math.ceil(n/2):4);
    swatches.innerHTML=colors.map((c,i)=>`<button data-ink="${i}" data-number="${i+1}" style="--ink-color:${c.hex};--ink-label:${window.MuseumColors.ink(c.hex)}"></button>`).join("");
    state.presets=[{label:item.share||item.mode||item.recommended?"建议用量":"初始比例",values:weights(item.colors)}];
    if (item.share) state.presets.push({label:"取色区占比",values:distribute(item.share,100)});
    state.presets.push({label:"均分",values:colors.map(()=>1)});
    q(".studio-ratios").innerHTML=state.presets.map((opt,i)=>`<button data-ratio="${i}">${opt.label}</button>`).join("");
    const editable=n>1 && n<100;
    q(".studio-slider").hidden=q(".studio-ratios").hidden=q("[data-swap]").hidden=!editable;
    slider.max=Math.max(1,101-n);
    state.swapping=false;
    choose(Number.isInteger(draft.active) && colors[draft.active] ? draft.active : 0);
    render();
  }
  function choose(index) {
    state.active=index;
    state.drafts.get(state.index).active=index;
    // Every slider input uses the same baseline until a different ink is
    // selected. Scrubbing back and forth must not accumulate rounding error.
    state.baseline=weights(state.colors);
    const color=state.colors[index];
    const info=folder.info(color.photoKey);
    q(".studio-color i").style.background=color.hex;
    q(".studio-color code").textContent=color.hex;
    q("[data-source-print]").setAttribute("aria-label","查看来源 "+info.name+" "+color.hex);
    slider.setAttribute("aria-label",color.hex+" 的画面占比");
    [...swatches.children].forEach((b,i)=>b.setAttribute("aria-pressed",i===index));
    syncSlider();
  }
  function pick(index) {
    const {active,colors}=state;
    if (!state.swapping) return choose(index);
    state.swapping=false;
    // Exchange the two inks without changing the shapes underneath them.
    if (index!==active) {
      const order=inkOrder(colors);
      const a=order.indexOf(active), b=order.indexOf(index);
      [order[a],order[b]]=[index,active];
      const initial=state.choices[state.index].colors;
      const restored=order.join()===inkOrder(initial).join();
      order.forEach((i,slot)=>colors[i].inkSlot=restored?initial[i].inkSlot:slot);
      [colors[active].weight,colors[index].weight]=[colors[index].weight,colors[active].weight];
    }
    choose(active);
    render();
  }
  function syncSlider() {
    const b=swatches.children[state.active];
    slider.value=Math.round(100*state.colors[state.active].weight/sum(weights(state.colors)));
    slider.style.setProperty("--amount",(slider.valueAsNumber-1)*100/Math.max(1,Number(slider.max)-1)+"%");
    slider.setAttribute("aria-valuetext",b.textContent);
    q(".studio-color output").textContent=b.textContent;
    q('[data-step="-1"]').disabled=state.swapping || slider.valueAsNumber<=1;
    q('[data-step="1"]').disabled=state.swapping || slider.valueAsNumber>=+slider.max;
  }
  function paint() {
    frame=0;
    if (state) press.paint(state.scene,state.colors);
  }
  function render(drag=false) {
    state.failed=false;
    const {scene,colors,presets}=state;
    const item=state.choices[state.index];
    const total=sum(weights(colors));

    modal.querySelectorAll("[data-scene]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.scene===scene));
    const labels=folder.proportions(colors);
    [...swatches.children].forEach((b,i)=>{
      b.textContent=labels[i];
      b.setAttribute("aria-label",`第 ${i+1} 色 ${colors[i].hex}，占 ${labels[i]}`);
      b.title=colors[i].hex;
    });
    canvas.setAttribute("aria-label",scenes[scene]+"，"+colors.map((c,i)=>c.hex+" "+labels[i]).join("，"));
    const swapped=inkOrder(colors).join()!==inkOrder(item.colors).join();
    const matchesPreset=({values},index)=>{
      if(index===0 && swapped) return false;
      const mass=sum(values);
      return colors.every((c,i)=>c.weight*mass===values[i]*total);
    };
    const preferred=state.drafts.get(state.index).ratio;
    const preset=presets[preferred] && matchesPreset(presets[preferred],preferred) ? preferred : presets.findIndex(matchesPreset);
    modal.querySelectorAll("[data-ratio]").forEach((b,i)=>b.setAttribute("aria-pressed",i===preset));
    q("[data-swap]").textContent=state.swapping?"取消互换":"互换两色";
    q("[data-swap]").setAttribute("aria-pressed",state.swapping);
    slider.disabled=state.swapping;
    const hint = state.swapping ? "点另一种颜色，和选中的颜色互换位置与用量。" :
      colors.length===1 ? "单色试印，用同一色的深浅表现层次。" :
      colors.length>=100 ? "按所选颜色的相对用量试印。" :
      item.share && preset===1 ? "按取色区估算，取整后每色至少保留 1%。" :
      "点画面或色块，拖动滑杆调整该色占比。";
    q("#print-instruction").textContent=hint;
    q("#print-instruction").classList.toggle("optional",!state.swapping && colors.length>1 && colors.length<100 && !(item.share && preset===1));
    syncSlider();
    sizeStrip();
    state.unchanged=matchesPreset(presets[0],0);
    updateActions();
    if (frame) cancelAnimationFrame(frame);
    if (drag) frame=requestAnimationFrame(paint);
    else paint();
  }

  // Only use relative widths if every swatch remains legible and tappable.
  // Moving the slider must not add a second row while it is being dragged.
  function sizeStrip() {
    if (!modal.open || !state) return;
    const values=weights(state.colors);
    const total=sum(values);
    const width=swatches.clientWidth;
    const compact=values.length>4 || values.some(w=>w*width/total<68);
    swatches.classList.toggle("compact",compact);
    if (!compact) swatches.style.setProperty("--shares",values.map(w=>`minmax(0,${w}fr)`).join(" "));
  }
  const observer=new ResizeObserver(sizeStrip);
  observer.observe(swatches);

  function updateActions() {
    const {colors,scene,index}=state;
    const draft=state.drafts.get(index);
    const applying=!!state.choices[index].apply && colors.length>1;
    const saved=!applying && folder.persistent && folder.contains(colors,scene);
    if (saved) draft.saved=true;
    const mix=q("[data-mix-print]");
    mix.hidden=!!state.choices[index].apply;
    if (!mix.hidden) {
      const replacing=folder.selected().length>0;
      mix.textContent=replacing?"替换已选":"继续搭配";
      mix.setAttribute("aria-haspopup",replacing?"dialog":"false");
    }
    const save=q("[data-save-print]");
    save.textContent=applying?"应用到搭配":saved?"已保存":state.failed?"重试保存":
      draft.saved?"另存为新配色":"保存这版配色";
    // Keep focus on the action after a save. The next Tab reaches its result.
    save.setAttribute("aria-disabled",applying?state.unchanged:saved);
    const message=applying?"应用后会改变当前搭配，可撤销。":saved?"已保存到「我的」":
      state.failed?"保存失败，当前调整仍在。":"仅保存在当前浏览器的「我的」中";
    const live=q("#print-feedback");
    if (live.textContent!==message) live.textContent=message;
    q("[data-view-print]").hidden=!saved;
    q("[data-copy-print]").hidden=!state.failed || saved;
    q(".studio-feedback").classList.toggle("failed",!!state.failed && !saved);
  }

  // A different tab may remove or update this version while the trial is open.
  // Refresh only the actions, keeping the canvas, adjustments and focus intact.
  function syncLibrary() {
    if (!modal.open || !state) return;
    const view=q("[data-view-print]");
    const wasSaved=!view.hidden;
    const hadFocus=document.activeElement===view;
    updateActions();
    if (wasSaved && view.hidden) {
      const save=q("[data-save-print]");
      save.textContent="重新保存";
      q("#print-feedback").textContent="这版配色已不在「我的」中，当前调整仍在。";
      if (hadFocus) save.focus({preventScroll:true});
    }
  }
  document.addEventListener("palettechange",syncLibrary);

  function viewSource() {
    const ink=state.colors[state.active];
    const {photo,name,view}=folder.info(ink.photoKey);
    const img=source.querySelector("img");
    img.alt=[name,view].filter(Boolean).join(" · ");
    img.src=photo.src;
    const marker=source.querySelector(".source-photo i");
    marker.hidden=!!ink.added;
    if (!ink.added) {
      marker.style.left=(ink.x+.5)*100/photo.displayWidth+"%";
      marker.style.top=(ink.y+.5)*100/photo.displayHeight+"%";
    }
    const detail=ink.added?"创作色，无原图取样点":ink.referenceHex && ink.referenceHex!==ink.hex?
      "参考原色 "+ink.referenceHex+"，调色后为 "+ink.hex:"原图取色 "+ink.hex;
    source.querySelector("h3").textContent=img.alt;
    source.querySelector("p").textContent=ink.added?ink.hex+" · "+detail:detail;
    const credit=photo.credit || [...new Set([photo.creator,photo.holder].filter(Boolean))].join(" / ");
    source.querySelector("small").textContent=[credit,photo.license].filter(Boolean).join(" · ");
    layers.show(source);
  }
  function useMix() {
    const colors=state.colors;
    layers.dismiss(modal,()=>folder.addSet(colors,{replace:true}));
  }
  function nextMix() {
    const count=folder.selected().length;
    if (!count) return useMix();
    confirmMix.querySelector("p").textContent=`当前搭配中的 ${count} 色和用量会被这版 ${state.colors.length} 色替换。已保存的配色会保留。`;
    layers.show(confirmMix);
  }
  source.addEventListener("click",e=>{
    if (e.target===source || e.target.closest("[data-close-source]")) layers.dismiss(source);
  });
  confirmMix.addEventListener("click",e=>{
    if (e.target.closest("[data-confirm-mix]")) layers.dismiss(confirmMix,useMix);
    else if (e.target===confirmMix || e.target.closest("[data-cancel-mix]")) layers.dismiss(confirmMix);
  });
  function adjust(amount) {
    const {active,baseline,colors}=state;
    const rest=resize(baseline,active,amount);
    colors.forEach((c,i)=>c.weight=rest[i]);
    render(true);
  }
  function share() {
    const {colors,scene}=state;
    const c=colors[0], source=folder.info(c.photoKey);
    const plans=[...new Set(colors.map(c=>c.plan).filter(Boolean))];
    const data=colors.map(x=>[x.photoKey,x.mode,x.hex.slice(1),x.weight,x.x??null,x.y??null,x.inkSlot??null,
      ...(x.plan?[plans.indexOf(x.plan)]:[])]);
    const params=new URLSearchParams({id:source.id,photo:source.index+1,hall:document.body.dataset.hall,
      tab:"colors",palette:c.mode==="manual"?"native":c.mode,print:scene,ink:state.active,sw:btoa(JSON.stringify(data))});
    if (plans.length) params.set("plans",btoa(JSON.stringify(plans)));
    if (c.plan) {
      window.MuseumStyles.write(params,window.MuseumStyles.read(c.plan,source.photo));
    } else if (c.mode==="sampled" && colors.length<=8) {
      params.set("colors","raw");
      if (colors.every(d=>d.photoKey===c.photoKey && d.mode==="sampled"))window.MuseumPicker.encode(params,colors.length,colors);
    }
    const url=new URL(location.href);
    url.hash="study?"+params;
    folder.copy(url.href);
  }
  slider.addEventListener("input",()=>adjust(slider.valueAsNumber));
  canvas.addEventListener("click",e=>{
    if (frame) {cancelAnimationFrame(frame);paint();}
    const r=canvas.getBoundingClientRect();
    const i=press.pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
    if (i!==undefined) pick(i);
  });
  modal.addEventListener("change",e=>{
    if (e.target.hasAttribute("data-version")) {
      select(+e.target.value);
      q("[data-version]").focus({preventScroll:true});
    }
  });
  modal.addEventListener("click",e=>{
    const b=e.target.closest("button");
    if (e.target===modal || b?.hasAttribute("data-dismiss")) return layers.dismiss(modal);
    if (!b) return;
    const {scene,ink,step,ratio}=b.dataset;
    if (scene) {
      state.scene=scene;
      render();
    } else if (ink!==undefined) pick(+ink);
    else if (b.hasAttribute("data-swap")) {
      state.swapping=!state.swapping;
      render();
    } else if (step) adjust(slider.valueAsNumber+Number(step));
    else if (ratio!==undefined) {
      state.drafts.get(state.index).ratio=+ratio;
      const preset=state.presets[+ratio];
      state.swapping=false;
      state.colors.forEach((c,i)=>{
        c.weight=preset.values[i];
        if (ratio==="0") c.inkSlot=state.choices[state.index].colors[i].inkSlot;
      });
      choose(state.active);
      render();
    } else if (b.hasAttribute("data-source-print")) viewSource();
    else if (b.hasAttribute("data-mix-print")) nextMix();
    else if (b.hasAttribute("data-copy-print")) folder.copySet(state.colors,true);
    else if (b.hasAttribute("data-view-print")) {
      const {colors,scene}=state;
      if (!folder.contains(colors,scene)) return syncLibrary();
      layers.dismiss(modal,()=>folder.showSavedPrint(colors,scene));
    } else if (b.hasAttribute("data-save-print")) {
      if (b.getAttribute("aria-disabled")==="true") return;
      const {colors,scene,active}=state;
      const item=state.choices[state.index];
      if (item.apply && colors.length>1) return layers.dismiss(modal,()=>item.apply(colors));
      state.failed=!folder.savePrint(colors,item.title+" · "+scenes[scene],scene,active);
      updateActions();
    } else if (b.hasAttribute("data-share-print")) share();
  });
  modal.addEventListener("close",()=>{
    if (modal.open) return;
    if (frame) cancelAnimationFrame(frame);
    frame=0;
    state=null;
  });
  function clearPrintLink() {
    const [page,args]=location.hash.split("?");
    const params=new URLSearchParams(args);
    if (!params.has("print")) return;
    params.delete("print");
    params.delete("ink");
    params.delete("sw");
    params.delete("plans");
    history.replaceState(history.state,"",page+"?"+params);
  }
  window.addEventListener("hashchange",()=>{if(modal.open) modal.close();});
  function custom({colors,name,scene,active,share,apply,recommended,fromSaved,shared}) {
    if (!folder.validColors(colors)) return;
    // A saved name can end in the previous scene and edition number.
    const title=fromSaved && scene ? name.replace(/ · (植物插画|织物纹样|书籍封面)( · \d+)?$/,"") : name;
    start([{title,colors,active,share,apply,recommended,fromSaved,shared}],0,scene);
  }
  function open(key,mode) {
    const reference=document.querySelector("#museum.study[data-color-view=source]");
    const options=lib.options(key).filter(m=>!reference || !lib.art.includes(m) || mode===m).map(m=>lib.palette(key,m));
    start(options,Math.max(0,options.findIndex(p=>p.mode===mode)));
  }
  // A shared print may mix swatches from several photographs. Verify its
  // saved locks against each photograph, including points outside the crop.
  async function verifyLocks(photo,pins) {
    const image=await window.MuseumImages.read(photo);
    const canvas=document.createElement("canvas");
    canvas.width=pins.length;
    canvas.height=1;
    const ctx=canvas.getContext("2d");
    pins.forEach(({x,y},i)=>ctx.drawImage(image,x,y,1,1,i,0,1,1));
    const pixels=ctx.getImageData(0,0,pins.length,1).data;
    for(const [i,p] of pins.entries()){
      const at=i*4;
      const rgb=pixels[at]*65536+pixels[at+1]*256+pixels[at+2];
      if(!pixels[at+3] || parseInt(p.hex.slice(1),16)!==rgb)throw Error();
    }
  }
  async function restore(params,original) {
    const scene=params.get("print");
    if (!Object.hasOwn(scenes,scene) || modal.open) return;
    if (!params.has("sw")) {
      if (original) custom({...original,scene});
      return;
    }
    const route=location.hash;
    try {
      const plans=params.has("plans")?JSON.parse(atob(params.get("plans"))):[];
      if(!Array.isArray(plans)) throw Error();
      const sources=new Map();
      const locks=new Map();
      const colors=[];
      for (const [photoKey,mode,hex,weight,x,y,slot,plan] of JSON.parse(atob(params.get("sw")))) {
        if (route!==location.hash) return;
        let color={photoKey,mode,hex:"#"+hex,weight,...(x===null && y===null?{added:true}:{x,y})};
        if (mode==="styled" || plan!==undefined) {
          if (!Number.isInteger(plan) || plan<0 || plan>=plans.length) throw Error();
          const id=photoKey+"/"+plan;
          if (!sources.has(id)) {
            const {photo}=folder.info(photoKey);
            const setup=window.MuseumStyles.read(plans[plan],photo);
            if (!setup) throw Error();
            if (setup.pins.length) {
              if (!locks.has(photo))locks.set(photo,[]);
              locks.get(photo).push(...setup.pins);
            }
            const region=Array.isArray(setup.scope) ? await window.MuseumRegion.load(photo,setup.scope) : null;
            sources.set(id,window.MuseumStyles.replay(photo,setup,region).colors);
          }
          const match=sources.get(id).find(p=>p.hex===color.hex && (p.x??null)===x && (p.y??null)===y && p.mode===mode);
          if (!match) throw Error();
          color={...match,weight};
        }
        if(Number.isInteger(slot))color.inkSlot=slot;
        colors.push(color);
      }
      if (!folder.validColors(colors)) throw Error();
      for (const c of colors) {
        if (c.mode==="manual" || c.mode==="sampled" || c.mode==="styled") continue;
        const actual=lib.palette(c.photoKey,c.mode).colors;
        const candidates=c.mode==="native"?window.FIELD_SWATCHES[c.photoKey].points.map(([hex,x,y])=>({hex,x,y})):actual;
        const origin=candidates.find(p=>p.hex===c.hex && p.x===c.x && p.y===c.y);
        if (!origin) throw Error();
        if (origin.referenceHex) c.referenceHex=origin.referenceHex;
      }
      for (const [photo,pins] of locks) {
        if(route!==location.hash)return;
        await verifyLocks(photo,pins);
      }
      if(route===location.hash)custom({colors,scene,name:"分享的配色",shared:true,active:Number(params.get("ink"))});
    } catch {
      if(route===location.hash)folder.message("分享的试色信息不完整，已打开原藏品");
    }
  }
  window.MuseumStudio=Object.freeze({open,custom,restore});
})();
