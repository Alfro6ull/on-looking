'use strict';
function piecesSelect(activeKey) {
  return `<select id="sourceKey" aria-label="选择藏品">${categories
    .slice(1)
    .map(
      (group) =>
        `<optgroup label="${group}">${ids
          .filter((k) => DB[k].cat === group)
          .map((k) => `<option value="${k}" ${activeKey === k ? 'selected' : ''}>${DB[k].title}</option>`)
          .join('')}</optgroup>`
    )
    .join('')}</select>`;
}
function cropControl(label, key, min, max, value, step = 0.001) {
  return `<label class="dial">${label}<input type="range" id="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
}
// Express all positions in original image coordinates, never in viewport pixels.
function chooseCrop(
  key,
  original,
  aspect,
  onAccept,
  replace = false,
  title = '调整取景',
  cropFor = (k) => firstRect(k, aspect)
) {
  let k = key,
    rect = original.slice(),
    drag = null,
    seq = 0;
  modal(
    title,
    `${replace ? piecesSelect(k) : ''}<div class="cropStage"><canvas id="cropView" aria-label="点击或拖动取景框，也可用下方滑块调节"></canvas><figure class="cropPreview"><canvas id="cropResult" aria-label="取景预览"></canvas><figcaption>取景预览</figcaption></figure></div>
 <p class="muted" id="cropMessage" role="status">拖动取景框，也可以轻点想看的地方。</p>
 ${cropControl('放大倍数', 'zoomCrop', 1, 16, 1, 0.01)}${cropControl('左右', 'panX', 0, 1, 0.5)}${cropControl('上下', 'panY', 0, 1, 0.5)}
 <div class="formrow"><button class="plain" id="cropReset">重置</button>${btn('closePopup', '取消')}<button id="confirmCrop" class="action">确认取景</button></div>`
  );
  const c = $('#cropView'),
    submit = $('#confirmCrop'),
    text = $('#cropMessage');
  const area = () => box(k, [0.5, 0.5, 1], aspect);
  function draw() {
    const [x, y, w, h] = rect,
      ctx = c.getContext('2d'),
      W = c.width,
      H = c.height;
    if (!images[k]?.naturalWidth) return;
    paint(ctx, k, full, 0, 0, W, H);
    ctx.fillStyle = 'rgba(10,9,6,.55)';
    ctx.fillRect(0, 0, W, H);
    paint(ctx, k, rect, x * W, y * H, w * W, h * H);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = (2 * W) / (c.clientWidth || 400);
    ctx.strokeRect(x * W, y * H, w * W, h * H);
    const preview = $('#cropResult');
    preview.width = Math.round(560 * Math.min(1, aspect));
    preview.height = Math.round(560 * Math.min(1, 1 / aspect));
    paint(preview.getContext('2d'), k, rect, 0, 0, preview.width, preview.height);
    $('#zoomCrop').value = area()[2] / w;
    $('#panX').value = x + w / 2;
    $('#panY').value = y + h / 2;
  }
  async function change() {
    submit.disabled = true;
    const token = ++seq;
    try {
      await ready(k);
    } catch {
      if (token === seq) {
        text.textContent = '《' + DB[k].title + '》载入失败，请点重置重试';
        c.hidden = true;
        $('#cropResult').hidden = true;
      }
      return;
    }
    if (!c.isConnected || token !== seq) return;
    c.hidden = false;
    $('#cropResult').hidden = false;
    submit.disabled = false;
    text.textContent = '拖动或轻点画面移动取景框。';
    c.width = 1200;
    c.height = Math.round(1200 / ratio(k));
    draw();
  }
  function move(x, y, w = rect[2]) {
    rect = box(k, [x, y, w], aspect);
    draw();
  }
  $('#zoomCrop').max = Math.max(16, Math.ceil(area()[2] / rect[2]));
  $('#zoomCrop').oninput = (e) =>
    move(rect[0] + rect[2] / 2, rect[1] + rect[3] / 2, area()[2] / +e.target.value);
  $('#panX').oninput = (e) => move(+e.target.value, rect[1] + rect[3] / 2);
  $('#panY').oninput = (e) => move(rect[0] + rect[2] / 2, +e.target.value);
  function point(e) {
    const a = c.getBoundingClientRect();
    return [(e.clientX - a.x) / a.width, (e.clientY - a.y) / a.height];
  }
  c.onpointerdown = (e) => {
    if (submit.disabled) return;
    c.setPointerCapture(e.pointerId);
    const [x, y] = point(e),
      dx = x - rect[0] - rect[2] / 2,
      dy = y - rect[1] - rect[3] / 2;
    if (Math.abs(dx) > rect[2] / 2 || Math.abs(dy) > rect[3] / 2) {
      drag = [0, 0];
      move(x, y);
    } else drag = [dx, dy];
  };
  c.onpointermove = (e) => {
    if (drag) {
      const [x, y] = point(e);
      move(x - drag[0], y - drag[1]);
    }
  };
  c.onpointerup = c.onpointercancel = () => {
    drag = null;
  };
  $('#cropReset').onclick = () => {
    rect = k === key ? original.slice() : cropFor(k);
    change();
  };
  if (replace)
    $('#sourceKey').onchange = (e) => {
      k = e.target.value;
      rect = k === key ? original.slice() : cropFor(k);
      change();
    };
  submit.onclick = () => {
    popup.close();
    onAccept(k, rect.slice());
  };
  change();
}
function paletteForm(target, p, redraw) {
  const el = $(target);
  function show() {
    el.innerHTML = `<div class="swatches">${p.colors.map((v, i) => `<div><input type="color" aria-label="颜色 ${i + 1}" data-color="${i}" value="${v}"><code>${v.toUpperCase()}</code><label>份数 <input type="number" inputmode="numeric" min="1" max="99" aria-label="份数 ${i + 1}" value="${p.weights[i]}" data-weight="${i}"></label>${p.colors.length > 1 ? `<button type="button" data-swap="${i}" aria-label="颜色 ${i + 1} 与下一色交换" class="plain">换位</button>` : ''}</div>`).join('')}</div>
 <div class="inline"><button type="button" class="plain" id="evenColors">等分</button>${p.colors.length === 3 ? '<button type="button" class="plain" id="mixColors">6 ∶ 3 ∶ 1</button>' : ''}</div><p class="muted">份数只控制新画面的色块面积，原图取色点会保留。</p>`;
    $$('[data-color]', el).forEach(
      (a, i) =>
        (a.oninput = () => {
          p.colors[i] = a.value;
          a.nextElementSibling.textContent = a.value.toUpperCase();
          redraw();
        })
    );
    $$('[data-weight]', el).forEach((a, i) => {
      a.oninput = () => {
        p.weights[i] = cut(Math.round(+a.value) || 1, 1, 99);
        redraw();
      };
      a.onchange = () => {
        a.value = p.weights[i];
      };
    });
    $$('[data-swap]', el).forEach(
      (a, i) =>
        (a.onclick = () => {
          const j = (i + 1) % p.colors.length;
          for (const arr of [p.colors, p.samples]) if (arr) [arr[i], arr[j]] = [arr[j], arr[i]];
          show();
          redraw();
        })
    );
    $('#evenColors', el).onclick = () => {
      p.weights = p.colors.map(() => 1);
      show();
      redraw();
    };
    if ($('#mixColors', el))
      $('#mixColors', el).onclick = () => {
        p.weights = [6, 3, 1];
        show();
        redraw();
      };
  }
  show();
}
function editLayer(t, change) {
  const i = saved.board.indexOf(t);
  if (i < 0) return;
  historyStep();
  selected = i;
  change(t);
  commit();
  loadPieces();
}
function replacePhoto() {
  const t = getSelected();
  if (!t || t.type !== 'image') return;
  chooseCrop(
    t.k,
    t.rect,
    t.w / ph(t),
    (k, rect) =>
      editLayer(t, (l) => {
        if (l.k !== k) delete l.book;
        delete l.gazeStart;
        Object.assign(l, { k, rect });
      }),
    true,
    '换图与重新取景'
  );
}
function paletteEdit() {
  const t = getSelected(),
    p = copyState(t);
  p.weights ||= t.colors.map(() => 1);
  modal(
    '编辑色卡',
    `${previewCanvas('色卡应用效果', 'miniProof')}<div id="pickWeights"></div><div class="formrow">${btn('closePopup', '取消')}<button id="applyPalette" class="action">应用</button></div>`
  );
  const refresh = () =>
    renderProof($('.miniProof'), { ...work(), layers: saved.board.map((l) => (l === t ? p : l)) });
  paletteForm('#pickWeights', p, refresh);
  refresh();
  $('#applyPalette').onclick = () => {
    popup.close();
    editLayer(t, (l) => Object.assign(l, p));
  };
}
function arrangeStudy(id, items) {
  const [a, b] = items,
    v = newStudies[id].preset;
  const span = (t) => {
    const r = (t.deg * Math.PI) / 180,
      c = Math.abs(Math.cos(r)),
      s = Math.abs(Math.sin(r));
    return [t.w * c + ph(t) * s, t.w * s + ph(t) * c];
  };
  if (id === 'scale') {
    const base = (a.w + b.w) / 2;
    a.w = base * (1 - v / 100);
    b.w = base * (1 + v / 100);
  }
  if (id === 'turn') a.deg = v;
  if (id === 'space') {
    const w = span(a)[0];
    a.x = w / 2 + ((BW - w) * v) / 100;
  }
  if (id === 'light') a.w = Math.sqrt(((((a.areaBasis || BW * BH) * v) / 100) * a.w) / ph(a));
  if (id === 'gaze') {
    for (const [i, t] of items.entries()) {
      const start = t.gazeStart || t.rect;
      const x = start[0] + ((i ? 1 : -1) * start[2] * v) / 100;
      if (x < 0 || x + start[2] > 1) return '取景已到图边。先缩小图层的取景范围，再让两处细节相望。';
      t.gazeStart = start.slice();
      t.rect = [x, ...start.slice(1)];
    }
  }
  for (const t of items) {
    const [w, h] = span(t);
    if (t.x - w / 2 < -0.1 || t.x + w / 2 > BW + 0.1 || t.y - h / 2 < -0.1 || t.y + h / 2 > BH + 0.1)
      return '新位置超出画板。先缩小图片或向画面中央移动。';
  }
  return '';
}
function boardBorrow(initial = '') {
  const d = work(),
    images = d.layers.filter((t) => t.type === 'image');
  const order = methodsList;
  const chosen =
    initial ||
    (methodsList.includes(d.lesson) ? d.lesson : null) ||
    (getSelected()?.type === 'palette' ? 'weight' : images.length >= 4 ? 'rhythm' : 'frame');
  modal(
    '借用到「' + esc(d.title) + '」',
    `<div class="inline pickMethod">${order.map((id) => btn('chooseBorrow', methods[id].borrow, '', id, 'plain', `aria-pressed="${id === chosen}"`)).join('')}</div>
 ${previewCanvas('借用预览', 'miniProof')}<div id="assign"></div><p class="muted" id="planHint" role="status"></p>
 <div class="formrow">${btn('closePopup', '取消')}<button id="applyChanges" class="action">确认应用</button></div>`
  );
  const apply = $('#applyChanges'),
    target = $('#assign'),
    explain = $('#planHint');
  const palettes = d.layers.filter((t) => t.type === 'palette' && t.colors.length >= 3),
    isColor = chosen === 'weight',
    list = isColor ? palettes : images;
  const n = { weight: 1, frame: 2, rhythm: 4, scale: 2, turn: 1, light: 1, space: 1, gaze: 2 }[chosen];
  const focus = ['turn', 'light', 'space'].includes(chosen) ? 1 : 0;
  const pick = list.indexOf(list.includes(getSelected()) ? getSelected() : list[focus]);
  if (pick > 0) list.unshift(...list.splice(pick, 1));
  let candidate = null;
  function refresh() {
    const a = $$('.targetLayer', target).map((el) => +el.value);
    const planned = copyState(d);
    let error = '',
      hint = '';
    const items = a.map((i) => planned.layers[i]);
    if (!list.length)
      error = isColor
        ? '先在近看里收下至少三色的色卡，再来试试。'
        : '先放一张图片，或去创作室里用同一处取景做四格。';
    else if (new Set(a).size !== n) error = '请为每个位置选择不同的图层。';
    else if (chosen === 'frame') {
      const slots = template('frame').layers.slice(0, 2);
      items.forEach((t, i) =>
        Object.assign(
          t,
          motif(
            t.k,
            t.rect,
            slots[i].x - slots[i].w / 2,
            slots[i].y - ph(slots[i]) / 2,
            slots[i].w,
            ph(slots[i])
          ),
          { deg: t.deg }
        )
      );
      hint = '仅调整这两张图的取景与排布，保留各自的素材和角度。';
    } else if (isColor) {
      const p = items[0],
        indices = $$('.mapTone').map((el) => +el.value);
      if (new Set(indices).size < 3) error = '请给三个份数各选一种颜色。';
      else {
        p.weights = p.colors.map((c, i) => p.weights?.[i] || 1);
        indices.forEach((i, j) => (p.weights[i] = [6, 3, 1][j]));
        hint = '按所选顺序赋予 6、3、1 份。其他颜色保留份数，所有色点和文字不动。';
      }
    } else if (newStudies[chosen]) {
      error = arrangeStudy(chosen, items);
      hint = {
        scale: '以各自的中心缩放，两图宽度比调为 52 ∶ 148。',
        turn: '仅把所选图层转到 180°，其他图层不动。',
        space: '将选中前景移至可用宽度的 92%，保持垂直位置。',
        light: '将所选图片面积设为卡面的 18%，单张图片按画板面积计算。',
        gaze: '左图向右、右图向左各移入图框宽度的 19%。',
      }[chosen];
    } else if (!spread(items, [1, 2, 4])) error = '空隙不足。先缩小图片，把首尾拉开并移入画板。';
    else hint = '按从左到右的顺序分配 1 ∶ 2 ∶ 4 的留白，总跨度、角度和尺寸不变。';
    apply.disabled = !!error;
    explain.textContent = error || hint;
    candidate = error ? null : planned;
    renderProof($('.miniProof'), candidate || d);
  }
  if (list.length >= n) {
    target.innerHTML = `<div class="targetGrid">${Array.from({ length: n }, (_, i) => `<label>${isColor ? '色卡' : '图框 ' + (i + 1)}<select class="targetLayer">${list.map((t, j) => `<option value="${d.layers.indexOf(t)}" ${i === j ? 'selected' : ''}>${u2(d.layers.indexOf(t) + 1)} · ${esc(nameOf(t))}</option>`).join('')}</select></label>`).join('')}</div><div id="mapping"></div>`;
    const sync = () => {
      if (isColor) {
        const p = d.layers[+$('.targetLayer').value];
        $('#mapping').innerHTML = [6, 3, 1]
          .map(
            (v, j) =>
              `<label>${v} 份　<select class="mapTone">${p.colors.map((col, i) => `<option value="${i}" ${i === j ? 'selected' : ''}>${i + 1} · ${col}</option>`).join('')}</select></label>`
          )
          .join('');
      }
      refresh();
    };
    target.onchange = (e) => (e.target.matches('.targetLayer') ? sync() : refresh());
    sync();
  } else {
    apply.disabled = true;
    renderProof($('.miniProof'), d);
    explain.textContent = isColor
      ? '请先放入至少三色的色卡。'
      : `需要 ${n} 个独立图层。在自由试做里可以从一张图开始。`;
    target.innerHTML = btn('tryOne', '用一件藏品试做', 'arrow', chosen, 'plain');
  }
  apply.onclick = () => {
    if (!candidate || work() !== d) return;
    historyStep();
    d.layers = candidate.layers;
    d.credits = [...new Set([...d.credits, attribution(chosen, true)])];
    popup.close();
    commit();
    toast('手法已应用，可一步撤销');
  };
}
Object.assign(actions, {
  replacePhoto,
  paletteEdit,
  onBoardBorrow: () => boardBorrow(),
  chooseBorrow: (id) => boardBorrow(id),
  tryOne: (id) => {
    popup.close();
    const t = getSelected()?.type === 'image' ? getSelected() : saved.board.find((t) => t.type === 'image');
    launchStudio(t?.k || methods[id].k, id, null, t ? { rect: t.rect } : null);
  },
});
