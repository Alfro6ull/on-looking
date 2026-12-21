'use strict';
let exploration = { piece: 'shell' },
  earlierId = null;

function safeExploration({ piece, detail, level, portrait, practice, find, wide }) {
  if (!departureIds.includes(piece)) piece = 'shell';
  if (!Object.hasOwn(departures[piece].details, detail)) return { piece };
  const d = experiments[detail],
    n = parseInt(level, 10);
  const valid =
    Object.hasOwn(d.finds, find) && find !== piece && find !== departures[piece].details[detail][2];
  return {
    piece,
    detail,
    level: Number.isFinite(n) ? cut(n, d.min, d.max) : d.init,
    portrait: portrait ?? matchMedia('(max-width: 760px)').matches,
    find: valid ? find : null,
    practice: !valid && !!practice,
    wide: !valid && !practice && !!wide,
  };
}

function restoreExploration(p, state) {
  exploration = safeExploration({
    piece: p.get('piece'),
    detail: p.get('detail'),
    level: p.get('level'),
    portrait: p.has('format') ? p.get('format') === 'tall' : null,
    practice: p.get('mode') === 'try',
    find: p.get('find'),
    wide: p.get('full') === '1',
  });
  earlierId = exploration.find ? state.previousNote : null;
}
function storeExploration(p) {
  const { piece, detail, level, portrait, practice, find, wide } = exploration;
  p.set('piece', piece);
  if (!detail) return;
  p.set('detail', detail);
  if (find) p.set('find', find);
  if (practice) p.set('mode', 'try');
  if (practice || level !== experiments[detail].init) p.set('level', level);
  p.set('format', portrait ? 'tall' : 'wide');
  if (wide) p.set('full', '1');
}
function exploreTo(data, note = null) {
  const next = safeExploration(data);
  if (popup.open) popup.close();
  exploration = next;
  earlierId = note;
  showPage('explore');
}
function routeCrops(r) {
  const [, a, other, b] = departures[r.piece].details[r.detail],
    aspect = r.portrait ? 0.9 : 1.55;
  return {
    keys: [r.piece, other],
    fr: [a, b],
    aspect,
    rects: [box(r.piece, a, aspect), box(other, b, aspect)],
  };
}
function journeySeen() {
  const seen = readCache(storeName + '.seen');
  return Array.isArray(seen) ? seen.filter((k) => ids.includes(k)) : [];
}
function markSeen(...keys) {
  const order = [...new Set([...keys, ...journeySeen()])];
  try {
    localStorage.setItem(storeName + '.seen', JSON.stringify(order));
  } catch {}
}
function findAnother(r, note = null) {
  const { keys } = routeCrops(r);
  const prior = saved.notes[note]?.trail?.find;
  const choices = Object.keys(experiments[r.detail].finds).filter(
    (k) => !keys.includes(k) && k !== r.find && k !== prior
  );
  const past = [
    ...new Set([...journeySeen(), ...favoriteKeys(), ...allNotes().flatMap((n) => n.keys || [n.k])]),
  ];
  // Unseen pieces first, then the one least recently viewed on this browser.
  const find =
    choices.find((k) => !past.includes(k)) || choices.sort((a, b) => past.indexOf(b) - past.indexOf(a))[0];
  exploreTo({ ...r, find, practice: false }, note);
}

