// A trial is a separate draft. Only explicit save/apply actions change the user's palettes.
(() => {
  "use strict";
  const {printer,scenes,inkOrder} = window.MuseumPrints;
  const lib = window.MuseumInspiration;
  const folder = window.MuseumPaletteFolder;
  const {esc} = folder;
  const modal = document.createElement("dialog");
  modal.className = "print-studio";
  modal.setAttribute("aria-labelledby", "print-heading");
  modal.innerHTML = `<div class="studio-sheet">
    <header class="folio-bar"><h2 id="print-heading">作品试色</h2>
      <button type="button" class="folio-close" data-dismiss aria-label="关闭作品试色" autofocus>×</button></header>
    <div class="studio-layout">
      <section class="studio-stage">
        <canvas class="studio-picture" role="img"></canvas>
        <div role="group" aria-label="作品类型" class="scene-picker">
          ${Object.entries(scenes).map(([s,title]) => `<button data-scene="${s}">${title}</button>`).join("")}
        </div>
      </section>
      <section class="studio-right">
        <div class="studio-selector"></div>
        <div class="studio-label">
          <strong><b>画面用色</b> <span></span></strong>
          <button data-swap aria-pressed="false">互换两色</button>
        </div>
        <div class="studio-swatches" role="group" aria-label="选择要调整的颜色"></div>
        <div class="studio-ratios" role="group" aria-label="一键更换比例"></div>
        <div class="studio-adjust">
          <div class="studio-color"><i></i><code></code><small></small><output for="ink-amount"></output></div>
          <div class="studio-slider">
            <button data-step="-1" aria-label="减少一个百分点">−</button>
            <input type="range" id="ink-amount" min="1" step="1" aria-describedby="print-instruction">
            <button data-step="1" aria-label="增加一个百分点">＋</button>
          </div>
          <p id="print-instruction"></p>
        </div>
        <div class="studio-actions">
          <button data-mix-print class="folio-primary">用这版搭配</button>
          <button data-save-print class="folio-primary">保存这版配色</button>
          <button data-share-print>复制分享链接</button>
        </div>
        <div class="studio-status" role="status"></div>
      </section>
    </div>
  </div>`;
  document.body.append(modal);
  const q = s => modal.querySelector(s);
  const canvas = q(".studio-picture"), slider = q("#ink-amount");
  const swatches = q(".studio-swatches");
  let state, press, frame;
  const {sum,weights,distribute,resize}=window.MuseumRatios;
  function start(choices,index,scene) {
    if (modal.open) return;
    if (!press) press = printer(canvas);
    state = {choices,index,scene:Object.hasOwn(scenes,scene)?scene:"garden",drafts:new Map()};
    select(index);
    window.MuseumEditorLayers.show(modal,clearPrintLink);
  }
  function select(index) {
    state.index=index;
    const item=state.choices[index];
    if (!state.drafts.has(index)) state.drafts.set(index,item.colors.map(c=>({...c})));
    const colors=state.colors=state.drafts.get(index);
    const n=colors.length;
    const p=folder.info(colors[0].photoKey);
    const names=state.choices.map((opt,i)=>`<option value="${i}" ${i===index?"selected":""}>${esc(opt.title)} · ${lib.label(opt) || opt.source || ""}</option>`);
    q(".studio-selector").innerHTML=state.choices.length===1 ?
      `<h3>${esc(item.title)}</h3>` :
      `<p>${esc(p.name)}　${esc(p.view)}</p>
      <select aria-label="切换配色方案" data-version>${names.join("")}</select>`;
    q(".studio-label span").textContent=n+" 色";
    swatches.style.setProperty("--columns",n<=5?n:Math.min(4,Math.ceil(n/2)));
    swatches.innerHTML=colors.map((c,i)=>`<button data-ink="${i}" style="--ink-color:${c.hex};--ink-label:${window.MuseumColors.ink(c.hex)}"></button>`).join("");
    state.presets=[{label:item.share||item.mode||item.recommended?"建议用量":"初始比例",values:weights(item.colors)}];
    if (item.share) state.presets.push({label:"取色区占比",values:distribute(item.share,100)});
    state.presets.push({label:"均分",values:colors.map(()=>1)});
    q(".studio-ratios").innerHTML=state.presets.map((opt,i)=>`<button data-ratio="${i}">${opt.label}</button>`).join("");
    // Manual mixes can exceed the eight colours available in the image picker.
    // The slider reserves at least one percentage point for each other ink.
    const editable=n>1 && n<100;
    q(".studio-slider").hidden=q(".studio-ratios").hidden=q("[data-swap]").hidden=!editable;
    slider.max=101-n;
    state.swapping=false;
    choose(item.active??0);
    render();
  }
  function choose(index) {
    state.active=index;
    // Every slider input uses the same baseline until a different ink is
    // selected. Scrubbing back and forth must not accumulate rounding error.
    state.baseline=weights(state.colors);
    const color=state.colors[index];
    const info=folder.info(color.photoKey);
    q(".studio-color i").style.background=color.hex;
    q(".studio-color code").textContent=color.hex;
    const item=state.choices[state.index];
    q(".studio-color small").textContent=item.mode || info.name===item.title ? "" : info.name;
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
    const {scene,colors,presets}=state;
    const item=state.choices[state.index];
    const total=sum(weights(colors));
    q(".studio-status").replaceChildren();
    modal.querySelectorAll("[data-scene]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.scene===scene));
    const labels=folder.proportions(colors);
    [...swatches.children].forEach((b,i)=>{
      b.textContent=labels[i];
      b.setAttribute("aria-label",`第 ${i+1} 色 ${colors[i].hex}，占 ${labels[i]}`);
      b.title=colors[i].hex;
    });
    canvas.setAttribute("aria-label",scenes[scene]+"，"+colors.map((c,i)=>c.hex+" "+labels[i]).join("，"));
    const swapped=inkOrder(colors).join()!==inkOrder(item.colors).join();
    const preset=presets.findIndex(({values},index)=>{
      if(index===0 && swapped) return false;
      const mass=sum(values);
      return colors.every((c,i)=>c.weight*mass===values[i]*total);
    });
    modal.querySelectorAll("[data-ratio]").forEach((b,i)=>b.setAttribute("aria-pressed",i===preset));
    q("[data-swap]").textContent=state.swapping?"取消互换":"互换两色";
    q("[data-swap]").setAttribute("aria-pressed",state.swapping);
    q(".studio-label b").textContent=state.swapping?"再选一种颜色":"画面用色";
    slider.disabled=state.swapping;
    const hint = state.swapping ? "点另一种颜色，和选中的颜色互换位置与用量。" :
      colors.length===1 ? "单色试印，用同一色的深浅表现层次。" :
      colors.length>=100 ? "按所选颜色的相对用量试印。" :
      item.share && preset===1 ? "按取色区估算，取整后每色至少保留 1%。" :
      "点画面或色块，拖动滑杆调整该色占比。";
    q("#print-instruction").textContent=hint;
    syncSlider();
    const save=q("[data-save-print]");
    const saved=folder.contains(colors,scene);
    const applying=!!item.apply && colors.length>1;
    const canMix=!item.apply && !!document.querySelector("#museum:not([hidden]) .palette-panel");
    q("[data-mix-print]").hidden=!canMix;
    if (canMix) q("[data-mix-print]").textContent=folder.selected().length?"替换已选":"用这版搭配";
    save.classList.toggle("folio-primary",!canMix);
    save.textContent=applying?"应用到搭配":saved?"已保存到我的":"保存这版配色";
    save.disabled=applying ? preset===0 : saved;
    if (frame) cancelAnimationFrame(frame);
    if (drag) frame=requestAnimationFrame(paint);
    else paint();
  }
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
      tab:"colors",palette:c.mode==="manual"?"native":c.mode,print:scene,sw:btoa(JSON.stringify(data))});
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
    if (e.target===modal || b?.hasAttribute("data-dismiss")) return window.MuseumEditorLayers.dismiss(modal);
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
      const preset=state.presets[+ratio];
      state.swapping=false;
      state.colors.forEach((c,i)=>{
        c.weight=preset.values[i];
        if (ratio==="0") c.inkSlot=state.choices[state.index].colors[i].inkSlot;
      });
      choose(state.active);
      render();
    } else if (b.hasAttribute("data-mix-print")) {
      const colors=state.colors;
      return window.MuseumEditorLayers.dismiss(modal,()=>folder.addSet(colors,{replace:true}));
    } else if (b.hasAttribute("data-save-print")) {
      const item=state.choices[state.index];
      if (item.apply && state.colors.length>1) {
        // Route the undo action to the visible editor after the trial closes.
        const colors=state.colors;
        b.disabled=true;
        return window.MuseumEditorLayers.dismiss(modal,()=>item.apply(colors));
      }
      const title=item.title.replace(/ · (植物插画|织物纹样|书籍封面)( · \d+)?$/,"");
      folder.save(state.colors,title+" · "+scenes[state.scene],state.scene);
      const saved=folder.contains(state.colors,state.scene);
      if (saved) {
        b.textContent="已保存到我的";
        b.disabled=true;
      }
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
    params.delete("sw");
    params.delete("plans");
    history.replaceState(history.state,"",page+"?"+params);
  }
  window.addEventListener("hashchange",()=>{if(modal.open) modal.close();});
  function custom({colors,name,scene,active,share,apply,recommended}) {
    if (folder.validColors(colors)) start([{title:name,colors,active,share,apply,recommended}],0,scene);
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
        if (!candidates.some(p=>p.hex===c.hex && p.x===c.x && p.y===c.y)) throw Error();
      }
      for (const [photo,pins] of locks) {
        if(route!==location.hash)return;
        await verifyLocks(photo,pins);
      }
      if(route===location.hash)custom({colors,scene,name:"分享的配色"});
    } catch {
      if(route===location.hash)folder.message("分享的试色信息不完整，已打开原藏品");
    }
  }
  window.MuseumStudio=Object.freeze({open,custom,restore});
})();
