// Experiments use disposable copies. Only an explicit save writes to the palette folder.
(() => {
  "use strict";
  const {print,scenes} = window.MuseumPrints;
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
        <div class="studio-picture"></div>
        <div role="group" aria-label="作品类型" class="scene-picker">
          ${Object.entries(scenes).map(([s,title]) => `<button data-scene="${s}">${title}</button>`).join("")}
        </div>
      </section>
      <section class="studio-right">
        <div class="studio-selector"></div>
        <div class="studio-roles"></div>
        <div class="studio-actions">
          <button data-save-print class="folio-primary">收藏这版配色</button>
          <button data-to-loom aria-haspopup="dialog">制纹样</button>
          <button data-share-print>复制分享链接</button>
        </div>
        <div class="studio-status" role="status"></div>
      </section>
    </div>
  </div>`;
  document.body.append(modal);
  const q = s => modal.querySelector(s);
  let state;
  const roles = ["底色", "图案", "点缀"];
  function start(choices, index, scene) {
    if (modal.open) return;
    state = {choices, index, scene:Object.hasOwn(scenes,scene) ? scene : "garden", drafts:new Map()};
    q(".studio-status").replaceChildren();
    select(index);
    modal.showModal();
    modal.scrollTop = 0;
  }
  function select(index) {
    q(".studio-status").replaceChildren();
    state.index = index;
    const item = state.choices[index];
    if (!state.drafts.has(index)) state.drafts.set(index,item.colors.map(c => ({...c})));
    state.colors = state.drafts.get(index);
    const p = folder.info(item.colors[0].photoKey);
    const names = state.choices.map((opt,i) => `<option value="${i}" ${i === index ? "selected" : ""}>${opt.source} · ${esc(opt.title)} · ${lib.names[opt.mode] || ""}</option>`);
    q(".studio-selector").innerHTML = state.choices.length === 1 ?
      `<p>自选配色 · ${state.colors.length} 色</p><h3>${esc(item.title)}</h3>` :
      `<p>${esc(p.name)}　${esc(p.view)}</p>
      <label><select aria-label="对照其他配色" data-version>${names.join("")}</select></label>`;
    render();
  }
  function render() {
    const {scene,colors} = state;
    const used = colors.slice(0,3);
    if (used.length === 1) used.push({hex:window.MuseumColors.ink(used[0].hex)});
    if (used.length === 2) used.push(used[1]);
    q(".studio-picture").innerHTML = print(used,scene);
    modal.querySelectorAll("[data-scene]").forEach(b => b.setAttribute("aria-pressed",b.dataset.scene === scene));
    const ratios = folder.proportions(colors.slice(0,3));
    const rows = colors.slice(0,3).map((c,i) => {
      const info = folder.info(c.photoKey);
      const options = colors.map((other,k) => `<option value="${k}" ${i === k ? "selected" : ""}>#${k+1}　${other.hex}</option>`);
      return `<div class="role-line"><i style="background:${c.hex}"></i>
        <label>${roles[i]}<select aria-label="选择${roles[i]}" data-slot="${i}" ${colors.length < 2 ? "disabled" : ""}>${options.join("")}</select></label>
        <small>${esc(info.name)} · ${["manual","sampled"].includes(c.mode) ? folder.modes[c.mode] : lib.palette(c.photoKey, c.mode).source} · ${esc(ratios[i])}</small>
      </div>`;
    });
    const [a,b] = used.map(c=>window.MuseumColors.oklch(c.hex)[0]);
    const hint = Math.abs(a-b)<.28 ? "底色和图案的明暗接近，可试着换色。 " : "";
    const extra = colors.length > 3 ? "前三色的建议用量按合计 100% 折算，可下拉换色。保存包含全部颜色。" :
      colors.length === 1 ? "单色用临时深浅墨色搭配，另存只保留所选色。" :
      colors.length === 2 ? "图案色兼作点缀。" : "";
    q(".studio-roles").innerHTML = `<div class="studio-label">${colors.length>3?`试用 3 色，共 ${colors.length} 色`:"用色安排"}<button data-revert>还原配色</button></div>
      ${folder.strip(colors.slice(0,3))}${rows.join("")}
      <p class="studio-hint">${hint}${extra}色条显示建议用量，示意图只换颜色，图案面积固定。</p>`;
    const saved = folder.contains(colors,scene);
    q("[data-save-print]").textContent = saved ? "已保存" : colors.length>3 ? `保存全部 ${colors.length} 色` : "保存这版配色";
    q("[data-save-print]").disabled = saved;
  }
  function reorder(i,k) {
    if (i === k) return;
    const a = state.colors, x = a[i], y = a[k];
    a[i] = {...y,weight:x.weight};
    a[k] = {...x,weight:y.weight};
    render();
    q('[data-slot="'+i+'"]').focus({preventScroll:true});
  }
  function share() {
    const {colors,scene} = state;
    const c = colors[0], source = folder.info(c.photoKey);
    const data = colors.map(x => [x.photoKey,x.mode,x.hex.slice(1),x.weight,x.x ?? null,x.y ?? null]);
    const params = new URLSearchParams({id:source.id,photo:source.index+1,hall:document.body.dataset.hall,
      palette:c.mode === "manual" ? "native" : c.mode,print:scene,sw:btoa(JSON.stringify(data))});
    const url = new URL(location.href);
    url.hash = "study?" + params;
    folder.copy(url.href);
  }
  modal.addEventListener("change", e => {
    if (e.target.hasAttribute("data-version")) {
      select(+e.target.value);
      q("[data-version]").focus({preventScroll:true});
    } else if (e.target.hasAttribute("data-slot")) reorder(+e.target.dataset.slot,+e.target.value);
  });
  modal.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (e.target === modal || b?.hasAttribute("data-dismiss")) return modal.close();
    if (!b) return;
    if (b.dataset.scene) {
      q(".studio-status").replaceChildren();
      state.scene = b.dataset.scene;
      render();
    } else if (b.hasAttribute("data-revert")) {
      state.drafts.delete(state.index);
      select(state.index);
      q("[data-revert]").focus({preventScroll:true});
    } else if (b.hasAttribute("data-save-print")) {
      const name = state.choices[state.index].title + " · " + scenes[state.scene];
      folder.save(state.colors,name,state.scene);
      render();
    } else if (b.hasAttribute("data-to-loom")) window.MuseumLoom.open({key:state.colors[0].photoKey,colors:state.colors});
    else if (b.hasAttribute("data-share-print")) share();
  });
  modal.addEventListener("close", () => {
    state = null;
    const [page,args] = location.hash.split("?");
    const params = new URLSearchParams(args);
    if (!params.has("print")) return;
    params.delete("print");
    params.delete("sw");
    history.replaceState(history.state,"",page+"?"+params);
  });
  window.addEventListener("hashchange", () => { if (modal.open) modal.close(); });
  function custom({colors,name,scene}) {
    if (folder.validColors(colors)) start([{title:name,colors}],0,scene);
  }
  function open(key,mode) {
    const options = lib.options(key).map(m => lib.palette(key,m));
    start(options,Math.max(0,options.findIndex(p => p.mode === mode)));
  }
  function restore(params) {
    const scene = params.get("print");
    if (!Object.hasOwn(scenes,scene) || !params.has("sw") || modal.open) return;
    try {
      const colors = JSON.parse(atob(params.get("sw"))).map(([photoKey,mode,hex,weight,x,y]) =>
        ({photoKey,mode,hex:"#"+hex,weight,...(x === null && y === null ? {added:true} : {x,y})}));
      if (!folder.validColors(colors)) throw Error();
      for (const c of colors) {
        if (c.mode === "manual" || c.mode === "sampled") continue;
        const actual = lib.palette(c.photoKey,c.mode).colors;
        const candidates = c.mode === "native" ? window.FIELD_SWATCHES[c.photoKey].points.map(([hex,x,y])=>({hex,x,y})) : actual;
        if (!candidates.some(p => p.hex === c.hex && p.x === c.x && p.y === c.y)) throw Error();
      }
      custom({colors,scene,name:"分享的配色"});
    } catch { folder.message("分享的试色信息不完整，已打开原藏品"); }
  }
  window.MuseumStudio = Object.freeze({open,custom,restore});
})();