// Contact sheets use the same image coordinates as the zoom tool. CSS crops
// the thumbnail without loading six full-size files on the home page.
function windowImage(k, fr, aspect, small = false) {
  const [x, y, w, h] = box(k, fr, aspect);
  return `<span class="windowImage" style="aspect-ratio:${aspect}"><img ${small ? 'loading="lazy"' : ''} alt="" src="${small ? DB[k].thumb : DB[k].src}" style="width:${100 / w}%;height:${100 / h}%;left:${(-x * 100) / w}%;top:${(-y * 100) / h}%"></span>`;
}
function departureStrip(activeKey = '') {
  const keys = departureIds.filter((k) => k !== activeKey);
  return `<section class="departureStrip"><h2>${activeKey ? '换个起点' : '从一个细节出发'}</h2><div class="departures" style="--count:${keys.length}">${keys.map((k) => btn('depart', windowImage(k, departures[k].cover, 1.26, true) + `<span>${DB[k].title}</span>`, '', k, 'departure')).join('')}</div></section>`;
}
function entryDeparture(k) {
  if (!departureIds.includes(k)) return '';
  const images = Object.values(departures[k].details)
    .map(([, a]) => windowImage(k, a, 1.45, true))
    .join('');
  return btn(
    'depart',
    `<span>${images}</span>选个细节，看看它像什么${icon('right')}`,
    '',
    k,
    'entryDeparture'
  );
}
function exploreCaption(k) {
  return `<figcaption>${btn('read', DB[k].title, '', k, 'objectName')}<span>${DB[k].sub}</span>${ib('zoom', '放大与取色 · ' + DB[k].title, 'zoom', k)}${favorite(k, true)}</figcaption>`;
}
function inspectWhole(k) {
  return `<button class="whole" data-act="zoom" data-id="${k}" aria-label="放大${DB[k].title}与取色"><img src="${DB[k].src}" alt="${DB[k].title}"></button>`;
}
function showDeparture(k) {
  const source = departures[k];
  markSeen(k);
  document.title = DB[k].title + ' · 自由探索 · 观物';
  main.innerHTML =
    exhibitionBar(false, k) +
    `<div class="departurePage"><figure>${inspectWhole(k)}${exploreCaption(k)}</figure>
  <section><h1>${source.title}，<br>你先看见了什么？</h1>
  <div class="detailChoices">${Object.entries(source.details)
    .map(([key, [name, a]]) =>
      btn(
        'followDetail',
        windowImage(k, a, 1.86) + `<span>${name}</span>${icon('right')}`,
        '',
        key,
        'detailChoice'
      )
    )
    .join('')}</div>
  </section></div>${departureStrip(k)}`;
}
function exploreBack() {
  return btn('depart', '换个细节', 'left', exploration.piece, 'plain');
}
function pairedFrames() {
  const { keys, fr, aspect } = routeCrops(exploration);
  return keys
    .map(
      (k, i) =>
        `<figure><div class="imageSlot" style="aspect-ratio:${aspect}">${exploration.wide ? inspectWhole(k) : frame(k, fr[i])}</div>${exploreCaption(k)}</figure>`
    )
    .join('');
}
function showDetail() {
  const { piece, detail, wide } = exploration,
    [label, , k, , q, clue] = departures[piece].details[detail],
    d = experiments[detail];
  document.title = DB[piece].title + ' × ' + DB[k].title + ' · ' + label + ' · 观物';
  markSeen(piece, k);
  main.innerHTML = `<div class="trailTop">${exploreBack()}<span>${label}</span>${btn('lookWide', wide ? '回看局部' : '看两件全貌', 'fit', '', 'plain', `aria-pressed="${wide}"`)}</div>
  <div class="trailPair${exploration.portrait ? ' portraitPair' : ''}">${pairedFrames()}</div>
  <section class="trailPrompt">
   <div><h1>${q}</h1><details><summary>给我一点提示</summary><p>${clue}</p></details></div>
   <div class="trailActions">${btn('tryDetail', d.invite, 'right', '', 'action')}<div class="inline">${btn('markDetail', '记一笔', 'note', '', 'plain') + btn('nextFind', '再找一件', 'arrow', '', 'plain')}</div></div>
  </section>`;
  frames();
}

