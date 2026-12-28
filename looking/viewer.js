let lens = null;
const lensObserver = new ResizeObserver(() => {
  if (viewer.open) drawViewer();
});
function pointer(e, c) {
  let r = c.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * c.clientWidth) / r.width,
    ((e.clientY - r.top) * c.clientHeight) / r.height,
  ];
}
function sourceInfo(d) {
  return `<div class="byline">${esc(d.origin)}<br>${esc(d.number)} · ${link(d.licenseURL, d.license)}</div>
 <details><summary>原题与图像来源</summary><p>${esc(d.sourceTitle)}<br>${esc(d.credit)}</p><div class="inline">${imageLinks(d)}</div><p>保留原图比例。取色基于站内 WebP 图像，可能与原文件或实物存在色差。</p></details>`;
}
async function openViewer(k, el, r = null, restoring = false, initialMode = null) {
  const keyboard = initialMode && el.matches(':focus-visible');
  const photo = MuseumHall.selected(k);
  const asset = imageKey(k, photo.key);
  const d = imageAsset(asset);
  if (!d.src || viewer.open || el.getAttribute('aria-busy')) return;
  el.setAttribute('aria-busy', 'true');
  let colorImage;
  try {
    colorImage = await ready(asset);
    // Two high-resolution catalogue views also exist in the historic archive.
    // Keep the larger file for zoom, but pick on the same pixels as the gallery.
    if (photo.src !== d.src) {
      colorImage = new Image();
      colorImage.src = photo.src;
      await colorImage.decode();
    }
  } finally {
    el.removeAttribute('aria-busy');
  }
  if (!el.isConnected || viewer.open || popup.open || (restoring && history.state?.preview?.k !== k))
    return;
  const rect = r || full;
  if (!restoring) {
    rememberPage();
    history.pushState({ ...history.state, preview: { k, rect, photoKey:photo.key } }, '');
  }
  const picker = MuseumPalette.study()?.key === photo.key ? MuseumPalette.region() : null;
  lens = {
    k, asset, photo, colorImage, picker,
    lasso: picker && new Lasso(photo, picker.initial('lasso')),
    base: location.href,
    original: box(asset, d.fr, 1.38),
    sel: rect.slice(),
    mode: 'move',
    z: 1,
    cx: 0.5,
    cy: 0.5,
    picks: (colorMemory[asset] || []).slice(),
    drag: null,
  };
  const subtitle = d.hall && !d.archive.name ? d.archive.familyZh : d.sub;
  const close = initialMode ? btn('closeViewer', '取消', '', '', 'plain', 'autofocus')
    : ib('closeViewer', '关闭近看', 'close', '', 'icon', 'autofocus');
  viewer.innerHTML = `<div class="lensHead"><div><h2 id="viewTitle">${initialMode ? '局部取色' : esc(d.title)}</h2><span>${esc(initialMode ? d.title : subtitle)}</span></div>${close}</div>
 <div class="lensLayout"><div class="field">
 <div class="photoBg"><canvas id="photo" tabindex="0" aria-label="作品细节，可用方向键平移，加减键缩放，框选时方向键移动选区，Shift 加方向键调整大小，圈选时用方向键移动光标，空格加点，退格撤销上一个点或上一圈，回车闭合，可继续画下一圈，再按回车应用，取色模式用方向键移动光标，按回车或空格取色"></canvas></div>
 <div class="zoomBar">${ib('zminus', '缩小', 'minus')}<input type="range" id="range" aria-label="放大倍数" min="1" max="12" step=".01">${ib('zplus', '放大', 'plus')}<output id="multiple" for="range"></output>${btn('fit', '看全图', '', '', 'plain')}${btn('refocus', '看局部', '', '', 'plain')}</div></div>
 <aside class="inspector">
 <div class="tabs tools">${[
   ['move', '移动', 'move'],
   ['crop', '框选', 'crop'],
   ...(picker ? [['lasso', '圈选', 'lasso']] : []),
   ['pickColor', '点取', 'eyedrop'],
 ]
   .map(([mode, s, g]) => btn('mode', s, g, mode, 'tab'))
   .join('')}</div>
 <div class="loop-tools" hidden>
   <div role="group" aria-label="圈选方式">
     ${btn('loopTool','加选','plus','add','plain','aria-pressed="true"')}
     ${btn('loopTool','减选','minus','subtract','plain','aria-pressed="false" disabled')}
   </div>
   ${btn('undoLoop','撤销上一圈','undo','','plain','hidden')}
 </div>
 <p id="hint" class="muted" aria-live="polite"></p>
 <div id="colorArea" hidden></div><div id="bridge" hidden></div>
 <section class="crop-palette" hidden aria-label="选区配色预览">
   <div class="crop-caption" role="status"><strong id="cropLabel"></strong><span id="cropSize"></span></div>
   <div id="cropSwatches" aria-hidden="true"></div>
   <div class="crop-actions">
     ${btn('useCrop','<span>用选区取色</span>','eyedrop','','action','disabled')}
     ${btn('redrawCrop','重新框选','','','plain')}
   </div>
 </section>
 <div class="addTools">${btn('keepView', '记下这个局部', 'note', '', 'action', 'id="take"')}</div>
 <div class="info"><h3>${d.material}</h3>${d.year ? `<p>${d.year}</p>` : ''}${sourceInfo(d)}</div>
 </aside></div><div role="status" class="viewerToast"></div>`;
  viewer.showModal();
  viewer.scrollTop = 0;
  const c = $('#photo');
  lens.canvas = c;
  c.onpointerdown = lensDown;
  c.onpointermove = lensMove;
  c.onpointerup = lensEnd;
  c.onpointercancel = lensEnd;
  c.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const [x, y] = pointer(e, c);
      zoomTo(lens.z * Math.exp(-e.deltaY * 0.002), x, y);
    },
    { passive: false }
  );
  c.onkeydown = (e) => {
    let dp = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (lens.mode === 'pickColor' && (dp || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      let l = lens,
        { iw, ih } = l.geo,
        p = l.cursor || { x: l.cx, y: l.cy };
      if (dp) {
        const step = e.shiftKey ? 24 : 4;
        l.cursor = { x: p.x + (dp[0] * step) / iw, y: p.y + (dp[1] * step) / ih };
        drawViewer();
      } else if (!e.repeat) pickSample(p.x, p.y);
      return;
    }
    if (lens.mode === 'lasso' && (dp || [' ', 'Backspace', 'Enter'].includes(e.key))) {
      e.preventDefault();
      if (!lens.drag) lens.lasso.key(e, dp, lens.geo);
      drawViewer();
      return;
    }
    if (lens.mode === 'crop' && e.key === 'Enter' && lens.picker) {
      e.preventDefault();
      if (!e.repeat) $('[data-act=useCrop]').click();
      return;
    }
    if (dp) {
      e.preventDefault();
      let [x, y, w, h] = lens.sel,
        tx = (dp[0] * 0.02) / lens.z,
        ty = (dp[1] * 0.02) / lens.z;
      if (lens.mode === 'crop') {
        lens.redraw = false;
        lens.hasCrop = true;
        lens.sel = e.shiftKey
          ? [x, y, cut(w + tx, Math.min(w, 10 / lens.geo.iw), 1 - x), cut(h + ty, Math.min(h, 10 / lens.geo.ih), 1 - y)]
          : [cut(x + tx, 0, 1 - w), cut(y + ty, 0, 1 - h), w, h];
      } else {
        lens.cx += tx;
        lens.cy += ty;
      }
      drawViewer();
    } else if (['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      zoomTo(lens.z * (e.key === '-' ? 0.8 : 1.25));
    }
  };
  c.onfocus = () => {
    if (lens?.mode === 'pickColor') {
      lens.cursor ||= { x: lens.cx, y: lens.cy };
      drawViewer();
    }
  };
  c.onblur = () => {
    if (lens?.cursor) {
      lens.cursor = null;
      drawViewer();
    }
  };
  $('#range').oninput = (e) => zoomTo(+e.target.value);
  lensObserver.observe(c);
  focusLens(rect);
  if (initialMode && picker) {
    const initial = picker.initial('crop');
    lens.redraw = !initial;
    if (initial) {
      lens.hasCrop = true;
      lens.sel = MuseumRegion.normalized(photo, initial);
    }
    lensMode(initialMode);
    if (keyboard) c.focus({ preventScroll: true });
  } else lensMode('move');
}
function dismissViewer() {
  if (history.state?.preview) history.back();
  else viewer.close();
}
viewer.oncancel = (e) => {
  e.preventDefault();
  dismissViewer();
};
viewer.onclose = () => {
  if (!viewer.open) {
    clearTimeout(lens?.cropTimer);
    lensObserver.disconnect();
    lens = null;
  }
};
function focusLens(rect, keepSelection = false) {
  let l = lens,
    [x, y, w, h] = rect,
    W = l.canvas.clientWidth,
    H = l.canvas.clientHeight,
    a = ratio(l.asset),
    iw = Math.min(W, H * a),
    ih = iw / a;
  l.cx = x + w / 2;
  l.cy = y + h / 2;
  l.z = cut(Math.min(W / (w * iw), H / (h * ih)) * 0.97, 1, 12);
  if (!keepSelection) {
    l.sel = rect.slice();
    l.hasCrop = false;
  }
  drawViewer();
}
function zoomTo(z, x, y) {
  let l = lens,
    { w, h, iw, ih } = l.geo,
    nz = cut(z, 1, 12);
  if (x !== undefined) {
    l.cx += ((x - w / 2) / iw) * (1 - l.z / nz);
    l.cy += ((y - h / 2) / ih) * (1 - l.z / nz);
  }
  l.z = nz;
  drawViewer();
}
function visibleRect() {
  let { ix, iy, iw, ih, w, h } = lens.geo,
    x = cut(-ix / iw, 0, 1),
    y = cut(-iy / ih, 0, 1);
  return [x, y, Math.min(1, (w - ix) / iw) - x, Math.min(1, (h - iy) / ih) - y];
}
function centeredCrop([x, y, w, h]) {
  return [x + w * .17, y + h * .17, w * .66, h * .66];
}
function lensMode(mode) {
  let l = lens;
  if (mode === 'lasso' && !l.picker) mode = 'move';
  if ((mode === 'crop' || mode === 'lasso') && l.mode === mode) return;
  if (l.mode === 'lasso') l.lasso.cancel(l.drag);
  l.mode = mode;
  l.drag = null;
  if (history.state?.preview && history.state.preview.mode !== mode)
    history.replaceState({ ...history.state, preview: { ...history.state.preview, mode } }, '');
  $$('.tools button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === mode)));
  l.canvas.style.cursor = mode === 'move' ? 'grab' : 'crosshair';
  $('#hint').textContent =
    mode === 'move'
      ? '拖动画面或使用滑杆放大。可以把正在看的部分存进笔记。'
      : mode === 'crop'
        ? '在图上拖出一个框。拖角点调整大小，拖框内移动选区。'
        : '点图取 1 至 6 色，点色块移除。也可聚焦图像，用方向键移动，按回车取色。';
  const editing = (mode === 'crop' || mode === 'lasso') && !!l.picker;
  $('.loop-tools').hidden = mode !== 'lasso';
  $('#take').hidden = mode === 'lasso';
  $('.crop-palette').hidden = !editing;
  $('#take').classList.toggle('line', editing);
  if (!editing) {
    clearTimeout(l.cropTimer);
    l.cropKey = null;
    $('[data-act=refocus]').disabled = false;
  }
  if (mode === 'crop') {
    let [x, y, w, h] = visibleRect(),
      [a, b, c, d] = l.sel;
    if (!l.hasCrop && (a < x || b < y || a + c > x + w || b + d > y + h || c > 0.91 * w || d > 0.91 * h))
      l.sel = centeredCrop([x, y, w, h]);
  }
  $('#colorArea').hidden = mode !== 'pickColor';
  $('#bridge').hidden = mode !== 'pickColor';
  if (mode === 'pickColor') colorList();
  $('#take').innerHTML =
    icon('note') + { move: '记下当前画面', crop: '将选区存入笔记', lasso: '', pickColor: '记下色值' }[mode];
  $('#take').disabled = (mode === 'pickColor' && !l.picks.length) || (editing && !!l.redraw);
  drawViewer();
}
// Draw in viewer coordinates. Only decoded pixels from the full-size image
// enter the picker. Keep this draft separate until the user confirms it.
function previewCrop(l) {
  const loop = l.mode === 'lasso' ? l.lasso : null;
  const shape = loop ? loop.shape : l.redraw ? null : MuseumRegion.bounds(l.photo, l.sel);
  const key = JSON.stringify([l.mode,shape,loop?.subtract,loop?.error,!!loop?.stroke,!!loop?.cursor]);
  if (key === l.cropKey) return;
  clearTimeout(l.cropTimer);
  l.cropKey = key;
  l.selection = null;
  const label = $('#cropLabel'), size = $('#cropSize'), strip = $('#cropSwatches');
  const apply = $('[data-act=useCrop]');
  apply.disabled = true;
  $('#take').disabled = !shape;
  $('[data-act=refocus]').disabled = !shape;
  const redraw = $('[data-act=redrawCrop]');
  const count = loop?.paths.length || 0;
  const cuts = loop?.cuts || 0;
  apply.querySelector('span').textContent = count - cuts > 1 ? '合并取色' : '用选区取色';
  $('[data-act=undoLoop]').hidden = !shape || count < 2;
  redraw.hidden = !!loop && !shape && !loop.previous && !loop.cursor;
  if (loop) {
    for (const button of $$('.loop-tools [data-act=loopTool]')) {
      const subtract = button.dataset.id === 'subtract';
      button.setAttribute('aria-pressed', String(loop.subtract === subtract));
      button.disabled = (subtract && !count) || !!loop.stroke;
    }
    redraw.textContent = loop.stroke ? '取消绘制' : !shape ? '恢复选区' : count > 1 ? '全部重画' : '重新圈选';
    $('#hint').textContent = loop.error || (loop.cursor && loop.stroke
      ? '空格加点，退格撤销，回车闭合。'
      : count >= MuseumRegion.maxPaths ? '已画 ' + count + ' 圈，撤销上一圈后可继续。'
      : loop.subtract ? '圈出要去掉的部分，松手后可继续减选。'
      : cuts ? '在暗处画圈可加回，拖动亮处可整体移动。'
      : shape ? '在圈外画下一圈，或拖动已有选区。'
      : '先圈住要保留的部分，再用减选去掉多余区域。');
  } else {
    redraw.textContent = l.redraw ? (l.previous ? '恢复选区' : '居中框选') : '重新框选';
    $('#hint').textContent = l.redraw ? '在图上拖出一个框，松开后预览配色。' : '拖动选区移动位置，拖动角点调整大小。';
  }
  if (!shape) {
    label.textContent = loop ? (loop.subtract ? '正在减选…' : loop.stroke ? '正在圈选…' : '等待圈选') : '等待框选';
    size.textContent = '';
    strip.replaceChildren();
    return;
  }
  size.textContent = loop ? '' : (shape[2] - shape[0]) + ' × ' + (shape[3] - shape[1]) + ' px';
  label.textContent = '正在取色…';
  strip.replaceChildren();
  l.cropTimer = setTimeout(async () => {
    const current = () => viewer.open && lens === l && l.cropKey === key;
    try {
      const selection = await MuseumRegion.load(l.photo, shape);
      if (!current()) return;
      if (loop) {
        const pct = selection.area * 100 / (l.photo.displayWidth * l.photo.displayHeight);
        size.textContent = (cuts ? '已减 ' + cuts + ' 圈 · ' : count > 1 ? count + ' 处 · ' : '') +
          (pct < .1 ? '小于全图的 0.1%' : '占全图 ' + pct.toFixed(1) + '%');
      }
      const { colors, name, pins, short, outside } = l.picker.preview(selection);
      label.textContent = name + ' · ' + (short ? '仅 ' : '') + colors.length + ' 色'
        + (pins ? '（锁定 ' + pins + ' 色）' : '');
      if (loop?.error) $('#hint').textContent = loop.error;
      else if (outside) $('#hint').textContent = '保留了 ' + outside + ' 个圈外锁定色。可在配色页解锁。';
      else if (pins === colors.length) $('#hint').textContent = '已锁定全部颜色。解锁后，颜色会随选区变化。';
      strip.innerHTML = colors.map(c => `<i style="background:${c.hex};flex:${c.weight}"></i>`).join('');
      l.selection = selection;
      apply.disabled = false;
    } catch {
      if (current()) label.textContent = loop ? '没有取到颜色，请重新圈选' : '无法取色，请重新框选';
    }
  }, 90);
}

function drawViewer() {
  let l = lens;
  if (!l) return;
  let b = canvasFit(l.canvas);
  if (!b) return;
  let { ctx, w, h } = b,
    a = ratio(l.asset),
    iw = Math.min(w, h * a) * l.z,
    ih = iw / a;
  let dx = Math.min(0.5, w / (2 * iw)),
    dy = Math.min(0.5, h / (2 * ih));
  l.cx = cut(l.cx, dx, 1 - dx);
  l.cy = cut(l.cy, dy, 1 - dy);
  let ix = w / 2 - l.cx * iw,
    iy = h / 2 - l.cy * ih;
  l.geo = { w, h, iw, ih, ix, iy };
  ctx.clearRect(0, 0, w, h);
  paint(ctx, l.asset, full, ix, iy, iw, ih, l.mode === 'move' ? undefined : l.colorImage);
  if ((l.mode === 'crop' || l.mode === 'lasso') && l.picker) previewCrop(l);
  if (l.mode === 'lasso') l.lasso.paint(ctx, l.geo);
  if (l.mode === 'crop' && !l.redraw) {
    let [x, y, r, t] = l.sel;
    x = x * iw + ix;
    y = y * ih + iy;
    r *= iw;
    t *= ih;
    ctx.fillStyle = 'rgba(15,14,10,.46)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.rect(x, y, r, t);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x, y, r, t);
    ctx.fillStyle = 'white';
    for (let u of [x, x + r])
      for (let v of [y, y + t]) {
        ctx.beginPath();
        ctx.arc(u, v, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#444';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
  }
  if (l.mode === 'pickColor')
    for (let p of l.picks) {
      ctx.beginPath();
      ctx.arc(ix + p.x * iw, iy + p.y * ih, 7, 0, Math.PI * 2);
      ctx.fillStyle = p.hex;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  if (l.mode === 'pickColor' && l.cursor) {
    const p = l.cursor,
      [x, y, fw, fh] = visibleRect();
    p.x = cut(p.x, x, x + fw);
    p.y = cut(p.y, y, y + fh);
    const u = ix + p.x * iw,
      v = iy + p.y * ih;
    ctx.beginPath();
    ctx.arc(u, v, 10, 0, Math.PI * 2);
    ctx.moveTo(u - 6, v);
    ctx.lineTo(u + 6, v);
    ctx.moveTo(u, v - 6);
    ctx.lineTo(u, v + 6);
    ctx.strokeStyle = '#101010';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  $('#range').value = l.z;
  $('#multiple').textContent = l.z.toFixed(1) + '×';
}
function sample(im, x, y) {
  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = 1;
  const c = tmp.getContext('2d');
  c.drawImage(
    im,
    Math.min(im.naturalWidth - 1, Math.floor(x * im.naturalWidth)),
    Math.min(im.naturalHeight - 1, Math.floor(y * im.naturalHeight)),
    1,
    1,
    0,
    0,
    1,
    1
  );
  return (
    '#' +
    Array.from(c.getImageData(0, 0, 1, 1).data.slice(0, 3))
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}
function colorList() {
  const state = history.state;
  if (state?.preview && state.preview.k === lens.k && !same(state.preview.picks || [], lens.picks))
    history.replaceState({ ...state, preview: { ...state.preview, picks: lens.picks } }, '');
  $('#colorArea').innerHTML = lens.picks
    .map(
      (p, i) =>
        `<div><button style="background:${p.hex}" data-act="removeColor" data-id="${i}" aria-label="移除 ${p.hex}" title="移除 ${p.hex}"></button><code>${p.hex}</code></div>`
    )
    .join('');
  $('#take').disabled = !lens.picks.length;
  colorMemory[lens.asset] = lens.picks.slice();
  $('#bridge').innerHTML = lens.picks.length
    ? (MuseumPalette.study()?.key===lens.photo.key ? btn('lockPick','锁定到原图取色','','','plain') : '') +
      btn('mixPick', '＋ 选取此色', '', '', 'plain') + btn('findHue', '用最后一色找藏品', 'arrow', '', 'plain')
    : '';
}
function pickSample(x, y) {
  if (lens.picks.length >= 6) return toast('最多六色，先点色块移除一个');
  const hex = sample(lens.colorImage, x, y);
  lens.picks.push({ x, y, hex });
  colorList();
  drawViewer();
}
function lensDown(e) {
  if (e.button !== 0 || lens.drag) return;
  let l = lens,
    [x, y] = pointer(e, l.canvas),
    { ix, iy, iw, ih } = l.geo,
    px = (x - ix) / iw,
    py = (y - iy) / ih;
  const outside = px < 0 || px > 1 || py < 0 || py > 1;
  if ((l.mode === 'pickColor' || l.mode === 'lasso') && outside) return;
  if (l.mode === 'pickColor') {
    l.cursor = null;
    pickSample(px, py);
    return;
  }
  l.canvas.setPointerCapture(e.pointerId);
  let d = (l.drag = { id: e.pointerId, x, y, cx: l.cx, cy: l.cy, kind: 'move', sel: l.sel.slice() });
  if (l.mode === 'lasso') {
    l.lasso.down(d, l.geo);
    drawViewer();
    return;
  }
  if (l.mode === 'move') {
    l.canvas.style.cursor = 'grabbing';
    return;
  }
  let [a, b, w, h] = l.sel;
  d.kind = 'create';
  d.anchor = [cut(px, 0, 1), cut(py, 0, 1)];
  if (l.redraw) return;
  const corner = cropCorner(px, py, e.pointerType);
  if (corner) {
    d.kind = 'corner';
    d.anchor = [corner.left ? a + w : a, corner.top ? b + h : b];
  } else if (px > a && px < a + w && py > b && py < b + h) d.kind = 'shift';
}
// Use the nearest handle even when a small selection has overlapping hit areas.
function cropCorner(px, py, pointerType) {
  const [a, b, w, h] = lens.sel;
  const left = px < a + w / 2, top = py < b + h / 2;
  const dx = (px - (left ? a : a + w)) * lens.geo.iw;
  const dy = (py - (top ? b : b + h)) * lens.geo.ih;
  const radius = Math.min(pointerType === 'touch' ? 21 : 11, Math.max(5, Math.hypot(w * lens.geo.iw, h * lens.geo.ih) * .38));
  if (Math.hypot(dx, dy) < radius) return { left, top };
}
function lensMove(e) {
  let l = lens,
    d = l?.drag;
  if (l?.mode === 'lasso') {
    if (!d && e.pointerType === 'mouse') {
      const [x,y] = pointer(e, l.canvas);
      l.canvas.style.cursor = !l.lasso.subtract && l.lasso.contains(...l.lasso.point(x,y,l.geo)) ? 'move' : 'crosshair';
    }
    if (!d || d.id !== e.pointerId) return;
    for (const p of e.getCoalescedEvents?.() || []) l.lasso.move(d, ...pointer(p, l.canvas), l.geo);
    l.lasso.move(d, ...pointer(e, l.canvas), l.geo);
    drawViewer();
    return;
  }
  if (!d && l?.mode === 'crop' && !l.redraw && e.pointerType === 'mouse') {
    const [x, y] = pointer(e, l.canvas), { ix, iy, iw, ih } = l.geo;
    const px = (x - ix) / iw, py = (y - iy) / ih;
    const corner = cropCorner(px, py, e.pointerType);
    const [a, b, w, h] = l.sel;
    l.canvas.style.cursor = corner ? (corner.left === corner.top ? 'nwse-resize' : 'nesw-resize')
      : px > a && px < a + w && py > b && py < b + h ? 'move' : 'crosshair';
  }
  if (!d || d.id !== e.pointerId) return;
  let [x, y] = pointer(e, l.canvas),
    { ix, iy, iw, ih } = l.geo,
    dx = (x - d.x) / iw,
    dy = (y - d.y) / ih;
  if (d.kind === 'move') {
    l.cx = d.cx - dx;
    l.cy = d.cy - dy;
  } else if (d.kind === 'shift') {
    let [a, b, w, h] = d.sel;
    l.sel = [cut(a + dx, 0, 1 - w), cut(b + dy, 0, 1 - h), w, h];
  } else {
    let [ax, ay] = d.anchor,
      px = cut((x - ix) / iw, 0, 1),
      py = cut((y - iy) / ih, 0, 1);
    if (Math.abs(ax - px) * iw >= 10 && Math.abs(ay - py) * ih >= 10) {
      l.redraw = false;
      l.sel = [Math.min(ax, px), Math.min(ay, py), Math.abs(ax - px), Math.abs(ay - py)];
    }
  }
  drawViewer();
}
function lensEnd(e) {
  if (!lens || lens.drag?.id !== e.pointerId) return;
  if (lens.mode === 'lasso') {
    if (e.type === 'pointercancel') lens.lasso.cancel(lens.drag);
    else {
      lens.lasso.move(lens.drag, ...pointer(e, lens.canvas), lens.geo);
      lens.lasso.finish(lens.geo);
    }
    drawViewer();
  }
  if (lens.mode === 'crop' && !lens.redraw) lens.hasCrop = true;
  lens.drag = null;
  if (lens.mode === 'move') lens.canvas.style.cursor = 'grab';
}
function keepView() {
  const { k, mode, sel, picks } = lens;
  const colors = mode === 'pickColor' ? picks.map((p) => p.hex) : [];
  if (mode === 'pickColor' && !colors.length) return;
  const rect = mode === 'crop' ? sel.slice() : visibleRect();
  noteDialog({ k, photoKey:lens.photo.key, title: DB[k].title, rect, ...(colors.length ? { colors } : {}) });
}
Object.assign(actions, {
  zoom: (k, el) => openViewer(k, el),
  frameColors: (k, el) => openViewer(k, el, null, false, 'crop'),
  lassoColors: (k, el) => openViewer(k, el, null, false, 'lasso'),
  loopTool: (tool, button) => {
    if (lens.drag || lens.mode !== 'lasso') return;
    lens.lasso.tool(tool === 'subtract');
    lens.canvas.style.cursor = 'crosshair';
    if (button.matches(':focus-visible')) lens.canvas.focus({ preventScroll: true });
    drawViewer();
  },
  undoLoop: () => {
    if (lens.drag || lens.mode !== 'lasso') return;
    lens.lasso.undo();
    drawViewer();
    lens.canvas.focus({ preventScroll: true });
  },
  redrawCrop: () => {
    if (lens.drag) return;
    lens.canvas.style.cursor = 'crosshair';
    if (lens.mode === 'lasso') lens.lasso.redraw();
    else {
      lens.redraw = !lens.redraw;
      if (lens.redraw) lens.previous = lens.sel.slice();
      else if (lens.previous) lens.sel = lens.previous.slice();
      else lens.sel = centeredCrop(visibleRect());
    }
    drawViewer();
    lens.canvas.focus({ preventScroll: true });
  },
  useCrop: () => {
    const { picker, selection } = lens;
    if (!picker || !selection || !['crop', 'lasso'].includes(lens.mode) || lens.drag) return;
    viewer.addEventListener('close', () => {
      if (picker !== MuseumPalette.region() || MuseumPalette.study()?.key !== selection.key) return;
      $('#itemTab-colors').click();
      MuseumPalette.edit();
      picker.apply(selection);
    }, { once: true });
    dismissViewer();
  },
  closeViewer: dismissViewer,
  mode: lensMode,
  removeColor: (i) => {
    lens.picks.splice(+i, 1);
    colorList();
    drawViewer();
  },
  zminus: () => zoomTo(lens.z / 1.35),
  zplus: () => zoomTo(lens.z * 1.35),
  fit: () => {
    if ((lens.mode === 'crop' || lens.mode === 'lasso') && lens.picker) {
      focusLens(full, true);
      return;
    }
    focusLens(full);
    lensMode('move');
  },
  refocus: () => {
    if (lens.mode === 'lasso') {
      if (lens.lasso.shape) focusLens(MuseumRegion.normalized(lens.photo, MuseumRegion.box(lens.lasso.shape)), true);
      return;
    }
    if (lens.mode === 'crop' && lens.picker && !lens.redraw) {
      focusLens(lens.sel, true);
      return;
    }
    focusLens(lens.original);
    lensMode('move');
  },
  keepView,
});

function firstRect(k, aspect = 1) {
  if (k === 'shell') return box(k, [0.245, 0.332, 0.162], aspect);
  return box(k, imageAsset(k).fr, aspect);
}
function cropControl(label, key, min, max, value, step = 0.001) {
  return `<label class="dial">${label}<input type="range" id="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
}
// Express all positions in original image coordinates, never in viewport pixels.
function chooseCrop(k, original, aspect, onAccept) {
  let rect = original.slice(),
    drag = null,
    seq = 0;
  modal(
    '调整取景',
    `<div class="cropStage"><canvas id="cropView" aria-label="点击或拖动取景框，也可用下方滑块调节"></canvas><figure class="cropPreview"><canvas id="cropResult" aria-label="取景预览"></canvas><figcaption>取景预览</figcaption></figure></div>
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
        text.textContent = '《' + imageAsset(k).title + '》载入失败，请点重置重试';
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
    rect = original.slice();
    change();
  };
  submit.onclick = () => {
    popup.close();
    onAccept(k, rect.slice());
  };
  change();
}
