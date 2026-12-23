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
  const { cols, rows, pixels } = colorIndex,
    bytes = atob(pixels[k]),
    pts = [];
  for (let i = 0; i < bytes.length; i += 3)
    pts.push(ok(bytes.charCodeAt(i), bytes.charCodeAt(i + 1), bytes.charCodeAt(i + 2)));
  return (colorGrids[k] = {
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
  const { cols, rows } = colorIndex,
    { pts, bytes, penalty, r } = grid(k),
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

let hits = [];
async function findHue() {
  const start = lens,
    k = start.k,
    p = start.picks.at(-1);
  if (!p) return;
  const focus = lab(p.hex),
    candidates = ids.filter((x) => x !== k);
  const me = $('[data-act=findHue]');
  me.disabled = true;
  me.textContent = '正在比对取景…';
  await new Promise((resolve) => requestAnimationFrame(resolve));
  if (lens !== start || p !== lens.picks.at(-1)) {
    if (lens) colorList();
    return;
  }
  colorList();
  const rank = candidates.map((id) => nearby(id, focus)).sort((a, b) => a.score - b.score);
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
    `<p class="findHue"><span style="background:${p.hex}"></span><code>${p.hex}</code>来自${DB[k].title}</p><p class="muted">从其余 ${candidates.length} 件里挑出三处近色，尽量避开大片纯色背景。点图并排看。</p><div style="margin-top:16px">${hits.map((r, i) => `<button class="hueResult" data-act="match" data-id="${i}"><canvas width="304" height="190"></canvas><div><b>${DB[r.k].title}</b><div class="selectedHex"><span style="background:${r.hex}"></span><code>${r.hex}</code></div></div>${icon('right')}</button>`).join('')}</div>`
  );
  $$('.hueResult canvas').forEach((c, i) => {
    let t = hits[i],
      rect = box(t.k, t.fr, 1.6);
    paint(c.getContext('2d'), t.k, rect, 0, 0, c.width, c.height, thumbs[i]);
  });
}
function match(id) {
  let r = hits[id],
    k = lens.k,
    p = lens.picks.at(-1);
  let m = {
    local: true,
    [k]: { hex: p.hex, fr: [p.x, p.y, Math.min(0.34, DB[k].fr[2] * 0.66)] },
    [r.k]: r,
  };
  popup.close();
  viewer.close();
  compareTwo(k, r.k, m);
}
Object.assign(actions, {
  findHue,
  match,
  moreContext: () => {
    matchPair.local = !matchPair.local;
    showPair();
    storeRoute(true);
  },
});

// The URL is shareable. Selection, scroll position and the viewer live only
// in history.state, so private notes and the board never enter a link.
history.scrollRestoration = 'manual';
function rememberPage() {
  if (routing || history.state?.preview) return;
  const state = {
    ...privateRoute(),
    study: view === 'studio' ? (history.state?.study ?? null) : null,
    fromShow: history.state?.fromShow,
    previousNote: history.state?.previousNote,
    y: scrollY,
    manual: view === 'catalog' ? manual : [],
    notes: view === 'show' && $('#notes')?.hidden === false,
  };
  if (view === 'show' && !custom) sessionSet('.exhibition.' + issue, { y: state.y, notes: state.notes });
  // Preserve the position when it changes. Avoid redundant writes to
  // WebKit's rate-limited history, especially on long creative sessions.
  const prior = history.state;
  if (
    (prior?.y || 0) === state.y &&
    !!prior?.notes === state.notes &&
    (prior?.study ?? null) === state.study &&
    (prior?.work ?? null) === state.work &&
    (prior?.entry ?? null) === state.entry &&
    same(prior?.manual || [], state.manual)
  )
    return;
  history.replaceState(state, '');
}
function storeRoute(replace = false) {
  const args = new URLSearchParams();
  let page = view;
  if (view === 'show') {
    if (custom) {
      page = 'pair';
      args.set('left', custom[0]);
      args.set('right', custom[1]);
      if (matchPair) {
        for (const [i, k] of custom.entries()) {
          const { hex, fr } = matchPair[k];
          args.set('spot' + i, [hex.slice(1), ...fr.slice(0, 2).map((v) => v.toFixed(8))].join(','));
        }
        if (!matchPair.local) args.set('wide', '1');
      }
    } else {
      page = 'exhibit';
      args.set('n', issue + 1);
    }
  } else if (view === 'catalog') {
    if (filter !== '全部') args.set('type', filter);
    if (query) args.set('q', query);
  }
  if (view === 'discover') args.set('n', featureIndex + 1);
  if (view === 'lesson') args.set('piece', lessonKey);
  if (view === 'sketch') args.set('piece', sketchKey);
  if (view === 'explore') storeExploration(args);
  if (view === 'entry') args.set('piece', readingKey);
  if (view === 'observe') args.set('n', issue + 1);
  if (view === 'studio') {
    args.set('piece', studioKey);
    args.set('method', methodId);
    if (draft.mode !== 'try') args.set('mode', draft.mode);
    if (studioOrigin !== null) args.set('n', studioOrigin + 1);
  }
  const hash = '#' + page + (args.size ? '?' + args : '');
  const state = {
    ...privateRoute(),
    manual: view === 'catalog' ? manual : [],
    notes: view === 'show' && notesOpen,
    y: replace ? scrollY : 0,
  };
  if (replace && location.hash === hash && same(history.state, state)) return;
  if (
    replace ||
    location.hash !== hash ||
    history.state?.preview ||
    history.state?.study !== state.study ||
    history.state?.previousNote !== state.previousNote ||
    history.state?.work !== state.work ||
    history.state?.entry !== state.entry
  )
    history[replace || history.state?.preview ? 'replaceState' : 'pushState'](state, '', hash);
}
function readMatch(p, pair) {
  const result = { local: p.get('wide') !== '1' };
  for (const [i, k] of pair.entries()) {
    const [hex, x, y] = (p.get('spot' + i) || '').split(',');
    if (!/^[0-9a-f]{6}$/i.test(hex) || ![x, y].every((t) => t && Number(t) >= 0 && Number(t) <= 1))
      return null;
    result[k] = {
      hex: '#' + hex.toUpperCase(),
      fr: [Number(x), Number(y), Math.min(0.34, DB[k].fr[2] * (i ? 0.72 : 0.66))],
    };
  }
  return result;
}
function restoreRoute() {
  const [name, params] = location.hash.slice(1).split('?'),
    p = new URLSearchParams(params),
    state = history.state || {};
  if (['gallery', 'book', 'plaque', 'study', 'loom'].includes(name)) return;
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
  routing = true;
  notesOpen = !!state.notes;
  custom = null;
  matchPair = null;
  const [a, b] = [p.get('left'), p.get('right')];
  if (name === 'pair' && a !== b && ids.includes(a) && ids.includes(b)) {
    custom = [a, b];
    matchPair = readMatch(p, custom);
  }
  if (name === 'lesson') lessonKey = hasLesson(p.get('piece')) ? p.get('piece') : 'pitcher';
  if (name === 'sketch') sketchKey = ids.includes(p.get('piece')) ? p.get('piece') : 'pitcher';
  if (name === 'explore') restoreExploration(p, state);
  if (name === 'entry') readingKey = ids.includes(p.get('piece')) ? p.get('piece') : 'wave';
  if (name === 'discover' || !name)
    featureIndex = cut((parseInt(p.get('n'), 10) || 1) - 1, 0, featured.length - 1);
  if (name === 'exhibit' || name === 'observe')
    issue = cut((parseInt(p.get('n'), 10) || 1) - 1, 0, issues.length - 1);
  if (name === 'catalog') {
    filter = categories.includes(p.get('type')) ? p.get('type') : '全部';
    query = (p.get('q') || '').slice(0, 150);
    manual = (state.manual || []).filter((k) => ids.includes(k)).slice(0, 2);
  }
  if (state.work && name === 'board') activateWork(state.work);
  if (name === 'studio') restoreStudio(p);
  if (name === 'revisit') revisitId = state.entry;
  showPage(
    !name
      ? 'discover'
      : [
            'discover',
            'explore',
            'lesson',
            'sketch',
            'cutout',
            'entry',
            'favorites',
            'create',
            'catalog',
            'board',
            'works',
            'records',
            'revisit',
            'observe',
            'studio',
          ].includes(name)
        ? name
        : 'show'
  );
  routing = false;
  if (state.y) window.scrollTo(0, state.y);
  if (state.preview && ids.includes(state.preview.k)) {
    const { k, rect, mode, picks } = state.preview;
    if (picks) colorMemory[k] = picks;
    openViewer(k, main, rect, true)
      .then(() => {
        if (lens && mode) lensMode(mode);
        if (state.candidates && lens?.picks.length) return findHue();
      })
      .catch(loadError);
  }
}
function privateRoute() {
  return {
    study: view === 'studio' ? studyId : null,
    work: view === 'board' ? workId : null,
    entry: view === 'revisit' ? revisitId : null,
    previousNote: view === 'explore' ? earlierId : null,
  };
}
startLibrary()
  .catch((err) => {
    console.warn('本机存储暂不可用', err);
    storeDB = null;
    install(currentVersion(readCache(), null) || importLegacy(null, readCache(storageKey)));
    lastSaved = copyState(saved);
    storageStatus(false);
  })
  .then(() => {
    addEventListener('popstate', restoreRoute);
    restoreRoute();
  });
