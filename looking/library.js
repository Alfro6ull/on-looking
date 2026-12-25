'use strict';
const storeName = 'onlooking.library.v2',
  copyState = (v) => JSON.parse(JSON.stringify(v)),
  same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const uniqueKey = () => Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
const emptyLibrary = () => ({ schema: 2, revision: 0, notes: {}, favorites: {} });
let storeDB = null,
  writing = false,
  dirty = false,
  lastSaved,
  saved,
  syncLater = false;
function install(data) {
  saved = data;
  saved.favorites ??= {};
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
  const valid = data => data?.schema === 2 && data.notes;
  if (!valid(a)) return valid(b) ? b : null;
  return !valid(b) || a.revision > b.revision ? a : b;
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
}
async function startLibrary() {
  storeDB = await openDB(storeName);
  let initial = readCache();
  if (storeDB) {
    try {
      initial = currentVersion(initial, await fromDB(storeDB));
    } catch {
      storeDB = null;
    }
  }
  install(currentVersion(initial, null) || emptyLibrary());
  lastSaved = copyState(saved);
  storageStatus(cache(saved) || !!storeDB);
}
function reconcile(other) {
  const conflict = () => toast('另一个标签页同时修改了这一项，两份修改都已保留。');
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
  if (view === 'favorites' && !refreshPins) showFavorites();
  if (view === 'entry') refreshItemNotes();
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
  if (writing || dirty || popup.open) {
    syncLater = true;
    return;
  }
  syncLater = false;
  let incoming = readCache();
  if (storeDB)
    try {
      incoming = currentVersion(incoming, await fromDB(storeDB));
    } catch {}
  if (writing || dirty || popup.open) {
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
