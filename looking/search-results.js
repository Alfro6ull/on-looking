// Only an empty literal search may use the finder's photograph / scheme index.
// The grid owns its place and selection, independent of the finder dialog.
const colorResults = (() => {
  const browse = $('#browse');
  const line = $('.browse-line', browse);
  const layout = $('.browse-layout', line);
  const filter = document.createElement('button');
  filter.type = 'button';
  filter.className = 'result-filter';
  filter.setAttribute('aria-haspopup', 'dialog');
  filter.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 3h20l-8 10v8l-4-2v-6z"/></svg>筛选';
  const modes = document.createElement('div');
  modes.className = 'result-modes';
  modes.setAttribute('role','group');
  modes.setAttribute('aria-label','颜色匹配方式');
  const note = document.createElement('div');
  note.className = 'result-note';
  line.append(filter);
  browse.append(modes,note);
  // Keep the existing exhibition switch reachable below the results.
  const footer = document.createElement('div');
  footer.className = 'result-layout';
  main.after(footer);

  let search, timer;
  function active() {
    return search && search.text === query && search.category === category &&
      (view === 'catalog' || (view === 'entry' && entryOrigin === 'catalog'));
  }
  function prepare({mode, memory, defer = false, params} = {}) {
    clearTimeout(timer);
    search = null;
    if (!query.trim() || matches(query, '全部').length) return;
    const idea = MuseumFinder.colorQuery(query, category);
    if (!idea) return;
    search = {text:query,category,...idea,visited:new Set(),memory:memory || {chosen:{},top:{}}};
    // Wait out partial IME input before building the shared palette index.
    if (defer && !MuseumFinder.indexed) {
      timer = setTimeout(flush, 140);
      return;
    }
    resolve(mode);
    // An incoming study link has no in-session selections. Restore its exact
    // photograph and treatment when the visitor first goes back to results.
    if (!memory && params?.has('id') && search.mode === 'card') {
      const id = params.get('id');
      const k = specimenKeys.get(id) || id;
      const index = search.groups.card.get(k)?.findIndex(({p,record,photo}) =>
        record.photos.indexOf(photo) + 1 === Number(params.get('photo') || 1) &&
        p.style === (params.get('style') || 'original') &&
        (p.mode === 'detail') === (params.get('scope') === 'detail'));
      if (index > 0) search.memory.chosen[k] = index;
    }
  }
  function resolve(mode) {
    search.groups = MuseumFinder.searchGroups(search);
    const {image,card} = search.groups;
    if (card.size && (mode === 'card' || !image.size)) search.mode = 'card';
    else if (image.size) search.mode = 'image';
  }
  function flush() {
    if (!search || search.groups) return;
    clearTimeout(timer);
    resolve();
    if (view !== 'catalog' || !active()) return;
    storeRoute(true);
    showCatalog();
    syncBrowse();
  }
  function keys() {
    if (active() && search.mode) return [...search.groups[search.mode].keys()];
  }
  function route() {
    return active() && search.mode ? {match:search.mode, resultMemory:search.memory} : {};
  }
  function selected(k) {
    if (!active() || !search.mode) return;
    const entries = search.groups[search.mode].get(k);
    if (!entries) return;
    const index = search.mode === 'card' ? search.memory.chosen[k] : 0;
    return entries[index] || entries[0];
  }
  function readingOptions(k, stepping) {
    const row = selected(k);
    if (!row) return;
    // A direct grid click always opens the preview. Only resume a draft when
    // stepping back to an item already edited during this same reading visit.
    if (!stepping) search.visited.clear();
    else if (MuseumPalette.study()?.mode === 'sampled') search.visited.add(readingKey);
    else search.visited.delete(readingKey);
    const {p,photo} = row;
    return {photoKey:photo.key, count:3, style:p.original ? '' : p.style,
      scope:p.mode === 'detail' ? 'detail' : '', scheme:'', resume:search.visited.has(k)};
  }

  function sync() {
    const enabled = view === 'catalog' && active();
    const ready = enabled && Boolean(search.mode);
    browse.classList.toggle('color-results', Boolean(enabled));
    modes.hidden = note.hidden = filter.hidden = !ready;
    footer.hidden = !ready;
    if (!ready) {
      if (layout.parentNode !== line) line.insertBefore(layout,filter);
      modes.replaceChildren();
      note.replaceChildren();
    }
    if (!enabled) return;
    const {hue,mode,groups} = search;
    $('#collectionTitle').textContent = query.trim();
    $('#total').textContent = (category === '全部' ? '' : category + ' · ') +
      (ready ? '按颜色匹配' : groups ? '无匹配' : '正在匹配颜色…');
    if (!ready) return;
    if (layout.parentNode !== footer) footer.append(layout);
    const option = (id,kind,count,unit) =>
      `<button type="button" data-color-search="${id}" aria-pressed="${mode===id}" ${count?'':'disabled'}>
        <strong>${kind}含${hue}</strong><span>${count} ${unit}</span></button>`;
    modes.innerHTML = option('image','图片',groups.image.size,'件藏品') +
      option('card','色卡',groups.palettes,'套配色');
    const help = mode === 'image' ? `原图中有${hue}色，配色不一定含${hue}。` :
      `仅展示含${hue}色的配色，按 ${groups.card.size} 件藏品归组。`;
    note.innerHTML = `<p role="status">${help}</p>${btn('removeHue','移除颜色','','','remove-hue')}`;
  }

  function empty() {
    if (!search.groups) return '<div class="result-loading" role="status" aria-busy="true">正在查找图片和配色…</div>';
    return `<div class="emptySearch"><h2>「${esc(search.keyword)}」中没有含${search.hue}色的图片或配色</h2>
      ${btn('removeHue','移除颜色','left','','plain')}
      ${btn('resetFilters','清空筛选','','','plain')}</div>`;
  }
  function strip(k,p,title) {
    const buttons = p.colors.map(({hex},i) => {
      const match = search.mode === 'card' && MuseumInspiration.hueName(MuseumColors.oklch(hex)) === search.hue;
      const label = match ? search.hue : '';
      return `<button type="button" data-act="read" data-id="${k}" data-slot="${i}" data-tab="colors"
        ${match ? `data-match="${label}"` : ''} style="background:${hex};color:${MuseumColors.ink(hex)}"
        title="${hex}" aria-label="查看${title}第 ${i+1} 色 ${label} ${hex}">${label}</button>`;
    }).join('');
    return `<div class="previewStrip" role="group" aria-label="${title}的配色">${buttons}</div>`;
  }
  function schemes(k,p,title) {
    const entries = search.groups.card.get(k);
    const options = entries.map(({p:other,photo},i) => {
      const view = photo.view && DB[k].hall ? photo.view + ' · ' : '';
      return `<option value="${i}" ${other===p?'selected':''}>${esc(view + other.title + ' · ' + MuseumInspiration.label(other))}</option>`;
    });
    const change = entries.length > 1 ?
      `<label>${entries.length} 套 ⌄<select class="result-select" data-id="${k}" aria-label="切换${title}的配色">${options.join('')}</select></label>` : '';
    return `<div class="result-schemes"><div><b>${esc(p.title)}</b><small>${esc(p.source)} · ${MuseumInspiration.label(p)}</small></div>${change}</div>`;
  }
  function card(k,first) {
    const {p,photo} = selected(k);
    const d = DB[k];
    const title = esc(d.title);
    const alternate = photo.key !== imageOf(k).key;
    const src = alternate ? photo.wallSrc || photo.src : cardCover(k,phoneGrid.matches);
    const info = [];
    const latin = d.hall && !d.archive.name ? ' lang="la"' : '';
    if (d.hall && photo.view) info.push(photo.view);
    if (repeatedTitles.has(d.title)) info.push(d.number);
    const caption = info.length ? `<small>${esc(info.join(' · '))}</small>` : '';
    return `<article class="entryCard" data-tone="${MuseumCollection.plateTone(photo.key)}">
      <button type="button" class="cardThumb" id="thumb-catalog-${k}" data-act="read" data-id="${k}" data-tab="colors" aria-label="查看藏品 ${title}">
        <img ${first?'fetchpriority="high"':'loading="lazy"'} decoding="async" alt="${title}" ${alternate?'data-alternate':''} src="${esc(src)}">
      </button>
      ${strip(k,p,title)}
      <div class="cardFoot"><div><label class="objectName"${latin} for="thumb-catalog-${k}">${title}</label>${caption}</div>${favorite(k,true)}</div>
      ${search.mode==='card' ? schemes(k,p,title) : ''}
      ${viewButton(k)}
    </article>`;
  }
  function viewButton(k) {
    return `<button type="button" class="result-view" data-act="read" data-id="${k}" data-tab="colors" aria-label="查看配色 ${esc(DB[k].title)}">查看配色 ${icon('right')}</button>`;
  }

  main.addEventListener('change', e => {
    const el = e.target.closest('.result-select');
    if (!el) return;
    const k = el.dataset.id;
    search.memory.chosen[k] = Number(el.value);
    history.replaceState({...history.state, ...route()},'');
    const article = el.closest('.entryCard');
    const top = el.getBoundingClientRect().top;
    article.outerHTML = card(k,false);
    const next = $(`.result-select[data-id="${k}"]`,main);
    next.focus({preventScroll:true});
    window.scrollBy(0,next.getBoundingClientRect().top - top);
  });
  modes.addEventListener('click', e => {
    const mode = e.target.closest('[data-color-search]')?.dataset.colorSearch;
    if (!mode || mode === search.mode || !search.groups[mode].size) return;
    search.memory.top[search.mode] = scrollY;
    search.mode = mode;
    showCatalog();
    syncBrowse();
    window.scrollTo(0,search.memory.top[mode] || 0);
    storeRoute(true);
    $('[aria-pressed=true]',modes).focus({preventScroll:true});
  });
  filter.onclick = () => MuseumFinder.show(false,{
    colorSearch:search.mode, hue:search.hue, keyword:search.keyword, expand:true
  });
  footer.onclick = e => browse.onclick(e);
  actions.removeHue = () => {
    searchCollection(search.keyword);
    $('#query').focus({preventScroll:true});
  };
  return {active,prepare,flush,keys,route,readingOptions,card,empty,sync,viewButton};
})();
