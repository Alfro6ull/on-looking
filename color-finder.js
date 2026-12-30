// Discover individual palettes; grouping is strictly a presentation step.
(() => {
  "use strict";
  const lib = window.MuseumInspiration;
  const folder = window.MuseumPaletteFolder;
  const {esc} = folder;
  const groups = {place:"自然意境", mood:"情绪与气质", tone:"色彩特征"};
  const filters = Object.fromEntries(Object.keys(lib.groups).map(key => [key,new Set()]));
  const wingGroups = window.MuseumColorDirectory.groups;
  const hues = new Map(wingGroups.map(([id,name,color]) => [name,{id,color}]));
  // The three-colour previews distinguish orange-red from red and orange.
  hues.set("橘红",{color:"#d65631"});
  const colorNames = [...hues.keys()].sort((a,b) => b.length - a.length);
  const {records, categories} = window.MuseumCollection;
  const archive = document.createElement("dialog");
  archive.className = "color-finder";
  archive.setAttribute("aria-labelledby","finder-title");
  const q = selector => archive.querySelector(selector);
  const pageSize = 12;
  let catalog, results, cards, limit, special, lastOpened;
  const trail = [];
  const imageHues = new Set();
  let source = "all";
  const chosen = new Map();
  function index() {
    const rows = [];
    for (const [i,record] of records.entries()) {
      for (const photo of record.photos) {
        if (!photo.hasImage || !window.FIELD_SWATCHES[photo.key]) continue;
        for (const p of lib.browse(photo.key)) {
          rows.push({p,record,photo,wings:(window.MuseumImageColors || window.VERIFIED_WING_COLORS)[photo.key] || [],
            rank:i * 2 + (p.mode === "subject" ? 0 : 1)});
        }
      }
    }
    return rows.sort((a,b) => a.rank-b.rank);
  }
  const button = (data,value,label) => `<button type="button" data-${data}="${value}" aria-pressed="false">${label}</button>`;
  function colorGroup(image) {
    const label = image ? "图片" : "色卡";
    const items = [...hues].map(([name,{id,color}]) => {
      const i = lib.groups.hue.indexOf(name);
      if (image ? !id : i < 0) return "";
      const attr = image ? `data-wing="${id}"` : `data-filter="hue-${i}"`;
      return `<button type="button" ${attr} aria-pressed="false" aria-label="${label}含${name}"><i style="background:${color}"></i>${name}</button>`;
    }).join("");
    return `<fieldset class="${image ? "by-wing" : "by-card"}">
      <legend><span>${label}颜色</span><small>${image ? "看藏品原图" : "看三色预览"}</small>
        <button type="button" data-relax="${image ? "image" : "hue"}" aria-label="清除${label}颜色" hidden>清除</button>
      </legend>
      <div>${items}</div></fieldset>`;
  }
  archive.innerHTML = `<section class="finder-sheet">
    <header class="folio-bar">
      <h2 id="finder-title">找配色</h2>
      <button data-random class="folio-primary"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h3c5 0 6 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 3-2 4-4m4-7c1-2 2-3 4-3h3m-4-4 4 4-4 4"/></svg>随机一套</button>
      <button data-folder>搭配颜色</button>
      <button class="folio-close" data-close aria-label="关闭找配色" autofocus>×</button>
    </header>
    <div class="finder-body">
      <aside class="finder-filters">
        <div class="applied-filters" role="group" aria-label="已选条件"></div>
        <input class="finder-search" type="search" maxlength="150" autocomplete="off" aria-label="搜索藏品、作者或馆藏号" placeholder="搜索藏品、作者或馆藏号">
        <div class="mobile-choices" hidden></div>
        <div class="finder-tabs">
          ${button("tab","wings","按颜色找")}${button("tab","moods","按灵感找")}
        </div>
        <div class="by-color">
          ${colorGroup(true)}${colorGroup(false)}
          <p>同组符合一种即可，两组须同时符合。</p>
        </div>
        <div class="by-mood">
          <p>同类任选，跨类同时满足</p>
          ${Object.entries(groups).map(([g,label])=>`<fieldset><legend>${label}</legend><div>
            ${lib.groups[g].map((tag,i)=>button("filter",g+"-"+i,tag)).join("")}</div></fieldset>`).join("")}
        </div>
        <fieldset class="finder-category"><legend>藏品类别</legend><div>
          ${categories.map(cat => button("subject",cat,cat)).join("")}
        </div></fieldset>
        <div class="filter-foot"><button data-clear>清空筛选</button><button data-done class="folio-primary">查看结果</button></div>
      </aside>
      <main class="finder-content">
        <div class="finder-tools"><button data-toggle>筛选</button>
          <div class="source-switch" role="group" aria-label="配色来源"><span>配色来源</span>${button("source","all","全部")}${button("source","real","原图取色")}${button("source","art","艺术衍生")}</div>
          <button data-clear>清空</button>
        </div>
        <div class="selection-line"></div>
        <div class="finder-summary" role="status"></div>
        <div class="finder-scroll"><div class="empty-guide"></div><ul class="folio-list"></ul>
          <button data-more>查看更多</button>
        </div>
      </main>
    </div>
    <div class="finder-status" role="status"></div>
  </section>`;
  let tab = "wings", picking = false;
  const finderInput = q(".finder-search");
  let lastScope, subject = "全部", fromColorQuery = false;
  function searchChanged() {
    trail.length = 0;
    special = lastOpened = null;
    chosen.clear();
    render();
  }
  finderInput.addEventListener("input", event => {
    if (!event.isComposing) searchChanged();
  });
  finderInput.addEventListener("compositionend", searchChanged);
  const list = q(".folio-list");
  const scroll = q(".finder-scroll");
  // A closed dialog or the mobile filter sheet hides the scroll container.
  // Browsers ignore scrollTop writes until the results have a layout again.
  let pendingTop = null;
  function applyScrollPosition() {
    if (pendingTop === null || !scroll.clientHeight) return;
    scroll.scrollTop = pendingTop;
    pendingTop = null;
  }
  function setFilterOpen(open) {
    archive.classList.toggle("show-filters", open);
    if (!open) applyScrollPosition();
    q("[data-toggle]").setAttribute("aria-expanded",open);
    if (open) q("[data-tab][aria-pressed=true]").focus();
    else if (q("[data-toggle]").offsetWidth) q("[data-toggle]").focus();
  }
  function reset() {
    fromColorQuery = false;
    for (const values of Object.values(filters)) values.clear();
    source = "all";
    imageHues.clear();
    subject = "全部";
    finderInput.value = "";
    trail.length = 0;
    special = null;
    chosen.clear();
  }
  function selectFilters() {
    q(".by-color").hidden = tab !== "wings";
    q(".by-mood").hidden = tab !== "moods";
    for (const [key,values,label] of [["image",imageHues,"图片"],["hue",filters.hue,"色卡"]]) {
      const clear = q(`.by-color [data-relax="${key}"]`);
      clear.hidden = !values.size;
      clear.parentElement.querySelector("span").textContent = values.size === 1 ? groupName(key) : label+"颜色";
    }
    const tags = [];
    if (subject !== "全部") tags.push(`<button data-subject="全部" aria-label="移除${subject}筛选">${subject} ×</button>`);
    if (finderInput.value.trim()) tags.push(`<button data-reset-search aria-label="移除关键词${esc(finderInput.value)}">${esc(finderInput.value)} ×</button>`);
    for (const b of archive.querySelectorAll(".by-wing [data-wing]")) {
      const on = imageHues.has(b.dataset.wing);
      b.setAttribute("aria-pressed",on);
      if (on) tags.push(`<button data-wing="${b.dataset.wing}" aria-label="移除图片含${b.textContent}">图片含${b.textContent} ×</button>`);
    }
    for (const b of archive.querySelectorAll("fieldset [data-filter]")) {
      const [g,i] = b.dataset.filter.split("-");
      const active = filters[g].has(lib.groups[g][i]);
      b.setAttribute("aria-pressed",active);
      const label = b.getAttribute("aria-label") || b.textContent;
      if (active) tags.push(`<button data-filter="${g}-${i}" aria-label="移除${label}">${label} ×</button>`);
    }
    for (const [attr,value] of Object.entries({tab,source,subject})) {
      archive.querySelectorAll(".finder-tabs [data-"+attr+"], .finder-category [data-"+attr+"], .source-switch [data-"+attr+"]").forEach(b => b.setAttribute("aria-pressed",b.dataset[attr]===value));
    }
    const inside = q(".applied-filters");
    inside.innerHTML = (source==="all"?"":`<button data-source="all" aria-label="移除配色来源">${source==="real"?"原图取色":"艺术衍生"} ×</button>`) + tags.join("");
    if (!inside.childElementCount) inside.textContent = "颜色、灵感和类别可以一起选";
    q(".selection-line").innerHTML = tags.join("");
    q(".selection-line").hidden = !tags.length;
    q("[data-toggle]").textContent = tags.length ? "筛选 "+tags.length : "筛选";
    archive.querySelectorAll("[data-clear]").forEach(b => b.disabled = !tags.length && source==="all" && !special);
  }
  function groupName(key) {
    if (key === "image") return "图片含" + wingGroups.filter(([id]) => imageHues.has(id)).map(([,name]) => name).join("或");
    if (key === "hue") return "色卡含" + [...filters.hue].join("或");
    return groups[key];
  }
  function missingGroups({p,wings}) {
    const missing = lib.missing(p,filters);
    if (imageHues.size && !wings.some(hue => imageHues.has(hue))) missing.push("image");
    return missing;
  }
  function matchesSource(p) {
    return source === "all" || (source === "real") === p.original;
  }
  // Only offer a reinterpretation after text search has failed. A colour in a
  // name (蓝宝石, 蓝铜矿) must never silently change the catalogue query.
  function colorQuery(text,scope) {
    const raw = text.trim();
    const hue = colorNames.find(name => raw.startsWith(name) || raw.endsWith(name+"色"));
    if (!hue) return null;
    const keyword = (raw.startsWith(hue)
      ? raw.slice(hue.length).replace(/^色?\s*的?/, "")
      : raw.slice(0,-hue.length-1)).trim();
    if (!keyword) return null;
    const allowed = new Set(matches(keyword,scope).map(k => holding(k).id));
    return allowed.size ? {hue,keyword,allowed} : null;
  }
  function colorMatches({hue,allowed},inFinder) {
    const {id} = hues.get(hue);
    const image = [], card = [];
    catalog ??= index();
    for (const row of catalog) {
      if (!allowed.has(row.record.id) || (inFinder && !matchesSource(row.p))) continue;
      // Applying a suggestion replaces only that colour group. Count the
      // same photographs and palettes the remaining filters will admit.
      const missing = inFinder ? missingGroups(row) : [];
      if (id && row.wings.includes(id) && missing.every(g => g === "image")) image.push(row);
      if (row.p.tags.hue.includes(hue) && missing.every(g => g === "hue")) card.push(row);
    }
    return {image,card};
  }
  // Both surfaces use the same photographs, available schemes and ordering.
  // The image count is per holding, the colour-card count per matching scheme.
  function searchGroups(idea) {
    const {image,card} = colorMatches(idea,false);
    const group = rows => {
      const ordered = [...byHolding(rows).values()];
      varyFirstPage(ordered);
      return new Map(ordered.map(({record,entries}) => [specimenKeys.get(record.id) || record.id,entries]));
    };
    return {image:group(image),card:group(card),palettes:card.length};
  }
  function choices(idea,inFinder) {
    const {hue,keyword} = idea;
    const {color} = hues.get(hue);
    const {image,card} = colorMatches(idea,inFinder);
    const objects = new Set(image.map(row=>row.record.id));
    const palettes = card.length;
    if (!objects.size && !palettes) return "";
    const option = (target,label,count) => `<button type="button" data-color-search="${target}" data-keyword="${esc(keyword)}" data-hue="${hue}">
      <i style="background:${color}"></i><strong>${label}含${hue}</strong><span>${count}</span>${icon("right")}</button>`;
    return `<div class="color-choices"><p>试试在「${esc(keyword)}」中按颜色找</p><div>
      ${objects.size ? option("image","图片",objects.size+" 件藏品") : ""}
      ${palettes ? option("card","色卡",palettes+" 套配色") : ""}
    </div></div>`;
  }
  function suggest(container,text,scope) {
    if (!container) return;
    const idea = colorQuery(text,scope);
    if (!idea) return;
    // Don't build the palette index on every partial or abandoned keystroke.
    const display = () => {
      if (!container.isConnected) return;
      catalog ??= index();
      container.innerHTML = choices(idea,false);
      container.removeAttribute("aria-busy");
    };
    if (catalog) display();
    else {
      container.setAttribute("aria-busy","true");
      setTimeout(display,150);
    }
  }
  function applyChoice({colorSearch,hue,keyword}) {
    fromColorQuery = true;
    finderInput.value = keyword;
    tab = "wings";
    if (colorSearch === "image") {
      imageHues.clear();
      imageHues.add(hues.get(hue).id);
    } else {
      filters.hue.clear();
      filters.hue.add(hue);
    }
    searchChanged();
    q(".finder-filters").scrollTop = 0;
    setFilterOpen(false);
    if (archive.open && finderInput.offsetWidth) finderInput.focus({preventScroll:true});
  }
  function matchesFor(p, keys = Object.keys(filters)) {
    return keys.map(key =>
      p.tags[key].find(tag => filters[key].has(tag))).filter(Boolean);
  }
  function cardTags(p,title,missing) {
    if (missing?.length) return "未满足 · "+missing.map(groupName).join("、");
    // Hue matches belong to individual swatches, not the whole card.
    const matches = matchesFor(p,Object.keys(groups));
    const tags = new Set(matches);
    for (const tag of [p.tags.place[0],p.tags.mood[0]]) {
      if (tags.size >= 2) break;
      if (tag !== title) tags.add(tag);
    }
    return [...tags].map(tag => matches.includes(tag) ? `<b>${esc(tag)}</b>` : `<span>${esc(tag)}</span>`).join("");
  }
  function choice(row) {
    return row.entries.find(e => e.p.id === chosen.get(row.record.id)) || row.entries[0];
  }
  function resultLink({record,photo,p}) {
    const args=new URLSearchParams({id:record.id,photo:folder.info(photo.key).index+1,
      hall:document.body.dataset.hall,tab:"colors",n:3});
    if (p.style!=="original")args.set("style",p.style);
    if (p.mode==="detail")args.set("scope","detail");
    return "#study?"+args;
  }
  function swatch({hex},i) {
    // Palette tags are deduplicated, so use the same classifier on each colour.
    const hue = filters.hue.size && lib.hueName(window.MuseumColors.oklch(hex));
    const match = filters.hue.has(hue) ? ` data-match="${hue}"` : "";
    return `<button data-swatch="${i}"${match} style="background:${hex};color:${window.MuseumColors.ink(hex)}"></button>`;
  }
  function card(row,i) {
    const {entries} = row;
    row.active = choice(row);
    const {p,photo,missing} = row.active;
    const info = folder.info(photo.key);
    const name = info.name + (info.view ? " · "+info.view : "");
    const title = name;
    const badge = p.original ? lib.label(p) : p.source + " · " + lib.label(p);
    const more = entries.map((entry,k) => {
      const other = folder.info(entry.photo.key);
      return `<option value="${k}" ${p===entry.p ? "selected" : ""}>${other.view ? esc(other.view)+" · " : ""}${esc(entry.p.title)} · ${lib.label(entry.p)}</option>`;
    });
    return `<li data-rank="${i}">
      <a class="folio-open" href="${resultLink(row.active)}" aria-label="查看${esc(name)} ${esc(p.title)}配色">
        <div class="folio-plate" data-tone="${window.MuseumCollection.plateTone(photo.key)}">
          <img alt="" loading="lazy" src="${esc(photo.wallSrc || photo.src)}">
        </div>
        <div class="folio-name"><strong>${esc(title)}</strong><span>${esc(badge)}</span></div>
        <small>${esc(p.title)}</small>
      </a>
      <div class="finder-samples">${p.colors.map(swatch).join("")}</div>
      <div class="folio-meta">${cardTags(p,title,missing)}</div>
      <div class="folio-tools">
        ${entries.length>1 ? `<label>${entries.length} 套⌄<select aria-label="切换${esc(info.name)}的配色">${more.join("")}</select></label>` : ""}
        <button data-like>找相似</button><button data-preview>试色 ↗</button>
      </div>
    </li>`;
  }
  function syncSwatches() {
    const picked = folder.selected();
    const count = picked.length;
    const action = q("[data-folder]");
    const text = picking ? `完成选色 · ${count} 色` : count ? `查看已选 ${count} 色 →` : "搭配颜色";
    action.innerHTML = (count ? `<span class="chosen-dots" aria-hidden="true">${picked.slice(0,3).map(c=>`<i style="background:${c.hex}"></i>`).join("")}</span>` : "") + text;
    action.classList.toggle("folio-primary",picking||count>0);
    q("[data-random]").classList.toggle("folio-primary",!count&&!picking);
    action.setAttribute("aria-label",text);
    list.querySelectorAll("[data-swatch]").forEach(b => {
      const color = cards[b.closest("li").dataset.rank].active.p.colors[b.dataset.swatch];
      const selected = folder.inMix(color);
      const match = b.dataset.match;
      b.setAttribute("aria-pressed", selected);
      b.textContent = (match ? match+" " : "") + (selected ? "✓" : "+");
      b.title = color.hex + (match ? " · "+match+"色" : "") + (selected ? " 取消选择" : " 选取颜色");
      b.setAttribute("aria-label", b.title);
    });
  }
  function drawCards() {
    list.innerHTML = cards.slice(0,limit).map(card).join("");
    q("[data-more]").hidden = limit >= cards.length;
    syncSwatches();
  }
  // Keep the opening selection, then spread out close matches on the first page.
  // Similarity searches have their own strict nearest-first ordering.
  function varyFirstPage(rows) {
    if (rows.length < 3) return;
    const closest = new Map();
    const names = new Set();
    for (let i = 1; i < Math.min(rows.length,pageSize); i++) {
      const last = rows[i-1].entries[0].p;
      names.add(last.title);
      let best = i, score = -1;
      for (let j = i; j < rows.length; j++) {
        const p = rows[j].entries[0].p;
        const distance = Math.min(closest.get(p) ?? Infinity, lib.distance(p,last));
        closest.set(p,distance);
        const value = distance * (names.has(p.title) ? .5 : 1);
        if (value > score) {best = j; score = value;}
      }
      rows.splice(i,0,rows.splice(best,1)[0]);
    }
  }
  function hasPaletteFilters() {
    return source !== "all" || imageHues.size > 0 || Object.values(filters).some(set => set.size);
  }
  function defaultView() {
    return !special && subject === "全部" && !finderInput.value.trim() && !hasPaletteFilters();
  }
  let browseOrder = [];
  function byHolding(rows) {
    const collections = new Map();
    for (const entry of rows) {
      const {record} = entry;
      if (!collections.has(record.id)) collections.set(record.id,{record,entries:[]});
      collections.get(record.id).entries.push(entry);
    }
    return collections;
  }
  function shuffledHoldings(collections) {
    // Keep the catalogue's category mix. Only swap the opening cards, so
    // prints and the previous page are still available further down.
    const later = new Set(["wave","fuji","heron","bridge","beauty",...browseOrder.slice(0,pageSize)]);
    const order = shuffledCatalogue(ids).map(holding).filter(record => collections.has(record.id));
    for (let i = 0; i < Math.min(pageSize,order.length); i++) {
      const record = order[i];
      if (!later.has(record.id)) continue;
      const j = order.findIndex((other,n) => n >= pageSize && other.category === record.category && !later.has(other.id));
      if (j >= 0) [order[i],order[j]] = [order[j],record];
    }
    return order.map(record => record.id);
  }
  function render(position) {
    selectFilters();
    results = [];
    const near = [];
    let fewest = Infinity;
    const allowed = subject !== "全部" || finderInput.value.trim()
      ? new Set(matches(finderInput.value,subject).map(k => holding(k).id)) : null;
    for (const row of catalog) {
      if (allowed && !allowed.has(row.record.id)) continue;
      if (!matchesSource(row.p)) continue;
      const missing = missingGroups(row);
      if (!missing.length) results.push(row);
      else {
        fewest = Math.min(fewest,missing.length);
        near.push({...row,missing});
      }
    }
    let pool = results;
    let notice = "";
    let suggestions = "";
    if (!results.length && !near.length) {
      if (allowed?.size === 0 && (subject === "全部" || !matches(finderInput.value,"全部").length)) {
        const idea = colorQuery(finderInput.value,subject);
        if (idea) suggestions = choices(idea,true);
      }
      notice = suggestions ? '<strong>没有匹配的文字结果</strong>' + suggestions :
        '<strong>没有找到可取色的图像</strong><p>请换一个关键词，或清空搜索查看全部配色。</p>';
    } else if (!results.length) {
      pool = near.filter(e => e.missing.length===fewest);
      const relax = new Set(pool.flatMap(e=>e.missing));
      const links = [...relax].map(key => `<button data-relax="${key}">移除${groupName(key)}</button>`).join("");
      notice = `<strong>没有完全符合的配色</strong><p>试试减少${fewest}类条件。以下相近方案标出了差异。</p>${links}`;
    }
    q(".mobile-choices").innerHTML = suggestions;
    q(".mobile-choices").hidden = !suggestions;
    q(".empty-guide").innerHTML = notice;
    q(".empty-guide").hidden = !!results.length;
    q("[data-random]").disabled = !results.length;
    if (special?.similar) {
      const ref = special.similar;
      pool = pool.filter(e=>e.p.id !== ref.id).map(e=>({...e,delta:lib.distance(e.p,ref)})).sort((a,b)=>a.delta-b.delta);
    } else if (special?.random) pool = [special.random];
    const collections = byHolding(pool);
    if (defaultView()) {
      // Reuse the same order for more results, cleared filters and back navigation.
      if (!browseOrder.length || (!archive.open && !lastOpened)) browseOrder = shuffledHoldings(collections);
      cards = browseOrder.map(id => collections.get(id));
    } else {
      cards = [...collections.values()];
      if (!special && hasPaletteFilters()) varyFirstPage(cards);
    }
    const action = special?.similar ? '<span class="similar-title">'+folder.strip(special.similar.colors)+'与「'+esc(special.similar.title)+'」相似</span>' : special?.random ? "随机发现" : "";
    q(".finder-summary").innerHTML = special ?
      `<button data-back>← 返回</button> ${action} · ${cards.length} 件` :
      `<span>${results.length ? cards.length+" 件藏品 · "+results.length+" 套" : "0 套完全匹配"}</span><span>${picking ? "点色块选色，再点一次取消" : "点图看配色 · ＋ 选色"}</span>`;
    if (!pool.length && special) q(".finder-summary").append("，请减少筛选条件");
    q("[data-done]").textContent = results.length ? "查看 "+results.length+" 套" : near.length ? "看相近结果" : "查看结果";
    limit = position?.limit || pageSize;
    drawCards();
    pendingTop = position?.top || 0;
    applyScrollPosition();
  }
  function storePosition() {
    return {top:scroll.scrollTop,limit,chosen:new Map(chosen)};
  }
  function explore(next) {
    if (!(next.random && special?.random)) {
      trail.push({...storePosition(),special});
      if (trail.length > 30) trail.shift();
    }
    lastOpened = null;
    special = next;
    chosen.clear();
    render();
  }
  function returning() {
    return Boolean(lastOpened && history.state?.finderItem);
  }
  function step(n) {
    if (!returning() || cards.length < 2) return;
    const index = (lastOpened.index + Number(n) + cards.length) % cards.length;
    if (index >= limit) {
      limit = Math.ceil((index + 1) / pageSize) * pageSize;
      drawCards();
    }
    lastOpened.index = index;
    lastOpened.follow = true;
    history.replaceState({...history.state,y:0}, "", resultLink(choice(cards[index])));
    restoreRoute();
  }
  function show(pick = false, shortcut) {
    if (!catalog) catalog = index();
    if (!archive.isConnected) document.body.append(archive);
    if (archive.open) return;
    const changed = picking !== pick;
    picking = pick;
    q("#finder-title").textContent = picking ? "选颜色" : "找配色";
    q("[data-folder]").classList.toggle("folio-primary", picking);
    q("[data-random]").hidden = picking;
    q(".finder-status").replaceChildren();
    const browsing = view === "gallery" || view === "catalog";
    const scope = browsing ? [category,query] : ["全部",""];
    if (!history.state?.fromPaletteFinder) lastOpened = null;
    if (shortcut) {
      reset();
      lastScope = JSON.stringify(scope);
      subject = scope[0];
      applyChoice(shortcut);
    } else if (!lastOpened && lastScope !== JSON.stringify(scope)) {
      if (fromColorQuery) reset();
      lastScope = JSON.stringify(scope);
      [subject,finderInput.value] = scope;
      searchChanged();
    } else if (!results || changed || (!lastOpened && defaultView())) render();
    else if (archive.dataset.hall !== document.body.dataset.hall) drawCards();
    else syncSwatches();
    archive.dataset.hall = document.body.dataset.hall;
    archive.showModal();
    if (shortcut?.expand && q("[data-toggle]").offsetWidth) setFilterOpen(true);
    applyScrollPosition();
    if (lastOpened) {
      scroll.scrollTop = lastOpened.top;
      const item = list.querySelector('[data-rank="'+lastOpened.index+'"] .folio-open');
      if (lastOpened.follow) item?.scrollIntoView({block:"nearest"});
      item?.focus({preventScroll:true});
      lastOpened = null;
    }
  }
  function similar(p) {
    show();
    explore({similar:p});
  }
  document.addEventListener("click", e => {
    const shortcut = e.target.closest(".emptySearch [data-color-search]");
    if (shortcut) return show(false,shortcut.dataset);
    if (e.target.closest("[data-return-finder], .find-colors") && returning()) history.back();
    else if (e.target.closest(".find-colors, [data-return-finder]")) show(Boolean(e.target.closest(".pick-more")));
  });
  document.addEventListener("palettechange",()=>{if(archive.open)syncSwatches()});
  archive.addEventListener("change",e=>{
    const el = e.target, li = el.closest("li");
    if (!li) return;
    const i = Number(li.dataset.rank), row = cards[i];
    chosen.set(row.record.id,row.entries[Number(el.value)].p.id);
    li.outerHTML = card(row,i);
    syncSwatches();
    list.querySelector('[data-rank="'+i+'"] select').focus({preventScroll:true});
  });
  archive.addEventListener("click",e=>{
    if (e.target === archive || e.target.closest("[data-close]")) return archive.close();
    const link = e.target.closest(".folio-open");
    if (link) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      lastOpened = {top:scroll.scrollTop, index:Number(link.closest("li").dataset.rank)};
      archive.close();
      rememberPage();
      history.replaceState({...history.state,fromPaletteFinder:true},"");
      history.pushState({finderItem:true,query,category,browseLayout}, "", link.hash);
      restoreRoute();
      return;
    }
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("colorSearch" in d) return applyChoice(d);
    if ("folder" in d) return picking && view==="palettes" ? archive.close() : folder.open();
    if ("tab" in d) {tab=d.tab;selectFilters();return;}
    if ("toggle" in d || "done" in d) return setFilterOpen("toggle" in d);
    if ("more" in d) {
      const next = limit;
      limit += pageSize;
      drawCards();
      list.children[next]?.querySelector("a").focus();
      return;
    }
    if ("back" in d) {
      const previous = trail.pop();
      special = previous?.special || null;
      chosen.clear();
      previous?.chosen.forEach((value,key)=>chosen.set(key,value));
      render(previous);
      return;
    }
    if ("random" in d) {
      const pool = results.length>1 ? results.filter(row=>row!==special?.random) : results;
      setFilterOpen(false);
      return explore({random:pool[Math.floor(Math.random()*pool.length)]});
    }
    if (b.closest("li")) {
      const {p} = cards[b.closest("li").dataset.rank].active;
      if ("preview" in d) return window.MuseumStudio.custom({colors:p.colors,share:p.share,
        name:folder.info(p.key).name+" · "+lib.label(p),recommended:true});
      if ("like" in d) return explore({similar:p});
      if ("swatch" in d) {
        const color = p.colors[d.swatch];
        folder.toggle(color);
      }
      return;
    }
    const tagList = b.closest(".selection-line,.applied-filters");
    const tagIndex = tagList && Array.from(tagList.children).indexOf(b);
    if ("filter" in d) {
      const [key,i] = d.filter.split("-");
      const set = filters[key], tag = lib.groups[key][i];
      if (!set.delete(tag)) set.add(tag);
    } else if ("relax" in d) {
      if (d.relax === "image") imageHues.clear();
      else filters[d.relax].clear();
    } else if ("clear" in d) reset();
    else if ("subject" in d) subject = d.subject;
    else if ("resetSearch" in d) finderInput.value = "";
    else if ("source" in d) source = d.source;
    else if ("wing" in d) {
      if (!imageHues.delete(d.wing)) imageHues.add(d.wing);
    }
    else return;
    searchChanged();
    if (tagList) {
      const next = tagList.children[tagIndex] || tagList.lastElementChild;
      (next || (finderInput.offsetWidth ? finderInput : q("[data-toggle]"))).focus();
    }
  });
  archive.addEventListener("cancel",e=>{
    if (archive.classList.contains("show-filters")) {e.preventDefault();setFilterOpen(false);}
  });
  archive.addEventListener("close",()=>{archive.classList.remove("show-filters");});
  window.addEventListener("popstate",e=>{
    if (e.state?.fromPaletteFinder && lastOpened) setTimeout(() => {
      if (!history.state?.fromPaletteFinder) return;
      show();
      const {fromPaletteFinder, ...state} = history.state;
      history.replaceState(state, "");
    },0);
    else if (archive.open) archive.close();
  });
  window.MuseumFinder = Object.freeze({similar, show, suggest, matchesFor, step, colorQuery, searchGroups,
    get indexed(){return Boolean(catalog);},
    get returning(){return returning();}, get count(){return cards?.length || 0;}});
})();
