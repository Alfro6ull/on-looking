(() => {
  "use strict";
  const storageKey = "butterfly-museum-palettes-v1";
  const modes = {...window.MuseumInspiration.names, manual: "自由取色", sampled: "原图取色",styled:"风格配色"};
  const styles = window.MuseumStyles;
  const photos = new Map();
  for (const record of window.MuseumCollection.records) {
    record.photos.forEach((photo, index) => {
      if (photo.hasImage) photos.set(photo.key, {
        id: record.id, name: record.name || record.latin || record.binomial || record.id,
        view: photo.view || (record.photos.length > 1 ? `照片 ${index + 1}` : ""), photo, index
      });
    });
  }
  const esc = value => String(value).replace(/[&<>"']/g, c =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const isColor = color => {
    const p = photos.get(color?.photoKey)?.photo;
    return p && typeof color.hex === "string" && /^#[0-9A-F]{6}$/.test(color.hex) &&
      (color.plan===undefined || (["sampled","styled"].includes(color.mode) && styles.read(color.plan,p))) &&
      (color.mode!=="styled" || (color.plan &&
        (color.styleIndex===undefined || Number.isInteger(color.styleIndex) && color.styleIndex>=0 && color.styleIndex<8) &&
        (color.added===true ? !color.pin && !color.referenceHex && Number.isInteger(color.styleIndex) &&
           ["mist","neon","atelier"].includes(styles.read(color.plan,p).style) :
           typeof color.referenceHex==="string" && /^#[0-9A-F]{6}$/.test(color.referenceHex)))) &&
      (!["subject","detail"].includes(color.mode) ||
        window.COLOR_STUDIES[color.photoKey]?.[color.mode]?.some(([h,x,y])=>h===color.hex && x===color.x && y===color.y)) &&
      typeof color.mode === "string" && Object.hasOwn(modes, color.mode) &&
      Number.isInteger(color.weight) && color.weight > 0 && color.weight <= 100 &&
      (color.added === true ? ["mist","neon","atelier","styled"].includes(color.mode) && color.x == null && color.y == null :
        Number.isInteger(color.x) && color.x >= 0 && color.x < p.displayWidth &&
        Number.isInteger(color.y) && color.y >= 0 && color.y < p.displayHeight);
  };
  const validName = value => typeof value === "string" ? value.slice(0, 80) : "";
  const validColors = colors => Array.isArray(colors) && colors.length && colors.every(isColor);
  let persistent = true;
  function read() {
    let data;
    try { data = JSON.parse(localStorage.getItem(storageKey) || "{}"); }
    catch { persistent = false; }
    return {
      mix: validColors(data?.mix) ? data.mix : [], name: validName(data?.name),
      saved: Array.isArray(data?.saved) ? data.saved.filter(set => validName(set?.name) && validColors(set.colors)) : []
    };
  }
  let state = read();
  let mode = "editor";
  const folder = document.createElement("section");
  folder.id = "palette-folder";
  folder.className = "palette-folder";
  folder.setAttribute("aria-label", "配色");
  folder.innerHTML = `<div class="folder-sheet">
    <div class="folder-status" role="status"></div>
    <div class="folder-content"></div>
    <p class="storage-tip"></p></div>`;
  const notice = document.createElement("div");
  notice.className = "palette-notice";
  notice.setAttribute("role", "status");
  document.body.append(notice);
  const content = folder.querySelector(".folder-content");
  const storageTip = folder.querySelector(".storage-tip");
  const folderStatus = folder.querySelector(".folder-status");
  const warning = "当前无法写入浏览器，改动仅在本页有效";
  const timers = new Map();
  let undo;
  function message(text, {revert = false, manual = "", compact = false} = {}) {
    const status = document.querySelector(".print-studio[open] .studio-status") ||
      document.querySelector(".color-finder[open] .finder-status") || (folder.isConnected ? folderStatus : notice);
    clearTimeout(timers.get(status));
    status.classList.toggle("brief", compact);
    status.textContent = text;
    if (revert) {
      const button = document.createElement("button");
      button.textContent = "撤销";
      button.onclick = () => {
        if (!undo) return;
        state = undo;
        endEditing();
        resetSuggestions();
        undo = null;
        persist();
        draw();
        message("已撤销");
      };
      status.append(button);
    }
    if (manual) {
      const input = document.createElement("input");
      input.value = manual;
      input.readOnly = true;
      input.setAttribute("aria-label", "可手动复制的色值");
      status.append(input);
      input.focus();
      input.select();
      input.onblur = () => status.replaceChildren();
    } else {
      timers.set(status, setTimeout(() => status.replaceChildren(), revert ? 9000 : 2900));
    }
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const trigger = document.activeElement;
      const field = document.createElement("textarea");
      field.value = text;
      field.className = "copy-proxy";
      field.readOnly = true;
      (document.querySelector(".print-studio[open]") || (folder.isConnected ? folder : document.body)).append(field);
      field.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch { /* offer selection */ }
      field.remove();
      trigger?.focus({preventScroll: true});
      if (!copied) return message("请手动复制", {manual: text});
    }
    message(text.includes("#study?") ? "已复制分享链接" : text.includes("%") ? "已复制色值与比例" : text.includes(" ") ? "已复制整套 HEX 色值" : "已复制 " + text);
  }

  // Show identical quantities identically in the draft, trial and clipboard.
  // Only round for display. Internally keep the original relative amounts.
  function proportions(colors) {
    const {fractions,formatShare,weights} = window.MuseumRatios;
    return fractions(weights(colors)).map(formatShare);
  }
  const strip = colors => `<span class="palette-strip" aria-hidden="true">${colors.map(c =>
    `<span style="background:${c.hex};flex:${c.weight}"></span>`).join("")}</span>`;
  // An original pixel can be reached through a different picker or the zoom view.
  const originals = new Set(["native","manual","sampled","subject","detail","wing","spot"]);
  const original = c=>originals.has(c.mode) || (c.mode==="styled" && c.pin);
  const same = (a,b) => a.hex===b.hex && a.photoKey===b.photoKey &&
    (a.mode===b.mode || (original(a) && original(b) && a.x===b.x && a.y===b.y));
  function sameSavedColor(a,b) {
    return a.mode===b.mode && a.hex===b.hex && a.photoKey===b.photoKey && a.weight===b.weight &&
      a.x===b.x && a.y===b.y && a.pin===b.pin && !!a.manual===!!b.manual && !!a.anchor===!!b.anchor &&
      a.styleIndex===b.styleIndex && a.inkSlot===b.inkSlot && a.plan===b.plan;
  }
  function samePalette(set, colors) {
    return set.colors.length === colors.length && set.colors.every((c,i) => sameSavedColor(c,colors[i]));
  }
  function findSaved(colors, scene) {
    return state.saved.find(set => (scene ? set.scene===scene : !set.scene) && samePalette(set,colors));
  }
  function savedMix(colors) {
    // "Use this palette" can load a saved print into the mix editor.
    return state.saved.find(set => set.name===state.name.trim() && samePalette(set,colors)) || findSaved(colors);
  }
  const contains = (colors, scene) => Boolean(findSaved(colors, scene));
  function sync() {
    const count = document.querySelector(".site-tools .mix-count");
    const btn = count.parentElement;
    count.textContent = state.mix.length;
    btn.hidden = !state.mix.length;
    btn.querySelector(".selected-inks").innerHTML = state.mix.slice(0,3).map(c => `<i style="background:${c.hex}"></i>`).join("");
    btn.setAttribute("aria-label", `已选 ${state.mix.length} 色，打开搭配颜色`);
    storageTip.textContent = persistent ? "" : warning;
    document.dispatchEvent(new Event("palettechange"));
  }
  function persist(next=state) {
    // An undo for an earlier draft must never discard newer picks or saves.
    undo = null;
    folderStatus.replaceChildren();
    try { localStorage.setItem(storageKey, JSON.stringify(next)); state = next; persistent = true; }
    catch { persistent = false; }
    sync();
  }
  function add(color, inlineFeedback = false) {
    if (!isColor(color)) return;
    if (state.mix.some(c => same(c, color))) return open();
    endEditing();
    state.mix.push({...color});
    resetSuggestions();
    persist();
    if (folder.isConnected) draw();
    if (!inlineFeedback) message(persistent ? `${color.hex} 已选中` : warning);
  }
  function toggle(color) {
    const index = state.mix.findIndex(c => same(c, color));
    if (index < 0) return add(color);
    endEditing();
    state.mix.splice(index, 1);
    resetSuggestions();
    if (!state.mix.length) state.name = "";
    persist();
    if (folder.isConnected) draw();
    message(persistent ? `已取消选择 ${color.hex}` : warning);
  }
  const remaining = colors=>state.mix.filter(c=>!colors.some(n=>same(n,c)));
  function mixAction(colors) {
    const count=colors.length, extra=remaining(colors).length;
    if(state.mix.length===count && state.mix.every((c,i)=>sameSavedColor(c,colors[i]))) return null;
    if(!state.mix.length) return {label:"按建议用量加入搭配"};
    if(colors.every(c=>state.mix.some(n=>same(n,c)))) {
      return {label:extra ? "仅用这 "+count+" 色" : "应用这组配色",replace:true};
    }
    return {label:extra ? "合并为 "+(count+extra)+" 色" : "加入这 "+count+" 色"};
  }
  function addSet(colors,{replace=false}={}) {
    if (!validColors(colors)) return;
    endEditing();
    firstThree=false;
    const before = JSON.stringify(state);
    const rest = replace ? [] : remaining(colors);
    state.mix = [...colors.map(c=>({...c})), ...rest];
    state.name = "";
    resetSuggestions();
    persist();
    open();
    undo = JSON.parse(before);
    message(persistent ? rest.length ? `已放在前面，原有的 ${rest.length} 色也保留了` : `已选 ${colors.length} 色` : warning, {revert:true,compact:!rest.length && persistent});
  }
  function titleFor(color) {
    const {name, view} = photos.get(color.photoKey);
    const lib = window.MuseumInspiration;
    const title = color.raw ? "原图取色" : lib.art.includes(color.mode) ?
      lib.label(lib.palette(color.photoKey,color.mode)) : modes[color.mode];
    return [name, view, title].filter(Boolean).join(" · ");
  }
  function uniqueName(name) {
    let candidate = name;
    for (let i = 2; state.saved.some(set => set.name === candidate); i++) candidate = name + " · " + i;
    return candidate;
  }
  function save(colors, name, scene, fromPicker=false, active=0) {
    const saved = findSaved(colors, scene);
    if (saved && persistent) return scene ? true : showSaved(saved);
    let next=state;
    if (!saved) {
      if (!validColors(colors)) return scene ? false : message("色样不完整，请重新选择");
      const set={scene, ...(fromPicker?{fromPicker:true}:{}), name: uniqueName(name || titleFor(colors[0])), colors: colors.map(c => ({...c}))};
      if (scene) {
        // A trial has a second copy in the studio. Publish this version only
        // after its write succeeds, so another save can't commit a failed one.
        set.active=Number.isInteger(active) && colors[active] ? active : 0;
        next={...state, saved:[set,...state.saved]};
      } else {
        // Outside the studio a failed write is retried from this in-page copy.
        state.saved.unshift(set);
      }
    }
    if (folder.isConnected && mode === "editor" && !scene) state.name = (saved || state.saved[0]).name.slice(0, 80);
    persist(next);
    if (folder.isConnected && (!scene || persistent)) draw();
    if (scene) return persistent;
    message(persistent ? "配色已保存到「我的」" : warning);
  }
  function savePrint(colors, name, scene, active) {
    return Object.hasOwn(window.MuseumPrints.scenes,scene) && !!validColors(colors) &&
      save(colors,name,scene,false,active);
  }
  function showSavedPrint(colors,scene) {
    const saved=findSaved(colors,scene);
    if (!saved) return false;
    showSaved(saved);
    return true;
  }
  function sourceLink(color, pinpoint = true, set, recommendation) {
    const {id, index} = photos.get(color.photoKey);
    const params = new URLSearchParams({id, photo: index + 1, hall: document.body.dataset.hall, palette: color.mode});
    if (color.raw) params.set("colors", "raw");
    const trio = recommendation?.candidate.trio || color.trio;
    if (recommendation || trio) params.set("trace","1");
    if (color.raw && typeof trio==="string" && /^[0-4]{3}$/.test(trio) && new Set(trio).size===3) {
      const points = window.FIELD_SWATCHES[color.photoKey].points;
      const pins = [...trio].map((slot,i)=>{
        const [,x,y] = points[slot];
        return {x,y,pin:i+1,anchor:true};
      });
      params.set("palette","sampled");
      window.MuseumPicker.encode(params,3,pins);
    }
    if (color.plan) styles.write(params,styles.read(color.plan,photos.get(color.photoKey).photo));
    else if (color.mode === "sampled" && set) window.MuseumPicker.encode(params,set.length,set);
    if (color.mode==="styled" && Number.isInteger(color.styleIndex)) params.set("slot",color.styleIndex);
    else if (color.added) params.set("added", "1");
    else if (pinpoint || color.mode === "manual") params.set("point", color.x + "," + color.y);
    return "#study?" + esc(params);
  }
  const selectionName=scope=>window.MuseumRegion.isRect(scope)?"框选":"圈选";
  function provenance(color) {
    if (color.mode === "styled") {
      const photo=photos.get(color.photoKey).photo;
      const setup=styles.read(color.plan,photo);
      const name=Array.isArray(setup.scope) ? selectionName(setup.scope)+"配色" : styles.replay(photo,setup).name;
      return name+" · "+(color.added?"创作色":color.pin?"锁定原色":"原色 "+color.referenceHex);
    }
    if (color.mode === "manual") return "自由取色";
    if (color.mode==="sampled") {
      const scope=styles.read(color.plan,photos.get(color.photoKey).photo)?.scope;
      if(Array.isArray(scope))return selectionName(scope)+"取色"+(color.pin?" · 已锁定":"");
      return color.manual ? "原图取色 · 手动选点" : color.pin ? "原图取色 · 已锁定" : "原图取色";
    }
    if (color.mode === "detail" || color.mode === "subject") return modes[color.mode];
    if (color.raw) return color.trio ? "原图取色 · 推荐" : "手账取色";
    const scheme = window.MuseumInspiration.palette(color.photoKey, color.mode);
    if (scheme.original) return modes[color.mode];
    return scheme.source + " · " + window.MuseumInspiration.label(scheme);
  }
  let editing = false, naming = false, firstThree = false;
  const outputColors = (colors=state.mix) => firstThree ? colors.slice(0,3) : colors;
  const {weights,resize}=window.MuseumRatios;
  let adjusting, beforeEdit;
  function endEditing() {
    editing=false;
    adjusting=beforeEdit=null;
  }
  function beginEditing() {
    editing=true;
    beforeEdit=state.mix.map(c=>({...c}));
  }
  let suggesting = false, anchorIds = [], page = 0, results = [];
  // Keep a visit to the source photo from resetting a narrowed selection.
  const selectionKey=()=>JSON.stringify(state.mix.map(c=>[c.photoKey,c.hex,c.mode,c.weight]));
  function rememberEditor(){
    const paletteSelection={key:selectionKey(),suggesting,anchorIds,page,firstThree,editing};
    history.replaceState({...history.state,paletteSelection},"");
  }
  function resetSuggestions(){
    suggesting = false;
    anchorIds = [];
    page = 0;
    results = [];
  }
  const copyIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 8h11v13H9zM6 16H4V3h11v2"/></svg>';
  const thumb = (color,pin=false) => {
    const {photo} = photos.get(color.photoKey);
    if(!pin) return `<span class="color-image"><img alt="" src="${esc(photo.wallSrc||photo.src)}"></span>`;
    // Keep the marker inside the fitted image, ignoring any letterboxing.
    const scale = photo.displayWidth / photo.displayHeight / 1.15;
    const x = (color.x+.5) / photo.displayWidth;
    const y = (color.y+.5) / photo.displayHeight;
    return `<span class="color-image">
      <span style="width:${Math.min(1,scale)*100}%;height:${Math.min(1,1/scale)*100}%">
        <img alt="" src="${esc(photo.src)}">
        <i style="left:${x*100}%;top:${y*100}%;background:${color.hex}"></i>
      </span></span>`;
  };
  const withSuggestion = (mix,row) => window.MuseumLoans.withSuggestion(mix,anchorIds.map(i=>mix[i]),row);
  function colorRow(color, i, ratio) {
    const {weight,hex} = color;
    const count=outputColors().length, relative=count>=100;
    const info = photos.get(color.photoKey);
    const label = info.name + (["背面","腹面"].includes(info.view) ? " · " + info.view : "");
    return `<li class="mix-row" data-index="${i}">
      <button type="button" data-hex="${hex}" aria-label="复制 ${hex}" title="复制色值">
        <i style="background:${hex}"></i><code>${hex}</code>${copyIcon}
      </button>
      <a class="color-source" data-source href="${sourceLink(color)}" aria-label="查看 ${hex} 的来源 · ${esc(label)}">
        ${thumb(color)}<span>${esc(label)}<small>${esc(provenance(color))} ↗</small></span>
      </a>
      <span class="pct">${ratio||"—"}</span>
      <button type="button" data-action="remove" title="移除颜色" aria-label="移除 ${hex}">×</button>
      ${state.mix.length>1? `<div class="adjust">
        <label>${relative?"相对用量":"占比"} <input type="range" min="1" max="${relative?100:101-count}"
          value="${relative?weight:Math.round(parseFloat(ratio))||1}" ${i>=count?"disabled":""}
          aria-label="${hex} ${relative?"相对用量":"占比"}" aria-valuetext="${ratio||"未选用"}"></label>
        <output>${esc(ratio||"—")}</output>
        <div class="mix-steps"><button type="button" data-action="up" aria-label="前移 ${hex}" ${!i?"disabled":""}>↑</button>
        <button type="button" data-action="down" aria-label="后移 ${hex}" ${i===state.mix.length-1?"disabled":""}>↓</button></div>
      </div>`:""}
    </li>`;
  }
  function suggestionPanel(mix) {
    const pair = anchorIds.map(i=>mix[i]);
    results = pair.length===2 ? window.MuseumLoans.recommend(pair,mix) : [];
    if (page>=results.length) page=0;
    const list = results.slice(page,page+3);
    const note = pair.length<2 ? (pair.length ? "再选一种颜色" : "从已选颜色里点选两种") :
      !list.length ? "没有找到同时匹配这两色的其他藏品。" :
      (list[0].tier===0 ? "这些藏品也有相近的两色。" : "放宽色差后找到了相近的两色。")+
      "色条右端是新色。";
    return `<section class="suggestions" aria-labelledby="suggest-title">
      <div class="suggest-heading"><h3 id="suggest-title" tabindex="-1">${mix.length===2?"推荐第三色":"选两色找搭配"}</h3>
        ${results.length>3 ? '<button data-action="next" type="button">换一组 ↻</button>' : ""}
        <button type="button" data-action="collapse">收起</button>
      </div>
      ${mix.length>2?`<div class="basis-select" role="group" aria-label="选择两种颜色">
        ${mix.map((c,i)=>`<button data-ref="${i}" type="button" aria-pressed="${anchorIds.includes(i)}">
          <i style="background:${c.hex}"></i>${c.hex}</button>`).join("")}
      </div>`:""}
      <p class="suggest-note" role="status">${note}${!list.length && pair.length===2?' <button type="button" data-action="browse">从藏品选色 →</button>':""}</p>
      ${list.length?`<ul class="suggest-list">${list.map((row,i)=>{
        const c = row.candidate;
        const {name,photo} = photos.get(c.photoKey);
        const seq = withSuggestion(mix,row);
        const pct = proportions(seq).at(-1);
        return `<li>
          <a data-source href="${sourceLink(c,true,null,row)}" aria-label="查看${esc(name)}的取色位置" class="suggest-photo">${thumb(c,true)}</a>
          <div class="suggest-source">
            <a data-source href="${sourceLink(c,true,null,row)}">${esc(name)} ↗</a>
            <span>${esc(photo.license)}</span>
          </div>
          <div class="trial-colors" role="img" aria-label="加入后 ${seq.map(d=>d.hex).join(" ")}">
            ${seq.map(d=>`<i style="background:${d.hex};flex:${d.weight}"></i>`).join("")}
          </div>
          <div class="suggest-color"><i style="background:${c.hex}"></i><code>${c.hex}</code>
            <small>取色区 ${window.MuseumRatios.formatShare(row.share[2])} → 加入后 <span>${pct}</span></small></div>
          <button type="button" data-suggested="${i+page}" aria-label="加入这色 · ${esc(name)} ${c.hex}，占 ${pct}">＋ 加入这色</button>
        </li>`;
      }).join("")}</ul>
      <details class="suggest-method"><summary>查看来源与比例</summary>
        <p>下方只比较来源图里这三色的面积。前两色与你选的颜色相近，第三色是新色。建议用量还考虑当前配色的比例和对比度，原有颜色之间的比例保持不变。</p>
        ${list.map(r=>`<div class="suggest-proof"><b>${esc(photos.get(r.candidate.photoKey).name)} · ${r.candidate.raw?"原图取色":modes[r.candidate.mode]}</b>
          <span>${[...r.matched,r.candidate].map((c,j)=>`
            <a data-source href="${sourceLink(c,true,null,r)}" aria-label="查看${j===2?"推荐色":"近似色"} ${c.hex} 的取色位置，占 ${window.MuseumRatios.formatShare(r.share[j])}">
            <i style="background:${c.hex}"></i>${c.hex}<em>${window.MuseumRatios.formatShare(r.share[j])}</em></a>`).join("")}</span></div>`).join("")}
      </details>`:""}
    </section>`;
  }
  function updateSuggestions(focus) {
    const panel = content.querySelector("#mix-suggestions");
    const open = panel.querySelector(".suggest-method")?.open;
    panel.innerHTML = suggesting ? suggestionPanel(state.mix) : "";
    if (open) panel.querySelector(".suggest-method")?.setAttribute("open","");
    if (focus) content.querySelector(focus)?.focus({preventScroll:true});
  }
  // The source matches depend on the colours alone. While the slider moves,
  // refresh only the predicted proportions, leaving the current group intact.
  function previewSuggestions() {
    for (const button of content.querySelectorAll("[data-suggested]")) {
      const row = results[Number(button.dataset.suggested)];
      const seq = withSuggestion(state.mix,row);
      const pct = proportions(seq).at(-1);
      const item = button.closest("li");
      item.querySelectorAll(".trial-colors i").forEach((el,i)=>el.style.flex=seq[i].weight);
      item.querySelector(".suggest-color span").textContent=pct;
      const c = row.candidate;
      button.setAttribute("aria-label",`加入这色 · ${photos.get(c.photoKey).name} ${c.hex}，占 ${pct}`);
    }
  }
  function closeAddMenu(restoreFocus = false) {
    const menu = content.querySelector("#add-options");
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    const trigger = content.querySelector("[data-action=add-menu]");
    trigger.setAttribute("aria-expanded","false");
    if (restoreFocus) trigger.focus({preventScroll:true});
  }
  // Dismiss the two choices without discarding a draft or a recommendation.
  document.addEventListener("pointerdown", event => {
    if (!event.target.closest(".color-add")) closeAddMenu();
  });
  folder.addEventListener("focusout", event => {
    // WebKit focuses main[tabindex="-1"] between pointerdown and click on buttons.
    const next=event.relatedTarget;
    if (event.target.closest(".color-add") && next?.tabIndex>=0 && !next.closest(".color-add")) closeAddMenu();
  });
  folder.addEventListener("keydown", event => {
    if (event.key!=="Escape") return;
    if (event.target.closest(".color-add")) closeAddMenu(true);
    else if (event.target.closest(".suggestions")) {
      resetSuggestions();
      updateSuggestions("[data-action=add-menu]");
    } else return;
    event.stopPropagation();
    event.preventDefault();
  });
  // Link a title to a source only when that view actually reproduces the set.
  // A hand-picked subset or a reordered mix must load its stored values.
  function canReplay(colors,fromPicker) {
    const {photoKey:key, mode} = colors[0];
    if (!colors.every(c=>c.photoKey===key && c.mode===mode)) return false;
    if (mode==="manual") return colors.length===1;
    let original;
    if (colors[0].plan) {
      const photo=photos.get(key).photo;
      const setup=styles.read(colors[0].plan,photo);
      // A crop is sampled on demand. Avoid decoding full photos to display
      // a saved list. Only complete, unedited picker sets can be deep links.
      if(Array.isArray(setup.scope))return fromPicker && colors.every(c=>c.plan===colors[0].plan);
      original=styles.replay(photo,setup).colors;
    } else if (mode==="sampled") {
      if (colors.length>8) return false;
      const pins=colors.filter(c=>c.pin).sort((a,b)=>a.pin-b.pin);
      original=window.MuseumPicker.extract(key,colors.length,pins).colors;
    } else if (colors[0].raw) return false;
    else original=window.MuseumInspiration.palette(key,mode).colors;
    return colors.length===original.length && colors.every((c,i)=>sameSavedColor(c,original[i]));
  }
  function savedStrip(colors) {
    const labels=proportions(colors);
    const description=colors.map((c,i)=>c.hex+" "+labels[i]).join("，");
    const mass=colors.reduce((sum,c)=>sum+c.weight,0);
    // Avoid squeezing a percentage into a narrow segment. Its colour key
    // appears underneath instead, keeping widths true to the saved amounts.
    const inline=colors.every((c,i)=>c.weight/mass >= (labels[i].length>3 ? .24 : .18));
    const bar=colors.map((c,i)=>`<span style="background:${c.hex};flex:${c.weight};color:${window.MuseumColors.ink(c.hex)}" title="${c.hex} · ${labels[i]}">${inline?labels[i]:""}</span>`).join("");
    const legend=inline ? "" : `<span class="saved-amounts">${colors.map((c,i)=>
      `<span title="${c.hex}"><i style="background:${c.hex}"></i>${labels[i]}</span>`).join("")}</span>`;
    return `<div class="saved-preview" role="img" aria-label="${description}"><span class="palette-strip">${bar}</span>${legend}</div>`;
  }
  function savedRow({name,colors,scene,fromPicker}, i) {
    const sceneName=Object.hasOwn(window.MuseumPrints.scenes,scene) ? window.MuseumPrints.scenes[scene] : "";
    const title = sceneName ? '<button type="button" data-action="try">'+esc(name)+'</button>' :
      canReplay(colors,fromPicker) ? `<a data-source href="${sourceLink(colors[0],colors.length===1,colors)}">${esc(name)}</a>` :
      `<button type="button" data-action="load" aria-label="打开保存的配色 ${esc(name)}">${esc(name)}</button>`;
    return `<li class="saved-set" data-index="${i}" aria-label="${esc(name)}">
      ${savedStrip(colors)}
      <div class="saved-title">${title}
        <small>${sceneName && !name.includes(sceneName) ? sceneName+" · " : ""}${colors.length} 色</small></div>
      <div class="saved-actions">
        ${sceneName ? '<button type="button" data-action="try" class="resume-print">重新试色</button>' : ""}
        <button type="button" data-action="load">用这套配色</button>
        ${sceneName ? "" : '<button type="button" data-action="try">试色</button>'}
        <button type="button" data-action="copy">复制色值</button>
        <button type="button" data-action="delete" aria-label="移除收藏 ${esc(name)}">移除</button>
      </div></li>`;
  }
  const copyOptions = {editor:false, saved:false};
  const ratiosOption = '<label class="ratio-option"><input type="checkbox" name="include-ratios">复制时含比例</label>';
  // One picture, one decorative object and one natural specimen. Each pair
  // has enough matches to fill the first page of third-colour suggestions.
  const starterGroups = [
    ["lilies","cma135310","hat","blueIris","cma314466","cma170895","sunflowers","cloud","grove","cma122351"],
    ["pin","lamp","glass","thief","honey","cma153812","cma165186","cma84460","cma164666","cma135007"],
    ["si10801161","bird","si1136394","ruby","si11292278","si11015104","si10009037","si1154358","si1007118","si10009373"]
  ].map(ids => ({ids, remaining: []}));
  function nextStarter(group) {
    if (!group.remaining.length) group.remaining = group.ids.slice();
    // Avoid an immediate repeat where two rounds meet.
    const options = group.remaining.filter(id => id !== group.current);
    group.current = options[Math.floor(Math.random() * options.length)];
    group.remaining.splice(group.remaining.indexOf(group.current), 1);
  }
  function starterColors(key) {
    const [a,b] = window.MuseumInspiration.palette(key).colors;
    const amounts = window.MuseumRatios.distribute([a.weight,b.weight],100);
    return [{...a,weight:amounts[0]},{...b,weight:amounts[1]}];
  }
  function starterCards(change = false) {
    return starterGroups.map(group => {
      if (change || !group.current) nextStarter(group);
      const {name, photos:[photo]} = window.MuseumCollection.byId.get(group.current);
      return `<li>
        <button type="button" data-starter="${photo.key}" aria-label="选用${esc(name)}的两色">
          <img alt="" src="${esc(photo.wallSrc || photo.src)}">${strip(starterColors(photo.key))}
          <span>${esc(name)}<b>用这两色 →</b></span>
        </button></li>`;
    }).join("");
  }
  function editor({mix, saved, name}) {
    const many = mix.length > 1;
    if (!many) { endEditing(); copyOptions.editor=false; }
    if (mix.length<=3) firstThree=false;
    const ratios = proportions(outputColors());
    const picker = many ? `<div class="color-add">
      <button type="button" class="pick-more" data-action="add-menu" aria-expanded="false" aria-controls="add-options">＋ 添加颜色</button>
      <div id="add-options" class="add-options" role="group" aria-label="添加颜色" hidden>
        <button type="button" data-action="browse" aria-haspopup="dialog">从藏品选色</button>
        <button type="button" data-action="recommend" aria-controls="mix-suggestions">${mix.length===2?"推荐第三色":"选两色找搭配"}</button>
      </div>
    </div>` : `<button type="button" class="find-colors pick-more" aria-haspopup="dialog">＋ ${mix.length ? "添加颜色" : "从藏品选色"}</button>`;
    const stored = savedMix(outputColors());
    if (!mix.length || stored) naming = false;
    const row = (color,i) => colorRow(color,i,ratios[i]);
    return `<section class="mix-editor" aria-labelledby="mix-title" data-editing="${editing}">
      <div class="work-header">
        <h1 id="mix-title">搭配颜色</h1>
        ${mix.length ? `<div class="work-actions">
          <button type="button" data-copy-mix>复制色值</button>
          <button type="button" data-action="try">试色</button>
          <button type="button" data-name aria-expanded="${naming}">${stored?"已保存 · 查看":naming?"取消":"保存配色"}</button>
        </div>` : picker}
      </div>
      ${mix.length ? `<form class="mix-save" ${naming?"":"hidden"}>
        <label>配色名称 <input maxlength="80" name="title" aria-label="配色名称" placeholder="配色名称（选填）" value="${esc(name)}"></label>
        <button class="save-combination">保存到我的</button>
        <div class="duplicate-name" hidden>已有同名配色 <button type="button" data-request-update aria-expanded="false" aria-controls="confirm-update">更新原配色</button></div>
        <div id="confirm-update" role="group" aria-labelledby="update-warning" hidden>
          <p id="update-warning"></p>
          <button type="button" data-cancel-update>取消</button>
          <button name="replace" value="yes">确认更新</button>
        </div>
      </form>
      <div class="mix-picks">
          <div class="work-line">
            <h2>已选 ${mix.length} 色</h2>
            ${many ? `<button type="button" data-edit aria-expanded="${editing}" aria-controls="mixList">${editing ? "完成调整" : "调整比例与顺序"}</button>` : ""}
            ${picker}
          </div>
          <div class="mix-bar">${strip(outputColors())}</div>
          ${many?`<div class="mix-help"><span>按选中颜色的用量折算</span>
            <button class="adjust" type="button" data-cancel-edit>取消调整</button></div>`:""}
          ${mix.length>3?`<div class="trial-info">
            <span>试色使用全部 ${mix.length} 色</span>
            <label>保存与复制 <select data-output-scope aria-label="保存与复制的颜色">
              <option value="all">全部 ${mix.length} 色</option>
              <option value="three" ${firstThree?"selected":""}>仅前 3 色</option>
            </select></label>
          </div>`:""}
          <div id="mix-suggestions">${suggesting ? suggestionPanel(mix) : ""}</div>
          <ul class="mix-list" id="mixList">
            ${mix.map(row).join("")}
          </ul>
          <div class="mix-foot">
            ${many ? `<span class="adjust">${ratiosOption}</span>` : ""}
            <button type="button" data-clear>清空已选</button>
          </div>
      </div>`
      : `<div class="palette-empty">
          <div class="starter-heading">
            <h2>从一件藏品开始</h2>
            <button type="button" data-action="shuffle-starters" aria-controls="starter-list">${icon("shuffle")}换一组</button>
          </div>
          <p>选一组颜色，再调比例或添加新色。</p>
          <ul class="starters" id="starter-list" aria-live="polite" aria-atomic="true">${starterCards()}</ul>
          ${saved.length ? `<button class="to-saved" type="button" data-action="saved">从已保存的 ${saved.length} 套配色中选取 →</button>` : ""}
        </div>`}
    </section>`;
  }
  function collection({saved}) {
    document.querySelector("#main .emptyPocket").hidden = !!saved.length || !!document.querySelector("#main .shelf");
    if (!saved.length) return "";
    return `<section class="kept-palettes" aria-labelledby="saved-title">
      <div class="saved-heading"><h2 id="saved-title">保存的配色<small>${saved.length} 套</small></h2>
        ${saved.some(item => item.colors.length>1) ? ratiosOption : ""}</div>
      <ul class="saved-list">${saved.map(savedRow).join("")}</ul>
      ${showMore(saved.length, 3, "套配色")}
    </section>`;
  }
  function draw() {
    adjusting=null;
    const proofOpen = content.querySelector(".suggest-method")?.open;
    const expanded = content.querySelector(".expand-shelf[aria-expanded=true]");
    content.innerHTML = mode === "editor" ? editor(state) : collection(state);
    if (proofOpen) content.querySelector(".suggest-method")?.setAttribute("open","");
    if (expanded) {
      const more = content.querySelector(".expand-shelf");
      if (more) setShelfExpanded(more, true);
    }
    for (const box of content.querySelectorAll("[name=include-ratios]")) {
      box.checked = copyOptions[mode];
      if (mode==="editor") content.querySelector("[data-copy-mix]").textContent=box.checked?"复制含比例":"复制色值";
    }
    updateSaveAction();
  }
  function updateSaveAction() {
    if (mode !== "editor" || !state.mix.length) return;
    const stored = savedMix(outputColors());
    const input = content.querySelector(".mix-save input");
    input.readOnly = !!stored;
    if (input.readOnly) input.value = stored.name;
    else if (document.activeElement !== input) input.value = state.name;
    input.setAttribute("aria-label", stored ? "已保存的配色名称" : "配色名称");
    const conflict = !stored && state.saved.some(set => set.name === state.name.trim());
    content.querySelector("#confirm-update").hidden=true;
    content.querySelector("[data-request-update]").setAttribute("aria-expanded","false");
    content.querySelector(".save-combination").classList.toggle("stored", !!stored);
    content.querySelector(".duplicate-name").hidden = !conflict;
    content.querySelector(".save-combination").textContent = stored ? "已保存 · 查看" : conflict ? "另存一份" : "保存到我的";
    const trigger=content.querySelector("[data-name]");
    if (stored) naming=false;
    input.form.hidden=!naming;
    trigger.setAttribute("aria-expanded", naming);
    trigger.textContent=stored?"已保存 · 查看":naming?"取消":"保存配色";
  }
  function mount(parent, destination) {
    mode = destination;
    notice.replaceChildren();
    folderStatus.replaceChildren();
    content.replaceChildren();
    parent.append(folder);
    endEditing();
    naming = firstThree = false;
    resetSuggestions();
    const last=history.state?.paletteSelection;
    if(mode==="editor" && last?.key===selectionKey()) {
      ({anchorIds,page,firstThree,editing}=last);
      if (editing) beginEditing();
      suggesting=!!last.suggesting && state.mix.length>=2;
    }
    draw();
    returnLink();
  }
  function returnLink() {
    const link = document.querySelector("#main .back-wall");
    const from = history.state?.paletteBack;
    if (!link || !from?.startsWith("#study?")) return;
    link.href = from;
    link.lastChild.textContent = "返回藏品详情";
    link.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.back();
    };
  }
  function open(showSaved = false) {
    const back = view === "entry" && !history.state?.preview ? location.hash : "";
    document.querySelectorAll('.color-finder[open], #viewer[open]').forEach(d => d.close());
    const target = showSaved ? "favorites" : "palettes";
    if (view !== target) {
      showPage(target);
      if (back) {
        history.replaceState({...history.state,paletteBack:back}, "");
        returnLink();
      }
    } else {
      draw();
      window.scrollTo(0, 0);
    }
  }
  function showSaved(set) {
    open(true);
    focusSaved(set);
  }
  function focusSaved(set, selector) {
    const index = state.saved.indexOf(set);
    const row = content.querySelector(`.saved-set[data-index="${index}"]`);
    if (!row) return;
    if (!row.getClientRects().length) content.querySelector(".expand-shelf")?.click();
    row.tabIndex = -1;
    const target = selector && row.querySelector(selector) || row;
    target.focus({preventScroll:true});
    const bounds=row.getBoundingClientRect();
    if (bounds.bottom > innerHeight-10 || bounds.top<80) row.scrollIntoView({block:"center"});
  }
  folder.addEventListener("input", event => {
    const input = event.target;
    if (input.name === "title") state.name = input.value;
    else if (input.type === "range") {
      if (!input.value || !input.validity.valid) return;
      const index=+input.closest("li").dataset.index, colors=outputColors();
      if(colors.length<100){
        if(adjusting?.input!==input)adjusting={input,baseline:weights(colors)};
        const next=resize(adjusting.baseline,index,input.valueAsNumber);
        colors.forEach((c,i)=>c.weight=next[i]);
      }else colors[index].weight=input.valueAsNumber;
      content.querySelector(".mix-bar").innerHTML = strip(outputColors());
      const ratios = proportions(outputColors());
      content.querySelectorAll("output").forEach((node, i) => { node.textContent = ratios[i]||"—";
        const row=node.closest("li"), pct=row.querySelector(".pct");
        const slider=row.querySelector("input[type=range]");
        if(slider&&i<colors.length){
          if(colors.length<100)slider.value=colors[i].weight;
          slider.setAttribute("aria-valuetext",ratios[i]);
        }
        if(pct) pct.textContent=ratios[i]||"—"; });
      if (suggesting) previewSuggestions();
    } else return;
    folderStatus.replaceChildren();
    persist();
    updateSaveAction();
  });
  folder.addEventListener("change", event => {
    const input = event.target;
    if (input.name === "include-ratios") {
      copyOptions[mode] = input.checked;
      if(mode==="editor") content.querySelector("[data-copy-mix]").textContent=input.checked?"复制含比例":"复制色值";
    }
    if (input.hasAttribute("data-output-scope")) {
      firstThree=input.value==="three";
      draw();
      content.querySelector("[data-output-scope]").focus({preventScroll:true});
    }
  });
  folder.addEventListener("submit", event => {
    event.preventDefault();
    const stored = savedMix(outputColors());
    if (stored) return showSaved(stored);
    if (event.submitter?.name === "replace") {
      if (content.querySelector("#confirm-update").hidden) return;
      const set = state.saved.find(set => set.name === state.name.trim());
      if (set) {
        const active=set.colors[set.active];
        const updated={...set, colors:outputColors().map(c => ({...c}))};
        delete updated.fromPicker;
        if (set.scene) updated.active=active ? Math.max(0,updated.colors.findIndex(c=>same(c,active))) : 0;
        const previous=state;
        persist({...state, saved:state.saved.map(entry=>entry===set ? updated : entry)});
        if (!persistent) return message("更新失败，原配色未改动。请重试或复制当前配色。");
        draw();
        undo = previous;
        message("已更新原配色", {revert:true});
        content.querySelector("[data-name]")?.focus({preventScroll:true});
        return;
      }
      return;
    }
    save(outputColors(), state.name.trim() || `我的配色 ${state.saved.length + 1}`);
  });
  function copySet(colors, withRatios = false) {
    const ratios = proportions(colors);
    return copy(colors.map((c, i) => withRatios ? c.hex + " " + ratios[i] : c.hex).join(withRatios ? "\n" : " "));
  }
  folder.addEventListener("click", event => {
    const link = event.target.closest("a[data-source]");
    if (link && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      rememberPage();
      if(mode==="editor") rememberEditor();
      history.pushState({origin:view, query, category, browseLayout, fromFolder:true}, "", link.hash);
      restoreRoute();
      return;
    }
    const button = event.target.closest("button");
    if (!button || !content.contains(button)) return;
    const {action, hex} = button.dataset;
    const i = Number(button.closest("li")?.dataset.index);
    const {saved, mix} = state;
    if (button.hasAttribute("data-request-update") || button.hasAttribute("data-cancel-update")) {
      const trigger=content.querySelector("[data-request-update]");
      const confirmation=content.querySelector("#confirm-update");
      const open=confirmation.hidden && button===trigger;
      confirmation.hidden=!open;
      trigger.setAttribute("aria-expanded",open);
      if (open) {
        content.querySelector("#update-warning").textContent=`更新会替换「${state.name.trim()}」的颜色和比例。要保留原版，请选「另存一份」。`;
        confirmation.querySelector("[data-cancel-update]").focus();
      } else trigger.focus();
      return;
    }
    if (hex) return copy(hex);
    if (action === "saved") return open(true);
    if (action === "cancel-load") {
      const row=button.closest(".saved-set");
      row.querySelector(".confirm-load").remove();
      row.querySelector('[data-action="load"]').focus();
      return;
    }
    if (action === "load" && mix.length && !savedMix(mix) && !button.dataset.replace) {
      content.querySelector(".confirm-load")?.remove();
      button.closest(".saved-set").insertAdjacentHTML("beforeend",`<div class="confirm-load" role="group" aria-label="当前配色尚未保存">
        <p>已选的 ${mix.length} 色还没保存。打开这套配色会替换它们。</p>
        <button data-action="load" data-replace="save">先保存，再打开</button>
        <button data-action="load" data-replace="discard">直接替换</button>
        <button data-action="cancel-load">取消</button></div>`);
      content.querySelector(".confirm-load button").focus();
      return;
    }
    if (action === "shuffle-starters") {
      content.querySelector("#starter-list").innerHTML = starterCards(true);
      return;
    }
    if (button.dataset.starter) return addSet(starterColors(button.dataset.starter));
    if (button.hasAttribute("data-name")) {
      const stored = savedMix(outputColors());
      if (stored) return showSaved(stored);
      naming = !naming;
      updateSaveAction();
      if (naming) content.querySelector(".mix-save input").focus();
      return;
    }
    if (action === "add-menu") {
      const menu=content.querySelector("#add-options");
      menu.hidden=!menu.hidden;
      button.setAttribute("aria-expanded",!menu.hidden);
      if (!menu.hidden) (event.detail ? button : menu.querySelector("button")).focus({preventScroll:true});
      return;
    }
    if (action === "browse") {
      closeAddMenu(true);
      if (suggesting) {
        resetSuggestions();
        updateSuggestions("[data-action=add-menu]");
      }
      return window.MuseumFinder.show(true);
    }
    if (action === "recommend" || action === "collapse") {
      closeAddMenu();
      resetSuggestions();
      suggesting=action==="recommend";
      if (suggesting && mix.length===2) anchorIds=[0,1];
      updateSuggestions(suggesting?"#suggest-title":"[data-action=add-menu]");
      return;
    }
    if (action === "next" || button.hasAttribute("data-ref")) {
      if (action==="next") page+=3;
      else {
        const ref=Number(button.dataset.ref);
        anchorIds=anchorIds.includes(ref) ? anchorIds.filter(n=>n!==ref) : [...anchorIds.slice(-1),ref];
        page=0;
      }
      updateSuggestions(action?'[data-action="next"]':`[data-ref="${button.dataset.ref}"]`);
      return;
    }
    if (button.hasAttribute("data-cancel-edit") && beforeEdit) {
      const refs=anchorIds.map(i=>mix[i]);
      state.mix=beforeEdit;
      anchorIds=refs.map(c=>state.mix.findIndex(old=>same(old,c))).filter(i=>i>=0);
      endEditing();
      persist();
      draw();
      content.querySelector("[data-edit]")?.focus({preventScroll:true});
      return;
    }
    if (button.hasAttribute("data-edit")) {
      folderStatus.replaceChildren();
      if (!editing) beginEditing();
      else {
        if (beforeEdit && beforeEdit.some((c,i)=>!sameSavedColor(c,mix[i]))) {
          undo={...state,mix:beforeEdit};
          message("已调整配色",{revert:true});
        }
        endEditing();
      }
      content.querySelector(".mix-editor").dataset.editing = editing;
      button.textContent = editing ? "完成调整" : "调整比例与顺序";
      button.setAttribute("aria-expanded", editing);
      return;
    }
    const withRatios = button.closest("section")?.querySelector("[name=include-ratios]")?.checked;
    if (button.hasAttribute("data-copy-mix")) return copySet(outputColors(), withRatios);
    if (action === "copy") return copySet(saved[i].colors, withRatios);
    if (action === "try") {
      if (button.closest(".saved-set")) {
        const set = saved[i];
        const selector = button.closest(".saved-title") ? ".saved-title button" : ".saved-actions [data-action=try]";
        window.MuseumStudio.custom({...set,fromSaved:true});
        // Saving another version redraws the list behind the dialog. Restore
        // the original trigger unless the user chose a new destination.
        document.querySelector(".print-studio[open]")?.addEventListener("close", ({target}) => {
          if (button.isConnected || !folder.isConnected || target.open) return;
          if (document.activeElement === document.body || target.contains(document.activeElement)) focusSaved(set,selector);
        }, {once:true});
        return;
      }
      return window.MuseumStudio.custom({
        colors:mix, name:state.name || "自选配色",
        apply(colors) {
          if (state.mix !== mix) return message("已选颜色有变化，请重新试色");
          const before = JSON.stringify(state);
          state.mix = colors.map(c=>({...c}));
          endEditing();
          firstThree = false;
          persist();
          draw();
          undo = JSON.parse(before);
          message(persistent ? "已更新搭配" : warning, {revert:true});
          content.querySelector(".work-actions [data-action=try]").focus({preventScroll:true});
        }
      });
    }
    const before = JSON.stringify(state);
    let focus = "";
    let info;
    if (button.hasAttribute("data-suggested")) {
      const row = results[Number(button.dataset.suggested)];
      const candidate = row?.candidate;
      if (!suggesting || !isColor(candidate)) return message("无法取到这个颜色，请换一组");
      state.mix = withSuggestion(mix,row);
      firstThree = false;
      info = `已加入${photos.get(candidate.photoKey).name}的 ${candidate.hex}`;
    } else if (button.hasAttribute("data-clear")) {
      state.mix = [];
      state.name = "";
      info = "已清空所选颜色";
    } else if (action === "delete") {
      saved.splice(i, 1);
      info = "已移除收藏";
    } else if (action === "remove") {
      mix.splice(i, 1);
      if (!mix.length) state.name = "";
      info = "已移除颜色";
    } else if (action === "load") {
      const target=saved[i];
      const keep=button.dataset.replace==="save";
      if(keep) saved.unshift({name:uniqueName(state.name.trim() || `我的配色 ${saved.length+1}`),colors:mix.map(c=>({...c}))});
      state.mix = target.colors.map(c => ({...c}));
      state.name = validName(target.name);
      info = keep ? "原配色已保存，已打开新配色" : "已选用这套配色";
      editing = false;
    } else if (action === "up" || action === "down") {
      const to = i + (action === "up" ? -1 : 1);
      [mix[i], mix[to]] = [mix[to], mix[i]];
      anchorIds=anchorIds.map(n=>n===i?to:n===to?i:n);
      focus = `.mix-row[data-index="${to}"] [data-action="${action}"]:enabled`;
    } else return;
    if (action!=="up" && action!=="down") {
      resetSuggestions();
      endEditing();
    }
    persist();
    if (action === "load") open();
    else draw();
    if (button.hasAttribute("data-suggested")) {
      content.querySelector("[data-action=add-menu]").focus({preventScroll:true});
    }
    if (info) {
      undo = JSON.parse(before);
      message(info, {revert: true});
    } else {
      const nextButton = content.querySelector(focus) ||
        content.querySelector(`.mix-row[data-index="${action === "up" ? 0 : mix.length-1}"] .mix-steps button:enabled`);
      nextButton?.focus({preventScroll: true});
    }
  });
  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    state = read();
    endEditing();
    resetSuggestions();
    undo=null;
    sync();
    folderStatus.replaceChildren();
    if (folder.isConnected) draw();
  });
  sync();
  window.MuseumPaletteFolder = Object.freeze({
    mount, count: () => state.saved.length,
    get persistent() { return persistent; },
    snapshot: () => JSON.parse(JSON.stringify(state)),
    selected: () => state.mix.map(c => ({...c})),
    add, toggle, addSet, mixAction, save, savePrint, showSavedPrint, copy, copySet, open, modes, strip, contains, message, validColors, proportions, esc,
    info: key => photos.get(key),
    combinations: () => [...(state.mix.length ? [{name:state.name || "自选配色",colors:state.mix}] : []), ...state.saved]
      .map(({name,colors}) => ({name, colors:colors.map(c=>({...c}))})),
    inMix: color => state.mix.some(c => same(c, color))
  });
})();
