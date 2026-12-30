(() => {
  "use strict";

  const main = document.querySelector("#museum");
  const {byId: records, galleryOrder} = window.MuseumCollection;
  let gallery = galleryOrder;
  const narrow = window.matchMedia("(max-width: 700px)");
  const selections = new Map();
  const picks = new Map();
  const colorDrafts = new Map();
  const initial = gallery[0];
  let wallId = initial;
  let route;
  let renderVersion = 0;
  let initialRender = true;
  let highlightedId = "";
  const halls = new Map([["cabinet", "复古展厅"], ["journal", "自然手账"]]);
  const normalizeHall = value => ["notebook", "journal"].includes(value) ? "journal" : "cabinet";
  let hall = "cabinet";
  let wallKey = "";

  const singleExhibit = () => narrow.matches || hall === "journal";

  const escape = value => String(value ?? "").replace(/[&<>"']/g, char =>
    ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[char]);
  const name = record => record.name || record.latin || record.binomial || record.id;
  const latin = record => record.subtitle || record.latin || record.binomial || "";
  const safeURL = value => /^https?:\/\//i.test(String(value ?? "")) ? escape(value) : "";
  const photoSource = value => typeof value === "string" &&
    /^(?:media\/|looking\/(?:media|thumb)\/|blob:|data:image\/webp;base64,)/.test(value) ? escape(value) : "";
  const external = (url, label) => {
    const href = safeURL(url);
    return href ? `<a href="${href}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>` : "";
  };
  function sourceLink(url, fallbackLabel) {
    if (!safeURL(url)) return "";
    const host = new URL(url).hostname;
    if (host === "commons.wikimedia.org") return external(url, "摄影者发布页");
    if (host === "gbif.org" || host.endsWith(".gbif.org")) return external(url, "馆藏发布记录（GBIF）");
    return external(url, fallbackLabel);
  }

  const svg = path => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  const leftArrow = svg("m15 5-7 7 7 7");
  const rightArrow = svg("m9 5 7 7-7 7");
  function fragment(mode, id = "", photoIndex = null, {tab, scheme, count, style, scope, resume, slot} = {}) {
    const args = new URLSearchParams();
    if (id) args.set("id", id);
    if (photoIndex !== null) args.set("photo", String(photoIndex + 1));
    args.set("hall", hall);
    browseParams(args);
    if (mode === "study" && tab) args.set("tab", tab);
    if (mode === "study" && scheme) args.set("palette", scheme);
    if (mode === "study") {
      const saved=resume && colorDrafts.get(records.get(id)?.photos[photoIndex]?.key);
      if (saved) {
        for (const key of ["n","pins","style","scope","rect","lasso","slot"]) if(saved.has(key))args.set(key,saved.get(key));
        if (!scheme) {
          args.set("palette","sampled");
          if(saved.has("point"))args.set("point",saved.get("point"));
        }
      } else {
        if (count) args.set("n",count);
        if (style) args.set("style",style);
        if (scope === "detail") args.set("scope",scope);
        if (slot !== undefined) args.set("slot",slot);
      }
    }
    if (mode === "study" && (view === "gallery" || entryOrigin === "gallery")) {
      args.set("from","gallery");
    }
    return `#${mode}${args.size ? "?" + args : ""}`;
  }

  function parseRoute() {
    const [key, query] = location.hash.slice(1).split("?");
    const args = new URLSearchParams(query);
    const requestedHall = args.get("hall");
    if (requestedHall !== null) {
      applyHall(normalizeHall(requestedHall));
      if (requestedHall !== hall) {
        args.set("hall", hall);
        history.replaceState(history.state, "", `#${key}?${args}`);
      }
    }
    const mode = key === "study" ? "study" : "gallery";
    gallery = matches().map(k => holding(k).id);
    if (mode === "gallery" && !gallery.includes(wallId)) wallId = gallery[0] || initial;
    const requestedRecord = records.get(args.get("id"));
    const fallback = records.get(wallId);
    const record = requestedRecord && (mode === "study" || gallery.includes(requestedRecord.id))
      ? requestedRecord : fallback;
    wallId = record.id;

    const requestedPhoto = Number(args.get("photo")) - 1;
    const remembered = selectedPhoto(record);
    const validRequestedPhoto = Boolean(record.photos[requestedPhoto]);
    const photoIndex = validRequestedPhoto ? requestedPhoto : remembered;
    if (mode !== "gallery" || validRequestedPhoto) selections.set(record.id, photoIndex);
    return { mode, record, photoIndex };
  }

  function selectedPhoto(record) {
    return selections.get(record.id) ?? Math.max(0, record.photos.findIndex(photo => photo.hasImage));
  }

  function galleryFragment(id = wallId) {
    const href = fragment("gallery", id, selections.get(id) ?? null);
    if (hall !== "journal" || id !== wallId || view !== "entry" || entryOrigin !== "gallery") return href;
    const options = new URLSearchParams(href.split("?")[1]);
    const item = new URLSearchParams(location.hash.split("?")[1]);
    for (const key of ["palette","point","added"]) if (item.has(key)) options.set(key,item.get(key));
    return "#gallery?" + options;
  }

  function navigate(href) {
    if (location.hash === href) return;
    location.hash = href;
  }

  const itemKey = record => specimenKeys.get(record.id) || record.id;
  function observationFor(record, photo) {
    if (!photo?.hasImage || !photo.src) return "";
    const k = itemKey(record);
    const text = visitNote(k, photo.key) || record.observation;
    return text && text !== shorts[k] ? text : "";
  }

  function collectionTools(record) {
    const k = itemKey(record);
    return `<div class="item-tools">${favorite(k)}${btn('writeEntry','笔记','note',k,'plain')}</div>`;
  }

  const paperMask = photo => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(photo?.wallMask || "") ? photo.wallMask : "";
  const paperMaskNote = "展墙用轮廓遮罩隐藏底纸，近观可见完整照片。";

  function imageMarkup(photo, record, useWall = false) {
    const src = useWall ? photoSource(photo?.wallSrc || photo?.src) : photoSource(photo?.src);
    if (!src) return `<span class="externalPlate"><strong>馆方看图 ↗</strong><small>${escape(record.accession)}</small></span>`;
    const alt = `${name(record)} · ${viewName(photo, record.photos.indexOf(photo), record.photos.length)}`;
    const mask = useWall ? paperMask(photo) : "";
    const maskAttributes = mask ? ` class="paper-masked" style="--paper-mask:url(${mask})"` : "";
    return `<img src="${src}" alt="${escape(alt)}" draggable="false"${maskAttributes}>`;
  }

  const ornamentSource = "https://www.nga.gov/artworks/3304-leaf-ornament";

  function wallPhotoCredit(photo, record) {
    return `<div class="photo-credit">
      <p class="credit-by">${[photo.creator ? `${photo.creator} 摄影` : "", record.museum || record.institution].filter(Boolean).map(escape).join(" · ")}</p>
      <div class="credit-links">
        ${external(photo.source || photo.evidence, "图片出处")}
        ${external(photo.licenseURL, photo.license || "查看许可") || escape(photo.license)}
      </div>
    </div>`;
  }

  function framed(content) {
    return `<div class="frame"><div class="mat"><div class="mount">${content}</div></div></div>`;
  }

  function exhibit(id, center) {
    const record = records.get(id);
    const photoIndex = selectedPhoto(record);
    const photo = record.photos[photoIndex].hasImage
      ? record.photos[photoIndex] : record.photos.find(image => image.hasImage) || record.photos[photoIndex];
    const label = escape(name(record));
    return `<article class="group ${center ? "main" : "side"}${paperMask(photo) ? " has-mask" : ""}" data-exhibit="${escape(id)}"${highlightedId === id ? ' aria-current="true"' : ""}>
      <a class="frame-link" href="${escape(fragment("study", id, photoIndex))}" aria-label="近观${label}">
        ${framed(`<div class="photo"><span class="trim">${imageMarkup(photo, record, true)}</span></div>`)}
      </a>
      <a class="plaque" href="${escape(fragment("study", id, photoIndex))}" aria-label="查看${label}详情">
        <span class="plaque-text"><strong>${label}</strong>
        ${record.name && latin(record) ? `<i>${escape(latin(record))}</i>` : ""}</span>
        ${rightArrow.replace("<svg ", '<svg class="plaque-arrow" ')}
      </a>
      ${photo.hasImage ? `<a class="palette-preview" href="${escape(fragment("study", id, photoIndex, {tab:"colors"}))}" aria-label="看${label}的原图取色">
        ${window.MuseumPalette.preview(photo)}<span>原图取色 ${rightArrow}</span>
      </a>` : ""}
      ${collectionTools(record)}
      ${wallPhotoCredit(photo, record)}
    </article>`;
  }

  function wallNavigation(page, total, single) {
    const number = n => String(n).padStart(2, "0");
    return `<nav class="walk" aria-label="${single ? "藏品导航" : "展墙导航"}">
      <button class="arrow" type="button" data-step="-1" aria-label="${single ? "上一件藏品" : "上一面展墙"}" ${page === 1 ? "disabled" : ""}>${leftArrow}</button>
      <div class="page" aria-label="第 ${page} 页，共 ${total} 页" aria-live="polite"><strong>${number(page)}</strong><span>/</span><span>${number(total)}</span></div>
      <button class="arrow" type="button" data-step="1" aria-label="${single ? "下一件藏品" : "下一面展墙"}" ${page === total ? "disabled" : ""}>${rightArrow}</button>
    </nav>`;
  }

  function journalPage(page, total, navigationHTML) {
    const record = records.get(wallId);
    const photoIndex = selectedPhoto(record);
    const photo = record.photos[photoIndex];
    const profiles = window.FIELD_PROFILES;
    const profile = profiles[record.binomial];
    return window.renderFieldJournal({
      record: {...record, observation: observationFor(record, photo)},
      photo, photoIndex, page, total, profile, title: record.name || profile?.commonName || name(record),
      imageHTML: imageMarkup(photo, record, true), creditHTML: wallPhotoCredit(photo, record),
      navigationHTML, viewsHTML: views(record, photoIndex),
      studyHref: fragment("study", record.id, photoIndex), tools: collectionTools(record),
      escape, external
    });
  }

  function wall() {
    if (!gallery.length) {
      wallKey = "";
      main.className = hall === "journal" ? "wall journal-wall no-results" : "wall no-results";
      main.innerHTML = emptyResults();
      return;
    }
    const single = singleExhibit();
    const step = single ? 1 : 3;
    const index = gallery.indexOf(wallId);
    const pageIndex = Math.floor(index / step);
    const pages = Math.ceil(gallery.length / step);
    const wallStart = Math.floor(index / 3) * 3;
    const items = gallery.slice(wallStart, wallStart + 3);
    const newKey = JSON.stringify([hall, single, query, category, pageIndex, highlightedId,
      ...items.map(id => [id, selectedPhoto(records.get(id))]), single ? wallId : ""]);
    if (main.classList.contains("wall") && newKey === wallKey) return;
    wallKey = newKey;
    const journal = hall === "journal";
    const navigation = wallNavigation(pageIndex + 1, pages, single);
    main.className = journal ? "wall journal-wall" : "wall";
    const contents = journal ? journalPage(pageIndex + 1, pages, navigation) : `
      <div class="exhibits ${single ? "gallery-single" : "gallery-wide"}">${single
        ? exhibit(wallId, true)
        : items.map((id, position) => exhibit(id, position === 1 || items.length === 1)).join("")}</div>
      ${navigation}
      <p class="wall-hint">点画框看详情，点色条看配色</p>
      <footer><p class="frame-credit" aria-label="画框纹样出处">${external(ornamentSource, "框饰出处 · 美国国家美术馆")}</p></footer>`;
    main.innerHTML = contents;
    if (single && !journal) {
      // Keep the only pair of controls next to the frame on small screens.
      main.querySelector(".gallery-single .group").append(main.querySelector(".walk"));
    }
    main.querySelectorAll("[data-step]").forEach(button => {
      button.addEventListener("click", () => moveWall(Number(button.dataset.step)));
    });
  }

  function applyHall(nextHall) {
    hall = nextHall;
    document.body.dataset.hall = hall;
  }

  function display(nextHall, key) {
    applyHall(normalizeHall(nextHall));
    const group = matches();
    if (key && group.includes(key)) wallId = holding(key).id;
    else if (!group.includes(itemKey(records.get(wallId)))) wallId = group.length ? holding(group[0]).id : initial;
    highlightedId = wallId;
  }

  function moveWall(direction) {
    if (route.mode !== "gallery") return;
    const single = singleExhibit();
    const index = gallery.indexOf(wallId);
    const step = single ? 1 : 3;
    const nextPage = Math.floor(index / step) + direction;
    if (nextPage < 0 || nextPage * step >= gallery.length) return;
    const nextIndex = Math.min(nextPage * step + (step === 3 ? 1 : 0), gallery.length - 1);
    highlightedId = "";
    navigate(galleryFragment(gallery[nextIndex]));
  }

  function exhibitControl(id, selector) {
    if (hall === "journal") return main.querySelector("[data-exhibit]")?.querySelector(selector);
    const pane = singleExhibit() ? ".gallery-single" : ".gallery-wide";
    const exhibit = [...main.querySelectorAll(`${pane} [data-exhibit]`)].find(item => item.dataset.exhibit === id);
    return exhibit?.querySelector(selector);
  }

  function viewName(photo, index, total) {
    return photo?.view || photo?.title || (total === 1 ? "标本照片" : `照片 ${index + 1}`);
  }

  function views(record, photoIndex) {
    if (record.photos.length < 2) return "";
    const names = record.photos.map((photo, index) => viewName(photo, index, record.photos.length));
    return `<div class="viewtabs" role="group" aria-label="照片视图">${names.map((label, index) => {
      const text = names.filter(item => item === label).length > 1 ? `${label} · ${index + 1}` : label;
      return `<button type="button" data-view="${index}" aria-pressed="${photoIndex === index}">${escape(text)}</button>`;
    }).join("")}</div>`;
  }

  function photoAttribution(photo, record) {
    if (photo.credit) return photo.credit;
    const credited = [...new Set([photo.creator, photo.holder].filter(Boolean))].join(" / ");
    return credited || record.institution || record.museum || "";
  }

  function photoByline(photo, record) {
    return [photoAttribution(photo, record), photo.license].filter(Boolean).map(escape).join(" · ");
  }

  function chip(hex, label = "", index = 0, kind = "palette") {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return "";
    return `<button type="button" class="chip" data-${kind}="${index}" aria-label="${escape([label, hex, "复制色值"].filter(Boolean).join("，"))}" title="${escape(label || hex)}"><b style="background:${hex}" aria-hidden="true"></b><span>${escape(hex)}</span></button>`;
  }

  function study() {
    const { record, photoIndex } = route;
    const k = itemKey(record);
    const d = DB[k];
    const photo = record.photos[photoIndex];
    const available = Boolean(photo?.hasImage && photo.src);
    const frame = available
      ? framed(`<button class="sample" type="button" aria-label="在完整图像上取色" aria-describedby="sample-hint">${imageMarkup(photo, record)}<span class="sample-marker" aria-hidden="true" hidden></span></button>`)
      : `<section class="restricted"><h2>图片在馆方网站查看</h2><p>${escape(photo?.conditions || d.check)}</p>
        ${sourceLink(photo?.source || record.museumURL, "打开馆方记录 ↗")}</section>`;
    const palette = record.palette || [];
    const isolated = window.MuseumFinder.returning ? window.MuseumFinder.count <= 1 : (["catalog","gallery"].includes(entryOrigin) && matches().length <= 1)
      || (history.state?.origin === "favorites" && favoriteKeys().length <= 1);
    const question = observationFor(record, photo);
    const via = entryOrigin;
    const filtered = category !== "全部" || query.trim();
    const prior = via === "catalog" ? (filtered ? "结果" : "全部藏品") : via === "favorites" ? "我的收藏" : via === "palettes" ? "搭配颜色" : "";
    const origin = window.MuseumFinder.returning
      ? '<button type="button" data-return-finder>← 返回配色结果</button>'
      : prior ? btn("returnToList", "返回" + prior, "left", via, "plain")
      : `<a class="return" href="${escape(browseLink())}">← 返回${filtered ? "结果" : "藏品"}</a>`;
    const sources = [
      sourceLink(record.museumURL || record.source, "馆方记录"),
      record.museumURL && record.source !== record.museumURL ? sourceLink(record.source, "来源记录") : "",
      external(record.datasetURL, "来源数据集"), external(d.policy, "开放说明")
    ].filter(Boolean).join("");
    main.className = "study";
    const sections = [...(available ? [["colors", "配色"]] : []), ["info", "资料"], ["notes", "笔记"]];
    const tone = window.MuseumCollection.plateTone(available ? photo.key : null);
    // A long attribution should not force the photograph and tools below the fold.
    const title = name(record);
    const subtitle = record.name && title !== latin(record) ? latin(record) : "";
    const longTitle = title.replace(/[^\x00-\xff]/g, "xx").length > 14;
    const longSubtitle = subtitle.replace(/[^\x00-\xff]/g, "xx").length > 19;
    main.innerHTML = `<div class="study-toolbar">
      <div class="return-links">${origin}</div>
      <div class="step-tools" ${isolated ? "hidden" : ""}>${btn("stepRead","上一件","left","-1","plain")}${btn("stepRead","下一件","right","1","plain")}</div>
    </div>
    <div class="study-view" data-tone="${tone}">
      <header class="study-heading">
        <div>
          <h1 tabindex="-1" class="${longTitle ? "long-title" : ""}">${escape(title)}</h1>
          ${subtitle ? `<p class="binomial${longSubtitle ? " long-title" : ""}">${escape(subtitle)}</p>` : ""}
        </div>
        <div class="item-tools">${favorite(k)}</div>
      </header>
      ${frame}
      <div class="photo-tools">${views(record, photoIndex)}
      ${available ? `<p class="sample-hint" id="sample-hint">点图取色<em> · 长按细选</em><span>，也可用方向键移动，按回车取色</span></p>` : ""}
      ${available ? btn("zoom","放大与取色","zoom",k,"plain") : ""}
      ${available ? '<div id="sample-result" class="sample-result" hidden></div>' : ""}
      </div>
      <p id="copy-status" class="copy-status" role="status"></p>
      <details id="recent" class="recent" hidden><summary>最近取色</summary><div class="swatches"></div></details>
      <div class="foot">
        <div>${photo ? photoByline(photo, record) : ""}</div>
      </div>
    </div>
    <section class="study-notes">
      <div class="item-tabs" role="tablist" aria-label="藏品详情">
        ${sections.map(([id, label]) => `<button type="button" role="tab" data-tab="${id}" id="itemTab-${id}" aria-controls="itemPanel-${id}">${label}${id === "notes" ? "<span></span><small></small>" : ""}</button>`).join("")}
      </div>
      ${question ? `<aside class="observation" aria-labelledby="observationTitle">
        <div><h2 id="observationTitle">观察提示</h2>
          ${btn("writeEntry","<span>记下这一点</span>","note",k,"plain",'aria-describedby="observationText"')}</div>
        <p id="observationText">${escape(question)}</p>
      </aside>` : ""}
      <section class="object-info" role="tabpanel" id="itemPanel-info" aria-labelledby="itemTab-info" tabindex="0">
        ${shorts[k] ? `<p>${escape(shorts[k])}</p>` : ""}
        <table aria-label="藏品资料"><tbody>${facts(record)}</tbody></table>
        <div class="links">
          ${available ? `<a href="${photoSource(photo.src)}" target="_blank" rel="noopener">完整展示图</a>` : ""}
          ${sourceLink(photo?.source || photo?.evidence, "图片出处")}
          ${external(photo?.licenseURL, "查看许可")}
          ${hall === "journal" ? '<a href="journal/botanical/index.html" target="_blank" rel="noopener">页角图版出处</a>' : ""}
        </div>
        <details class="image-sources"><summary>原题、来源与图像许可 · ${escape(photo?.license)}</summary>
          <p>${escape(d.sourceTitle)}</p>
          ${d.technique ? `<p>${escape([d.culture, d.technique].filter(Boolean).join(" · "))}</p>` : ""}
          <div class="links">${sources}</div>
          ${photoLicenses(record)}
          ${d.added || shorts[k] || question ? "<p>部分中文短题、简介和观察提示由观物用 AI 辅助编写。原题和记录请查阅馆方页面。</p>" : ""}
        </details>
      </section>
      ${available ? `<section role="tabpanel" id="itemPanel-colors" aria-labelledby="itemTab-colors">
        ${window.MuseumPalette.panel(photo)}
        ${palette.length ? `<details class="curated-swatches"><summary>馆内色签 · 人工选区</summary><div class="swatches">${palette.map((color, index) =>
          chip(color.hex, [color.label, color.view, color.location].filter(Boolean).join(" · "), index)).join("")}</div></details>` : ""}
      </section>` : ""}
      <section role="tabpanel" id="itemPanel-notes" aria-labelledby="itemTab-notes">
        <label for="itemNote">写笔记</label>
        <small id="itemNoteHelp">草稿自动暂存在此浏览器，保存后可在「我的」查看。</small>
        <textarea id="itemNote" aria-describedby="${question ? 'observationText ' : ''}itemNoteHelp itemDraftStatus" maxlength="400" rows="5" placeholder="记下你注意到的细节或灵感…"></textarea>
        <div class="note-actions">
          <small id="itemDraftStatus" role="status"></small>
          <button type="button" id="retryNote" data-act="retrySave" aria-label="重试保存到本机">重试</button>
          <button type="button" id="copyDraft" hidden>复制草稿</button>
          <button type="button" id="saveItemNote">保存笔记</button>
        </div>
        <div id="itemHistory"></div>
      </section>
    </section>`;
    bindItemNotes(k, photo?.key, question);
    setupTabs();
    setupStudy(record, photo, available);
  }

  function setupTabs() {
    const tabs = [...main.querySelectorAll('[role="tab"]')];
    const params = new URLSearchParams(location.hash.split("?")[1]);
    const start = params.get("tab");
    const prompt = main.querySelector(".observation");

    // An explicit catalogue or journal link opens that exact saved example.
    // Ordinary visits always begin directly in the editable palette.
    const key=route.record.photos[route.photoIndex]?.key;
    main.dataset.colorView = key && params.get("colors")!=="raw" &&
      window.MuseumInspiration.options(key).includes(params.get("palette")) ? "source" : "raw";
    function activate(section, update = true) {
      main.dataset.section = section;
      if (prompt) {
        // Keep a single prompt (and description for the editor) with the active photo.
        const colors = section === "colors";
        if (colors) main.querySelector(".study-view").append(prompt);
        else main.querySelector(".item-tabs").after(prompt);
        prompt.querySelector("button span").textContent = colors ? "记一笔" : "记下这一点";
      }
      for (const tab of tabs) {
        const active = section === tab.dataset.tab;
        tab.setAttribute("aria-selected", active);
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
      }
      if (!update) return;
      window.MuseumPalette.sync();
      const args = new URLSearchParams(location.hash.split("?")[1]);
      args.set("tab", section);
      history.replaceState({...history.state, y:scrollY}, "", "#study?" + args);
    }
    activate(tabs.some(t => t.dataset.tab === start) ? start : tabs[0].dataset.tab,false);
    tabs.forEach((tab, i) => {
      tab.onclick = () => activate(tab.dataset.tab);
      tab.onkeydown = event => {
        const next = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:tabs.length-1}[event.key];
        if (next === undefined) return;
        event.preventDefault();
        const target = tabs[(next + tabs.length) % tabs.length];
        target.focus();
        target.click();
      };
    });
  }

  const copyHex = window.MuseumPaletteFolder.copy;

  function setupStudy(record, photo, available) {
    const sampleButton = main.querySelector(".sample");
    const marker = main.querySelector(".sample-marker");
    const result = main.querySelector("#sample-result");
    const status = main.querySelector("#copy-status");
    const recent = main.querySelector("#recent");
    const history = picks.get(record.id) || [];
    picks.set(record.id, history);
    let pixels;
    let point = history.find(item => item.photoKey === photo?.key) || { x: .5, y: .5 };
    let lastPick;
    const params = new URLSearchParams(location.hash.split("?")[1]);
    if (available && params.get("palette") === "manual") {
      const [x, y] = (params.get("point") || "").split(",").map(Number);
      if (x >= 0 && y >= 0 && x < photo.displayWidth && y < photo.displayHeight) {
        point = {x: (x + .5) / photo.displayWidth, y: (y + .5) / photo.displayHeight};
      }
    }
    const version = renderVersion;

    const drawRecent = () => {
      recent.hidden = history.length === 0;
      recent.querySelector(".swatches").innerHTML = history.map((item, index) => chip(item.hex, "", index, "pick")).join("");
      recent.querySelectorAll("[data-pick]").forEach(button => button.addEventListener("click", () => {
        copyHex(history[Number(button.dataset.pick)].hex);
      }));
    };

    function drawResult() {
      if (!result || !lastPick) return;
      result.hidden = false;
      result.innerHTML = `<span>手取色</span><b style="background:${lastPick.hex}" aria-hidden="true"></b>
        <input aria-label="取色结果" readonly value="${lastPick.hex}" size="7">
        <button type="button">复制 HEX</button><button type="button" data-mix-pick>＋ 选取此色</button>`;
      result.querySelector("[data-mix-pick]").addEventListener("click", () => {
        window.MuseumPaletteFolder.add({
          mode: "manual", weight: 10, photoKey: photo.key, hex: lastPick.hex,
          x: Math.floor(lastPick.x * photo.displayWidth), y: Math.floor(lastPick.y * photo.displayHeight)
        });
      });
      result.querySelector("button").addEventListener("click", () => copyHex(lastPick.hex));
      result.querySelector("input").addEventListener("focus", event => event.target.select());
    }

    main.querySelectorAll("[data-palette]").forEach(button => button.addEventListener("click", () => {
      copyHex(record.palette[Number(button.dataset.palette)].hex);
    }));
    drawResult();
    drawRecent();
    if (!available) return;

    const image = sampleButton.querySelector("img");
    let pixelLoading;

    function imageBounds() {
      const box = image.getBoundingClientRect();
      const naturalWidth = image.naturalWidth || photo.displayWidth;
      const naturalHeight = image.naturalHeight || photo.displayHeight;
      if (!naturalWidth || !naturalHeight || !box.width || !box.height) return null;
      const scale = Math.min(box.width / naturalWidth, box.height / naturalHeight);
      const width = naturalWidth * scale;
      const height = naturalHeight * scale;
      return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height };
    }

    function mark() {
      const bounds = imageBounds();
      if (!bounds) return;
      const box = sampleButton.getBoundingClientRect();
      marker.style.left = `${bounds.left - box.left + point.x * bounds.width}px`;
      marker.style.top = `${bounds.top - box.top + point.y * bounds.height}px`;
      const overlay = sampleButton.querySelector(".sample-overlay");
      if (overlay) overlay.hidden = true;
      marker.hidden = false;
    }

    async function getPixels() {
      if (pixels) return pixels;
      if (!pixelLoading) {
        pixelLoading = (async () => {
          const source = window.MuseumImages ? await window.MuseumImages.read(photo) : image;
          if (!source.complete && source.decode) await source.decode();
          const canvas = document.createElement("canvas");
          canvas.width = source.naturalWidth;
          canvas.height = source.naturalHeight;
          const context = canvas.getContext("2d", {willReadFrequently: true});
          context.drawImage(source, 0, 0);
          return { context, width: canvas.width, height: canvas.height };
        })();
      }
      try {
        pixels = await pixelLoading;
        return pixels;
      } catch (error) {
        pixelLoading = null;
        throw error;
      }
    }

    let sampleRequest = 0, preview;
    route.setPoint = c => {
      preview = null;
      point = {x:(c.x+.5)/photo.displayWidth, y:(c.y+.5)/photo.displayHeight};
    };
    route.readPixel = async (x,y) => {
      const {context} = await getPixels();
      const rgba = context.getImageData(x,y,1,1).data;
      return rgba[3] ? "#" + [...rgba.slice(0,3)].map(v=>v.toString(16).padStart(2,"0")).join("").toUpperCase() : null;
    };
    // A press previews the native pixels. Release to keep the colour, with
    // the same letterbox-aware coordinate conversion as a single click.
    const glass=document.createElement("span");
    glass.className="pick-glass";
    glass.hidden=true;
    glass.setAttribute("aria-hidden","true");
    sampleButton.append(glass);
    let pointer, hold, fineTouch=false;
    function magnify(event) {
      if (event.pointerId!==pointer) return;
      const bounds=imageBounds(), box=sampleButton.getBoundingClientRect();
      if(!bounds)return;
      const x=event.clientX-bounds.left,y=event.clientY-bounds.top;
      glass.hidden=x<0||x>=bounds.width||y<0||y>=bounds.height;
      if(glass.hidden)return;
      const offset=event.clientY-box.top;
      glass.style.left=Math.max(47,Math.min(box.width-47,event.clientX-box.left))+"px";
      glass.style.top=Math.max(47,Math.min(box.height-47,offset+(offset<box.height/2?84:-84)))+"px";
      glass.style.backgroundSize=bounds.width*4+"px "+bounds.height*4+"px";
      glass.style.backgroundPosition=(42-x*4)+"px "+(42-y*4)+"px";
    }
    sampleButton.addEventListener("pointerdown",event=>{
      if (!event.isPrimary||event.button!==0||main.dataset.section!=="colors"||!window.MuseumPalette.active()) return;
      glass.style.backgroundImage='url("'+image.src+'")';
      pointer=event.pointerId;
      sampleButton.setPointerCapture(pointer);
      if(event.pointerType==="touch") {
        // Let a normal swipe scroll. Only a deliberate hold takes over the drag.
        hold=setTimeout(()=>{
          if(pointer!==event.pointerId || !sampleButton.isConnected)return;
          magnify(event);
          fineTouch=!glass.hidden;
        },300);
      } else magnify(event);
    });
    sampleButton.addEventListener("pointermove",event=>{
      if(event.pointerType!=="touch" || fineTouch)magnify(event);
    });
    function stopLoupe(){
      clearTimeout(hold);
      pointer=undefined;
      glass.hidden=true;
    }
    sampleButton.addEventListener("lostpointercapture",stopLoupe);
    sampleButton.addEventListener("touchmove",event=>{
      if (event.touches.length>1 || !fineTouch) {
        fineTouch=false;
        stopLoupe();
        return;
      }
      if(event.cancelable)event.preventDefault();
    },{passive:false});
    sampleButton.addEventListener("touchend",event=>{
      if (!fineTouch)return;
      fineTouch=false;
      if(event.cancelable)event.preventDefault();
      const {clientX,clientY}=event.changedTouches[0];
      stopLoupe();
      sampleAt({clientX,clientY,pointerType:"touch",isTrusted:true});
    },{passive:false});
    sampleButton.addEventListener("touchcancel",()=>{fineTouch=false;stopLoupe()});
    sampleButton.addEventListener("contextmenu",e=>{if(fineTouch)e.preventDefault()});
    image.draggable=false;
    sampleButton.addEventListener("click",sampleAt);
    async function sampleAt(event) {
      // Opening the palette can resize the plate to make room for the loupe.
      // Read the rectangle the user actually clicked before switching tabs.
      const fromPointer = event.detail !== 0 || event.pointerType;
      const bounds = fromPointer && imageBounds();
      if (event.isTrusted && main.dataset.section !== "colors") main.querySelector("#itemTab-colors").click();
      if (fromPointer) {
        if (!bounds) return;
        const x = (event.clientX - bounds.left) / bounds.width;
        const y = (event.clientY - bounds.top) / bounds.height;
        if (x < 0 || x >= 1 || y < 0 || y >= 1) {
          status.textContent = "请在照片画幅内取色。";
          return;
        }
        point = { x, y };
      }
      preview=null;
      mark();
      const sampledPoint = point;
      const request = ++sampleRequest;
      try {
        const { width, height } = await getPixels();
        const x = Math.min(width - 1, Math.floor(sampledPoint.x * width));
        const y = Math.min(height - 1, Math.floor(sampledPoint.y * height));
        const hex = await route.readPixel(x,y);
        if (version !== renderVersion || request !== sampleRequest) return;
        if (!hex) {
          status.textContent = "此处为透明像素，请选择照片内的其他位置。";
          return;
        }
        lastPick = { ...sampledPoint, hex, photoKey: photo.key };
        history.unshift(lastPick);
        if (history.length > 8) history.length = 8;
        status.textContent = "";
        if (!window.MuseumPalette.manual(x,y,hex,!event.isTrusted && params.get("palette")==="manual"))drawResult();
        drawRecent();
      } catch {
        if (version === renderVersion && request === sampleRequest) status.textContent = "暂时无法读取这张照片的像素，请重新取色。";
      }
    }

    const clamp = value => Math.max(0, Math.min(.99999, value));
    function startPreview() {
      preview ||= {point, hidden:marker.hidden,overlay:sampleButton.querySelector(".sample-overlay")?.hidden};
    }
    sampleButton.addEventListener("keydown", event => {
      const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
      const direction = directions[event.key];
      if (!direction) return;
      event.preventDefault();
      if (main.dataset.section !== "colors") main.querySelector("#itemTab-colors").click();
      startPreview();
      const step = event.shiftKey ? .08 : .015;
      point = { x: clamp(point.x + direction[0] * step), y: clamp(point.y + direction[1] * step) };
      mark();
    });
    sampleButton.addEventListener("focus", () => {
      if(sampleButton.matches(":focus-visible")){startPreview();mark()}
    });
    sampleButton.addEventListener("blur",()=>{
      if(!preview)return;
      point=preview.point;
      marker.hidden=preview.hidden;
      if(!marker.hidden)mark();
      const overlay=sampleButton.querySelector(".sample-overlay");
      if(overlay)overlay.hidden=preview.overlay;
      preview=null;
    });
    if (params.get("palette") === "manual") sampleButton.click();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => {
        if (!marker.hidden) mark();
      });
      observer.observe(sampleButton);
      cleanup = () => observer.disconnect();
    }
  }

  function facts(record) {
    const family = [record.familyZh, record.family].filter(Boolean).join(" ");
    const fields = record.fields || [
      ["类别", record.category],
      ["学名", record.latin],
      ["科", family],
      ["属", record.genus],
      ["性别", record.sex],
      ["馆藏机构", record.museum || record.institution],
      [record.idType || "记录编号", record.accession],
      ["馆方名称", record.originalName && record.originalName !== latin(record) ? record.originalName : ""],
      ["采集地", record.locality || record.country]
    ];
    return fields.filter(([label, value]) => value && label !== "原题").map(([label, value]) =>
      `<tr><th scope="row">${escape(label)}</th><td>${escape(value)}</td></tr>`).join("");
  }

  function photoLicenses(record, noticeConditions) {
    return record.photos.map((photo, index) => {
      const label = viewName(photo, index, record.photos.length);
      const links = [
        external(photo.originalURL, "查看原图"),
        sourceLink(photo.source, "图片出处"),
        photo.evidence !== photo.source && photo.evidence !== photo.licenseURL ? external(photo.evidence, "出处依据") : "",
        external(photo.licenseURL, photo.license || "查看许可")
      ].filter(Boolean).join("");
      return `<div class="license-item"><h3>${escape(label)}</h3>
        ${photoAttribution(photo, record) ? `<p>署名：${escape(photoAttribution(photo, record))}</p>` : ""}
        ${photo.conditions && photo.conditions !== noticeConditions ? `<p>${escape(photo.conditions)}</p>` : ""}
        ${photo.hasImage && photo.note && photo.note !== photo.conditions ? `<p>${escape(photo.note)}</p>` : ""}
        ${photo.hasImage && photo.displayTreatment ? `<p>展示处理：${escape(photo.displayTreatment)}。展示图沿用原图许可。</p>` : ""}
        ${photo.hasImage && photo.wallCropped && photo.wallTreatment ? `<p>${escape(photo.wallTreatment)}。</p>` : ""}
        ${paperMask(photo) ? `<p>${paperMaskNote}</p>` : ""}
        <div class="links">${links}${!photo.licenseURL && photo.license ? escape(photo.license) : ""}</div>
      </div>`;
    }).join("");
  }

  let cleanup = () => {};

  function leave() {
    ++renderVersion;
    cleanup();
    cleanup = () => {};
    main.hidden = true;
    main.replaceChildren();
    main.className = "";
    document.body.classList.remove("journal-open");
  }

  function render(restoreFocus = true) {
    ++renderVersion;
    cleanup();
    cleanup = () => {};
    const previous = route;
    const {step, view: photoView} = document.activeElement?.dataset || {};
    route = parseRoute();
    const isGallery = route.mode === "gallery";
    main.hidden = false;
    document.body.classList.toggle("journal-open", hall === "journal");
    document.title = (isGallery ? halls.get(hall) : name(route.record)) + " · 观物";
    if (isGallery) {
      if (previous?.mode === "study") highlightedId = wallId;
      wall();
      refreshFavorites();
    } else {
      readingKey = itemKey(route.record);
      study();
    }
    const release = window.MuseumPalette.mount(route);
    if (release) {
      const cleanView = cleanup;
      cleanup = () => { cleanView(); release(); };
    }
    // On the first render a grid selection needs focus, a direct link can keep browser focus.
    if (restoreFocus && (!initialRender || (!isGallery && !routing))) {
      let target;
      if (isGallery && previous?.mode === "gallery" && step) {
        target = main.querySelector(`[data-step="${step}"]:not(:disabled)`) || main.querySelector("[data-step]:not(:disabled)");
      } else if (isGallery && previous?.mode === "study") {
        target = exhibitControl(wallId, ".frame-link");
      } else if (route.mode === previous?.mode && photoView !== undefined) {
        target = main.querySelector(`[data-view="${route.photoIndex}"]`);
      }
      if (!isGallery || previous?.mode !== "gallery" || hall === "journal") window.scrollTo(0, 0);
      (target || main.querySelector("h1"))?.focus({preventScroll: true});
    }
    initialRender = false;
  }

  // A chosen scheme can be applied to another photo. Coordinates and manual
  // samples always belong to the original image.
  function viewOptions() {
    if (route.mode !== "study") return {};
    const tab = main.dataset.section;
    const scheme = tab === "colors" && main.dataset.colorView === "source"
      ? window.MuseumPalette.study()?.mode : undefined;
    const count = tab==="colors" && !scheme ? window.MuseumPalette.study()?.count : 0;
    // Stepping between photos can resume a draft. An explicit source or
    // share link always uses the selection encoded by the sender instead.
    const draft=window.MuseumPalette.snapshot();
    if (draft && !scheme) colorDrafts.set(route.record.photos[route.photoIndex].key,draft);
    return {tab,scheme,count,style:tab==="colors" && !scheme && draft?.get("style"),resume:true};
  }

  window.MuseumHall = { render, leave, galleryFragment, display, viewOptions,
    currentKey: () => itemKey(records.get(wallId)),
    selected: k => {
      const record = holding(k);
      return record.photos[selectedPhoto(record)];
    },
    itemLink: (k, options = {}) => {
      const record=holding(k);
      const index=options.resume ? selectedPhoto(record) : Math.max(0,record.photos.findIndex(p=>p.key===options.photoKey));
      return fragment("study",record.id,index,options);
    }
  };
  // Only populated exhibition walls change layout here. Keep the colour
  // suggestions in an empty gallery and the current tools in a detail view.
  narrow.addEventListener("change", () => {
    if (!main.hidden && route?.mode === "gallery" && gallery.length) render(false);
  });
  main.addEventListener("click", event => {
    const button = event.target.closest("button[data-view]");
    if (!button) return;
    const view = Number(button.dataset.view);
    if (view !== route.photoIndex && route.record.photos[view]) {
      const href = fragment(route.mode, route.record.id, view, viewOptions());
      history[window.MuseumFinder.returning ? "replaceState" : "pushState"]({...history.state, y: 0}, "", href);
      render();
    }
  });
  document.addEventListener("keydown", event => {
    if (main.hidden || !route || document.querySelector("dialog[open]")) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest("input,textarea,select,[contenteditable]")) return;
    if (event.key === "Escape" && route.mode !== "gallery") {
      event.preventDefault();
      const back = main.querySelector(".return-links > :first-child");
      if (back) back.click();
    }
    if (route.mode === "gallery" && gallery.length && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
      event.preventDefault();
      moveWall(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
})();