function showPractice() {
  const { piece, detail, level } = exploration,
    d = experiments[detail];
  const { keys, fr, aspect } = routeCrops(exploration);
  document.title = d.title + ' · 创作室 · 观物';
  markSeen(...keys);
  main.innerHTML = `<div class="trailTop">${btn('backDetail', '返回对照', 'left', '', 'plain')}${btn('depart', '换个细节', 'arrow', piece, 'plain')}</div>
   <div class="practicePage"><figure><div id="studyArt"></div>
    <figcaption><span id="version" role="status"></span>${btn('versionToggle', '看调整前', 'fit', '', 'plain', 'aria-pressed="false"')}</figcaption></figure>
    <section><div class="proofStrip">${keys.map((k, i) => btn('zoomDetail', windowImage(k, fr[i], aspect) + `<span>${DB[k].title}</span>`, '', i, 'proofSource')).join('')}</div>
    <h1>${d.title}</h1><p>${d.tip}</p>
    ${exerciseLevel(detail, level, 'studyLevel')}
    <div class="practiceButtons">${btn('makeExercise', '带着原图去拼贴', 'right', '', 'action') + btn('markDetail', '记一笔', 'note', '', 'plain')}</div>
    <div class="inline">${btn('exportExercise', '下载练习图 SVG', 'save', '', 'plain') + btn('resetExperiment', '重置', '', '', 'plain')}</div>
    <details class="fieldTask"><summary>换个地方试试</summary><p>${d.task}</p></details></section></div>`;
  const input = $('#studyLevel');
  input.oninput = () => {
    exploration.level = +input.value;
    drawPractice();
  };
  input.onchange = () => storeRoute(true);
  drawPractice();
}
function drawPractice(original = false) {
  const { detail, level } = exploration,
    d = experiments[detail];
  const n = original ? d.init : level;
  $('#studyArt').innerHTML = renderExperiment(detail, n);
  $('#version').textContent = original || level === d.init ? '调整前 · ' + d.init + d.unit : '我的版本';
  const toggle = $('[data-act=versionToggle]');
  toggle.setAttribute('aria-pressed', String(original));
  toggle.innerHTML = icon('fit') + (original ? '看我的版本' : '看调整前');
  toggle.disabled = level === d.init;
  if (toggle.disabled) toggle.innerHTML = '拖动滑块后可对比';
  $('.exerciseLevel output').textContent = n + d.unit;
  $('#studyLevel').value = n;
  $('[data-act=resetExperiment]').disabled = level === d.init;
}

