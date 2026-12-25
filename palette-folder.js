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
  function findSaved(colors, scene) {
    return state.saved.find(set => (!scene || set.scene === scene) && set.colors.length === colors.length &&
      set.colors.every((c, i) => same(c, colors[i]) && c.weight === colors[i].weight));
  }
  const contains = (colors, scene) => Boolean(findSaved(colors, scene));
  function sync() {
    const count = document.querySelector(".site-tools .mix-count");
    count.textContent = state.mix.length || "";
    count.hidden = !state.mix.length;
    count.parentElement.setAttribute("aria-label", state.mix.length ? `调色板，已选 ${state.mix.length} 色` : "调色板");
    storageTip.textContent = persistent ? "" : warning;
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
      message(persistent ? `已加入 ${added} 色` : warning, {revert:true});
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
    const saved = findSaved(colors, scene);
    if (saved) return scene ? message("已保存这个版本") : showSaved(saved);
    if (!validColors(colors)) return message("色样不完整，请重新选择");
    state.saved.unshift({scene, name: uniqueName(name || titleFor(colors[0])), colors: colors.map(c => ({...c}))});
    if (folder.isConnected && mode === "editor" && !scene) state.name = state.saved[0].name.slice(0, 80);
    persist();
    if (folder.isConnected) draw();
    message(persistent ? "已保存到「我的收藏」" : warning);
  }
  function sourceLink(color, pinpoint = true) {
    const {id, index} = photos.get(color.photoKey);
    const params = new URLSearchParams({id, photo: index + 1, hall: document.body.dataset.hall, palette: color.mode});
    if (color.raw) params.set("colors", "raw");
    if (color.added) params.set("added", "1");
    else if (pinpoint || color.mode === "manual") params.set("point", color.x + "," + color.y);
    return "#study?" + esc(params);
  }
  function provenance(color) {
    if (color.mode === "manual") return "自由取色";
    const scheme = window.MuseumInspiration.palette(color.photoKey, color.mode);
    if (scheme.original) return window.FIELD_SWATCHES[color.photoKey].picked ? "原图取色 · 手选取样点" : "原图取色 · 自动选点";
    return scheme.source + " · " + modes[color.mode];
  }
  function sources(mix) {
    const groups = new Map();
    mix.forEach((c, index) => {
      const key = c.photoKey + "/" + c.mode;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({color:c, index});
    });
    return `<section class="mix-sources" aria-labelledby="source-title">
      <h2 id="source-title">颜色来源<small>点小色块查看取色位置或参考色</small></h2>
      <ul>${[...groups.values()].map(group => {
        const first = group[0].color;
        const {name, view, photo} = photos.get(first.photoKey);
        return `<li>
          <a data-source class="source-photo" href="${sourceLink(first, group.length === 1)}">
            <img src="${esc(photo.wallSrc || photo.src)}" alt="" loading="lazy">
            <span><strong>${esc(name)}${["背面","腹面"].includes(view) ? " · " + view : ""}</strong>
            <small>${provenance(first)}</small></span>
          </a>
          <div class="source-colors">${group.map(({color, index}) =>
            `<a data-source data-index="${index}" href="${sourceLink(color)}" title="查看 ${color.hex} 的来源" aria-label="查看 ${color.hex} 的来源" style="background:${color.hex}"></a>`
          ).join("")}</div>
        </li>`;
      }).join("")}</ul></section>`;
  }
  let editing = false;
  const copyIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 8h11v13H9zM6 16H4V3h11v2"/></svg>';
  function colorRow(color, i, ratio) {
    const {weight, hex} = color;
    return `<li class="mix-row" data-index="${i}">
      <button type="button" data-hex="${hex}" aria-label="复制 ${hex}" title="复制色值 ${hex}">
        <i style="background:${hex}"></i><span><code>${hex}</code>${copyIcon}</span>
      </button>
      <button type="button" data-action="remove" title="移除颜色" aria-label="移除 ${hex}">×</button>
      ${ratio ? `<div class="adjust">
        <label><input type="number" min="1" max="100" step="1" inputmode="numeric" value="${weight}" aria-label="${hex} 份数"> 份</label>
        <output aria-label="${hex} 占比">${esc(ratio)}</output>
        <div class="mix-steps"><button type="button" data-action="up" title="前移" aria-label="前移 ${hex}" ${i === 0 ? "disabled" : ""}>←</button>
        <button type="button" data-action="down" title="后移" aria-label="后移 ${hex}" ${i === state.mix.length-1 ? "disabled" : ""}>→</button></div>
      </div>` : ""}
    </li>`;
  }
  function savedRow({name,colors,scene}, i) {
    const photo = photos.get(colors[0].photoKey).photo;
    const single = colors.every(c => c.photoKey === photo.key && c.mode === colors[0].mode);
    return `<li class="saved-set" data-index="${i}">
      ${strip(colors)}
      <div class="saved-title">${scene ? '<button type="button" data-action="try">' + esc(name) + '</button>' : single ? `<a data-source href="${sourceLink(colors[0], colors.length === 1)}">${esc(name)}</a>` : esc(name)}
        <small>${colors.length} 色</small></div>
      <div class="saved-actions">
        <button type="button" data-action="load">用这套配色</button>
        <button type="button" data-action="try">试色</button>
        <button type="button" data-action="copy">复制色值</button>
        <button type="button" data-action="delete" aria-label="移除收藏 ${esc(name)}">移除</button>
      </div></li>`;
  }
  const copyOptions = {editor:false, saved:false};
  const ratiosOption = '<label class="ratio-option"><input type="checkbox" name="include-ratios">复制时含比例</label>';
  // Start with actual three-color samples from different subjects in the collection.
  function suggestions() {
    const choices = [];
    const seen = new Set();
    for (const record of window.MuseumCollection.records) {
      const photo = record.photos.find(p => p.hasImage);
      if (!photo || seen.has(record.category)) continue;
      const entry = window.MuseumInspiration.palette(photo.key);
      const name = photos.get(photo.key).name;
      choices.push(`<li><button type="button" data-starter="${photo.key}" aria-label="选用${esc(name)}的原图配色">
        <img alt="" src="${esc(photo.wallSrc || photo.src)}">${strip(entry.colors)}
        <span>${esc(name)}<b>＋ 选用</b></span></button></li>`);
      seen.add(record.category);
      if (choices.length === 3) break;
    }
    return `<ul class="starters">${choices.join("")}</ul>`;
  }
  function editor({mix, saved, name}) {
    const many = mix.length > 1;
    if (!many) editing = false;
    const ratios = many ? proportions(mix) : [];
    const picker = `<button type="button" class="find-colors pick-more"><span aria-hidden="true">＋</span>${mix.length ? "继续选色" : "从藏品选色"}</button>`;
    return `<section class="mix-editor" aria-labelledby="mix-title" data-editing="${editing}">
      <div class="mix-title">
        <h1 id="mix-title">调色板${mix.length ? `<small>${mix.length} 色</small>` : ""}</h1>
        <div class="mix-tools">
          ${many ? `<button type="button" data-edit aria-expanded="${editing}" aria-controls="mixList">${editing ? "完成调整" : "调整比例与顺序"}</button>` : ""}
          ${picker}
        </div>
      </div>
      ${mix.length ? `${many ? `<div class="adjust ratio-guide">
          <p>按份数分配用量，每色可填 1 到 100 份。箭头可移动颜色。</p>
          <div class="mix-bar">${strip(mix)}</div></div>` : ""}
        <ul class="mix-list" id="mixList" style="--colors:${Math.min(8,mix.length)}">
          ${mix.map((color,i) => colorRow(color,i,ratios[i])).join("")}
        </ul>
        <div class="mix-actions">
          <form class="mix-save">
            <label><input maxlength="80" name="title" aria-label="配色名称" placeholder="给配色起个名字（选填）" value="${esc(name)}"></label>
            <button class="save-combination">保存配色</button>
            <div class="duplicate-name" hidden>已有同名配色 <button name="replace" value="yes">更新原配色</button></div>
          </form>
          <div class="draft-actions">
            <button type="button" data-action="try">试色</button>
            <button type="button" data-copy-mix>复制色值</button>
            ${many ? ratiosOption : ""}
            ${many ? '<button type="button" data-clear>清空</button>' : ""}
          </div>
        </div>
        ${sources(mix)}`
      : `<div class="palette-empty">
          <h2>选一套原图配色开始搭配</h2>
          <p>可以继续从其他藏品选色，调整后保存到「我的收藏」。</p>
          ${suggestions()}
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
    const expanded = content.querySelector(".expand-shelf[aria-expanded=true]");
    content.innerHTML = mode === "editor" ? editor(state) : collection(state);
    if (expanded) {
      const more = content.querySelector(".expand-shelf");
      if (more) setShelfExpanded(more, true);
    }
    for (const box of content.querySelectorAll("[name=include-ratios]")) {
      box.checked = copyOptions[mode];
    }
    updateSaveAction();
  }
  function updateSaveAction() {
    if (mode !== "editor" || !state.mix.length) return;
    const stored = findSaved(state.mix);
    const input = content.querySelector(".mix-save input");
    input.readOnly = !!stored;
    if (input.readOnly) input.value = stored.name;
    else if (document.activeElement !== input) input.value = state.name;
    input.setAttribute("aria-label", stored ? "已保存的配色名称" : "配色名称");
    const conflict = !stored && state.saved.some(set => set.name === state.name.trim());
    content.querySelector(".save-combination").classList.toggle("stored", !!stored);
    content.querySelector(".duplicate-name").hidden = !conflict;
    content.querySelector(".save-combination").textContent = stored ? "已保存 · 查看" : conflict ? "另存一份" : "保存配色";
  }
  function mount(parent, destination) {
    mode = destination;
    notice.replaceChildren();
    folderStatus.replaceChildren();
    content.replaceChildren();
    parent.append(folder);
    editing = false;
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
    const index = state.saved.indexOf(set);
    open(true);
    const row = content.querySelector(`.saved-set[data-index="${index}"]`);
    if (!row) return;
    if (!row.getClientRects().length) content.querySelector(".expand-shelf")?.click();
    row.tabIndex = -1;
    row.focus({preventScroll:true});
    if (row.getBoundingClientRect().bottom > innerHeight - 10) row.scrollIntoView({block:"center"});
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
      copyOptions[mode] = input.checked;
    }
    if (input.type === "number" && (!input.value || !input.validity.valid)) {
      input.value = state.mix[input.closest("li").dataset.index].weight;
      message("请填 1 到 100 之间的整数");
    }
  });
  folder.addEventListener("submit", event => {
    event.preventDefault();
    const stored = findSaved(state.mix);
    if (stored) return showSaved(stored);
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
      history.pushState({origin:view, query, category, browseLayout}, "", link.hash);
      restoreRoute();
      return;
    }
    const button = event.target.closest("button");
    if (!button || !content.contains(button)) return;
    const {action, hex} = button.dataset;
    const i = Number(button.closest("li")?.dataset.index);
    const {saved, mix} = state;
    if (hex) return copy(hex);
    if (action === "saved") return open(true);
    if (button.dataset.starter) return addSet(window.MuseumInspiration.palette(button.dataset.starter).colors);
    if (button.hasAttribute("data-edit")) {
      folderStatus.replaceChildren();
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
      info = "已载入调色板";
      editing = false;
    } else if (action === "up" || action === "down") {
      const to = i + (action === "up" ? -1 : 1);
      [mix[i], mix[to]] = [mix[to], mix[i]];
      focus = `.mix-row[data-index="${to}"] [data-action="${action}"]:enabled`;
    } else return;
    persist();
    if (action === "load") open();
    else draw();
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
