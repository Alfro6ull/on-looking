(() => {
  "use strict";
  const folder = window.MuseumPaletteFolder;
  const lib = window.MuseumInspiration;
  const roles = ["主色", "辅色", "点缀"];
  const labels = lib.names;
  const schemeOptions = key => lib.options(key).map(style => {
    const option = lib.palette(key, style);
    const title = option.source + " · " + option.title;
    return `<button type="button" data-mode="${style}" title="${folder.esc(title)}"
      aria-label="切换到${labels[style]}，${folder.esc(title)}">
      ${folder.strip(option.colors)}<span>${labels[style]}</span>
    </button>`;
  }).join("");
  const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  const bookmark = icon("M5 3h14v18l-7-5-7 5Z");
  const duplicate = icon("M9 8h11v13H9zM6 16H4V3h11v2");
  const add = icon("M4 12h16M12 4v16");
  const check = icon("m4 12 5 5L20 6");
  let mode = "native";
  let current;

  function preview(photo) {
    if (!window.FIELD_SWATCHES[photo.key]) return "";
    return folder.strip(window.MuseumColors.scheme(photo.key, "native"));
  }
  function panel(photo, studyHref = "") {
    const data = window.FIELD_SWATCHES[photo?.key];
    if (!data) return "";
    return `<section class="palette-panel ${studyHref ? "journal-palette" : ""}" aria-labelledby="palette-title">
      <details class="all-samples" open>
        <summary>原图五色</summary>
        <p class="sample-method">${data.picked ? "手选取样点" : "算法自动选点"} · 点色块查看原图位置并复制色值</p>
        <div class="journal-swatches">${data.points.map(([hex], i) =>
          `<div><button type="button" data-sample="${i}" aria-label="定位并复制原色 ${hex}"><span class="journal-ink" style="--ink:${hex}"></span><code>${hex}</code></button>
            <button type="button" data-extra="${i}"></button></div>`).join("")}
        </div>
        <div class="raw-actions">
          <button type="button" data-save-raw>收藏五色</button>
          <button type="button" data-copy-raw>复制五色</button>
          <button type="button" data-try-raw>五色试色</button>
        </div>
      </details>
      <div class="journal-palette-heading"><h2 id="palette-title">配色方案</h2>
        ${studyHref ? `<a href="${studyHref}&amp;tab=colors">近观取色 ${icon("m9 5 7 7-7 7")}</a>` : ""}
      </div>
      <div class="scheme-options" role="group" aria-label="切换配色方案">${schemeOptions(photo.key)}</div>
      <div class="palette-details"><p class="palette-origin" aria-live="polite"></p>
      <div class="palette-scheme"></div>
      <div class="palette-actions">
        <button type="button" class="palette-save"></button>
        <button type="button" class="palette-copy">复制色值</button>
        <button type="button" data-try aria-haspopup="dialog">试色</button>
        <button type="button" data-tools aria-expanded="false" aria-controls="schemeTools">更多 ${icon("m6 9 6 6 6-6")}</button>
      </div>
      <div id="schemeTools" class="try-bar" hidden>
        <button type="button" data-loom-here aria-haspopup="dialog">制作纹样</button>
        <button type="button" data-akin>找相似配色</button>
        <button type="button" data-share>复制分享链接</button>
      </div>
      <div class="palette-more">
        <button type="button" data-folder></button>
        <button type="button" data-add-set></button>
      </div>
      </div>
    </section>`;
  }

  function sync() {
    if (!current) return;
    const {panel, colors, samples} = current;
    const saved = folder.contains(colors);
    const raw = panel.closest(".study")?.dataset.colorView === "raw";
    const selection = raw ? samples : colors;
    const picked = folder.selected();
    const included = selection.every(folder.inMix);
    const desk = panel.querySelector("[data-folder]");
    const borrow=picked.length===2;
    const text = borrow ? "去借第三色" : picked.length===1 ? "再借一色" :
      picked.length ? `搭配 ${picked.length} 色` : "用前两色借色";
    desk.innerHTML = (picked.length ? folder.strip(picked) : "") + text + icon("m9 5 7 7-7 7");
    panel.classList.toggle("ready-to-borrow",borrow);
    desk.setAttribute("aria-label",text);
    const bulk = panel.querySelector("[data-add-set]");
    bulk.innerHTML = included ? check + "搭配已选颜色" : add + (raw ? "选全部五色" : "选全部三色");
    bulk.hidden = included;
    bulk.title = included ? "搭配颜色" : "保留已选颜色，加入这" + selection.length + "色并打开搭配页面";
    panel.querySelector("[data-save-raw]").textContent = folder.contains(samples) ? "查看已收藏" : "收藏五色";
    panel.querySelector(".palette-save").innerHTML = saved ? check + "查看已收藏" : bookmark + "收藏整套";
    for (const button of panel.querySelectorAll(".palette-row [data-add], .journal-swatches [data-extra]")) {
      const color = button.hasAttribute("data-add") ? colors[button.dataset.add] : samples[button.dataset.extra];
      const included = folder.inMix(color);
      button.innerHTML = included ? check + "已选" : add + "选色";
      button.setAttribute("aria-pressed", included);
      button.title = included ? `取消选择 ${color.hex}` : `选取 ${color.hex}`;
      button.setAttribute("aria-label", button.title);
    }
  }
  document.addEventListener("palettechange", sync);

  function draw() {
    const {panel, photo} = current;
    const entry = lib.palette(photo.key, mode);
    const colors = current.colors = entry.colors;
    for (const b of panel.querySelectorAll("[data-mode]")) {
      b.setAttribute("aria-pressed", b.dataset.mode === mode);
    }
    const description = {
      native: "取自原图五色的前三色",
      subject: window.COLOR_STUDIES[photo.key]?.tonal ? "按明暗层次取色" : "综合画面面积和色彩对比取色",
      detail: "取自图中一处色彩有变化的局部"
    };
    current.caption = description[mode] || (entry.source + " · " + entry.title);
    panel.querySelector(".palette-origin").textContent = current.caption;
    panel.querySelector(".palette-scheme").innerHTML = `<div class="palette-strip">${colors.map(({hex, weight}, i) =>
      `<button type="button" data-point="${i}" style="background:${hex};flex:${weight}" aria-label="查看${roles[i]}来源"></button>`).join("")}</div>
      ${colors.map(({hex, weight}, i) => `<div class="palette-row">
        <button type="button" data-point="${i}" title="查看颜色来源" aria-label="查看${roles[i]}来源">
          <i style="background:${hex}"></i>${roles[i]}${colors[i].added ? '<small class="added-tag">加色</small>' : ""}<span>${weight}%</span>
        </button>
        <button type="button" data-copy="${i}" aria-label="复制${roles[i]} ${hex}"><code>${hex}</code>${duplicate}</button>
        <button type="button" data-add="${i}"></button>
      </div>`).join("")}`;
    sync();
  }

  function journalLinks(panel, params) {
    const args = new URLSearchParams(params);
    args.set("from","gallery");
    for (const a of panel.querySelectorAll(".journal-palette-heading a, .journal-specimen .frame-link")) {
      args.set("tab", a.classList.contains("frame-link") ? "info" : "colors");
      a.href = "#study?" + args;
    }
  }
  function syncLink(selectedMode, point) {
    const {route, panel} = current;
    const args = new URLSearchParams(location.hash.split("?")[1]);
    args.set("hall", document.body.dataset.hall);
    args.set("id", route.record.id);
    args.set("photo", route.photoIndex + 1);
    args.set("palette", selectedMode);
    if (route.mode === "study") args.set("colors", panel.closest(".study").dataset.colorView);
    if (point?.added) args.set("added","1");
    else args.delete("added");
    if (point && !point.added) args.set("point", [point.x, point.y].join(","));
    else args.delete("point");
    history.replaceState(history.state, "", `#${route.mode}?${args}`);
    if (route.mode === "gallery") journalLinks(panel,args);
  }

  function manual(x, y) {
    if (!current) return;
    current.reset();
    syncLink("manual", {x, y});
  }

  function mount(route) {
    const photo = route.record.photos[route.photoIndex];
    const mainPanel = document.querySelector("#museum .palette-panel");
    if (!mainPanel || !photo) return;
    // On an open double-page spread keep the artwork by the specimen and
    // move the working color list beneath the observation notes.
    const panel = mainPanel.closest(".journal-spread") || mainPanel;
    const details = mainPanel.querySelector(".palette-details");
    const right = panel.querySelector(".journal-right-inner");
    const spread = matchMedia("(min-width:941px)");
    function placeDetails() {
      const split = !!right && spread.matches;
      details.classList.toggle("palette-panel", split);
      (split ? right : mainPanel).append(details);
    }
    if (right) {
      placeDetails();
      spread.addEventListener("change",placeDetails);
    }
    const image = document.querySelector(".sample img, .journal-mount img");
    const holder = image.parentElement;
    const params = new URLSearchParams(location.hash.split("?")[1]);
    const sourceMode = params.get("palette");
    mode = lib.options(photo.key).includes(sourceMode) ? sourceMode : "native";
    const data = window.FIELD_SWATCHES[photo.key];
    const samples = data.points.map(([hex, x, y]) => ({hex, x, y, mode: "native", raw:true, photoKey: photo.key, weight: 20}));
    current = {photo, panel, samples, route, reset, mark};
    draw();
    const overlay = document.createElement("span");
    overlay.className = "sample-overlay";
    overlay.setAttribute("aria-hidden", "true");
    holder.append(overlay);
    const [l, t, r, b] = (holder.classList.contains("journal-mount") && data.crop) || [0, 0, 1, 1];
    function dot({x, y, hex}) {
      const left = ((x + .5) / photo.displayWidth - l) / (r - l);
      const top = ((y + .5) / photo.displayHeight - t) / (b - t);
      return `<i style="left:${100 * left}%;top:${100 * top}%;--point:${hex}"></i>`;
    }
    // The image is letterboxed, and the journal can use a cropped plate.
    function fit() {
      if (!image.naturalWidth) return;
      const scale = Math.min(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight);
      overlay.style.width = image.naturalWidth * scale + "px";
      overlay.style.height = image.naturalHeight * scale + "px";
    }
    const observer = new ResizeObserver(fit);
    observer.observe(image);
    image.addEventListener("load", fit);
    fit();

    function reset(index = -1, explicit = false) {
      panel.querySelectorAll("[data-point]").forEach(button => {
        button.setAttribute("aria-pressed", !explicit && Number(button.dataset.point) === index);
      });
      const origin = panel.querySelector(".palette-origin");
      const selected = explicit ? samples[index] : current.colors[index];
      const point = selected && samples.find(p => p.x === selected.x && p.y === selected.y) || (selected && !selected.added ? selected : null);
      origin.classList.toggle("with-locator", !!selected);
      if (!point) {
        if (selected?.added) origin.innerHTML = `<span>${lib.palette(photo.key, mode).source} · 加色 ${selected.hex}<small>为这套配色新增，照片中没有取样点。</small></span><button type="button" data-reset-point aria-label="收起来源">×</button>`;
        else origin.textContent = current.caption;
        return;
      }
      const scale = Math.min(88 / photo.displayWidth, 56 / photo.displayHeight);
      const left = (point.x + .5) / photo.displayWidth;
      const top = (point.y + .5) / photo.displayHeight;
      const entry = lib.palette(photo.key, mode);
      const kind = explicit || entry.original ? "原图色值" : entry.source === "手调配色" ? "手调参考色" : "算法参考色";
      origin.innerHTML = `<span class="photo-locator" style="width:${photo.displayWidth * scale}px;height:${photo.displayHeight * scale}px">
        <img alt="" src="${photo.src}"><i style="left:${left * 100}%;top:${top * 100}%"></i></span>
        <span>${kind} ${point.hex}<small>取样点 (${point.x}, ${point.y})</small></span>
        <button type="button" data-reset-point aria-label="关闭取样定位">×</button>`;
    }
    function mark(index = -1, explicit = false) {
      const point = (explicit ? samples : current.colors)[index];
      overlay.innerHTML = point ? point.added ? "" : dot(point) :
        current.colors.filter(c=>!c.added).map(c => dot(samples.find(p=>p.x===c.x && p.y===c.y)||c)).join("");
      overlay.classList.toggle("isolated", !!point);
      overlay.hidden = !!point?.added || (!point && route.mode === "study" && !(["subject","detail"].includes(mode) && panel.closest(".study")?.dataset.colorView === "schemes"));
      reset(index,explicit);
      const marker = holder.querySelector(".sample-marker");
      if (marker) marker.hidden = true;
      const result = document.querySelector("#sample-result");
      if (result) result.hidden = true;
    }
    const [x, y] = (params.get("point") || "").split(",").map(Number);
    if (sourceMode !== "manual") {
      const idx = current.colors.findIndex(p => params.has("added") ? p.added : p.x === x && p.y === y);
      if (idx < 0 && params.has("point")) mark(samples.findIndex(p=>p.x===x && p.y===y),true);
      else mark(idx);
    } else overlay.hidden = true;
    if (route.mode === "gallery" && sourceMode) {
      const dest = new URLSearchParams(params);
      dest.set("id",route.record.id);
      dest.set("hall","journal");
      dest.set("photo",route.photoIndex + 1);
      journalLinks(panel,dest);
    }

    const click = event => {
      const button = event.target.closest("button");
      if (!button?.closest(".palette-panel")) return;
      const {colors} = current;
      const {mode: style, point, copy, add, sample, extra} = button.dataset;
      const name = folder.info(photo.key).name;
      if (button.hasAttribute("data-tools")) {
        const tools = panel.querySelector("#schemeTools");
        tools.hidden = !tools.hidden;
        button.setAttribute("aria-expanded", !tools.hidden);
        return;
      }
      if (button.hasAttribute("data-add-set")) {
        const raw = panel.closest(".study")?.dataset.colorView === "raw";
        const set=raw ? samples : colors;
        if(set.every(folder.inMix)) return folder.open();
        return folder.addSet(set);
      }
      if (button.hasAttribute("data-save-raw")) return folder.save(samples, name + " · 原图五色");
      if (button.hasAttribute("data-copy-raw")) return folder.copySet(samples);
      if (button.hasAttribute("data-try-raw")) return window.MuseumStudio.custom({colors:samples, name});
      if (style || button.hasAttribute("data-reset-point")) {
        if (style) {
          mode = style;
          draw();
          panel.querySelector('[data-mode="'+style+'"]').focus({preventScroll:true});
        }
        mark();
        syncLink(mode);
      } else if (point !== undefined) {
        const index = button.getAttribute("aria-pressed") === "true" ? -1 : Number(point);
        mark(index);
        syncLink(mode,colors[index]);
      } else if (copy !== undefined) folder.copy(colors[copy].hex);
      else if (add !== undefined) folder.toggle(colors[add]);
      else if (sample !== undefined) {
        mark(Number(sample),true);
        syncLink(mode, samples[sample]);
        folder.copy(samples[sample].hex);
      } else if (extra !== undefined) folder.toggle(samples[extra]);
      else if (button.hasAttribute("data-loom-here")) window.MuseumLoom.open({key:photo.key,colors});
      else if (button.hasAttribute("data-try")) window.MuseumStudio.open(photo.key,mode);
      else if (button.hasAttribute("data-akin")) window.MuseumFinder.similar(lib.palette(photo.key,mode));
      else if (button.hasAttribute("data-share")) {
        const url = new URL(location.href);
        url.hash = "study?" + new URLSearchParams({id:route.record.id, photo:route.photoIndex+1, hall:document.body.dataset.hall, palette:mode});
        folder.copy(url.href);
      }
      else if (button.matches(".palette-save")) folder.save(colors);
      else if (button.matches(".palette-copy")) folder.copySet(colors);
      else if (button.matches("[data-folder]")) {
        if (folder.selected().length) return folder.open();
        const raw = panel.closest(".study")?.dataset.colorView === "raw";
        folder.addSet((raw ? samples : colors).slice(0,2));
      }
    };
    panel.addEventListener("click", click);
    if (params.has("print")) setTimeout(() => {
      if (current?.panel === panel) window.MuseumStudio.restore(params);
    },0);
    return () => {
      if (right) {
        spread.removeEventListener("change",placeDetails);
        details.classList.remove("palette-panel");
        mainPanel.append(details);
      }
      panel.removeEventListener("click", click);
      observer.disconnect();
      image.removeEventListener("load", fit);
      overlay.remove();
      current = null;
    };
  }
  window.MuseumPalette = Object.freeze({mount, preview, panel, manual,
    sync, changeView: () => current?.mark(), study: () => current?.route.mode==="study" ? {key:current.photo.key,colors:current.colors,mode} : null
  });
})();
