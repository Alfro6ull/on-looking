'use strict';
// Only the active method travels. Never move crops, sample coordinates or
// identifiers from one source to another.
function captureRecipe(id, d) {
  if (id === 'rhythm') return { steps: d.steps.slice() };
  if (id === 'weight') return { weights: d.weights.slice() };
  if (id === 'frame') return { classic: d.classic ?? !!d.borrowed, frameShift: d.frameShift ?? 0 };
  return { value: fieldAmount(id, d) };
}
function demoRecipe(id, alt = false) {
  if (id === 'rhythm') return { steps: alt ? [1, 1, 1] : [1, 2, 4] };
  if (id === 'weight') return { weights: alt ? [1, 1, 1] : [6, 3, 1] };
  if (id === 'frame') return { classic: true, frameShift: 0 };
  return { value: alt ? methods[id].other : methods[id].preset };
}
function recipeLabel(id, p) {
  if (id === 'frame') {
    const [[, , w], [, , w2]] = frameSlots(p);
    if (w === w2) return '左右等宽';
    const left = Math.round((w * 100) / (w + w2));
    return (p.classic ? '错落 ' : '齐平 ') + dRatio([left, 100 - left]);
  }
  return p.steps || p.weights ? dRatio(p.steps || p.weights) : artValue(id, p.value);
}
function validRecipe(id, p) {
  const count = (a, limit) =>
    Array.isArray(a) && a.length === 3 && a.every((v) => Number.isInteger(v) && v > 0 && v <= limit);
  if (!p) return false;
  if (id === 'rhythm') return count(p.steps, 8);
  if (id === 'weight') return count(p.weights, 99);
  if (id === 'frame')
    return (
      typeof p.classic === 'boolean' && Number.isInteger(p.frameShift) && Math.abs(p.frameShift) <= 170
    );
  const m = newStudies[id];
  return !!m && Number.isInteger(p.value) && p.value >= m.min && p.value <= m.max;
}
function applyRecipe(id, p, d, demo = false) {
  if (id === 'rhythm') d.steps = p.steps.slice();
  else if (id === 'weight') d.weights = p.weights.slice();
  else if (id === 'frame') {
    d.classic = p.classic;
    d.frameShift = p.frameShift;
  } else d.levels = { ...d.levels, [id]: p.value };
  d.borrowed = demo;
}
function backupTrial(id, d, transfer = false) {
  const before = { borrowed: d.borrowed, transfer };
  if (newStudies[id]) before.levels = { ...d.levels };
  else Object.assign(before, captureRecipe(id, d));
  return before;
}
const impact = {
  frame: '调整两框的宽度和排布，重新适配目标图的取景。',
  weight: '只变右封三色用量，左封仍为 1 ∶ 3 ∶ 6。',
  rhythm: '首尾固定，移动中间两格。',
  scale: '保持两个中心不动，改变左右图宽。',
  turn: '只转中间一枚，保留两侧朝向。',
  space: '只移动前景，背景留在原位。',
  light: '只改变右卡光窗的面积，左窗占 2%。',
  gaze: '两框固定，向相反方向平移取景。',
};
function previewBorrow() {
  const id = methodId,
    m = methods[id],
    d = copyState(draft);
  applyRecipe(id, demoRecipe(id), d, true);
  modal(
    '借用' + m.borrow,
    `<p class="muted">用《${DB[d.k].title}》预览。${impact[id]}</p>
 ${previewCanvas('借用预览', 'miniProof')}<div id="assignTones"></div>
 <div class="formrow">${btn('closePopup', '取消')}<button class="action" id="useRecipe">应用到试做</button></div>
 ${saved.board.length ? btn('boardInstead', '改为借用到「' + esc(work().title) + '」', 'arrow', '', 'plain') : ''}`
  );
  const refresh = () => renderProof($('.miniProof'), template(id, d));
  if (id === 'weight') mapWeights($('#assignTones'), d, $('#useRecipe'), refresh);
  refresh();
  $('#useRecipe').onclick = () => {
    popup.close();
    draft.before = backupTrial(id, draft);
    applyRecipe(id, captureRecipe(id, d), draft, true);
    switchMode('try');
    toast('已应用到试做，可一步撤销');
  };
}
function mapWeights(container, d, confirm, refresh) {
  const amounts = d.weights.slice();
  container.innerHTML = `<div class="toneMap">${amounts.map((v, i) => `<label><span>${v} 份</span><i style="background:${d.colors[i]}"></i><code>${esc(d.colors[i].toUpperCase())}</code><select aria-label="第 ${i + 1} 组 · ${v} 份对应的颜色">${d.colors.map((hex, j) => `<option value="${j}" ${i === j ? 'selected' : ''}>色 ${j + 1}</option>`).join('')}</select></label>`).join('')}</div><small role="status">为三种用量各选一色。</small>`;
  container.onchange = () => {
    const indices = $$('select', container).map((s) => +s.value);
    const duplicate = new Set(indices).size < 3;
    confirm.disabled = duplicate;
    $('small', container).textContent = duplicate
      ? '颜色重复了，请为每一份选择不同的色位。'
      : '三色已对应。';
    $$('i', container).forEach((el, i) => (el.style.background = d.colors[indices[i]]));
    $$('code', container).forEach((el, i) => (el.textContent = d.colors[indices[i]].toUpperCase()));
    if (duplicate) return;
    indices.forEach((n, i) => (d.weights[n] = amounts[i]));
    refresh();
  };
}
function verifiedStudy(doc) {
  const s = doc?.study;
  if (!s || !ids.includes(s.k) || !methodsList.includes(s.id) || s.draft?.k !== s.k || doc.lesson !== s.id)
    return null;
  if (s.origin !== null && (!Number.isInteger(s.origin) || !issues[s.origin])) return null;
  try {
    const alt = s.kind === 'alternate',
      isDemo = s.kind === 'demo' || alt,
      recipe = isDemo ? demoRecipe(s.id, alt) : captureRecipe(s.id, s.draft);
    if (!validRecipe(s.id, recipe)) return null;
    if (s.version === 2) {
      if (!['demo', 'alternate', 'trial'].includes(s.kind) || !same(s.recipe, recipe)) return null;
      if (isDemo && s.k !== methods[s.id].k) return null;
    } else {
      // v1 had no reliable distinction between a demo and the open draft.
      // A changed board cannot be reverse-engineered safely.
      if (s.version || !['weight', 'rhythm', 'frame'].includes(s.id)) return null;
      if (
        !same(
          template(s.id, s.draft).layers,
          doc.layers.map(({ uid, ...layer }) => layer)
        )
      )
        return null;
    }
    return copyState({ ...s, recipe });
  } catch {
    return null;
  }
}
function reuseLink(doc) {
  if (!doc?.lesson && !doc?.study) return '';
  return btn('reuseStudy', '沿用手法', 'arrow', doc.id, 'plain');
}
function reuseStudy(id) {
  const doc = saved.works[id];
  if (!doc || doc.removed) return;
  const source = verifiedStudy(doc);
  if (source) return transferStudy(source, doc);
  modal(
    '重新选择图层',
    `<p>这份旧作没有可以核对的试做参数。原画面已保留，可以在画板上选层、重新应用示范，或先复制一份。</p>
 <div class="formrow">${btn('closePopup', '取消')}${btn('duplicateLegacy', '复制作品', 'copy', id)}${btn('remapLegacy', '选层设定', 'arrow', id, 'action')}</div>`
  );
}
function targetDraft(k, origin, id) {
  const d = copyState(loadDraft(k, origin, null));
  d.levels ||= {};
  d.pictures ||= {};
  if (!d.chosenInk) d.ink = trialInk(id);
  if (d.lastMethod !== id) {
    d.borrowed = false;
    d.before = null;
  }
  d.lastMethod = id;
  d.mode = 'try';
  d.alt = false;
  defaultColors(d);
  return d;
}
function transferStudy(source, doc = null) {
  const { id, recipe, origin } = source,
    m = methods[id],
    demo = source.kind === 'demo' || source.kind === 'alternate';
  const from = demo ? m.k : source.k;
  const suggestion = {
    rhythm: 'fern',
    weight: 'wave',
    frame: 'heron',
    scale: 'silver',
    turn: 'thief',
    space: 'pond',
    light: 'glass',
    gaze: 'eye',
  }[id];
  const k0 = [suggestion, issues[m.issue].trail[1], m.k, ...issues[m.issue].ids].find((k) => k !== from);
  const label =
    source.kind === 'alternate' ? '示范对照' : demo ? '示范原版' : doc ? '保存时的试做' : '当前试做';
  const word = demo ? m.title : source.draft.text,
    ink = demo ? template(id).layers.find((t) => t.type === 'text').color : source.draft.ink;
  modal(
    '沿用' + (doc ? '' : '这次') + m.borrow,
    `<section class="transfer">
 <p class="fromStudy">${label} · 《${DB[from].title}》 <strong>${recipeLabel(id, recipe)}</strong></p>
 ${doc ? '<p class="muted">按保存时记录的参数预览，不含之后的画板改动。</p>' : ''}
 <label class="pieceLabel">换到${piecesSelect(k0)}</label>
 <div id="compareTarget"></div>
 <p class="muted">${impact[id]}确认后新建独立试做，保留两份原稿。</p>
 <div class="formrow">${btn('closePopup', '取消', '', '', 'plain')}<button id="openTarget" class="action line">打开原稿</button><button class="action" id="useTransfer" disabled>沿用并试做</button></div></section>`
  );
  const host = $('#compareTarget'),
    select = $('#sourceKey'),
    confirm = $('#useTransfer');
  let token = 0;
  $('#openTarget').onclick = () => {
    const k = select.value;
    popup.close();
    setStudio(k, id, origin, null, null);
    draft.mode = 'try';
    persistDraft();
    showPage('studio');
  };
  const change = async () => {
    const seq = ++token,
      k = select.value;
    confirm.disabled = true;
    host.innerHTML = '<p>正在准备预览…</p>';
    const active = () => seq === token && host.isConnected && popup.open;
    try {
      await ready(k);
      if (!active()) return;
      const initial = targetDraft(k, origin, id),
        next = copyState(initial);
      applyRecipe(id, recipe, next, demo || source.draft.borrowed);
      if (source.kind === 'alternate') next.borrowed = 'alternate';
      next.before = backupTrial(id, initial, true);
      await loadDoc(template(id, next));
      if (!active()) return;
      host.innerHTML = `<div class="transferPair"><figure>${previewCanvas('目标原稿')}<figcaption>原稿 · ${recipeLabel(id, captureRecipe(id, initial))}</figcaption></figure><figure>${previewCanvas('沿用后')}<figcaption>沿用后 · <span id="newAmount"></span></figcaption></figure></div>
   <div id="assignTones"></div>
   <div class="carry">${word ? '<label><input type="checkbox" id="carryWords"> 带上题字</label>' : ''}<label><input type="checkbox" id="carryInk"> 带上字色 <span class="dot" style="background:${esc(ink)}"></span></label></div>
   ${id === 'gaze' && gazeBound(next) ? '<small>有取景已到图边，缩小取景可以留出更多空间。</small>' : ''}`;
      const [before, after] = $$('canvas', host);
      renderProof(before, template(id, initial));
      const paintNext = () => {
        if (!active()) return;
        $('#newAmount').textContent = recipeLabel(id, captureRecipe(id, next));
        renderProof(after, template(id, next));
      };
      if (id === 'weight') mapWeights($('#assignTones'), next, confirm, paintNext);
      $('.carry', host).onchange = () => {
        const words = $('#carryWords')?.checked,
          useInk = $('#carryInk').checked;
        next.text = words ? word : initial.text;
        next.ink = useInk ? ink : initial.ink;
        next.chosenInk = useInk || !!initial.chosenInk;
        paintNext();
      };
      paintNext();
      confirm.disabled = false;
      confirm.onclick = () => {
        if (!active() || confirm.disabled) return;
        if ($('#carryWords')?.checked) next.before.text = initial.text;
        if ($('#carryInk').checked)
          Object.assign(next.before, { ink: initial.ink, chosenInk: !!initial.chosenInk });
        popup.close();
        studyId = 'take-' + uniqueKey();
        studioOrigin = origin;
        if (origin !== null) issue = origin;
        methodId = id;
        studioKey = k;
        draft = next;
        persistDraft();
        showPage('studio');
        revealTrial();
        toast('已新建独立试做，可撤销沿用');
      };
    } catch {
      if (!active()) return;
      host.innerHTML = '<p>图像暂时无法载入。</p><button class="plain">重试预览</button>';
      $('button', host).onclick = change;
    }
  };
  select.onchange = change;
  change();
}
Object.assign(actions, {
  reuseStudy,
  duplicateLegacy: (id) => {
    popup.close();
    actions.copyWork(id);
  },
  remapLegacy: (id) => {
    popup.close();
    openWork(id);
    boardBorrow();
  },
});
