'use strict';
// A revision is a complete library. Only an active tab knows which work is open.
// The v1 keys remain intact, including when migration cannot finish.
const storeName = 'onlooking.library.v2',
  copyState = (v) => JSON.parse(JSON.stringify(v)),
  same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function newLayerId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
}
function sessionGet(k, alt = null) {
  try {
    return JSON.parse(sessionStorage.getItem(storeName + k)) ?? alt;
  } catch {
    return alt;
  }
}
function sessionSet(k, v) {
  try {
    sessionStorage.setItem(storeName + k, JSON.stringify(v));
  } catch {}
}
const uniqueKey = () => newLayerId();
const blankTitle = '我的拼贴';
function emptyWork(title = blankTitle, id = uniqueKey()) {
  return { id, title, layers: [], paper: '#fffefb', credits: [], updated: Date.now(), created: Date.now() };
}
const worksHistory = new Map();
let workId = sessionGet('.focus', 'first'),
  storeDB = null,
  writing = false,
  dirty = false,
  lastSaved,
  saved,
  syncLater = false;
const work = () => saved.works[workId];
const liveWorks = () =>
  Object.values(saved.works)
    .filter((x) => !x.removed)
    .sort((a, b) => b.updated - a.updated);
function listedWorks() {
  return liveWorks().filter(
    (w) => w.id !== 'first' || w.version || w.layers.length || ![blankTitle, '我的灵感板'].includes(w.title)
  );
}
function install(data) {
  saved = data;
  saved.favorites ??= {};
  const initial = saved.works.first;
  if (initial && !initial.version && !initial.layers.length && initial.title === '我的灵感板')
    initial.title = blankTitle;
  if (!work() || work().removed) {
    workId = liveWorks()[0]?.id || 'first';
    if (!work() || work().removed) {
      workId = uniqueKey();
      saved.works[workId] = emptyWork(blankTitle, workId);
    }
  }
  sessionSet('.focus', workId);
  Object.defineProperty(saved, 'board', {
    configurable: true,
    get() {
      return work().layers;
    },
    set(layers) {
      work().layers = layers;
    },
  });
}
function activateWork(id) {
  if (!saved.works[id] || saved.works[id].removed) return false;
  if (workId !== id) {
    worksHistory.set(workId, { past, future, selected });
    workId = id;
    sessionSet('.focus', id);
    ({ past, future, selected } = worksHistory.get(id) || { past: [], future: [], selected: -1 });
    dragPiece = rangeStart = null;
  }
  return true;
}
function refreshSharedBoard(uid) {
  const t = $('#thought');
  if (t && view === 'show' && document.activeElement !== t)
    t.value = saved.drafts[active().ids.join('-')] || '';
  selected = saved.board.findIndex((l) => l.uid === uid);
  past = [];
  future = [];
  dragPiece = rangeStart = null;
  if (view === 'board') showBoard();
}
function openDB(name) {
  return new Promise((resolve) => {
    const q = indexedDB.open(name, 1);
    q.onupgradeneeded = () => q.result.createObjectStore('desk');
    q.onblocked = q.onerror = () => resolve(null);
    q.onsuccess = () => {
      q.result.onversionchange = () => q.result.close();
      resolve(q.result);
    };
  }).catch(() => null);
}
function readCache(key = storeName) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function fromDB(db) {
  return new Promise((resolve, reject) => {
    if (!db) return resolve(null);
    const r = db.transaction('desk').objectStore('desk').get('current');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function currentVersion(a, b) {
  return a?.schema === 2 && a.works && a.notes && (!b?.works || a.revision > b.revision)
    ? a
    : b?.schema === 2
      ? b
      : null;
}
function canonicalOld(old) {
  if (!old || !Array.isArray(old.board) || !old.drafts) return null;
  const data = copyState(old);
  data.board.forEach((t, i) => {
    t.uid ||= 'old-' + i;
  });
  return data;
}
function importLegacy(now, v1) {
  const v = canonicalOld(v1);
  const data = now || {
    schema: 2,
    revision: 0,
    works: { first: emptyWork(blankTitle, 'first') },
    drafts: {},
    notes: {},
    legacy: -1,
  };
  if (!v) return data;
  const rev = v.revision || 0;
  if (data.legacy >= rev) return data;
  const first =
    !now ||
    (data.legacy < 0 && data.works.first && !data.works.first.version && !data.works.first.layers.length);
  const target = first ? 'first' : 'recovery-' + rev;
  const w = emptyWork(first ? '我的灵感板' : '旧版恢复稿 ' + rev, target);
  w.layers = v.board;
  data.works[target] = w;
  for (const [k, s] of Object.entries(v.drafts))
    if (typeof s === 'string') {
      if (data.drafts[k] && data.drafts[k] !== s) (w.recoveredDrafts ??= {})[k] = s;
      else data.drafts[k] = s;
    }
  data.legacy = rev;
  return data;
}
function cache(data) {
  try {
    localStorage.setItem(storeName, JSON.stringify(data));
    return true;
  } catch {
    try {
      localStorage.setItem(storeName + '.ping', String(Date.now()));
    } catch {}
    return false;
  }
}
function storageStatus(ok) {
  persistOK = ok;
  const bar = $('#saveNotice');
  if (bar) bar.hidden = ok;
  if ($('.deskFoot')) $('.deskFoot').textContent = saveMessage();
}
function saveMessage() {
  return (
    (persistOK ? '自动保存在本机浏览器。' : '未能保存，请在关闭前导出。') +
    '可导出 2400 × 1650 像素的 PNG 和本稿来源。'
  );
}
async function startLibrary() {
  const [oldDB, db] = await Promise.all([openDB(storageKey), openDB(storeName)]);
  let old = canonicalOld(readCache(storageKey));
  try {
    const prev = canonicalOld(await fromDB(oldDB));
    if (prev && (!old || prev.revision > old.revision)) old = prev;
  } catch {
  } finally {
    oldDB?.close();
  }
  storeDB = db;
  let initial = currentVersion(readCache(), null);
  if (db) {
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction('desk', 'readwrite'),
          s = tx.objectStore('desk'),
          r = s.get('current');
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
        r.onsuccess = () => {
          const current = currentVersion(readCache(), r.result);
          initial = importLegacy(current ? copyState(current) : null, old);
          if (!same(initial, r.result)) {
            initial.revision++;
            s.put(initial, 'current');
          }
        };
      });
      const verified = await fromDB(db);
      if (
        !verified?.works ||
        verified.revision < initial.revision ||
        (verified.revision === initial.revision && !same(verified, initial))
      )
        throw Error('无法读回作品');
      initial = currentVersion(initial, verified);
    } catch {
      storeDB = null;
    }
  }
  if (!storeDB) initial = importLegacy(initial, old);
  const requested = sessionGet('.focus');
  install(initial);
  if (!requested && listedWorks().length && !work().layers.length) activateWork(listedWorks()[0].id);
  lastSaved = copyState(saved);
  storageStatus(cache(saved) || !!storeDB);
}
function mergeLayers(before, mine, other, conflict) {
  const index = (a) => new Map(a.map((v) => [v.uid, v]));
  const prev = index(before),
    local = index(mine),
    remote = index(other),
    out = [];
  const order = (a) => a.filter((t) => prev.has(t.uid)).map((t) => t.uid);
  const preferOther = same(order(mine), order(before)) && !same(order(other), order(before));
  const keys = new Set([
    ...(preferOther ? remote : local).keys(),
    ...(preferOther ? local : remote).keys(),
  ]);
  for (const id of keys) {
    const b = prev.get(id),
      l = local.get(id),
      r = remote.get(id);
    if (same(l, b)) {
      if (r) out.push(r);
    } else if (same(r, b) || same(r, l)) {
      if (l) out.push(l);
    } else {
      if (l) out.push(l);
      if (r) out.push(l ? { ...r, uid: uniqueKey() } : r);
      conflict();
    }
  }
  return out;
}
function reconcile(other) {
  const conflict = () => toast('另一个标签页同时修改了这一项，两份修改都已保留。');
  const uid = getSelected()?.uid,
    oldID = workId;
  let changed = false;
  for (const [id, r] of Object.entries(other.works)) {
    const b = lastSaved.works[id],
      l = saved.works[id];
    if (same(b, r) || same(l, r)) continue;
    worksHistory.delete(id);
    if (id === workId) changed = true;
    if (!l || !b || same(l, b)) saved.works[id] = copyState(r);
    else {
      const layers = mergeLayers(b.layers, l.layers, r.layers, conflict);
      if (r.removed || l.removed) {
        // Retain the edited version even when another tab deleted it.
        if (!r.removed || !l.removed) {
          delete l.removed;
          toast('另一个标签正在编辑，已保留这份作品。');
        }
      }
      for (const key of ['paper', 'title', 'credits', 'lesson'])
        if (same(l[key], b[key]) && key in r) l[key] = copyState(r[key]);
      l.layers = layers;
      l.updated = Math.max(l.updated, r.updated);
      l.version = Math.max(l.version || 0, r.version || 0) + 1;
    }
  }
  for (const [k, t] of Object.entries(other.drafts)) {
    const b = lastSaved.drafts[k],
      a = saved.drafts[k];
    if (b === t || a === t) continue;
    if (a === b) saved.drafts[k] = t;
    else {
      saved.drafts[k] = [t, a].filter(Boolean).join('\n');
      conflict();
    }
  }
  for (const [k, n] of Object.entries(other.notes)) {
    const b = lastSaved.notes[k],
      l = saved.notes[k];
    if (same(b, n) || same(l, n)) continue;
    if (!l || same(l, b)) saved.notes[k] = copyState(n);
    else {
      const id = uniqueKey();
      saved.notes[id] = { ...n, id };
      conflict();
    }
  }
  // A zero timestamp marks an explicit removal. Merge by object so that
  // independent picks in different tabs never overwrite the rest of the shelf.
  let refreshPins = false;
  for (const [k, value] of Object.entries(other.favorites || {})) {
    if (!ids.includes(k) || saved.favorites[k] === value || saved.favorites[k] !== lastSaved.favorites?.[k])
      continue;
    saved.favorites[k] = value;
    refreshPins = true;
  }
  if (refreshPins) refreshFavorites();
  saved.legacy = Math.max(saved.legacy, other.legacy);
  install(saved);
  if (changed || workId !== oldID) refreshSharedBoard(uid);
  if (view === 'works' || view === 'records') renderShelfPage();
  if (view === 'favorites' && !refreshPins) showFavorites();
  const field = $('#thought');
  if (field && field !== document.activeElement) field.value = saved.drafts[active().ids.join('-')] || '';
}
function commitLibrary(remote) {
  const newer = currentVersion(readCache(), remote);
  if (newer && newer.revision > lastSaved.revision) reconcile(newer);
  saved.revision = Math.max(saved.revision, newer?.revision || 0) + 1;
  const data = copyState(saved);
  dirty = false;
  lastSaved = data;
  return data;
}
function save() {
  dirty = true;
  flushLibrary();
}
function flushLibrary() {
  if (writing || !dirty) return;
  writing = true;
  const done = () => {
    writing = false;
    if (dirty) flushLibrary();
    else if (syncLater) syncOtherTab();
  };
  function fallback() {
    if (dirty) commitLibrary(null);
    storageStatus(cache(lastSaved));
    done();
  }
  if (!storeDB) {
    if (navigator.locks) navigator.locks.request(storeName, fallback).catch(fallback);
    else fallback();
    return;
  }
  try {
    let data;
    const t = storeDB.transaction('desk', 'readwrite'),
      s = t.objectStore('desk'),
      r = s.get('current');
    r.onsuccess = () => {
      data = commitLibrary(r.result);
      s.put(data, 'current');
    };
    t.oncomplete = () => {
      if (!dirty && data) {
        cache(data);
        storageStatus(true);
      }
      done();
    };
    t.onabort = fallback;
  } catch {
    fallback();
  }
}
async function syncOtherTab() {
  if (!saved) return;
  if (writing || dirty || dragPiece || rangeStart || popup.open) {
    syncLater = true;
    return;
  }
  syncLater = false;
  let incoming = readCache();
  if (storeDB)
    try {
      incoming = currentVersion(incoming, await fromDB(storeDB));
    } catch {}
  if (writing || dirty || dragPiece || rangeStart || popup.open) {
    syncLater = true;
    return;
  }
  if (incoming?.schema === 2 && incoming.revision > lastSaved.revision) {
    reconcile(incoming);
    saved.revision = incoming.revision;
    lastSaved = copyState(saved);
  }
}
addEventListener('storage', (e) => {
  if (e.key === storeName || e.key === storeName + '.ping') syncOtherTab();
  if (e.key === storageKey && saved) {
    const late = canonicalOld(readCache(storageKey));
    if (late && (late.revision || 0) > saved.legacy) {
      importLegacy(saved, late);
      save();
      toast('旧版的新改动已保存为恢复稿');
    }
  }
});
addEventListener('focus', syncOtherTab);
popup.addEventListener('close', syncOtherTab);
addEventListener('pagehide', () => {
  if (!saved || (!writing && !dirty)) return;
  if (dirty) commitLibrary(null);
  cache(lastSaved);
});
addEventListener('pageshow', (e) => {
  if (e.persisted) syncOtherTab();
});
