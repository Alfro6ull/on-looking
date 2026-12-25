(() => {
  "use strict";
  const storageKey = "butterfly-museum-palettes-v1";
  const modes = {...window.MuseumInspiration.modes, manual: "自由取色"};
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
      typeof color.mode === "string" && Object.hasOwn(modes, color.mode) &&
      Number.isInteger(color.weight) && color.weight > 0 && color.weight <= 100 &&
      (color.added === true ? ["mist","neon","atelier"].includes(color.mode) && color.x == null && color.y == null :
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
  function message(text, {revert = false, manual = ""} = {}) {
    const status = document.querySelector(".print-studio[open] .studio-status") ||
      document.querySelector(".color-finder[open] .finder-status") || (folder.isConnected ? folderStatus : notice);
    clearTimeout(timers.get(status));
    status.textContent = text;
    if (revert) {
      const button = document.createElement("button");
      button.textContent = "撤销";
      button.onclick = () => {
        state = undo;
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

  // Use largest remainders so the displayed percentages sum to 100.
  function proportions(colors) {
    const total = colors.reduce((sum, c) => sum + c.weight, 0);
    const raw = colors.map(c => 100 * c.weight / total);
    const values = raw.map(Math.floor);
    const remainder = 100 - values.reduce((sum, n) => sum + n, 0);
    const order = raw.map((n, i) => ({i, fraction: n - values[i]})).sort((a, b) => b.fraction - a.fraction);
    order.slice(0, remainder).forEach(({i}) => values[i]++);
    return values.map(p => p ? p + "%" : "<1%");
  }
  const strip = colors => `<span class="palette-strip" aria-hidden="true">${colors.map(c =>
    `<span style="background:${c.hex};flex:${c.weight}"></span>`).join("")}</span>`;
  const same = (a, b) => a.hex === b.hex && a.mode === b.mode && a.photoKey === b.photoKey;
  function contains(colors, scene) {
    return state.saved.some(set => (!scene || set.scene === scene) && set.colors.length === colors.length &&
      set.colors.every((c, i) => same(c, colors[i]) && c.weight === colors[i].weight));
  }
  function sync() {
    const count = document.querySelector('.workNav [data-id="palettes"] .itemCount');
    if (count) count.textContent = state.saved.length || "";
    storageTip.textContent = persistent ? "调色板和收藏仅保存在当前浏览器。" : warning;
    document.dispatchEvent(new Event("palettechange"));
  }
  function persist() {
    // An undo for an earlier draft must never discard newer picks or saves.
    folderStatus.replaceChildren();
    try { localStorage.setItem(storageKey, JSON.stringify(state)); persistent = true; }
    catch { persistent = false; }
    sync();
  }
  function add(color, inlineFeedback = false) {
    if (!isColor(color)) return;
    if (state.mix.some(c => same(c, color))) return open();
    state.mix.push({...color});
    persist();
    if (folder.isConnected) draw();
    if (!inlineFeedback) message(persistent ? `${color.hex} 已加入调色板` : warning);
  }
  function toggle(color) {
    const index = state.mix.findIndex(c => same(c, color));
    if (index < 0) return add(color);
    state.mix.splice(index, 1);
    if (!state.mix.length) state.name = "";
    persist();
    if (folder.isConnected) draw();
    message(persistent ? `已从调色板移除 ${color.hex}` : warning);
  }
  function addSet(colors) {
    if (!validColors(colors)) return;
    const before = JSON.stringify(state);
    const count = state.mix.length;
    for (const c of colors) {
      if (!state.mix.some(existing => same(existing, c))) state.mix.push({...c});
    }
    const added = state.mix.length - count;
    if (added) persist();
    open();
    if (added) {
      undo = JSON.parse(before);
      message(persistent ? `已加入 ${added} 色${count ? "，保留了之前选的颜色" : ""}` : warning, {revert:true});
    }
  }
  function titleFor(color) {
    const {name, view} = photos.get(color.photoKey);
    const title = color.mode === "manual" ? modes.manual : window.MuseumInspiration.palette(color.photoKey, color.mode).title;
    return [name, view, title].filter(Boolean).join(" · ");
  }
  function uniqueName(name) {
    let candidate = name;
    for (let i = 2; state.saved.some(set => set.name === candidate); i++) candidate = name + " · " + i;
    return candidate;
  }
  function save(colors, name, scene) {
    if (contains(colors, scene)) return scene ? message("已保存这个版本") : open(true);
    if (!validColors(colors)) return message("色样不完整，请重新选择");
    state.saved.unshift({scene, name: uniqueName(name || titleFor(colors[0])), colors: colors.map(c => ({...c}))});
    if (folder.isConnected && !scene) state.name = state.saved[0].name.slice(0, 80);
    persist();
    if (folder.isConnected) draw();
    message(persistent ? "已保存到「我的收藏 · 配色」" : warning);
  }
  function source(color, label, pinpoint = true) {
    const {id, index} = photos.get(color.photoKey);
    const params = new URLSearchParams({id, photo: index + 1, hall: document.body.dataset.hall, palette: color.mode});
    if (color.added) params.set("added", "1");
    else if (pinpoint || color.mode === "manual") params.set("point", color.x + "," + color.y);
    return `<a data-source href="#study?${esc(params)}" title="${esc(titleFor(color))}">${esc(label)}</a>`;
  }
  let editing = false;
  const copyIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 8h11v13H9zM6 16H4V3h11v2"/></svg>';
  function colorRow(color, i, ratio) {
    const {photoKey, weight, hex, mode} = color;
    const {name, view} = photos.get(photoKey);
    const origin = [view, modes[mode], color.added ? "创作加色" : ""].filter(Boolean).join(" · ");
    return `<li class="mix-row" data-index="${i}">
      <button type="button" data-hex="${hex}" aria-label="复制 ${hex}" title="复制色值">
        <i style="background:${hex}"></i><code>${hex}</code>${copyIcon}</button>
      <div class="mix-source">${source(color, name)}<small>${esc(origin)}</small></div>
      ${ratio ? `<label class="adjust">份数 <input type="number" min="1" max="100" step="1" inputmode="numeric" value="${weight}" aria-label="${hex} 份数"></label>
        <output aria-label="${hex} 占比">${esc(ratio)}</output>
        <div class="mix-steps adjust"><button type="button" data-action="up" title="上移" aria-label="上移 ${hex}" ${i === 0 ? "disabled" : ""}>↑</button>
        <button type="button" data-action="down" title="下移" aria-label="下移 ${hex}" ${i === state.mix.length-1 ? "disabled" : ""}>↓</button></div>` : ""}
      <button type="button" data-action="remove" title="移除颜色" aria-label="移除 ${hex}">×</button>
    </li>`;
  }
  function savedRow({name,colors,scene}, i) {
    const photo = photos.get(colors[0].photoKey).photo;
    const single = colors.every(c => c.photoKey === photo.key && c.mode === colors[0].mode);
    return `<li class="saved-set" data-index="${i}">
      <div class="saved-title">${scene ? '<button type="button" data-action="try">' + esc(name) + '</button>' : single ? source(colors[0], name, colors.length === 1) : esc(name)}
        <small>${colors.length} 色</small></div>
      ${strip(colors)}
      <div class="saved-actions">
        <button type="button" data-action="load">调整这套</button>
        <button type="button" data-action="try">试色</button>
        <button type="button" data-action="copy">复制色值</button>
        <button type="button" data-action="delete" aria-label="移除收藏 ${esc(name)}">移除</button>
      </div></li>`;
  }
  const copyOptions = {draft:false, saved:false};
  const ratiosOption = '<label class="ratio-option"><input type="checkbox" name="include-ratios">复制时含比例</label>';
  function draw() {
    const {mix, saved} = state;
    const many = mix.length > 1;
    if (!many) editing = false;
    const ratios = many ? proportions(mix) : [];
    const picker = `<button type="button" class="find-colors pick-more"><span aria-hidden="true">＋</span>${mix.length ? "继续选色" : "从藏品选色"}</button>`;
    content.innerHTML = `<section class="mix-editor" aria-labelledby="mix-title" data-editing="${editing}">
      <div class="mix-title"><h2 id="mix-title">调色板${mix.length ? `<small>${mix.length} 色</small>` : ""}</h2>${many ? picker : ""}</div>
      ${mix.length ? `<div class="mix-preview">
          <div class="mix-bar">${strip(mix)}</div>${many ? "" : picker}
        </div>
        ${many ? `<div class="mix-tools"><button type="button" data-edit aria-expanded="${editing}" aria-controls="mixList">${editing ? "完成调整" : "调整比例与顺序"}</button>
            <button type="button" data-clear>清空调色板</button></div>
          <p class="adjust">份数越多，占比越大。每种颜色可填 1 到 100 份。</p>` : ""}
        <ul class="mix-list" id="mixList">${mix.map((color,i) => colorRow(color,i,ratios[i])).join("")}</ul>
        ${many ? "" : '<p class="single-tip">这个颜色可以单独保存，也可以和其他藏品的颜色搭配。</p>'}
        <form class="mix-save">
          <label>配色名称<input maxlength="80" name="title" placeholder="选填" value="${esc(state.name)}"></label>
          <button class="save-combination">保存配色</button>
          <div class="duplicate-name" hidden>已收藏同名配色 <button name="replace" value="yes">更新原配色</button></div>
        </form>
        <div class="draft-actions"><button type="button" data-action="try">试色</button>
          <button type="button" data-copy-mix>复制色值</button>${many ? ratiosOption : ""}</div>`
        : `<div class="palette-empty"><p>从不同藏品挑选颜色，在这里搭配、试色，再保存为一套配色。</p>${picker}</div>`}
      </section>
      <section class="kept-palettes" aria-labelledby="saved-title">
        <div class="saved-heading"><h2 id="saved-title" tabindex="-1">已收藏的配色${saved.length ? `<small>${saved.length} 套</small>` : ""}</h2>
          ${saved.some(item => item.colors.length>1) ? ratiosOption : ""}</div>
        ${saved.length ? `<ul class="saved-list">${saved.map(savedRow).join("")}</ul>` : `<div class="palette-empty">
          <p>在调色板里保存配色，或在藏品里收藏整套配色，都能在这里找到。</p>
          <button type="button" class="find-colors browse-schemes">浏览配色 →</button></div>`}
      </section>`;
    for (const box of content.querySelectorAll("[name=include-ratios]")) {
      box.checked = copyOptions[box.closest(".mix-editor") ? "draft" : "saved"];
    }
    updateSaveAction();
  }
  function updateSaveAction() {
    if (!state.mix.length) return;
    const stored = contains(state.mix);
    const conflict = !stored && state.saved.some(set => set.name === state.name.trim());
    content.querySelector(".save-combination").disabled = stored;
    content.querySelector(".duplicate-name").hidden = !conflict;
    content.querySelector(".save-combination").textContent = stored ? "已收藏" : conflict ? "另存一份" : "保存配色";
  }
  function mount(parent) {
    notice.replaceChildren();
    folderStatus.replaceChildren();
    parent.append(folder);
    editing = false;
    draw();
    if (history.state?.paletteBack) returnLink();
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
    if (!folder.isConnected) {
      showPage('palettes');
      if (back) {
        history.replaceState({...history.state,paletteBack:back}, "");
        returnLink();
      }
    } else draw();
    const section = folder.querySelector(showSaved ? "#saved-title" : "#mix-title");
    if (section.getBoundingClientRect().top > innerHeight * .62 || section.getBoundingClientRect().top < 80) {
      section.scrollIntoView({block:"start"});
    }
  }
  folder.addEventListener("input", event => {
    const input = event.target;
    if (input.name === "title") state.name = input.value;
    else if (input.type === "number") {
      if (!input.value || !input.validity.valid) return;
      state.mix[input.closest("li").dataset.index].weight = input.valueAsNumber;
      content.querySelector(".mix-bar").innerHTML = strip(state.mix);
      const ratios = proportions(state.mix);
      content.querySelectorAll("output").forEach((node, i) => { node.textContent = ratios[i]; });
    } else return;
    folderStatus.replaceChildren();
    persist();
    updateSaveAction();
  });
  folder.addEventListener("change", event => {
    const input = event.target;
    if (input.name === "include-ratios") {
      copyOptions[input.closest(".mix-editor") ? "draft" : "saved"] = input.checked;
    }
    if (input.type === "number" && (!input.value || !input.validity.valid)) {
      input.value = state.mix[input.closest("li").dataset.index].weight;
      message("请填 1 到 100 之间的整数");
    }
  });
  folder.addEventListener("submit", event => {
    event.preventDefault();
    if (contains(state.mix)) return message("这套配色已经收藏了");
    if (event.submitter?.name === "replace") {
      const set = state.saved.find(set => set.name === state.name.trim());
      if (set) {
        undo = JSON.parse(JSON.stringify(state));
        delete set.scene;
        set.colors = state.mix.map(c => ({...c}));
        persist();
        draw();
        message("已更新原配色", {revert: true});
        return;
      }
    }
    save(state.mix, state.name.trim() || `我的配色 ${state.saved.length + 1}`);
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
      history.pushState({origin:"palettes", query, category, browseLayout}, "", link.hash);
      restoreRoute();
      return;
    }
    const button = event.target.closest("button");
    if (!button || !content.contains(button)) return;
    const {action, hex} = button.dataset;
    const i = Number(button.closest("li")?.dataset.index);
    const {saved, mix} = state;
    if (hex) return copy(hex);
    if (button.hasAttribute("data-edit")) {
      editing = !editing;
      content.querySelector(".mix-editor").dataset.editing = editing;
      button.textContent = editing ? "完成调整" : "调整比例与顺序";
      button.setAttribute("aria-expanded", editing);
      return;
    }
    const withRatios = button.closest("section")?.querySelector("[name=include-ratios]")?.checked;
    if (button.hasAttribute("data-copy-mix")) return copySet(mix, withRatios);
    if (action === "copy") return copySet(saved[i].colors, withRatios);
    if (action === "try") {
      const item = button.closest(".saved-set") ? saved[i] : {colors:mix, name:state.name || "自选配色"};
      return window.MuseumStudio.custom(item);
    }
    const before = JSON.stringify(state);
    let focus = "";
    let info;
    if (button.hasAttribute("data-clear")) {
      state.mix = [];
      state.name = "";
      info = "已清空调色板";
    } else if (action === "delete") {
      saved.splice(i, 1);
      info = "已移除收藏";
    } else if (action === "remove") {
      mix.splice(i, 1);
      if (!mix.length) state.name = "";
      info = "已移除颜色";
    } else if (action === "load") {
      state.mix = saved[i].colors.map(c => ({...c}));
      state.name = validName(saved[i].name);
      info = "已载入调色板，可继续调整";
      editing = false;
    } else if (action === "up" || action === "down") {
      const to = i + (action === "up" ? -1 : 1);
      [mix[i], mix[to]] = [mix[to], mix[i]];
      focus = `.mix-row[data-index="${to}"] [data-action="${action}"]:enabled`;
    } else return;
    persist();
    draw();
    if (action === "load") content.querySelector("#mix-title").scrollIntoView({block:"start"});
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
    sync();
    folderStatus.replaceChildren();
    if (folder.isConnected) draw();
  });
  sync();
  window.MuseumPaletteFolder = Object.freeze({
    mount, count: () => state.saved.length,
    snapshot: () => JSON.parse(JSON.stringify(state)),
    selected: () => state.mix.map(c => ({...c})),
    add, toggle, addSet, save, copy, copySet, open, modes, strip, contains, message, validColors, proportions, esc,
    info: key => photos.get(key),
    combinations: () => [...(state.mix.length ? [{name:state.name || "自选配色",colors:state.mix}] : []), ...state.saved]
      .map(({name,colors}) => ({name, colors:colors.map(c=>({...c}))})),
    inMix: color => state.mix.some(c => same(c, color))
  });
})();
