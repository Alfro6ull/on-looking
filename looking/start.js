const colorMemory = {},
  colorGrids = {};
// OKLab conversion from Björn Ottosson, https://bottosson.github.io/posts/oklab/
const lin = Array.from({ length: 256 }, (_, v) => {
  let a = v / 255;
  return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4;
});
function ok(r, g, b) {
  r = lin[r];
  g = lin[g];
  b = lin[b];
  let l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function lab(hex) {
  return ok(
    ...hex
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16))
  );
}
function dist(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}
// The exact sRGB values in this small index come from the published WebP files.
// Scanning it avoids decoding the full collection to find three related pieces.
function grid(k) {
  if (colorGrids[k]) return colorGrids[k];
  const { cols, rows, pixels } = specimenColors.pixels[k] ? specimenColors : colorIndex,
    bytes = atob(pixels[k]),
    pts = [];
  for (let i = 0; i < bytes.length; i += 3)
    pts.push(ok(bytes.charCodeAt(i), bytes.charCodeAt(i + 1), bytes.charCodeAt(i + 2)));
  return (colorGrids[k] = {
    cols,
    rows,
    pts,
    bytes,
    penalty: backgroundPenalty(pts, cols, rows),
    r: box(k, DB[k].fr, cols / rows),
  });
}
// A specimen mount or blank paper often matches white better than the
// subject. Downweight smooth patches connected to an edge and flat interiors.
// This is only a ranking hint. The displayed swatches stay actual pixels.
function backgroundPenalty(points, cols, rows) {
  const penalty = new Float32Array(points.length);
  const seen = new Uint8Array(points.length);
  for (let i = 0; i < points.length; i++) {
    const cx = i % cols;
    if (seen[i] || (cx > 0 && cx < cols - 1 && i >= cols && i < points.length - cols)) continue;
    const region = [i];
    seen[i] = 1;
    for (let m = 0; m < region.length; m++) {
      const q = region[m];
      for (const n of [q - 1, q + 1, q - cols, q + cols]) {
        if (n < 0 || n >= points.length || seen[n] || Math.abs((n % cols) - (q % cols)) > 1) continue;
        if (dist(points[i], points[n]) < 0.0016) {
          seen[n] = 1;
          region.push(n);
        }
      }
    }
    if (region.length >= points.length * 0.025) for (const q of region) penalty[q] = 0.035;
  }
  for (let y = 1; y < rows - 1; y++)
    for (let x = 1; x < cols - 1; x++) {
      const i = x + cols * y;
      let contrast = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx < 0 || x + dx >= cols || y + dy < 0 || y + dy >= rows) continue;
          contrast += Math.min(0.01, dist(points[i], points[i + dy * cols + dx]));
        }
      penalty[i] += 0.005 * Math.max(0, 1 - contrast / 0.035);
    }
  return penalty;
}
function nearby(k, color) {
  const { cols, rows, pts, bytes, penalty, r } = grid(k),
    diff = pts.map((p) => dist(color, p));
  let score = Infinity,
    idx = 0;
  for (let j = 1; j < rows - 1; j++)
    for (let i = 1; i < cols - 1; i++) {
      const q = i + j * cols,
        v =
          penalty[q] +
          diff[q] * 0.82 +
          0.045 * (diff[q - 1] + diff[q + 1] + diff[q - cols] + diff[q + cols]);
      if (v < score) {
        score = v;
        idx = q;
      }
    }
  const x = r[0] + (((idx % cols) + 0.5) / cols) * r[2],
    y = r[1] + ((Math.floor(idx / cols) + 0.5) / rows) * r[3];
  const hex =
    '#' +
    Array.from(bytes.slice(idx * 3, idx * 3 + 3), (c) => c.charCodeAt(0).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  return { k, x, y, score, hex, fr: [x, y, Math.min(0.34, DB[k].fr[2] * 0.72)] };
}

// Only "用最后一色找藏品" scans these full pixel grids. The offline
// edition embeds both. Share in-flight requests and retry only failed files.
const hueLoads = new Map();
function loadHueIndex(src) {
  if (hueLoads.has(src)) return hueLoads.get(src);
  const script = document.createElement('script');
  const pending = new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = () => {
      hueLoads.delete(src);
      script.remove();
      reject(new Error(src));
    };
  });
  hueLoads.set(src, pending);
  script.src = src;
  document.head.append(script);
  return pending;
}

