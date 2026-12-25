'use strict';
const when = (ms) =>
  new Date(ms).toLocaleString('zh-CN', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
const docImages = (doc) => [
  ...new Set(doc.layers.filter((t) => t.type === 'image' || (t.type === 'scrap' && t.k)).map((t) => t.k)),
];
async function loadDoc(doc, small = false) {
  await Promise.all(
    docImages(doc).map((k) =>
      (small ? thumbnail(k) : ready(k)).catch(() => {
        throw Error('未载入《' + imageAsset(k).title + '》');
      })
    )
  );
}
function failedExport(doc, error) {
  lastExport = doc;
  if (popup.open || viewer.open) return toast(error.message + '，请重试');
  modal('图像未能导出', `<p>${esc(error.message)}，作品仍在本机。</p>${btn('retryExport', '重新导出')}`);
}
function previewCanvas(label, cls = 'proof') {
  return `<canvas class="${cls}" width="1200" height="825" role="img" aria-label="${esc(label)}"></canvas>`;
}
async function renderProof(c, doc, small = false) {
  if (!c) return;
  const seq = (c._seq = (c._seq || 0) + 1);
  try {
    await loadDoc(doc, small);
  } catch (err) {
    if (c.isConnected && c._seq === seq) {
      const b = document.createElement('button');
      b.className = 'retryProof';
      b.textContent = err.message + '，点此重试';
      c.after(b);
      b.onclick = () => {
        b.remove();
        renderProof(c, doc, small);
      };
    }
    return;
  }
  if (!c.isConnected || c._seq !== seq) return;
  const scale = small ? 0.5 : Math.max(1, Math.min(2, ((c.clientWidth || 600) * devicePixelRatio) / BW));
  c.width = Math.round(BW * scale);
  c.height = Math.round(BH * scale);
  const ctx = c.getContext('2d');
  ctx.scale(c.width / BW, c.height / BH);
  ctx.imageSmoothingQuality = 'high';
  paintBoard(ctx, doc, small);
  c.dataset.ready = 'yes';
}
function hasArchive() {
  return !!(listedWorks().length || Object.values(saved.works).some((w) => w.removed));
}
function libraryNav(tab) {
  const rows = [
    ['favorites', '藏品', favoriteKeys().length],
    ['palettes', '配色', window.MuseumPaletteFolder.count()],
    ['records', '观察笔记', allNotes().length],
    ...(hasArchive() ? [['works', '旧作品', listedWorks().length]] : []),
  ];
  return `${returnToWall()}<div class="notebook"><h1>我的收藏</h1><div class="inline">${btn('backup', '备份收藏', 'save', '', 'plain', 'title="下载全部收藏和笔记的 JSON 备份"')}</div></div><div class="workNav">${rows.map(([k, n, total]) => btn('go', n + `<span class="itemCount">${total || ''}</span>`, '', k, 'sectionLink', k === tab ? 'aria-current="page"' : '')).join('')}</div>`;
}
function openWork(id) {
  const doc = saved.works[id];
  if (!doc || doc.removed) return;
  if (popup.open) popup.close();
  const keys = boardKeys(doc);
  modal(
    '旧作品',
    `<h3>${esc(doc.title)}</h3>
   ${doc.layers.length ? previewCanvas(doc.title) : '<p>这份作品没有图层。</p>'}
   <div class="inline">${doc.layers.length ? btn('exportWork', '导出 PNG', 'save', id, 'action') : ''}${btn('workData', '另存原始数据', 'save', id, 'plain')}</div>
   ${
     doc.recoveredDrafts
       ? Object.values(doc.recoveredDrafts)
           .map((s) => `<p class="recordText">${esc(s)}</p>`)
           .join('')
       : ''
   }
   ${keys.length ? `<details><summary>图像来源</summary><div class="sourceList">${keys.map(sourceLine).join('')}</div>${btn('workSources', '另存来源清单', 'save', id, 'plain')}</details>` : ''}`
  );
  if (doc.layers.length) renderProof($('#popup canvas'), doc);
}
function cardActions(id, removed) {
  return removed
    ? btn('restoreWork', '恢复', 'undo', id)
    : btn('openWork', '查看与导出', 'arrow', id, 'plain') + ib('trashWork', '移到最近删除', 'remove', id);
}
function workCard(d) {
  return `<article class="workCard"><button class="cover" data-act="${d.removed ? 'restoreWork' : 'openWork'}" data-id="${d.id}">${d.layers.length ? previewCanvas(d.title, 'proof little') : '<span class="emptyWork">空白作品</span>'}<strong>${esc(d.title)}</strong></button>
 <small>${when(d.updated)} · ${d.layers.length} 层</small><div class="inline">${cardActions(d.id, d.removed)}</div></article>`;
}
const artObserver = new IntersectionObserver(
  (items) =>
    items.forEach(({ target: c, isIntersecting }) => {
      if (!isIntersecting) return;
      artObserver.unobserve(c);
      const d = saved.works[c.closest('button').dataset.id];
      if (d) renderProof(c, d, true);
    }),
  { rootMargin: '180px' }
);
let revisitId, lookingAgain;
const allNotes = () =>
  Object.values(saved.notes)
    .filter((n) => !n.removed)
    .sort((a, b) => b.time - a.time);
function saveObservation(info) {
  const id = uniqueKey(),
    n = copyState({ id, time: Date.now(), ...info });
  saved.notes[id] = n;
  save();
  if (view === 'entry') refreshItemNotes();
  return n;
}
// Drafts stay in memory and belong to the current photo, even when the user
// switches tabs or views. Saved observations belong to the whole object.
const itemDrafts = new Map();
const itemNotes = k => allNotes().filter(n => n.k === k || n.keys?.includes(k));
function refreshItemNotes() {
  const list = $('#itemHistory');
  if (!list) return;
  const notes = itemNotes(readingKey);
  $('#itemTab-notes span').textContent = notes.length || '';
  list.innerHTML = notes.length ? `<h2>这件藏品的笔记</h2>${notes.map(n => {
    const photo = holding(readingKey).photos.find(p => p.key === n.photoKey);
    const label = [when(n.time), holding(readingKey).photos.length > 1 && photo?.view,
      n.colors?.length && '含色值', n.rect && !same(n.rect, full) && '局部'].filter(Boolean).join(' · ');
    return btn('seeNote', `<small>${esc(label)}</small><span>${esc(n.text || '查看记录')}${icon('right')}</span>`,
      '', n.id, 'item-note-row');
  }).join('')}` : '';
}
function bindItemNotes(k, photoKey) {
  const input = $('#itemNote'), submit = $('#saveItemNote');
  const draft = k + ':' + photoKey;
  input.value = itemDrafts.get(draft) || '';
  input.oninput = () => {
    if (input.value) itemDrafts.set(draft, input.value);
    else itemDrafts.delete(draft);
    submit.disabled = !input.value.trim();
  };
  input.oninput();
  submit.onclick = () => {
    const text = input.value.trim();
    if (!text) return;
    saveObservation({k, photoKey, title: DB[k].title, question: visitNote(k) || '',
      rect: full, text, ...(pinned(k) ? {pin:k} : {})});
    input.value = '';
    input.oninput();
    toast(persistOK ? '笔记已保存' : '当前只能临时保存');
  };
  refreshItemNotes();
}
function isPairNote(n) {
  return (
    n.keys?.length === 2 &&
    !n.doc &&
    n.topic == null &&
    n.k === n.keys[0] &&
    n.keys.every((k) => ids.includes(k))
  );
}
function recordPreview(n) {
  if (n.doc) return n.doc;
  if (isPairNote(n)) return pairedSheet(n.keys, n.pairRects || [n.rect], true);
  const k = n.k;
  if (!DB[k]?.src) return null;
  const t = photo(imageKey(k, n.photoKey), n.rect || full);
  t.w = BW;
  t.w *= Math.min(1, BH / ph(t));
  return { paper: '#efece6', layers: [{ ...t, x: BW / 2, y: BH / 2, deg: 0 }] };
}
function swatches(n) {
  if (!Array.isArray(n.colors)) return '';
  const colors = n.colors.filter((c) => /^#[a-f0-9]{6}$/i.test(c)).slice(0, 6);
  return `<div class="noteColors">${colors.map((hex) => `<span><i style="background:${hex}"></i><code>${hex}</code></span>`).join('')}</div>`;
}
function noteCard(n) {
  const noImage = DB[n.k]?.src === null && !n.doc;
  return `<article class="entry"><button class="cover" data-act="seeNote" data-id="${esc(n.id)}">${noImage ? `<span class="externalPlate">${esc(DB[n.k].origin)}<strong>文字笔记</strong><small>${esc(DB[n.k].number)}</small></span>` : previewCanvas(n.title)}</button><div><small>${when(n.time)}${n.doc ? ' · 含当时画面' : ''}</small>
 <h2>${esc(n.title)}</h2>${n.question ? `<span class="muted">${esc(n.question)}</span>` : ''}<p>${esc(n.text || '')}</p>${swatches(n)}
 <div class="inline">${btn('seeNote', '看记录', '', n.id, 'action')}${DB[n.k]?.src && !isPairNote(n) ? btn('revisit', '重新看', 'fit', n.id, 'plain') : ''}${btn('editObservation', '改写', 'note', n.id, 'plain')}${ib('removeNote', '删除观察', 'remove', n.id)}</div></div></article>`;
}
function renderShelfPage() {
  artObserver.disconnect();
  const docs = view === 'works',
    title = docs ? '旧作品' : '观察笔记',
    trash = Object.values(saved.works).filter((v) => v.removed),
    list = allNotes();
  document.title = title + ' · 观物';
  main.innerHTML =
    libraryNav(view) +
    notebookInfo() +
    (docs
      ? `<p class="archiveInfo">这里保留本机以前保存的作品，可以查看和导出。</p><div class="worksGrid">${listedWorks().map(workCard).join('')}</div>${trash.length ? `<details class="bin"><summary>最近删除（${trash.length}）</summary><div class="worksGrid">${trash.map(workCard).join('')}</div></details>` : ''}`
      : list.length
        ? list.map(noteCard).join('')
        : `<div class="blank"><h2>还没有观察笔记</h2><p>打开一件藏品，在「笔记」里写下你的发现，也可以放大后保存局部和色值。</p>${btn('go', '浏览全部藏品', 'right', 'catalog', 'action')}</div>`);
  $$('.little').forEach((c) => artObserver.observe(c));
  $$('.entry .cover canvas').forEach((c) => {
    const d = recordPreview(saved.notes[c.closest('[data-id]').dataset.id]);
    if (d) renderProof(c, d, true);
  });
}
function noteDialog(info, done) {
  modal(
    '笔记',
    `<p class="muted">${esc(info.title)} · ${!DB[info.k]?.src ? '文字笔记' : info.colors ? '画面和色值' : same(info.rect, full) ? '全图' : '局部'}</p>${swatches(info)}<textarea id="entryText" rows="3" maxlength="400" placeholder="我注意到……（可以不写）" aria-label="观察短句">${esc(info.text || '')}</textarea>
 <div class="formrow">${btn('closePopup', '取消')}<button class="action" id="saveEntry">保存笔记</button></div>`
  );
  $('#saveEntry').onclick = () => {
    const text = $('#entryText').value.trim();
    const n = saveObservation({ ...info, text });
    popup.close();
    if (done) done(n);
    toast(persistOK ? '已收进「我的收藏 · 观察笔记」' : '当前只能临时保存');
  };
}
function seeNote(id) {
  const n = saved.notes[id];
  if (!n || n.removed) return;
  const d = recordPreview(n);
  modal(
    '观察笔记',
    `<h3>${esc(n.title)}</h3><small>${when(n.time)}</small>${d ? previewCanvas(n.title) : ''}
 <p class="recordText">${esc(n.text || '')}</p>${swatches(n)}<div class="inline">
 ${n.work && saved.works[n.work] && !saved.works[n.work].removed ? btn('openWork', '查看旧作品', 'arrow', n.work) : ''}
 ${d ? btn('exportNote', '导出画面', 'save', id, 'plain') : ''}${ids.includes(n.k) ? btn('noteCredits', '另存署名与许可', 'save', n.k, 'plain') : ''}${btn('noteData', '另存记录', 'save', id, 'plain')}
 ${[...new Set([n.k, ...(n.keys || [])])]
   .filter((k) => ids.includes(k))
   .map((k) => btn('noteSource', DB[k].title, 'right', k, 'plain', `data-note-id="${esc(n.id)}"`))
   .join('')}</div>`
  );
  if (d) renderProof($('#popup canvas'), d);
}
function showRevisit() {
  const n = saved.notes[revisitId];
  if (!n || n.removed || !DB[n.k]?.src) {
    view = 'records';
    renderShelfPage();
    return;
  }
  document.title = '再看一次 · 观物';
  lookingAgain = null;
  main.innerHTML =
    libraryNav('records') +
    `<div class="subhead"><h1>再看一次</h1>${btn('go', '回到记录', 'left', 'records', 'plain')}</div>
 <div class="duo"><div><button data-act="againCrop" class="subject"><img src="${imageAsset(imageKey(n.k, n.photoKey)).src}" alt="重新观察整幅图像"></button>
 <div class="inline">${btn('againCrop', '重新取景', 'crop', '', 'action')}${btn('revealPast', '直接看上次', '', '', 'plain')}</div></div>
 <div id="past" aria-live="polite"><h2>今天，哪里让你停下来？</h2><p class="muted">可以重新选一处局部，也可以直接看上次的记录。</p></div></div>`;
}
function revealPast() {
  const n = saved.notes[revisitId];
  const panel = $('#past');
  panel.innerHTML = `<div class="twice">${lookingAgain ? '<section><h3>今天</h3>' + previewCanvas('新取景') + '</section>' : ''}<section><h3>上次 · ${when(n.time)}</h3>${previewCanvas('原取景')}</section></div>
 <p class="recordText">${esc(n.text || '')}</p>${swatches(n)}<div class="inline">${btn('logAgain', '保存新笔记', 'note', '', 'action')}${btn('seeNote', '查看旧记录', '', n.id)}</div>`;
  const arr = $$('canvas', panel);
  renderProof(arr.at(-1), recordPreview(n));
  if (lookingAgain) renderProof(arr[0], recordPreview({ k: n.k, photoKey:n.photoKey, rect: lookingAgain }));
  panel.scrollIntoView({ block: 'nearest' });
}
function jsonFile(value, name) {
  emitFile(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), name + '.json');
}
Object.assign(actions, {
  openWork,
  exportWork: (id) => exportBoard(saved.works[id]),
  workData: (id) => jsonFile(saved.works[id], '观物-旧作品'),
  workSources: (id) => {
    const doc = saved.works[id];
    downloadSources(boardKeys(doc), doc.credits || [], doc.title);
  },
  trashWork: (id) =>
    modal(
      '删除这份作品？',
      `<p>「${esc(saved.works[id].title)}」将移入最近删除。已收下的观察会保留。</p><div class="formrow">${btn('closePopup', '取消')}${btn('deleteWork', '移入最近删除', '', id, 'action')}</div>`
    ),
  deleteWork: (id) => {
    popup.close();
    saved.works[id].removed = Date.now();
    save();
    renderShelfPage();
    toast('已移至最近删除，可在页底恢复');
  },
  restoreWork: (id) => {
    delete saved.works[id].removed;
    save();
    renderShelfPage();
    toast('作品已恢复');
  },
  retrySave: () => {
    save();
    if (!storeDB)
      openDB(storeName).then((db) => {
        if (db) {
          storeDB = db;
          save();
        }
      });
  },
  backup: () => jsonFile({
    ...saved,
    favorites: Object.fromEntries(favoriteKeys().map(k => [k, saved.favorites[k] || 1])),
    palettes: window.MuseumPaletteFolder.snapshot()
  }, '观物-我的收藏'),
  retryExport: () => {
    popup.close();
    return exportBoard(lastExport);
  },
  seeNote,
  noteSource: (k, el) => {
    popup.close();
    rememberPage();
    const note = saved.notes[el.dataset.noteId];
    const origin = view === 'entry' ? entryOrigin : view === 'favorites' ? 'favorites' : 'records';
    const finder = MuseumFinder.returning;
    const state = {origin, category, query, browseLayout, finderItem:finder};
    history[finder ? 'replaceState' : 'pushState'](state, '', MuseumHall.itemLink(k, {photoKey:note?.photoKey}));
    restoreRoute();
  },
  editObservation: (id) => {
    const n = saved.notes[id];
    modal(
      '改写短句',
      `<textarea id="amend" rows="4" maxlength="400" aria-label="观察短句">${esc(n.text)}</textarea><div class="formrow">${btn('closePopup', '取消')}${btn('amended', '保存', '', id, 'action')}</div>`
    );
  },
  amended: (id) => {
    saved.notes[id].text = $('#amend').value;
    save();
    popup.close();
    renderShelfPage();
  },
  removeNote: (id) =>
    modal(
      '删除这条笔记？',
      `<p>这条笔记和其中保存的内容将一起删除。</p><div class="formrow">${btn('closePopup', '取消')}${btn('doRemoveNote', '删除观察', '', id, 'action')}</div>`
    ),
  doRemoveNote: (id) => {
    saved.notes[id] = { id, removed: true };
    save();
    popup.close();
    renderShelfPage();
  },
  exportNote: (id) => {
    const n = saved.notes[id];
    return exportBoard({ title: n.title, credits: [], ...recordPreview(n) });
  },
  noteCredits: (k) => downloadSources([k]),
  noteData: (id) => jsonFile(saved.notes[id], '观物-观察笔记'),
  revisit: (id) => {
    revisitId = id;
    showPage('revisit');
  },
  againCrop: (_, el, event) => {
    const n = saved.notes[revisitId];
    const asset = imageKey(n.k, n.photoKey);
    let start = lookingAgain || firstRect(asset);
    const img = el.querySelector('img');
    if (img && event.detail) {
      const b = img.getBoundingClientRect(),
        w = Math.min(b.width, b.height * ratio(asset)),
        h = w / ratio(asset);
      const x = (event.clientX - b.left - (b.width - w) / 2) / w,
        y = (event.clientY - b.top - (b.height - h) / 2) / h;
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) start = box(asset, [x, y, Math.min(0.32, start[2])], 1);
    }
    chooseCrop(asset, start, 1, (_, r) => {
      lookingAgain = r;
      revealPast();
    });
  },
  revealPast,
  logAgain: () => {
    const { k, keys, photoKey, title, topic, question } = saved.notes[revisitId];
    noteDialog({ k, keys, photoKey, title, topic, question, rect: lookingAgain || full }, () => showPage('records'));
  },
});
