'use strict';
let studioKey,
  methodId,
  studioOrigin = null,
  draft,
  studyId = null;
const modes = { try: '自由试做', demo: '看示范', ideas: '找联想' };
function showObservation() {
  thirdRect = null;
  const x = issues[issue],
    k = x.trail[1],
    item = DB[k],
    m = methods[methodFor(k)];
  const question = m?.question || '第一眼之后，你又注意到了哪里？';
  document.title = '再看一件 · 观物';
  main.innerHTML = `<div class="sectionReturn">${btn('backGroup', x.title, 'left', '', 'plain')}<i>03　/　03</i></div>
 <div class="singleStudy"><div><button class="subject" data-act="obsZoom" data-id="${k}" aria-label="放大原图"><img alt="第三件藏品，点按放大" src="${item.src}">${icon('zoom')}</button></div>
 <div class="lookText"><span class="kicker">再看一件　/　Looking closer</span><h1>${question}</h1>
 <div class="inline">${btn('obsZoom', '近看与取色', 'zoom', k, 'plain')}${btn('obsCrop', '选一处', 'crop', k, 'plain')}${k === 'fern' ? btn('fernDetail', '单看局部', 'fit', k, 'plain') : ''}</div>
 <details><summary>看提示</summary><p>${m?.hint || x.trail[2]}</p></details>
 <details><summary>揭开题名与来源</summary><h2>${item.title}</h2><p>${item.sub}</p>${sourceInfo(item)}${btn('trail', '与前一件对照', 'right', '', 'plain')}</details>
 <div class="inline">${btn('thirdStudio', '带去创作', 'arrow', k, 'action')}${btn('logThird', '收下观察', 'book', k)}</div>
 ${btn('next', '跳到下一组', 'right', '', 'plain')}</div></div>`;
}
let thirdRect = null;
function backGroup() {
  const i = view === 'studio' ? studioOrigin : issue;
  if (i === null) return showPage('catalog');
  const last = sessionGet('.exhibition.' + i);
  custom = null;
  issue = i;
  notesOpen = !!last?.notes;
  if (history.state?.fromShow && view === 'observe') return history.back();
  showPage();
  if (last?.y) scrollTo(0, last.y);
}
function draftKey(k, origin, ref = studyId) {
  return '.draft.' + (origin ?? 'single') + '.' + k + (ref ? '.' + ref : '');
}
function currentStudy(kind = 'trial') {
  const demo = kind !== 'trial',
    alt = kind === 'alternate',
    m = methods[methodId];
  const k = demo ? m.k : studioKey;
  // A copied demo never needs private text or crops from the unrelated trial.
  const state = demo ? { ...emptyTrial(k), mode: 'demo', alt } : draft;
  return copyState({
    version: 2,
    kind,
    recipe: demo ? demoRecipe(methodId, alt) : captureRecipe(methodId, draft),
    k,
    id: methodId,
    origin: studioOrigin,
    draft: state,
  });
}
function loadDraft(k, origin, ref = studyId) {
  const suffix = draftKey(k, origin, ref);
  let local = null;
  try {
    local = JSON.parse(localStorage.getItem(storeName + suffix));
  } catch {}
  const old = sessionGet(suffix, local);
  if (old?.k === k) return old;
  const study = saved.works[ref]?.study;
  if (study?.k === k) return copyState(study.draft);
  return emptyTrial(k);
}
function emptyTrial(k) {
  return {
    k,
    mode: 'try',
    rect: firstRect(k),
    frames: initialFrames(k),
    focus: 0,
    ink: trialInk(methodFor(k)),
    text: '',
    steps: [1, 1, 1],
    weights: [1, 1, 1],
    samples: [],
    colors: [],
    scroll: {},
    positions: {},
    borrowed: false,
  };
}
function persistDraft() {
  if (!draft) return;
  const suffix = draftKey(studioKey, studioOrigin);
  sessionSet(suffix, draft);

  try {
    localStorage.setItem(storeName + suffix, JSON.stringify(draft));
  } catch {}
}
function setStudio(k, id, origin, data, ref = null) {
  studyId = ref;
  studioOrigin = origin;
  studioKey = k;
  methodId = id;
  if (origin !== null) issue = origin;
  draft = loadDraft(k, origin);
  draft.levels ||= {};
  draft.pictures ||= {};
  if (data) {
    if (data.rect) {
      draft.rect = data.rect.slice();
      draft.picked = draft.rect.slice();
      if (draft.pictures[id]) delete draft.pictures[id][0];
      draft.frames[draft.focus] = draft.rect.slice();
    }
    if (data.lens) draft.lens = data.lens;
    if (data.picks?.length) {
      draft.picks = copyState(data.picks);
      draft.samples = copyState(data.picks.slice(-3));
      draft.colors = draft.samples.map((p) => p.hex);
      draft.weights = [1, 1, 1];
    }
  }
  if (!draft.chosenInk) draft.ink = trialInk(id);
  if (draft.lastMethod !== id) {
    draft.before = null;
    draft.borrowed = false;
    draft.alt = false;
  }
  draft.lastMethod = id;
}
function launchStudio(k, id = methodFor(k) || 'frame', origin = null, data = null, mode = 'try') {
  const owner = view === 'studio' && k === studioKey ? studyId : null;
  setStudio(k, id, origin, data, owner);
  draft.mode = mode;
  if (mode === 'demo') draft.alt = false;
  persistDraft();
  showPage('studio');
}
function restoreStudio(p) {
  const k = ids.includes(p.get('piece')) ? p.get('piece') : 'lotus';
  const origin = +p.get('n') - 1;
  const id = methodsList.includes(p.get('method')) ? p.get('method') : methodFor(k) || 'frame';
  setStudio(k, id, issues[origin] ? origin : null, null, history.state?.study);
  draft.mode = Object.hasOwn(modes, p.get('mode')) ? p.get('mode') : 'try';
  persistDraft();
}
function defaultColors(d) {
  if (d.colors.length >= 3) return;
  const k = d.k,
    [x, y, w, h] = d.rect;
  const points =
    k === 'pin'
      ? [
          [0.3, 0.56],
          [0.402977, 0.187169],
          [0.246698, 0.4159],
        ]
      : [
          [x + 0.28 * w, y + 0.4 * h],
          [x + 0.72 * w, y + 0.63 * h],
          [x + 0.5 * w, y + 0.25 * h],
        ];
  while (d.colors.length < 3) {
    const [a, b] = points[d.colors.length],
      hex = sample(k, a, b);
    d.samples.push({ x: a, y: b, hex });
    d.colors.push(hex);
  }
}
function studioRect() {
  const t = template(methodId, draft).layers.filter((t) => t.type === 'image')[
    methodId === 'frame' ? draft.focus : 0
  ];
  return t.rect;
}
function methodSelect() {
  return `<label class="methodLabel">${methodFor(studioKey) === methodId ? '专题手法' : '通用手法'} <select id="methodPicker" aria-label="切换创作手法">${methodsList.map((id) => `<option value="${id}" ${methodId === id ? 'selected' : ''}>${methods[id].name}</option>`).join('')}</select></label>`;
}
function showStudio() {
  const k = studioKey,
    r = DB[k],
    d = draft;
  const group = studioOrigin === null ? null : issues[studioOrigin];
  document.title = '创作启发 · ' + r.title + ' · 观物';
  main.innerHTML = `<div class="sectionReturn">${btn('backGroup', group ? group.title : '回到图录', 'left', '', 'plain')}${methodSelect()}</div>
 <div class="studioHead"><h1>从《${r.title}》出发</h1><div class="studioLinks">${btn('choosePiece', '换一件藏品', 'shuffle', '', 'plain')}</div></div>
 <div class="duo studioBody" data-mode="${d.mode}">
 <section class="material"><div id="demoMaterials"></div><div class="trialMaterials"><button class="subject" id="studioSubject" data-act="studioCrop" aria-label="调整原图取景框"><span><img id="original" src="${r.src}" alt="${r.title}"><span id="marks"></span></span></button>
 <div class="studioCaption"><div><strong>${r.title}</strong><small>${r.sub}</small></div>${ib('studioZoom', '近看、框选与取色', 'zoom')}</div>
 <div class="cropMenu" id="cropMenu"></div><div id="companion"></div>
 <details class="rights"><summary>${r.origin}　·　${r.license}</summary>${sourceInfo(r)}</details></div></section>
 <section class="create"><div class="modeSwitch" aria-label="创作方式">${Object.entries(modes)
   .map(([mode, label]) =>
     btn('switchMode', label, '', mode, 'sectionLink', `aria-pressed="${d.mode === mode}"`)
   )
   .join('')}</div>
 <div id="playground"><p>正在准备图像…</p></div>
 <div class="impression"><label for="myLine">试做题字</label><input id="myLine" maxlength="60" placeholder="写下一句话，或只留画面" value="${esc(d.text)}"><input aria-label="试做字色" id="ink" type="color" value="${d.ink}"></div>
 <div class="studioEnd">${btn('logStudio', '收下观察', 'book', '', 'plain')}${btn('saveTrial', '试做存为作品', 'plus', '', 'plain')}</div>
 </section></div>`;
  $('#methodPicker').onchange = (e) => {
    methodId = e.target.value;
    if (!d.chosenInk) d.ink = trialInk(methodId);
    d.lastMethod = methodId;
    d.before = null;
    d.borrowed = false;
    d.alt = false;
    persistDraft();
    storeRoute(true);
    showStudio();
    $('#methodPicker').focus({ preventScroll: true });
  };
  $('#myLine').oninput = (e) => {
    d.text = e.target.value;
    // Undoing a transfer should never undo subsequent typing.
    if (d.before) delete d.before.text;
    updateTrial();
  };
  $('#ink').oninput = (e) => {
    d.ink = e.target.value;
    d.chosenInk = true;
    if (d.before) {
      delete d.before.ink;
      delete d.before.chosenInk;
    }
    updateTrial();
  };
  $('#original').onerror = () => {
    if (view === 'studio' && d === draft)
      $('#studioSubject').insertAdjacentHTML('afterend', btn('retryStudio', '原图未载入，重试'));
  };
  const el = $('#playground');
  ready(k)
    .then(() => {
      if (!el.isConnected || draft !== d) return;
      defaultColors(d);
      drawStudio();
    })
    .catch(() => {
      if (el.isConnected) el.innerHTML = btn('retryStudio', '《' + r.title + '》未载入，重试');
    });
}
function drawMarks() {
  const k = studioKey,
    d = draft;
  if (d.mode === 'demo') return;
  const obj = template(methodId, d);
  const rects = obj.layers
    .filter((t) => t.type === 'image' && t.k === k)
    .slice(0, methodId === 'frame' || methods[methodId].pair ? 2 : 1)
    .map((t) => t.rect);
  const points = methodId === 'weight' ? d.samples : [];
  $('#marks').innerHTML =
    rects
      .map(
        ([x, y, w, h], i) =>
          `<i class="${d.focus === i || rects.length === 1 ? 'chosen' : ''}" style="left:${100 * x}%;top:${100 * y}%;width:${100 * w}%;height:${100 * h}%">${rects.length > 1 ? `<b>${i + 1}</b>` : ''}</i>`
      )
      .join('') +
    points
      .map((p, i) =>
        p ? `<em style="left:${100 * p.x}%;top:${100 * p.y}%;background:${p.hex}">${i + 1}</em>` : ''
      )
      .join('');
  const tab = (i, title) => btn('chooseFrame', title, '', i, 'plain', `aria-pressed="${d.focus === i}"`);
  if (methods[methodId].pair) return pairMenu(methodId, d, tab);
  $('#companion').innerHTML = '';
  $('#cropMenu').innerHTML =
    `${methodId === 'frame' ? tab(0, '图框一') + tab(1, '图框二') : ''}${btn('studioCrop', '调整取景', 'crop', '', 'plain')}${btn('studioZoom', '近看取色', 'eyedrop', '', 'plain')}`;
}
function trialControls() {
  const d = draft;
  if (newStudies[methodId]) return studyControls(methodId, d);
  if (methodId === 'frame')
    return `<div class="inline">${btn('exchange', '交换两框', '', '', 'plain')}${btn('resetFrame', '重置本框', '', '', 'plain')}${btn('previewBorrow', '借用双框构图', 'arrow', '', 'plain')}</div>${cropControl('左框宽度', 'fieldLevel', -170, 170, frameSlots(d)[0][2] - 521, 1)}`;
  if (methodId === 'weight')
    return `<p class="muted colorGuide">左封用色 1 ∶ 3 ∶ 6　·　右封随份数变化</p><div id="weights"></div>${d.picks?.length > 3 ? '<p class="muted">书封取最后三色，其他色点仍在「近看取色」中。</p>' : ''}`;
  return `<div class="inline">${btn('spacing', '等距', '', 'even', 'plain', `aria-pressed="${same(d.steps, [1, 1, 1])}"`)}${btn('spacing', '1 ∶ 2 ∶ 4', '', 'uneven', 'plain', `aria-pressed="${same(d.steps, [1, 2, 4])}"`)}</div>
 <output id="gapValue"></output><div class="gaps">${d.steps.map((v, i) => cropControl('间隔 ' + (i + 1), 'gap' + i, 1, 8, v, 1)).join('')}</div>`;
}
function updateTrial() {
  persistDraft();
  if (view !== 'studio' || draft.colors.length < 3) return;
  if ($('#gapValue')) $('#gapValue').textContent = '间距　' + dRatio(draft.steps);
  if ($('#trial')) renderProof($('#trial'), template(methodId, draft));
  if ($('#gazeHint'))
    $('#gazeHint').textContent = gazeBound(draft) ? '取景已到图边，缩小取景可以留出更多空间。' : '';
  if ($('#marks')) drawMarks();
}
function drawStudio() {
  const m = methods[methodId],
    d = draft,
    mode = d.mode;
  const panel = $('#playground');
  $('.studioBody').dataset.mode = mode;
  $('.studioHead h1').textContent = '从《' + DB[mode === 'demo' ? m.k : studioKey].title + '》出发';
  document.title =
    mode === 'demo' ? m.title + ' · 创作示范 · 观物' : '创作启发 · ' + DB[studioKey].title + ' · 观物';
  $('.studioLinks [data-act=choosePiece]').innerHTML =
    icon('shuffle') + (mode === 'demo' ? '用原版换图' : '换一件藏品');
  $$('.modeSwitch button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === mode));
  if (mode === 'try') {
    panel.innerHTML = `<p class="tryLead">${trialLead(methodId, d)}</p><canvas id="trial" class="proof" role="img" aria-label="我的试做"></canvas>
  ${trialControls()}<div class="passOn">${btn('passMethod', '沿用这次' + m.borrow, 'arrow', '', 'plain')}${d.before ? btn('undoBorrow', d.before.transfer ? '撤销沿用' : '撤销借用', 'undo', '', 'plain') : ''}</div>`;
    if ($('#fieldLevel')) bindStudyLevel(methodId, d);
    if (methodId === 'weight')
      paletteForm('#weights', d, () => {
        if (d.borrowed && d.weights.slice().sort().join() !== '1,3,6') d.borrowed = false;
        updateTrial();
      });
    $$('.gaps input').forEach(
      (el, i) =>
        (el.oninput = () => {
          d.steps[i] = +el.value;
          d.borrowed = false;
          updateTrial();
          $$('[data-act=spacing]').forEach((b) =>
            b.setAttribute('aria-pressed', same(d.steps, b.dataset.id === 'even' ? [1, 1, 1] : [1, 2, 4]))
          );
        })
    );
    updateTrial();
  } else if (mode === 'demo') {
    panel.innerHTML = `<div class="proofTitle"><h2>《${m.title}》<small>${d.alt ? '对照' : '原版'}</small></h2>${btn('alternate', d.alt ? '看示范原版' : m.alt, 'shuffle', '', 'plain')}</div>
  <button class="inspectEdition" data-act="largeEdition" aria-label="放大《${m.title}》">${previewCanvas(m.title)}${icon('zoom')}</button><div class="compareRead"><p class="read" aria-hidden="${!!d.alt}">${m.read}</p><p class="read" aria-hidden="${!d.alt}">${m.compare}</p></div>
  <div class="doubleAction">${btn('previewBorrow', (d.alt ? '借用原版' : '借用') + m.borrow)}${btn('copyDemo', d.alt ? '复制原版' : '复制整件', 'copy', '', 'action')}</div>
  <details class="breakdown"><summary>拆开看 · 图层与来源</summary><p>创作示范 v${demoVersion} · ${template(methodId).layers.length} 个独立图层</p>
  ${boardKeys(template(methodId))
    .map(
      (k) =>
        `<div class="demoSource"><img src="${DB[k].thumb}" alt="${DB[k].title}"><div>${sourceLine(k)}${btn('seeSource', '近看《' + DB[k].title + '》', 'zoom', k, 'plain')}</div></div>`
    )
    .join('')}
  <p>${m.breakdown || (methodId === 'weight' ? '取蓝点在横向 30%、纵向 56% 处，纸白和灰褐为设计用色。比例只用于书封。' : methodId === 'frame' ? '两幅从同一张原图分别裁出，先定位两处主角，再调节周围留下的空白。' : '把同一处局部复制为四个独立图层。固定首尾，只挪动中间两格。')}</p></details>`;
    const edition = template(methodId, null, d.alt);
    demoMaterials(edition);
    renderProof($('#playground canvas'), edition);
  } else {
    panel.innerHTML = `<div class="ideas">${ideaHeader(methodId, d)}${ideaEntries(methodId, d)
      .map(
        ([area, title, body], i) =>
          `<article><small>${u2(i + 1)}　/　${area}</small><h2>${title}</h2><p>${body}</p></article>`
      )
      .join('')}</div>`;
  }
  drawMarks();
  persistDraft();
}
function switchMode(mode) {
  if (!Object.hasOwn(modes, mode)) return;
  if (draft.colors.length < 3) {
    draft.mode = mode;
    persistDraft();
    storeRoute(true);
    $$('.modeSwitch button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === mode));
    return;
  }
  const bar = $('.modeSwitch');
  draft.scroll[draft.mode] = Math.max(0, -bar.getBoundingClientRect().top);
  draft.mode = mode;
  drawStudio();
  if (innerWidth < 740 || bar.getBoundingClientRect().top < 0)
    scrollBy(0, bar.getBoundingClientRect().top - 8 + (draft.scroll[mode] || 0));
  storeRoute(true);
}

function studioCrop() {
  if (newStudies[methodId]) return editStudyPhoto(methodId, draft);
  const d = draft,
    t = template(methodId, d).layers.filter((t) => t.type === 'image')[methodId === 'frame' ? d.focus : 0];
  chooseCrop(
    d.k,
    t.rect,
    t.w / ph(t),
    (_, rect) => {
      if (d !== draft || view !== 'studio') return;
      d.lens = null;
      d.rect = rect;
      if (methodId === 'frame') d.frames[d.focus] = rect;
      else d.picked = rect.slice();
      switchMode('try');
    },
    false,
    methodId === 'frame' ? '调整图框' + (d.focus ? '二' : '一') : '调整取景'
  );
}
function inStudio(id) {
  const x = active(),
    m = methodsList.find((k) => methods[k].issue === issue);
  const k = custom ? x.ids[0] : m ? methods[m].k : x.ids[0];
  launchStudio(
    k,
    custom ? methodFor(k) || 'frame' : m || 'frame',
    custom ? null : issue,
    null,
    id || 'try'
  );
}
Object.assign(actions, {
  inspire: () => inStudio(),
  continueLook: () => {
    thirdRect = null;
    const source = view;
    showPage('observe');
    history.replaceState({ ...history.state, fromShow: source === 'show' }, '');
  },
  fernDetail: (k, el) => openViewer(k, el, box(k, [0.46, 0.373, 0.68], 1.14)),
  backGroup,
  obsZoom: (k, el) => openViewer(k, el, thirdRect || full),
  obsCrop: (k) =>
    chooseCrop(k, thirdRect || firstRect(k), 1, (_, rect) => {
      thirdRect = rect;
      launchStudio(k, methodFor(k) || 'frame', issue, { rect });
    }),
  thirdStudio: (k) =>
    launchStudio(k, methodFor(k) || 'frame', issue, thirdRect ? { rect: thirdRect } : null),
  logThird: (k) =>
    noteDialog({
      k,
      title: DB[k].title,
      topic: issue,
      keys: issues[issue].ids,
      question: $('.lookText h1').textContent,
      rect: thirdRect || full,
    }),
  inspireLens: () => {
    const { k, mode, sel, picks, z, cx, cy } = lens;
    const sameDraft = view === 'studio' && k === studioKey;
    const data = {
      rect: sameDraft && mode === 'pickColor' ? null : mode === 'crop' ? sel.slice() : visibleRect(),
      picks: mode === 'pickColor' || !sameDraft ? picks : null,
      lens: { z, cx, cy, mode },
    };
    if (sameDraft && mode === 'pickColor' && !picks.length) {
      draft.picks = [];
      draft.samples = [];
      draft.colors = [];
      persistDraft();
    }
    const id =
      view === 'studio' && k === studioKey ? methodId : methodFor(k) || (picks.length ? 'weight' : 'frame');
    const origin =
      view === 'studio' ? studioOrigin : (view === 'show' && !custom) || view === 'observe' ? issue : null;
    viewer.close();
    launchStudio(k, id, origin, data);
  },
  seeSource: (k, el) => openViewer(k, el, full),
  studioZoom: (id, el) => {
    colorMemory[studioKey] = copyState(draft.picks || []);
    return openViewer(studioKey, el, studioRect()).then(() => {
      if (!lens || lens.k !== studioKey || !draft.lens) return;
      const prior = draft.lens;
      if (prior.mode === 'pickColor') {
        Object.assign(lens, { z: prior.z, cx: prior.cx, cy: prior.cy });
        drawViewer();
        lensMode('pickColor');
      }
    });
  },
  switchMode,
  studioCrop,
  previewBorrow: () => previewBorrow(),
  retryStudio: showStudio,
  chooseFrame: (id) => {
    draft.focus = +id;
    drawMarks();
    persistDraft();
  },
  exchange: () => {
    draft.frames.reverse();
    updateTrial();
  },
  resetFrame: () => {
    draft.frames[draft.focus] = initialFrames(draft.k)[draft.focus];
    updateTrial();
  },
  spacing: (id) => {
    draft.borrowed = false;
    draft.steps = id === 'even' ? [1, 1, 1] : [1, 2, 4];
    drawStudio();
  },
  alternate: () => {
    draft.alt = !draft.alt;
    drawStudio();
    $('[data-act=alternate]').focus({ preventScroll: true });
  },
  undoBorrow: () => {
    if (!draft.before) return;
    const { transfer, ...changes } = draft.before;
    Object.assign(draft, changes);
    $('#myLine').value = draft.text;
    $('#ink').value = draft.ink;
    draft.before = null;
    drawStudio();
  },
  boardInstead: () => {
    popup.close();
    showPage('board');
    boardBorrow(methodId);
  },
  copyDemo: () => {
    const doc = template(methodId);
    doc.study = currentStudy('demo');
    makeWork(doc.title + ' · 副本', doc);
    toast('已新建独立作品，每一层都可修改');
  },
  saveTrial: () => {
    if (draft.colors.length < 3) return toast('请先等待图像载入');
    makeWork(trialTitle(draft.text, studioKey) + ' · 试做', {
      ...template(methodId, draft),
      study: currentStudy(),
    });
  },
  logStudio: () => {
    if (draft.colors.length < 3) return toast('请先等待图像载入');
    if (draft.mode === 'demo') {
      const m = methods[methodId],
        doc = template(methodId, null, draft.alt);
      doc.study = currentStudy(draft.alt ? 'alternate' : 'demo');
      if (draft.alt) doc.credits = doc.credits.map((s) => s + ' · 对照版');
      return noteDialog({
        k: m.k,
        title: '《' + m.title + '》 · ' + (draft.alt ? '对照' : '示范'),
        topic: m.issue,
        keys: issues[m.issue].ids,
        rect: doc.layers.find((t) => t.k === m.k && t.type === 'image').rect,
        question: m.question,
        doc,
      });
    }
    const info = {
      k: studioKey,
      title: DB[studioKey].title,
      topic: studioOrigin,
      rect: studioRect(),
      text: draft.text,
      question: methods[methodId].question,
      doc: { ...template(methodId, draft), study: currentStudy() },
    };
    if (studioOrigin !== null) info.keys = issues[studioOrigin].ids;
    noteDialog(info);
  },
  passMethod: () => transferStudy(currentStudy()),
  choosePiece: () => transferStudy(currentStudy(draft.mode === 'demo' ? 'demo' : 'trial')),
  resumeStudio: () => {
    const s = verifiedStudy(work());
    if (!s) return reuseStudy(workId);
    const { k, id, origin } = s;
    studioOrigin = origin;
    if (origin !== null) issue = origin;
    studioKey = k;
    methodId = id;
    studyId = 'take-' + uniqueKey();
    draft = s.draft;
    draft.levels ||= {};
    draft.pictures ||= {};
    draft.alt = s.kind === 'alternate';
    draft.mode = s.kind === 'demo' || draft.alt ? 'demo' : 'try';
    draft.lastMethod = id;
    persistDraft();
    showPage('studio');
    if (draft.mode === 'try') revealTrial();
  },
});
