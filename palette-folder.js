(() => {
  "use strict";
  const studyPage = document.getElementById("museum") ? "" : "butterflies.html";
  const storageKey = "butterfly-museum-palettes-v1";
  const modes = {...window.MuseumInspiration.modes, manual: "自由取色"};
  const photos = new Map();
  for (const record of (window.MuseumCollection || window.MUSEUM_DATA)?.records || []) {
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
  const opener = document.querySelector(".palette-open");
  const folder = document.createElement("dialog");
  folder.id = "palette-folder";
  folder.className = "palette-folder";
  folder.setAttribute("aria-labelledby", "folder-title");
  folder.innerHTML = `<section class="folder-sheet"><header>
    <div><h2 id="folder-title">我的配色夹</h2><p class="storage-tip"></p></div>
    <button type="button" data-close aria-label="关闭配色夹" autofocus>×</button>
    <nav class="folder-jumps" aria-label="配色夹分区">
      <button type="button" data-jump="mix">自由拼色</button>
      <button type="button" data-jump="saved">已收藏</button>
      <label><input type="checkbox" name="include-ratios">复制时带比例</label>
    </nav>
    </header><div class="folder-content"></div>
    <div class="folder-status" role="status"></div></section>`;
  const notice = document.createElement("div");
  notice.className = "palette-notice";
  notice.setAttribute("role", "status");
  document.body.append(folder, notice);
  const content = folder.querySelector(".folder-content");
  const storageTip = folder.querySelector(".storage-tip");
  const folderStatus = folder.querySelector(".folder-status");
  const warning = "当前无法写入浏览器，改动仅在本页有效";
  let timer;
  let undo;
  function message(text, {revert = false, manual = ""} = {}) {
    const status = document.querySelector(".print-studio[open] .studio-status") ||
      (folder.open ? folderStatus : document.querySelector(".color-finder[open] .finder-status") || notice);
    clearTimeout(timer);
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
      timer = setTimeout(() => status.replaceChildren(), revert ? 9000 : 2900);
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
      (document.querySelector(".print-studio[open]") || (folder.open ? folder : document.body)).append(field);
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
    opener.classList.toggle("has-mix", !!state.mix.length);
    folder.querySelector("[data-jump=mix]").textContent = "自由拼色 (" + state.mix.length + ")";
    folder.querySelector("[data-jump=saved]").textContent = "已收藏 (" + state.saved.length + ")";
    storageTip.textContent = persistent ? "仅保存在当前浏览器" : warning;
    document.dispatchEvent(new Event("palettechange"));
  }
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); persistent = true; }
    catch { persistent = false; }
    sync();
  }
  function add(color, inlineFeedback = false) {
    if (!isColor(color)) return;
    if (state.mix.some(c => same(c, color))) return open();
    state.mix.push({...color});
    persist();
    if (!inlineFeedback) message(persistent ? `${color.hex} 已加入配色夹 · 自由拼色` : warning);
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
    if (contains(colors, scene)) return scene ? message("已保存这个版本") : open();
    if (!validColors(colors)) return message("色样不完整，请重新选择");
    state.saved.unshift({scene, name: uniqueName(name || titleFor(colors[0])), colors: colors.map(c => ({...c}))});
    if (folder.open && !scene) state.name = state.saved[0].name.slice(0, 36);
    persist();
    if (folder.open) draw();
    message(persistent ? "已保存到配色夹" : warning);
  }
  function source(color, label, pinpoint = true) {
    const {id, index} = photos.get(color.photoKey);
    const params = new URLSearchParams({id, photo: index + 1, hall: document.body.dataset.hall, palette: color.mode});
    if (color.added) params.set("added", "1");
    else if (pinpoint || color.mode === "manual") params.set("point", color.x + "," + color.y);
    return `<a data-source href="${studyPage}#study?${esc(params)}" title="${esc(titleFor(color))}">${esc(label)}</a>`;
  }
  function draw() {
    const {mix, saved} = state;
    const ratios = proportions(mix);
    const first = document.querySelector("#museum [data-exhibit].main .frame-link, .journal-specimen .frame-link, #museum .frame-link")
      ?.getAttribute("href") || studyPage + "#study?id=wave";
    const rows = mix.map((color, i) => {
      const {photoKey, weight, hex, mode} = color;
      const {name, view} = photos.get(photoKey);
      const origin = [view, modes[mode], color.added ? "创作加色" : ""].filter(Boolean).join(" · ");
      return `<li class="mix-row" data-index="${i}">
        <button type="button" data-hex="${hex}" aria-label="复制 ${hex}"><i style="background:${hex}"></i><code>${hex}</code></button>
        <div class="mix-source">${source(color, name)}<small>${esc(origin)}</small></div>
        <label>权重 <input type="number" min="1" max="100" step="1" inputmode="numeric" value="${weight}" aria-label="${hex} 权重"></label>
        <output>${esc(ratios[i])}</output>
        <div class="mix-steps"><button type="button" data-action="up" aria-label="上移 ${hex}" ${!i ? "disabled" : ""}>↑</button>
          <button type="button" data-action="down" aria-label="下移 ${hex}" ${i === mix.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" data-action="remove" aria-label="移除 ${hex}">×</button></div>
      </li>`;
    }).join("");
    const entries = saved.map(({name, colors, scene}, i) => {
      const photo = photos.get(colors[0].photoKey).photo;
      const single = colors.every(c => c.photoKey === photo.key && c.mode === colors[0].mode);
      return `<li class="saved-set" data-index="${i}">${single ? `<img alt="" src="${esc(photo.wallSrc || photo.src)}">` : ""}
        <div class="saved-title">${scene ? '<button type="button" data-action="try">' + esc(name) + '</button>' : single ? source(colors[0], name, colors.length === 1) : esc(name)}${strip(colors)}</div>
        <div class="saved-actions"><button type="button" data-action="try">试色</button><button type="button" data-action="load">载入拼色</button>
        <button type="button" data-action="copy">复制</button><button type="button" data-action="delete">移除</button></div></li>`;
    }).join("");
    content.innerHTML = `<div class="mix-title"><h3>自由拼色</h3>${mix.length ? '<div><button type="button" data-action="try">作品试色</button>　<button type="button" data-clear>清空</button></div>' : ""}</div>
      ${mix.length ? `<div class="mix-bar">${strip(mix)}</div><ul class="mix-list">${rows}</ul>
        <form class="mix-save"><label>组合名称<input maxlength="36" name="title" placeholder="我的配色" value="${esc(state.name)}"></label>
        <button class="save-combination">保存组合</button><button type="button" data-copy-mix>复制配色</button>
        <div class="duplicate-name" hidden>已有同名组合 <button name="replace" value="yes">更新原组合</button></div></form>`
        : `<p class="folder-empty">点色值右侧的「＋」，就能把不同藏品的颜色拼在一起。
          ${document.querySelector(".palette-panel") ? '<button type="button" data-close>继续选色</button>' :
            `<a data-source href="${esc(first)}">去藏品取色 →</a>`}</p>`}
      <h3 class="saved-heading">已收藏</h3>
      ${saved.length ? `<ul class="saved-list">${entries}</ul>` : '<p class="folder-empty">喜欢某件藏品的配色时，点「收藏整套」即可留在这里。</p>'}`;
    updateSaveAction();
  }
  function updateSaveAction() {
    if (!state.mix.length) return;
    const conflict = state.saved.some(set => set.name === state.name.trim()) && !contains(state.mix);
    content.querySelector(".duplicate-name").hidden = !conflict;
    content.querySelector(".save-combination").textContent = conflict ? "另存一份" : "保存组合";
  }
  function open() {
    if (folder.open) return;
    notice.replaceChildren();
    folderStatus.replaceChildren();
    draw();
    folder.showModal();
    folder.scrollTop = 0;
  }
  opener.addEventListener("click", open);
  window.addEventListener("hashchange", () => { if (folder.open) folder.close(); });
  folder.addEventListener("keydown", event => event.stopPropagation());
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
    if (input.type === "number" && (!input.value || !input.validity.valid)) {
      input.value = state.mix[input.closest("li").dataset.index].weight;
      message("权重请填写 1 至 100 的整数");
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
        message("已更新原组合", {revert: true});
        return;
      }
    }
    save(state.mix, state.name.trim() || `我的配色 ${state.saved.length + 1}`);
  });
  function copySet(colors) {
    const withRatios = folder.open && folder.querySelector("[name=include-ratios]").checked;
    const ratios = proportions(colors);
    return copy(colors.map((c, i) => withRatios ? c.hex + " " + ratios[i] : c.hex).join(withRatios ? "\n" : " "));
  }
  folder.addEventListener("click", event => {
    if (event.target === folder || event.target.closest("[data-close], [data-source]")) {
      folder.close();
      return;
    }
    const button = event.target.closest("button");
    if (button?.dataset.jump) {
      folder.scrollTop = button.dataset.jump === "mix" ? 0 :
        content.querySelector(".saved-heading").offsetTop - folder.querySelector("header").offsetHeight - 8;
      return;
    }
    if (!button || !content.contains(button)) return;
    const {action, hex} = button.dataset;
    const i = Number(button.closest("li")?.dataset.index);
    const {saved, mix} = state;
    if (hex) return copy(hex);
    if (button.hasAttribute("data-copy-mix")) return copySet(mix);
    if (action === "copy") return copySet(saved[i].colors);
    if (action === "try") {
      const item = button.closest(".saved-set") ? saved[i] : {colors:mix, name:state.name || "自由拼色"};
      return window.MuseumStudio.custom(item);
    }
    const before = JSON.stringify(state);
    let focus = "";
    let info;
    if (button.hasAttribute("data-clear")) {
      state.mix = [];
      state.name = "";
      info = "已清空拼色";
    } else if (action === "delete") {
      saved.splice(i, 1);
      info = "已移除收藏";
    } else if (action === "remove") {
      mix.splice(i, 1);
      if (!mix.length) state.name = "";
      info = "已移除颜色";
    } else if (action === "load") {
      state.mix = saved[i].colors.map(c => ({...c}));
      state.name = saved[i].name.slice(0, 36);
      info = "已载入拼色";
      folder.scrollTop = 0;
    } else if (action === "up" || action === "down") {
      const to = i + (action === "up" ? -1 : 1);
      [mix[i], mix[to]] = [mix[to], mix[i]];
      focus = `.mix-row[data-index="${to}"] [data-action="${action}"]:enabled`;
    } else return;
    persist();
    draw();
    if (info) {
      undo = JSON.parse(before);
      message(info, {revert: true});
    } else {
      folderStatus.replaceChildren();
      content.querySelector(focus)?.focus({preventScroll: true});
    }
  });
  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    state = read();
    sync();
    folderStatus.replaceChildren();
    if (folder.open) draw();
  });
  sync();
  window.MuseumPaletteFolder = Object.freeze({
    add, save, copy, copySet, open, modes, strip, contains, message, validColors, proportions, esc,
    info: key => photos.get(key),
    combinations: () => [...(state.mix.length ? [{name:state.name || "自由拼色",colors:state.mix}] : []), ...state.saved]
      .map(({name,colors}) => ({name, colors:colors.map(c=>({...c}))})),
    inMix: color => state.mix.some(c => same(c, color))
  });
})();