function showFind() {
  const { find: k, detail } = exploration,
    d = experiments[detail],
    n = saved.notes[earlierId];
  markSeen(k);
  document.title = DB[k].title + ' · 再找一件 · 观物';
  main.innerHTML = `<div class="trailTop">${btn('backDetail', '回看对照', 'left', '', 'plain') + btn('nextFind', '换一件', 'right', '', 'plain')}</div>
   <div class="departurePage searchAgain"><figure>${inspectWhole(k)}${exploreCaption(k)}</figure>
    <section><h1>${d.question}</h1><details><summary>给我一点提示</summary><p>${d.finds[k]}</p></details>
    <div class="practiceButtons">${btn('markDetail', '记下这次发现', 'note', '', 'action') + btn('go', '我的手帐', 'book', 'records', 'plain')}</div>
    ${n?.trail && !n.removed ? `<details id="lastLook"><summary>展开上次的笔记</summary><div></div></details>` : ''}</section></div>`;
  const past = $('#lastLook');
  if (past)
    past.ontoggle = () => {
      const item = saved.notes[earlierId];
      $('div', past).innerHTML =
        past.open && item && !item.removed
          ? `<h2>${esc(item.title)}</h2><p>${esc(item.text || item.question)}</p>${btn('resumeDetail', '看上次的画面', 'left', item.id, 'plain')}`
          : '';
    };
}
function showExploration() {
  const r = exploration;
  if (!r.detail) return showDeparture(r.piece);
  if (r.find) return showFind();
  if (r.practice) return showPractice();
  showDetail();
}
// Downloads, notes and new layers always match the visible version.
function visibleExploration() {
  const slider = $('#studyLevel');
  return slider ? { ...exploration, level: Number(slider.value) } : { ...exploration };
}
function recordDetail(pin) {
  const trail = visibleExploration();
  const { piece, detail, find, practice, level } = trail,
    d = experiments[detail];
  const { keys, rects: crops } = routeCrops(trail);
  const rects = trail.wide ? [full, full] : crops;
  const info = {
    k: find || piece,
    title: find ? DB[find].title : keys.map((k) => DB[k].title).join(' × '),
    question: find ? d.question : departures[piece].details[detail][4],
    rect: find ? full : rects[0],
    trail,
    ...(pin ? { pin } : {}),
  };
  if (!find) Object.assign(info, { keys, pairRects: rects });
  if (practice)
    Object.assign(info, {
      question: d.title + ' · ' + d.control + level + d.unit,
      doc: exerciseSheet(trail),
    });
  noteDialog(info);
}
function studioExercises() {
  return `<section class="departureStrip"><h2>只改一处，看看差别</h2><div class="departures" style="--count:6">${[
    ['shell', 'rhythm'],
    ['fern', 'turn'],
    ['cloud', 'sky'],
    ['thief', 'mirror'],
    ['copper', 'edge'],
    ['shell', 'light'],
  ]
    .map(([k, key]) => {
      const d = experiments[key];
      return btn(
        'fromExercise',
        renderExperiment(key, d.init) + `<span>${d.title}</span>`,
        '',
        key,
        'departure',
        `data-key="${k}"`
      );
    })
    .join('')}</div></section>`;
}
Object.assign(actions, {
  depart: (piece) => exploreTo({ piece }),
  stepDeparture: (n) =>
    actions.depart(
      departureIds[
        (departureIds.indexOf(exploration.piece) + Number(n) + departureIds.length) % departureIds.length
      ]
    ),
  followDetail: (detail) => exploreTo({ piece: exploration.piece, detail }),
  lookWide: (_, el) => {
    exploration.wide = !exploration.wide;
    el.innerHTML = icon('fit') + (exploration.wide ? '回看局部' : '看两件全貌');
    el.setAttribute('aria-pressed', String(exploration.wide));
    $('.trailPair').innerHTML = pairedFrames();
    frames();
    storeRoute(true);
  },
  tryDetail: () => exploreTo({ ...exploration, practice: true, wide: false }),
  fromExercise: (detail, el) => exploreTo({ piece: el.dataset.key, detail, practice: true }),
  backDetail: () => exploreTo({ ...exploration, practice: false, find: null, wide: false }),
  versionToggle: (_, el) => drawPractice(el.getAttribute('aria-pressed') !== 'true'),
  resetExperiment: () => {
    const input = $('#studyLevel');
    input.value = experiments[exploration.detail].init;
    input.oninput();
    input.onchange();
  },
  zoomDetail: (i, el) => {
    const { keys, rects } = routeCrops(exploration);
    return openViewer(keys[i], el, rects[i]);
  },
  exportExercise: () => {
    const { detail, level } = visibleExploration(),
      d = experiments[detail];
    const attribution = routeCrops(exploration)
      .keys.map((k) => {
        const a = DB[k];
        return [a.title, a.origin, a.number, a.license, a.url].join(' · ');
      })
      .join('\n');
    const svg = renderExperiment(detail, level, null, '观物 On Looking\n' + attribution);
    emitFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `观物-${d.title}-${level}.svg`);
  },
  makeExercise: () => {
    const doc = exerciseSheet(visibleExploration());
    makeWork(doc.title, doc);
    layer(0);
  },
  inspectLayer: () => exploreTo({ ...getSelected(), practice: false }),
  markDetail: () => recordDetail(),
  nextFind: () => findAnother(exploration, earlierId),
  fromObservation: (id) => {
    const n = saved.notes[id];
    if (n?.trail) findAnother(n.trail, id);
  },
  resumeDetail: (id) => {
    const n = saved.notes[id];
    if (n?.trail) exploreTo(n.trail);
  },
});
