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
async function loadDoc({asset}, small = false) {
  try {
    await (small ? thumbnail(asset) : ready(asset));
  } catch {
    throw Error('未载入《' + imageAsset(asset).title + '》');
  }
}
function failedExport(doc, error) {
  lastExport = doc;
  if (popup.open || viewer.open) return toast(error.message + '，请重试');
  modal('图像未能导出', `<p>${esc(error.message)}，笔记仍在本机。</p>${btn('retryExport', '重新导出')}`);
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
  paintNote(ctx, doc, small);
  c.dataset.ready = 'yes';
}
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
// Only an explicit save turns a photo draft into an object-level observation.
// Keep write feedback separate from the text stored in the library.
const pendingNotes = new Map();
const noteStatus = {
  draft: { pending: '正在暂存草稿…', done: '草稿已暂存在本机', failed: '草稿未暂存，刷新会丢失' },
  clear: { pending: '正在清除草稿…', done: '草稿已清除', failed: '未能清除本机草稿' },
  note: { pending: '正在保存笔记…', done: '笔记已保存', failed: '笔记仅在本页，请重试保存' },
};
function warnAboutDrafts(event) {
  event.preventDefault();
  event.returnValue = true;
}
function finishNoteWrites(ok, changed) {
  if (!pendingNotes.size && !changed) return;
  const field = $('#itemNote');
  const edit = field && pendingNotes.get(field.dataset.draft);
  if (edit) showDraftStatus(edit, ok ? 'done' : 'failed');
  else if (field && changed) showDraftStatus();
  if (!pendingNotes.size) return;
  if (ok) {
    pendingNotes.clear();
    removeEventListener('beforeunload', warnAboutDrafts);
  } else addEventListener('beforeunload', warnAboutDrafts);
}
function showDraftStatus(edit, state = persistOK ? 'pending' : 'failed') {
  const status = $('#itemDraftStatus');
  let text;
  if (edit) text = noteStatus[edit][state];
  else if (state === 'failed') text = '暂存不可用，刷新会丢失';
  else text = $('#itemNote').value ? '已恢复本机草稿' : '';
  $('#copyDraft').hidden = state !== 'failed' || !$('#itemNote').value.trim();
  $('#itemNoteHelp').hidden = state === 'failed';
  if (status.textContent !== text) status.textContent = text;
  status.classList.toggle('failed', state === 'failed');
}
function updateDraftControls(input) {
  const hasText = !!input.value.trim();
  $('#saveItemNote').disabled = !hasText;
  const badge = $('#itemTab-notes small');
  if (!!badge.textContent !== hasText) badge.textContent = hasText ? '草稿' : '';
}
function refreshRemoteDraft(key) {
  const input = $('#itemNote');
  if (input?.dataset.draft !== key) return;
  const text = saved.drafts[key] || '';
  if (text === input.value) return;
  input.value = text;
  updateDraftControls(input);
  showDraftStatus();
}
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
function bindItemNotes(k, photoKey, question) {
  const input = $('#itemNote'), submit = $('#saveItemNote');
  const draft = k + ':' + (photoKey || '');
  input.dataset.draft = draft;
  input.value = saved.drafts[draft] || '';
  updateDraftControls(input);
  showDraftStatus(pendingNotes.get(draft));
  $('#copyDraft').onclick = async () => {
    try {
      await navigator.clipboard.writeText(input.value);
      toast('已复制草稿');
    } catch {
      input.focus();
      input.select();
      toast('草稿已选中，请手动复制');
    }
  };
  input.oninput = () => {
    updateDraftControls(input);
    const text = input.value.trim() ? input.value : '';
    if (text === (saved.drafts[draft] || '')) return;
    if (text) saved.drafts[draft] = text;
    else delete saved.drafts[draft];
    const edit = text ? 'draft' : 'clear';
    pendingNotes.set(draft, edit);
    showDraftStatus(edit);
    saveDraft();
  };
  submit.onclick = () => {
    const text = input.value.trim();
    if (!text) return;
    // Commit the new note and draft removal in the same library revision.
    delete saved.drafts[draft];
    pendingNotes.set(draft, 'note');
    input.value = '';
    updateDraftControls(input);
    showDraftStatus('note', 'pending');
    saveObservation({k, photoKey, title: DB[k].title, question,
      rect: full, text, ...(pinned(k) ? {pin:k} : {})});
  };
  refreshItemNotes();
}
function recordPreview(n) {
  if (!DB[n.k]?.src) return null;
  return { k:n.k, title:n.title, asset:imageKey(n.k, n.photoKey), rect:n.rect || full };
}
function swatches(n) {
  if (!Array.isArray(n.colors)) return '';
  const colors = n.colors.filter((c) => /^#[a-f0-9]{6}$/i.test(c)).slice(0, 6);
  return `<div class="noteColors">${colors.map((hex) => `<span><i style="background:${hex}"></i><code>${hex}</code></span>`).join('')}</div>`;
}
function noteCard(n) {
  const noImage = !DB[n.k]?.src;
  return `<article class="entry"><button class="cover" data-act="seeNote" data-id="${esc(n.id)}">${noImage ? `<span class="externalPlate">${esc(DB[n.k]?.origin || "")}<strong>文字笔记</strong><small>${esc(DB[n.k]?.number || "")}</small></span>` : previewCanvas(n.title)}</button><div><small>${when(n.time)}</small>
 <h3>${esc(n.title)}</h3><p>${esc(n.text || '')}</p>${swatches(n)}
 <div class="inline">${btn('seeNote', '查看笔记', '', n.id, 'action')}${DB[n.k]?.src ? btn('revisit', '重新取景', 'fit', n.id, 'plain') : ''}${btn('editObservation', '编辑', 'note', n.id, 'plain')}${ib('removeNote', '删除笔记', 'remove', n.id)}</div></div></article>`;
}
function renderNotes() {
  $$('.entry .cover canvas').forEach((c) => {
    if (!c.getClientRects().length || c._seq) return;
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
    toast(persistOK ? '笔记已保存到「我的收藏」' : '当前只能临时保存');
  };
}
function seeNote(id) {
  const n = saved.notes[id];
  if (!n || n.removed) return;
  const d = recordPreview(n);
  modal(
    '笔记',
    `<h3>${esc(n.title)}</h3><small>${when(n.time)}</small>${d ? previewCanvas(n.title) : ''}
 <p class="recordText">${esc(n.text || '')}</p>${swatches(n)}<div class="inline">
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
    showPage('favorites');
    return;
  }
  document.title = '再看一次 · 观物';
  lookingAgain = null;
  main.innerHTML =
    `<div class="subhead"><h1>再看一次</h1>${btn('go', '返回我的收藏', 'left', 'favorites', 'plain')}</div>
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
    notes: saved.notes,
    favorites: Object.fromEntries(favoriteKeys().map(k => [k, saved.favorites[k] || 1])),
    palettes: window.MuseumPaletteFolder.snapshot(),
    patterns: window.MuseumLoom.saved()
  }, '观物-我的收藏'),
  retryExport: () => {
    popup.close();
    return exportNoteImage(lastExport);
  },
  seeNote,
  noteSource: (k, el) => {
    popup.close();
    rememberPage();
    const note = saved.notes[el.dataset.noteId];
    const origin = view === 'entry' ? entryOrigin : 'favorites';
    const finder = MuseumFinder.returning;
    const state = {origin, category, query, browseLayout, finderItem:finder};
    history[finder ? 'replaceState' : 'pushState'](state, '', MuseumHall.itemLink(k, {photoKey:note?.photoKey}));
    restoreRoute();
  },
  editObservation: (id) => {
    const n = saved.notes[id];
    modal(
      '编辑笔记',
      `<textarea id="amend" rows="4" maxlength="400" aria-label="观察短句">${esc(n.text)}</textarea><div class="formrow">${btn('closePopup', '取消')}${btn('amended', '保存', '', id, 'action')}</div>`
    );
  },
  amended: (id) => {
    saved.notes[id].text = $('#amend').value;
    save();
    popup.close();
    showFavorites();
  },
  removeNote: (id) =>
    modal(
      '删除这条笔记？',
      `<p>这条笔记和其中保存的内容将一起删除。</p><div class="formrow">${btn('closePopup', '取消')}${btn('doRemoveNote', '删除笔记', '', id, 'action')}</div>`
    ),
  doRemoveNote: (id) => {
    saved.notes[id] = { id, removed: true };
    save();
    popup.close();
    showFavorites();
  },
  exportNote: (id) => {
    const n = saved.notes[id];
    return exportNoteImage(recordPreview(n));
  },
  noteCredits: (k) => downloadSources([k]),
  noteData: (id) => jsonFile(saved.notes[id], '观物-笔记'),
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
    noteDialog({ k, keys, photoKey, title, topic, question, rect: lookingAgain || full }, () => showPage('favorites'));
  },
});
