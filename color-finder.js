// Discover individual palettes; grouping is strictly a presentation step.
(() => {
  "use strict";
  const lib = window.MuseumInspiration;
  const folder = window.MuseumPaletteFolder;
  const {esc} = folder;
  const groups = {place:"自然意境", mood:"情绪与气质", tone:"色彩特征", hue:"配色用色"};
  const filters = Object.fromEntries(Object.keys(groups).map(key => [key,new Set()]));
  const wingGroups = window.MuseumColorDirectory.groups;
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
  archive.innerHTML = `<section class="finder-sheet">
    <header class="folio-bar">
      <h2 id="finder-title">找配色</h2>
      <button data-random class="folio-primary"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h3c5 0 6 14 12 14h3m-4-4 4 4-4 4M3 19h3c2 0 3-2 4-4m4-7c1-2 2-3 4-3h3m-4-4 4 4-4 4"/></svg>随机一套</button>
      <button data-folder>搭配颜色</button>
      <button class="folio-close" data-close aria-label="关闭找配色" autofocus>×</button>
    </header>
    <div class="finder-body">
      <aside class="finder-filters">
        <div class="finder-tabs">
          ${button("tab","moods","按灵感找")}${button("tab","wings","按原色找")}
        </div>
        <div class="applied-filters" hidden></div>
        <input class="finder-search" type="search" maxlength="150" autocomplete="off" aria-label="搜索配色来源" placeholder="搜索藏品、作者或馆藏号">
        <fieldset><legend>藏品类别</legend><div>
          ${categories.map(cat => button("subject",cat,cat)).join("")}
        </div></fieldset>
        <div class="by-mood">
          <p>同类任选，跨类同时满足</p>
          ${Object.entries(groups).map(([g,label])=>`<fieldset><legend>${label}</legend><div>
            ${lib.groups[g].map((tag,i)=>button("filter",g+"-"+i,tag)).join("")}</div></fieldset>`).join("")}
        </div>
        <div class="by-wing" hidden>
          <p>可多选，图像原色符合其中一种即可。</p>
          <fieldset><legend>图像原色</legend><div>
            ${button("wing","all","全部")}${wingGroups.map(([id,label,color]) => button("wing",id,`<i style="background:${color}"></i>${label}`)).join("")}
          </div></fieldset>
        </div>
        <div class="filter-foot"><button data-clear>清空筛选</button><button data-done class="folio-primary">查看结果</button></div>
      </aside>
      <main class="finder-content">
        <div class="finder-tools"><button data-toggle>筛选</button>
          <div class="source-switch" role="group" aria-label="配色来源">${button("source","all","全部")}${button("source","real","原图取色")}${button("source","art","艺术衍生")}</div>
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
  let tab = "moods", picking = false;
  const finderInput = q(".finder-search");
  let lastScope, subject = "全部";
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
  function setFilterOpen(open) {
    archive.classList.toggle("show-filters", open);
    q("[data-toggle]").setAttribute("aria-expanded",open);
    if (open) q("[data-tab][aria-pressed=true]").focus();
    else if (q("[data-toggle]").offsetWidth) q("[data-toggle]").focus();
  }
  function reset() {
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
    q(".by-wing").hidden = tab !== "wings";
    q(".by-mood").hidden = tab !== "moods";
    const tags = [];
    if (subject !== "全部") tags.push(`<button data-subject="全部" aria-label="移除${subject}筛选">${subject} ×</button>`);
    for (const b of archive.querySelectorAll(".by-mood [data-filter]")) {
      const [g,i] = b.dataset.filter.split("-");
      const active = filters[g].has(lib.groups[g][i]);
      b.setAttribute("aria-pressed",active);
      if (active) tags.push(`<button data-filter="${g}-${i}" aria-label="移除${lib.groups[g][i]}">${lib.groups[g][i]} ×</button>`);
    }
    for (const b of archive.querySelectorAll(".by-wing [data-wing]")) {
      const hue = b.dataset.wing;
      const on = imageHues.has(hue);
      b.setAttribute("aria-pressed", hue === "all" ? !imageHues.size : on);
      if (on) tags.push(`<button data-wing="${hue}">原色 · ${b.textContent} ×</button>`);
    }
    if (finderInput.value.trim()) tags.push(`<button data-reset-search>${esc(finderInput.value)} ×</button>`);
    for (const [attr,value] of Object.entries({tab,source,subject})) {
      archive.querySelectorAll(".finder-filters [data-"+attr+"], .source-switch [data-"+attr+"]").forEach(b => b.setAttribute("aria-pressed",b.dataset[attr]===value));
    }
    const inside = q(".applied-filters");
    inside.innerHTML = (source==="all"?"":`<button data-source="all">${source==="real"?"原图取色":"艺术衍生"} ×</button>`) + tags.join("");
    inside.hidden = !inside.childElementCount;
    q(".selection-line").innerHTML = tags.join("");
    q(".selection-line").hidden = !tags.length;
    q("[data-toggle]").textContent = tags.length ? "筛选 "+tags.length : "筛选";
    archive.querySelectorAll("[data-clear]").forEach(b => b.disabled = !tags.length && source==="all" && !special);
  }
  function matchesFor(p) {
    return Object.keys(filters).map(key =>
      p.tags[key].find(tag => filters[key].has(tag))).filter(Boolean);
  }
  function cardTags(p,title,missing) {
    if (missing?.length) return "未满足 · "+missing.join("、");
    const matches = matchesFor(p);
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
  function card(row,i) {
    const {entries} = row;
    row.active = choice(row);
    const {p,photo,missing} = row.active;
    const info = folder.info(photo.key);
    const hue = p.colors;
    const name = info.name + (info.view ? " · "+info.view : "");
    const title = name;
    const badge = p.original ? lib.label(p) : p.source + " · " + lib.label(p);
    const more = entries.map((entry,k) => {
      const other = folder.info(entry.photo.key);
      return `<option value="${k}" ${p===entry.p ? "selected" : ""}>${other.view ? esc(other.view)+" · " : ""}${esc(entry.p.title)} · ${lib.label(entry.p)}</option>`;
    });
    return `<li data-rank="${i}">
      <a class="folio-open" href="${resultLink(row.active)}" aria-label="查看${esc(name)} ${esc(p.title)}配色">
        <div class="folio-plate">
          <img alt="" loading="lazy" src="${esc(photo.wallSrc || photo.src)}">
        </div>
        <div class="folio-name"><strong>${esc(title)}</strong><span>${esc(badge)}</span></div>
        <small>${esc(p.title)}</small>
      </a>
      <div class="finder-samples">${hue.map((c,j)=>`<button data-swatch="${j}" style="background:${c.hex};color:${window.MuseumColors.ink(c.hex) }"></button>`).join("")}</div>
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
      b.setAttribute("aria-pressed", selected);
      b.textContent = selected ? "✓" : "+";
      b.title = color.hex + (selected ? " 取消选择" : " 选取颜色");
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
  function render(keepPosition = false) {
    const top = scroll.scrollTop;
    selectFilters();
    results = [];
    const near = [];
    let fewest = Infinity;
    const allowed = subject !== "全部" || finderInput.value.trim()
      ? new Set(matches(finderInput.value,subject).map(k => holding(k).id)) : null;
    for (const row of catalog) {
      const {p,wings} = row;
      if (allowed && !allowed.has(row.record.id)) continue;
      if (source !== "all" && (source==="real") !== p.original) continue;
      const missing = lib.missing(p,filters).map(k=>groups[k]);
      if (imageHues.size && !wings.some(hue => imageHues.has(hue))) missing.push("原色");
      if (!missing.length) results.push(row);
      else {
        fewest = Math.min(fewest,missing.length);
        near.push({...row,missing});
      }
    }
    let pool = results;
    let notice = "";
    if (!results.length && !near.length) {
      notice = '<strong>没有找到可取色的图像</strong><p>请换一个关键词，或清空搜索查看全部配色。</p>';
    } else if (!results.length) {
      pool = near.filter(e => e.missing.length===fewest);
      const relax = new Set(pool.flatMap(e=>e.missing));
      const links = [...relax].map(label => `<button data-relax="${label}">移除${label}</button>`).join("");
      notice = `<strong>没有完全符合的配色</strong><p>试试减少${fewest}类条件。以下相近方案标出了差异。</p>${links}`;
    }
    q(".empty-guide").innerHTML = notice;
    q(".empty-guide").hidden = !!results.length;
    q("[data-random]").disabled = !results.length;
    if (special?.similar) {
      const ref = special.similar;
      pool = pool.filter(e=>e.p.id !== ref.id).map(e=>({...e,delta:lib.distance(e.p,ref)})).sort((a,b)=>a.delta-b.delta);
    } else if (special?.random) pool = [special.random];
    const collections = new Map();
    for (const entry of pool) {
      const {record} = entry;
      if (!collections.has(record.id)) collections.set(record.id,{record,entries:[]});
      collections.get(record.id).entries.push(entry);
    }
    cards = [...collections.values()];
    if (!special && (source !== "all" || imageHues.size || Object.values(filters).some(set => set.size))) {
      varyFirstPage(cards);
    }
    const action = special?.similar ? '<span class="similar-title">'+folder.strip(special.similar.colors)+'与「'+esc(special.similar.title)+'」相似</span>' : special?.random ? "随机发现" : "";
    q(".finder-summary").innerHTML = special ?
      `<button data-back>← 返回</button> ${action} · ${cards.length} 件` :
      `<span>${results.length ? cards.length+" 件藏品 · "+results.length+" 套" : "0 套完全匹配"}</span><span>${picking ? "点色块选色，再点一次取消" : "点图看配色 · ＋ 选色"}</span>`;
    if (!pool.length && special) q(".finder-summary").append("，请减少筛选条件");
    q("[data-done]").textContent = results.length ? "查看 "+results.length+" 套" : near.length ? "看相近结果" : "查看结果";
    if (!keepPosition) limit = pageSize;
    drawCards();
    scroll.scrollTop = keepPosition ? top : 0;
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
  function show(pick = false) {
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
    if (!lastOpened && lastScope !== JSON.stringify(scope)) {
      lastScope = JSON.stringify(scope);
      [subject,finderInput.value] = scope;
      searchChanged();
    } else if (!results || changed) render();
    else if (archive.dataset.hall !== document.body.dataset.hall) drawCards();
    else syncSwatches();
    archive.dataset.hall = document.body.dataset.hall;
    archive.showModal();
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
      limit = previous?.limit || pageSize;
      render(true);
      scroll.scrollTop = previous?.top || 0;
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
    if ("filter" in d) {
      const [key,i] = d.filter.split("-");
      const set = filters[key], tag = lib.groups[key][i];
      if (!set.delete(tag)) set.add(tag);
    } else if ("relax" in d) {
      const group = Object.keys(groups).find(k=>groups[k]===d.relax);
      if (group) filters[group].clear(); else imageHues.clear();
    } else if ("clear" in d) reset();
    else if ("subject" in d) subject = d.subject;
    else if ("resetSearch" in d) finderInput.value = "";
    else if ("source" in d) source = d.source;
    else if ("wing" in d) {
      if (d.wing === "all") imageHues.clear();
      else if (!imageHues.delete(d.wing)) imageHues.add(d.wing);
    }
    else return;
    searchChanged();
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
  window.MuseumFinder = Object.freeze({similar, show, matchesFor, step,
    get returning(){return returning();}, get count(){return cards?.length || 0;}});
})();
