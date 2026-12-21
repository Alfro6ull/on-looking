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
function currentFrame(el) {
  return el.classList.contains('frame') ? el : el.closest('figure')?.querySelector('.frame');
}
function sourceInfo(d) {
  return `<div class="byline">${esc(d.origin)}<br>${esc(d.number)} · ${link(d.licenseURL, d.license)}</div>
 <details><summary>原题与图像来源</summary><p>${esc(d.sourceTitle)}<br>${esc(d.credit)}</p><div class="inline">${link(d.url, '馆藏记录 ↗')}${link(d.original, '原始图像 ↗')}${link(d.proof, '影像标识 ↗')}${link(d.policy, '开放说明 ↗')}</div><p>保留原图比例。取色基于站内 WebP 图像，可能与原文件或实物存在色差。</p></details>`;
}
async function openViewer(k, el, r = null, restoring = false) {
  const d = DB[k];
  if (viewer.open || el.getAttribute('aria-busy')) return;
  el.setAttribute('aria-busy', 'true');
  try {
    await ready(k);
  } finally {
    el.removeAttribute('aria-busy');
  }
  if (!el.isConnected || viewer.open || popup.open || (restoring && history.state?.preview?.k !== k))
    return;
  const rect = r || currentFrame(el)?._rect || box(k, d.fr, 1.38);
  if (!restoring) {
    rememberPage();
    history.pushState({ ...history.state, preview: { k, rect } }, '');
  }
  lens = {
    k,
    base: location.href,
    original: rect,
    sel: rect.slice(),
    mode: 'move',
    z: 1,
    cx: 0.5,
    cy: 0.5,
    picks: (colorMemory[k] || []).slice(),
    drag: null,
  };
  viewer.innerHTML = `<div class="lensHead"><div><h2 id="viewTitle">${d.title}</h2><span>${d.sub}</span></div>${ib('closeViewer', '关闭近看', 'close', '', 'icon', 'autofocus')}</div>
 <div class="lensLayout"><div class="field">
 <div class="photoBg"><canvas id="photo" tabindex="0" aria-label="作品细节，可用方向键平移，加减键缩放，框选模式用方向键移动选区，取色模式用方向键移动光标，按回车或空格取色"></canvas></div>
 <div class="zoomBar">${ib('zminus', '缩小', 'minus')}<input type="range" id="range" aria-label="放大倍数" min="1" max="12" step=".01">${ib('zplus', '放大', 'plus')}<output id="multiple" for="range"></output>${btn('fit', '看全图', '', '', 'plain')}${btn('refocus', '展览局部', '', '', 'plain')}</div></div>
 <aside class="inspector">
 <div class="tabs tools">${[
   ['move', '移动', 'move'],
   ['crop', '框选', 'crop'],
   ['pickColor', '取色', 'eyedrop'],
 ]
   .map(([mode, s, g]) => btn('mode', s, g, mode, 'tab'))
   .join('')}</div>
 <p id="hint" class="muted"></p>
 <div id="colorArea" hidden></div><div id="bridge" hidden></div>
 <div class="addTools"><div class="muted destination">收进「${esc(work().title)}」</div>${btn('keepView', '把这部分放进拼贴', 'plus', '', 'action', 'id="take"')}${d.outline ? btn('keepOutline', '收下蝶翼轮廓', '', '', 'action line') : ''}${btn('inspireLens', '用它创作', 'arrow', '', 'action line')}${btn('toDesk', '打开拼贴画板', 'right', '', 'plain')}</div>
 <div class="info">${d.hall ? link('butterflies.html#study?id=' + d.hall + '&photo=1&hall=cabinet', '查看蝶翼细节与配色 ↗') : ''}<h3>${d.material}</h3>${d.year ? `<p>${d.year}</p>` : ''}${sourceInfo(d)}</div>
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
    if (dp) {
      e.preventDefault();
      let [x, y, w, h] = lens.sel,
        tx = (dp[0] * 0.02) / lens.z,
        ty = (dp[1] * 0.02) / lens.z;
      if (lens.mode === 'crop') lens.sel = [cut(x + tx, 0, 1 - w), cut(y + ty, 0, 1 - h), w, h];
      else {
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
  lensMode('move');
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
    lensObserver.disconnect();
    lens = null;
  }
};
function focusLens(rect) {
  let l = lens,
    [x, y, w, h] = rect,
    W = l.canvas.clientWidth,
    H = l.canvas.clientHeight,
    a = ratio(l.k),
    iw = Math.min(W, H * a),
    ih = iw / a;
  l.cx = x + w / 2;
  l.cy = y + h / 2;
  l.z = cut(Math.min(W / (w * iw), H / (h * ih)) * 0.97, 1, 12);
  l.sel = rect.slice();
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
  if (l.mode === 'crop') lensMode('crop');
}
function visibleRect() {
  let { ix, iy, iw, ih, w, h } = lens.geo,
    x = cut(-ix / iw, 0, 1),
    y = cut(-iy / ih, 0, 1);
  return [x, y, Math.min(1, (w - ix) / iw) - x, Math.min(1, (h - iy) / ih) - y];
}
function lensMode(mode) {
  let l = lens;
  l.mode = mode;
  l.drag = null;
  if (history.state?.preview && history.state.preview.mode !== mode)
    history.replaceState({ ...history.state, preview: { ...history.state.preview, mode } }, '');
  $$('.tools button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === mode)));
  l.canvas.style.cursor = mode === 'move' ? 'grab' : 'crosshair';
  $('#hint').textContent =
    mode === 'move'
      ? '拖动画面，用滑杆放大。收下画面时会略去空白边。'
      : mode === 'crop'
        ? '在图上拖出一个框。拖角点调整大小，拖框内移动选区。'
        : '点图取 1 至 6 色，点色块移除。也可聚焦图像，用方向键移动，按回车取色。';
  if (mode === 'crop') {
    let [x, y, w, h] = visibleRect(),
      [a, b, c, d] = l.sel;
    if (a < x || b < y || a + c > x + w || b + d > y + h || c > 0.91 * w || d > 0.91 * h)
      l.sel = [x + w * 0.17, y + h * 0.17, w * 0.66, h * 0.66];
  }
  $('#colorArea').hidden = mode !== 'pickColor';
  $('#bridge').hidden = mode !== 'pickColor';
  if (mode === 'pickColor') colorList();
  $('#take').innerHTML =
    icon('plus') + { move: '把这部分放进拼贴', crop: '收下选区', pickColor: '收下色卡' }[mode];
  $('#take').disabled = mode === 'pickColor' && !l.picks.length;
  drawViewer();
}
function drawViewer() {
  let l = lens;
  if (!l) return;
  let b = canvasFit(l.canvas);
  if (!b) return;
  let { ctx, w, h } = b,
    a = ratio(l.k),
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
  paint(ctx, l.k, full, ix, iy, iw, ih);
  if (l.mode === 'crop') {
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
function sample(k, x, y) {
  const tmp = document.createElement('canvas');
  tmp.width = tmp.height = 1;
  let c = tmp.getContext('2d'),
    im = getImage(k);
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
  colorMemory[lens.k] = lens.picks.slice();
  $('#bridge').innerHTML = lens.picks.length
    ? btn('findHue', '用最后一色找藏品', 'arrow', '', 'plain')
    : '';
}
function pickSample(x, y) {
  if (lens.picks.length >= 6) return toast('最多六色，先点色块移除一个');
  const hex = sample(lens.k, x, y);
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
  if (l.mode !== 'move' && (px < 0 || px > 1 || py < 0 || py > 1)) return;
  if (l.mode === 'pickColor') {
    l.cursor = null;
    pickSample(px, py);
    return;
  }
  l.canvas.setPointerCapture(e.pointerId);
  let d = (l.drag = { id: e.pointerId, x, y, cx: l.cx, cy: l.cy, kind: 'move', sel: l.sel.slice() });
  if (l.mode === 'move') {
    l.canvas.style.cursor = 'grabbing';
    return;
  }
  let [a, b, w, h] = l.sel;
  d.kind = 'create';
  d.anchor = [px, py];
  for (let u of [a, a + w])
    for (let v of [b, b + h])
      if (Math.hypot((u - px) * iw, (v - py) * ih) < 17) {
        d.kind = 'corner';
        d.anchor = [u === a ? a + w : a, v === b ? b + h : b];
        return;
      }
  if (px > a && px < a + w && py > b && py < b + h) d.kind = 'shift';
}
function lensMove(e) {
  let l = lens,
    d = l?.drag;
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
    if (Math.abs(ax - px) * iw >= 10 && Math.abs(ay - py) * ih >= 10)
      l.sel = [Math.min(ax, px), Math.min(ay, py), Math.abs(ax - px), Math.abs(ay - py)];
  }
  drawViewer();
}
function lensEnd(e) {
  if (!lens || lens.drag?.id !== e.pointerId) return;
  lens.drag = null;
  if (lens.mode === 'move') lens.canvas.style.cursor = 'grab';
}
function keepView() {
  const l = lens;
  if (l.mode === 'pickColor') {
    if (!l.picks.length) return;
    addPiece({
      type: 'palette',
      k: l.k,
      colors: l.picks.map((p) => p.hex),
      samples: l.picks.slice(),
      w: Math.min(490, 88 * l.picks.length),
    });
  } else {
    let rect = l.mode === 'crop' ? l.sel.slice() : visibleRect();
    addPiece(photo(l.k, rect));
  }
  toast('已收进「' + work().title + '」');
}
Object.assign(actions, {
  zoom: (k, el) => openViewer(k, el),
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
    focusLens(full);
    lensMode('move');
  },
  refocus: () => {
    focusLens(lens.original);
    lensMode('move');
  },
  keepView,
  keepOutline: () => {
    addPiece({ type: 'outline', k: lens.k, w: 320 });
    toast('蝶翼轮廓已收进拼贴画板');
  },
  toDesk: () => {
    viewer.close();
    showPage('board');
  },
});