let hits = [];
async function findHue() {
  const start = lens,
    k = start.k,
    p = start.picks.at(-1);
  if (!p) return;
  const focus = lab(p.hex),
    candidates = ids.filter((x) => x !== k && DB[x].src);
  const me = $('[data-act=findHue]');
  me.disabled = true;
  if (typeof colorIndex === 'undefined' || typeof specimenColors === 'undefined') {
    me.textContent = '正在载入相似色数据…';
    try {
      await Promise.all([
        typeof colorIndex === 'undefined' && loadHueIndex('looking/colors.js?v=loans1'),
        typeof specimenColors === 'undefined' && loadHueIndex('looking/special.js?v=loans1'),
      ]);
    } catch {
      if (lens === start && me.isConnected) {
        colorList();
        toast('相似色数据未能载入，请重试');
      }
      return;
    }
    if (lens !== start || !me.isConnected || p !== start.picks.at(-1)) return;
  }
  me.textContent = '正在比对取景…';
  await new Promise((resolve) => requestAnimationFrame(resolve));
  if (lens !== start || p !== lens.picks.at(-1)) {
    if (lens) colorList();
    return;
  }
  const rank = [];
  for (let i = 0; i < candidates.length; i++) {
    if (i % 40 === 0) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (lens !== start || p !== start.picks.at(-1) || popup.open || lens.mode !== 'pickColor') {
        if (lens === start) colorList();
        return;
      }
    }
    rank.push(nearby(candidates[i], focus));
  }
  rank.sort((a, b) => a.score - b.score);
  hits = rank.slice(0, 3);
  let thumbs;
  try {
    thumbs = await Promise.all(hits.map((r) => thumbnail(r.k)));
  } finally {
    if (lens === start) colorList();
  }
  if (start !== lens || start.picks.at(-1) !== p || popup.open) return;
  if (!history.state?.candidates) history.pushState({ ...history.state, candidates: true }, '');
  modal(
    '以色寻物',
    `<p class="findHue"><span style="background:${p.hex}"></span><code>${p.hex}</code>来自${DB[k].title}</p><p class="muted">从其余 ${candidates.length} 件有图藏品里挑出三处近色，尽量避开大片纯色背景。点图查看藏品。</p><div style="margin-top:16px">${hits.map((r, i) => `<button class="hueResult" data-act="match" data-id="${i}"><canvas width="304" height="190"></canvas><div><b>${esc(DB[r.k].title)}</b><div class="selectedHex"><span style="background:${r.hex}"></span><code>${r.hex}</code></div></div>${icon('right')}</button>`).join('')}</div>`
  );
  $$('.hueResult canvas').forEach((c, i) => {
    let t = hits[i],
      rect = box(t.k, t.fr, 1.6);
    paint(c.getContext('2d'), t.k, rect, 0, 0, c.width, c.height, thumbs[i]);
  });
}
Object.assign(actions, {
  findHue,
  match: (id) => {
    const item = hits[id];
    if (!item) return;
    popup.close();
    viewer.close();
    actions.read(item.k);
  },
});

