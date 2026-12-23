'use strict';
function touchWork(w) {
  w.updated = Date.now();
  w.version = (w.version || 0) + 1;
}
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
        throw Error('未载入《' + DB[k].title + '》');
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
  paintBoard(ctx, false, scale, doc, small);
  c.dataset.ready = 'yes';
}
// Only the main navigation follows the most recent save. Direct links and
// the three notebook tabs always open the exact destination requested.
function recentShelf() {
  const pin = saved.favorites[favoriteKeys()[0]] || 0;
  const note = allNotes()[0]?.time || 0,
    art = listedWorks()[0]?.updated || 0;
  if (note && note >= Math.max(pin, art)) return 'records';
  return art > pin ? 'works' : 'favorites';
}
function libraryNav(tab) {
  const rows = [
    ['favorites', '收藏', favoriteKeys().length + basketSize()],
    ['records', '观察笔记', allNotes().length],
    ['works', '我的作品', listedWorks().length],
  ];
  return `<div class="notebook"><h1>我的手帐</h1><div class="inline">${btn('backup', '导出 JSON', 'save', '', 'plain')}</div></div><div class="workNav">${rows.map(([k, n, total]) => btn('go', n + (total ? `<span class="itemCount">${total}</span>` : ''), '', k, 'sectionLink', k === tab ? 'aria-current="page"' : '')).join('')}</div>`;
}
function openWork(id) {
  const previous = workId;
  if (!activateWork(id)) return toast('这份作品在最近删除中');
  if (view === 'board' && previous !== id)
    history.replaceState({ ...history.state, y: scrollY, work: previous }, '');
  showPage('board');
}
function makeWork(title, source) {
  const d = emptyWork(title);
  if (source) {
    d.paper = source.paper;
    d.layers = copyState(source.layers).map((t) => {
      delete t.book;
      return { ...t, uid: newLayerId() };
    });
    d.credits = copyState(source.credits);
    if (source.lesson) d.lesson = source.lesson;
    if (source.study) d.study = copyState(source.study);
  }
  saved.works[d.id] = d;
  save();
  openWork(d.id);
  return d;
}
function editName(id) {
  const old = saved.works[id];
  modal(
    old ? '作品改名' : '新建作品',
    `<label class="field">作品名称<input maxlength="48" id="workInput" type="text" value="${esc(old?.title || '未命名作品 ' + (listedWorks().length + 1))}"></label><div class="formrow">${btn('closePopup', '取消')}${btn('confirmWork', old ? '保存' : '新建', 'check', id, 'action')}</div>`
  );
  $('#workInput').select();
  $('#workInput').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) actions.confirmWork(id);
  };
}
function cardActions(id, removed) {
  return removed
    ? btn('restoreWork', '恢复', 'undo', id)
    : `${practiceRoom.resumeButton(saved.works[id])}${btn('workName', '改名', '', id, 'plain')}${btn('copyWork', '复制', 'copy', id, 'plain')}${reuseLink(saved.works[id])}${ib('trashWork', '删除作品', 'remove', id)}`;
}
function workCard(d) {
  return `<article class="workCard"><button class="cover" data-act="${d.removed ? 'restoreWork' : 'openWork'}" data-id="${d.id}">${d.layers.length ? previewCanvas(d.title, 'proof little') : '<span class="emptyWork">空白作品</span>'}<strong>${esc(d.title)}</strong></button>
 <small>${d.id === workId ? '正在编辑 · ' : ''}${when(d.updated)} · ${d.layers.length} 层</small><div class="inline">${cardActions(d.id, d.removed)}</div></article>`;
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
function returnInvitation() {
  if (custom || sessionGet('.deferRevisit')) return '';
  const old = allNotes().find((n) => DB[n.k] && Date.now() - n.time >= 7 * 86400000);
  if (!old) return '';
  return `<div id="returnInvite" class="inline"><p>还记得上次在哪里停下来吗？</p>${hasLesson(old.reading) ? btn('resumeReading', '回到这一课', 'left', old.reading, 'plain') : old.trail ? btn('fromObservation', '换一件再找找', 'arrow', old.id, 'plain') : btn(isPairNote(old) ? 'visitPair' : 'revisit', isPairNote(old) ? '再看这组' : '再看一次', 'arrow', old.id, 'plain')}${btn('later', '下次再说', '', '', 'plain')}</div>`;
}
function saveObservation(info) {
  const id = uniqueKey(),
    n = copyState({ id, time: Date.now(), ...info });
  saved.notes[id] = n;
  save();
  return n;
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
  if (!DB[k]) return null;
  const t = photo(k, n.rect || full);
  t.w = BW;
  t.w *= Math.min(1, BH / ph(t));
  return { paper: '#efece6', layers: [{ ...t, x: BW / 2, y: BH / 2, deg: 0 }] };
}
function noteCard(n) {
  return `<article class="entry"><button class="cover" data-act="seeNote" data-id="${n.id}">${previewCanvas(n.title)}</button><div><small>${when(n.time)}${n.doc ? ' · 含当时画面' : ''}</small>
 <h2>${esc(n.title)}</h2>${n.question ? `<span class="muted">${esc(n.question)}</span>` : ''}<p>${esc(n.text || '')}</p>
 <div class="inline">${hasLesson(n.reading) ? btn('resumeReading', '回到这一课', 'left', n.reading, 'action') : n.trail ? btn('fromObservation', '换一件再找找', 'arrow', n.id, 'action') : isPairNote(n) ? btn('visitPair', '再看这组', 'fit', n.id, 'action') : DB[n.k] ? btn('revisit', '重新看', 'fit', n.id, 'action') : ''}${btn('seeNote', '看记录', '', n.id)}${btn('editObservation', '改写', 'note', n.id, 'plain')}${ib('removeNote', '删除观察', 'remove', n.id)}</div></div></article>`;
}
function renderShelfPage() {
  artObserver.disconnect();
  const docs = view === 'works',
    title = docs ? '我的作品' : '观察笔记',
    trash = Object.values(saved.works).filter((v) => v.removed),
    list = allNotes();
  document.title = title + ' · 观物';
  main.innerHTML =
    libraryNav(view) +
    notebookInfo() +
    (docs
      ? `<div class="worksGrid">${listedWorks().map(workCard).join('') || `<div class="blank"><h2>从一张图开始拼贴</h2>${btn('go', '去创作室', 'arrow', 'create', 'action')}</div>`}</div>${trash.length ? `<details class="bin"><summary>最近删除（${trash.length}）</summary><div class="worksGrid">${trash.map(workCard).join('')}</div></details>` : ''}`
      : list.length
        ? list.map(noteCard).join('')
        : `<div class="blank"><h2>留下一处让你停下的细节</h2><p>在藏品百科里点「记一笔」，写下你的发现。</p>${btn('go', '逛藏品百科', 'right', 'catalog', 'action')}</div>`);
  $$('.little').forEach((c) => artObserver.observe(c));
  $$('.entry canvas').forEach((c, i) => {
    const d = recordPreview(list[i]);
    if (d) renderProof(c, d, true);
  });
}
function noteDialog(info, done) {
  modal(
    '保存观察',
    `<p class="muted">${esc(info.title)} · ${info.reading ? '保存原图和这一课的链接' : info.doc ? '保留一份当时的画面' : '留下此时看到的画面'}</p><textarea id="entryText" rows="3" maxlength="400" placeholder="我注意到……（可以不写）" aria-label="观察短句">${esc(info.text || '')}</textarea>
 ${info.doc && info.k && !info.trail ? '<label class="noteChoice"><input id="includeProof" type="checkbox" checked> 同时保存作品快照</label>' : ''}
 <div class="formrow">${btn('closePopup', '取消')}<button class="action" id="saveEntry">保存观察</button></div>`
  );
  $('#saveEntry').onclick = () => {
    const text = $('#entryText').value.trim();
    if ($('#includeProof') && !$('#includeProof').checked) delete info.doc;
    const n = saveObservation({ ...info, text });
    popup.close();
    if (done) done(n);
    toast(persistOK ? '已收进「我的手帐 · 观察笔记」' : '当前只能临时保存');
  };
}
function seeNote(id) {
  const n = saved.notes[id];
  if (!n || n.removed) return;
  const d = recordPreview(n);
  modal(
    '观察笔记',
    `<h3>${esc(n.title)}</h3><small>${when(n.time)}</small>${d ? previewCanvas(n.title) : ''}
 <p class="recordText">${esc(n.text)}</p><div class="inline">
 ${n.doc ? btn('restoreSnapshot', '用快照新建', 'copy', id) : ''}${n.work && saved.works[n.work] && !saved.works[n.work].removed ? btn('returnWork', '打开原作', 'arrow', n.work) : ''}
 ${d ? btn('exportNote', '导出画面', 'save', id, 'plain') : ''}${btn('noteData', '另存记录', 'save', id, 'plain')}
 ${hasLesson(n.reading) ? btn('resumeReading', '回到这一课', 'left', n.reading, 'plain') : n.trail ? btn('resumeDetail', n.trail.practice ? '继续练习' : '回看这次探索', 'left', id, 'plain') + btn('fromObservation', '换一件再找找', 'arrow', id, 'plain') : n.keys?.length === 2 ? btn('visitPair', '再看这组', '', id, 'plain') : DB[n.k] ? btn('noteSource', '读藏品百科', 'right', n.k, 'plain') : ''}</div>`
  );
  if (d) renderProof($('#popup canvas'), d);
}
function showRevisit() {
  const n = saved.notes[revisitId];
  if (!n || n.removed || !DB[n.k]) {
    view = 'records';
    renderShelfPage();
    return;
  }
  document.title = '再看一次 · 观物';
  lookingAgain = null;
  main.innerHTML =
    libraryNav('records') +
    `<div class="subhead"><h1>再看一次</h1>${btn('go', '回到记录', 'left', 'records', 'plain')}</div>
 <div class="duo"><div><button data-act="againCrop" class="subject"><img src="${DB[n.k].src}" alt="重新观察整幅图像"></button>
 <div class="inline">${btn('againCrop', '重新取景', 'crop', '', 'action')}${btn('revealPast', '直接看上次', '', '', 'plain')}</div></div>
 <div id="past" aria-live="polite"><h2>今天，哪里让你停下来？</h2><p class="muted">可以重新选一处局部，也可以直接看上次的记录。</p></div></div>`;
}
function revealPast() {
  const n = saved.notes[revisitId];
  const panel = $('#past');
  panel.innerHTML = `<div class="twice">${lookingAgain ? '<section><h3>今天</h3>' + previewCanvas('新取景') + '</section>' : ''}<section><h3>上次 · ${when(n.time)}</h3>${previewCanvas('原取景')}</section></div>
 <p class="recordText">${esc(n.text)}</p><div class="inline">${btn('logAgain', '另记一次', 'note', '', 'action')}${btn('seeNote', '查看旧记录', '', n.id)}</div>`;
  const arr = $$('canvas', panel);
  renderProof(arr.at(-1), recordPreview(n));
  if (lookingAgain) renderProof(arr[0], recordPreview({ k: n.k, rect: lookingAgain }));
  panel.scrollIntoView({ block: 'nearest' });
}
function jsonFile(value, name) {
  emitFile(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }), name + '.json');
}
Object.assign(actions, {
  later: () => {
    sessionSet('.deferRevisit', true);
    $('#returnInvite')?.remove();
  },
  workName: (id) => editName(id || workId),
  workNew: () => editName(''),
  openWork,
  confirmWork: (id) => {
    const title = $('#workInput').value.trim();
    if (!title) return $('#workInput').focus();
    popup.close();
    if (!id) return makeWork(title);
    const d = saved.works[id];
    d.title = title;
    touchWork(d);
    save();
    if (view === 'works') renderShelfPage();
    else showBoard();
  },
  copyWork: (id) => makeWork(saved.works[id].title + ' · 副本', saved.works[id]),
  trashWork: (id) =>
    modal(
      '删除这份作品？',
      `<p>「${esc(saved.works[id].title)}」将移入最近删除。已收下的观察会保留。</p><div class="formrow">${btn('closePopup', '取消')}${btn('deleteWork', '移入最近删除', '', id, 'action')}</div>`
    ),
  deleteWork: (id) => {
    popup.close();
    saved.works[id].removed = Date.now();
    if (!liveWorks().length) {
      const d = emptyWork();
      saved.works[d.id] = d;
    }
    if (id === workId) activateWork(liveWorks()[0].id);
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
  backup: () => jsonFile(saved, '观物-本机手帐'),
  retryExport: () => {
    popup.close();
    return exportBoard(lastExport);
  },
  logPair: () =>
    noteDialog({
      k: active().ids[0],
      title: active().title,
      keys: active().ids,
      question: active().question,
      rect: $('.readingPair .frame')._rect || full,
      pairRects: currentPairRects(),
      freePair: !!custom,
      match: (custom && matchPair) || null,
      text: $('#thought')?.value || saved.drafts[active().ids.join('-')] || '',
    }),
  logWork: () => {
    if (!saved.board.length) return toast('先在画板上放一些内容');
    const t = getSelected()?.k ? getSelected() : saved.board.find((t) => t.k);
    const layer =
      getSelected()?.type === 'exercise' ? getSelected() : saved.board.find((t) => t.type === 'exercise');
    noteDialog({
      ...(layer ? { trail: safeExploration({ ...layer, practice: true }) } : {}),
      k: t?.k,
      title: work().title,
      rect: t?.rect || full,
      work: workId,
      doc: copyState(work()),
    });
  },
  seeNote,
  noteSource: (k) => {
    popup.close();
    actions.read(k);
  },
  visitPair: (id) => {
    if (popup.open) popup.close();
    const { keys, freePair, match } = saved.notes[id];
    if (freePair) return compareTwo(keys[0], keys[1], match ? copyState(match) : null);
    const i = issues.findIndex((x) => same(x.ids, keys));
    if (i >= 0) {
      issue = i;
      custom = null;
      notesOpen = true;
      showPage();
    } else compareTwo(...keys);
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
      '删除这次观察？',
      `<p>将移除「${esc(saved.notes[id].title)}」的取景、短句和当时的快照。独立作品保留。</p><div class="formrow">${btn('closePopup', '取消')}${btn('doRemoveNote', '删除观察', '', id, 'action')}</div>`
    ),
  doRemoveNote: (id) => {
    saved.notes[id] = { id, removed: true };
    save();
    popup.close();
    renderShelfPage();
  },
  returnWork: (id) => {
    popup.close();
    openWork(id);
  },
  restoreSnapshot: (id) => {
    const d = saved.notes[id].doc;
    popup.close();
    makeWork(d.title + ' · 观察快照', d);
  },
  exportNote: (id) => {
    const n = saved.notes[id];
    popup.close();
    return exportBoard({ title: n.title, credits: [], ...recordPreview(n) });
  },
  noteData: (id) => jsonFile(saved.notes[id], '观物-观察笔记'),
  revisit: (id) => {
    revisitId = id;
    showPage('revisit');
  },
  againCrop: (_, el, event) => {
    const n = saved.notes[revisitId];
    let start = lookingAgain || firstRect(n.k);
    const img = el.querySelector('img');
    if (img && event.detail) {
      const b = img.getBoundingClientRect(),
        w = Math.min(b.width, b.height * ratio(n.k)),
        h = w / ratio(n.k);
      const x = (event.clientX - b.left - (b.width - w) / 2) / w,
        y = (event.clientY - b.top - (b.height - h) / 2) / h;
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) start = box(n.k, [x, y, Math.min(0.32, start[2])], 1);
    }
    chooseCrop(n.k, start, 1, (_, r) => {
      lookingAgain = r;
      revealPast();
    });
  },
  revealPast,
  logAgain: () => {
    const { k, keys, title, topic, question } = saved.notes[revisitId];
    noteDialog({ k, keys, title, topic, question, rect: lookingAgain || full }, () => showPage('records'));
  },
});