// Private notes and viewer selections live only in the current history entry.
history.scrollRestoration = 'manual';
function rememberPage() {
  if (routing || history.state?.preview) return;
  if ((history.state?.y || 0) !== scrollY) history.replaceState({ ...history.state, y: scrollY }, '');
}
function routeState(y = 0) {
  return {
    y,
    entry: view === 'revisit' ? revisitId : null,
    browseLayout, query, category, ...colorResults.route(),
    ...(view === 'entry' ? {origin: entryOrigin, gridAnchor:history.state?.gridAnchor} : {}),
  };
}
function storeRoute(replace = false, itemOptions) {
  const args = new URLSearchParams();
  if (view === 'catalog') browseParams(args);
  const hash = view === 'entry' ? MuseumHall.itemLink(readingKey, itemOptions) :
    view === 'gallery' ? MuseumHall.galleryFragment() : '#' + view + (args.size ? '?' + args : '');
  const state = routeState(replace ? scrollY : 0);
  const preview = history.state?.preview;
  if (location.hash === hash && !preview && history.state?.entry === state.entry) return;
  history[replace || preview ? 'replaceState' : 'pushState'](state, '', hash);
}
function resolvePage(name, p, state) {
  const browsing = !name || ['catalog', 'gallery', 'loom'].includes(name);
  const type = p.get('type') || (!browsing && state.category);
  category = subjects.has(type) ? type : '全部';
  query = (p.get('q') ?? (!browsing && typeof state.query === 'string' ? state.query : '')).slice(0, 150);
  if (browsing) return !name || name === 'catalog' ? 'catalog' : 'gallery';
  browseLayout = state.browseLayout || (p.get('from') === 'gallery' ? p.get('hall') || 'cabinet' : 'grid');
  if (name === 'study') {
    entryOrigin = state.origin || (p.get('from') === 'gallery' ? 'gallery'
      : p.has('type') || p.has('q') ? 'catalog' : '');
    return 'entry';
  }
  if (name === 'revisit') {
    revisitId = state.entry;
    return DB[saved.notes[revisitId]?.k]?.src ? 'revisit' : 'favorites';
  }
  if (name === 'favorites' || name === 'palettes') return name;
  query = '';
  return 'catalog';
}
function restoreRoute() {
  let [name, params] = location.hash.slice(1).split('?'),
    p = new URLSearchParams(params),
    state = history.state || {};
  if (popup.open) popup.close();
  if (viewer.open && state.preview?.k === lens?.k && lens.base === location.href) {
    if (state.candidates) findHue().catch(loadError);
    return;
  }
  if (viewer.open) {
    const samePage = lens?.base === location.href;
    viewer.close();
    if (samePage && !state.preview) {
      window.scrollTo(0, state.y || 0);
      return;
    }
  }
  const next = resolvePage(name, p, state);
  if (next === 'catalog' || (next === 'entry' && entryOrigin === 'catalog')) {
    colorResults.prepare({mode:p.get('match') || state.match, memory:state.resultMemory, params:p});
  }
  const returningToGrid = view === 'entry' && next === 'catalog';
  const redirect = name && !['loom', 'study'].includes(name) && next !== name && next !== 'entry';
  routing = true;
  try {
    showPage(next);
  } finally {
    routing = false;
  }
  if (redirect || (name === 'catalog' && ((p.has('type') && !subjects.has(p.get('type'))) || p.has('new')))) {
    storeRoute(true);
    return;
  }
  if (state.y) window.scrollTo(0, state.y);
  if (returningToGrid && state.gridAnchor) seekCard(state.gridAnchor.k, state.gridAnchor);
  if (state.preview && ids.includes(state.preview.k) && DB[state.preview.k].src) {
    const { k, rect, mode, picks } = state.preview;
    if (picks) colorMemory[imageKey(k, state.preview.photoKey)] = picks;
    openViewer(k, main.hidden ? $('#museum') : main, rect, true)
      .then(() => {
        if (lens && mode) lensMode(mode);
        if (state.candidates && lens?.picks.length) return findHue();
      })
      .catch(loadError);
  }
}
startLibrary()
  .catch((err) => {
    console.warn('本机存储暂不可用', err);
    storeDB = null;
    install(currentVersion(readCache(), null) || emptyLibrary());
    lastSaved = copyState(saved);
    storageStatus(false);
  })
  .then(() => {
    addEventListener('popstate', restoreRoute);
    restoreRoute();
  });
