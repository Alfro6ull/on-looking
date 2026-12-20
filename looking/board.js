const BW = 1200,
  BH = 825;
let selected = -1,
  past = [],
  future = [],
  dragPiece = null,
  rangeStart = null,
  serial = 0;
const boardObserver = new ResizeObserver(() => renderDesk());
const snapshot = () => JSON.stringify(saved.board),
  getSelected = () => saved.board[selected];
function historyStep(before = snapshot()) {
  if (past[past.length - 1] !== before) {
    past.push(before);
    if (past.length > 60) past.shift();
  }
  future = [];
}
function commit(rebuild = true) {
  save();
  if (view === 'board') {
    if (rebuild) boardTools();
    renderDesk();
  } else $$('.book', main).forEach((el) => (el.outerHTML = bookmark(el.dataset.id)));
}
function travel(a, b) {
  if (!a.length) return;
  b.push(snapshot());
  saved.board = JSON.parse(a.pop());
  selected = saved.board.length - 1;
  loadPieces();
  commit();
}
function photo(k, rect = full) {
  let a = (ratio(k) * rect[2]) / rect[3];
  return { type: 'image', k, rect: rect.slice(), w: Math.min(476, 510 * a) };
}
function lineInfo(t) {
  let s = DB[t.k].outline,
    x = s.map((p) => p[0]),
    y = s.map((p) => p[1]),
    l = Math.min(...x),
    b = Math.min(...y),
    w = Math.max(...x) - l,
    h = Math.max(...y) - b;
  return { l, b, w, h, s };
}
function textLayout(t) {
  let rows = [];
  for (let p of t.text.split('\n')) {
    let line = '',
      units = 0;
    for (let ch of p) {
      let u = ch.charCodeAt(0) < 128 ? 0.56 : 1;
      if (units + u > t.len + 0.0001) {
        rows.push(line);
        line = '';
        units = 0;
      }
      line += ch;
      units += u;
    }
    rows.push(line);
  }
  let size = t.w / t.len;
  return { rows, size, h: rows.length * 1.42 * size };
}
function ph(t) {
  if (t.type === 'image') return t.w / ((ratio(t.k) * t.rect[2]) / t.rect[3]);
  if (t.type === 'palette') return (t.w / t.colors.length) * 0.95;
  if (t.type === 'text') return textLayout(t).h;
  let inf = lineInfo(t);
  return (t.w * inf.h) / inf.w;
}
function bound(t) {
  t.x = cut(t.x, 0, BW);
  t.y = cut(t.y, 0, BH);
}
function place(t, pos = null) {
  let i = saved.board.length,
    n = Math.floor(i / 4) % 7;
  let [x, y] =
    pos ||
    [
      [328, 300],
      [852, 335],
      [375, 556],
      [807, 582],
    ][i % 4].map((v) => v + (n - 2) * 17);
  let h = ph(t);
  if (h > BH * 0.86) t.w *= (BH * 0.86) / h;
  if (!pos) {
    x = cut(x, t.w / 2 + 18, BW - t.w / 2 - 18);
    y = cut(y, ph(t) / 2 + 18, BH - ph(t) / 2 - 18);
  }
  saved.board.push({ x, y, deg: 0, ...t, uid: newLayerId() });
  selected = saved.board.length - 1;
}
function addPiece(t) {
  historyStep();
  place(t);
  commit();
}
function appendPhotos(keys, rects) {
  historyStep();
  keys.forEach((k, i) => {
    let t = photo(k, rects[i] || box(k, DB[k].fr, 1.46));
    place(t);
  });
  commit();
}
function makeText(s, sources = [], len = 0) {
  let units = Math.max(
    ...s.split('\n').map((p) => [...p].reduce((a, c) => a + (c.charCodeAt(0) < 128 ? 0.56 : 1), 0))
  );
  let n = len || cut(Math.ceil(units - 0.0001), 1, 18);
  return { type: 'text', text: s, len: n, w: Math.min(670, n * 38), color: '#17202a', sources };
}
function addText(s, sources = []) {
  addPiece(makeText(s, sources));
}
function writePiece(edit = false) {
  const t = edit ? getSelected() : null;
  modal(
    edit ? '编辑文字' : '写下联想',
    `<textarea rows="4" maxlength="150" aria-label="灵感板文字" id="letter" placeholder="一片蓝也有重量……">${t ? esc(t.text) : ''}</textarea><div class="formrow"><label class="muted">字色　<input id="tone" aria-label="字色" type="color" value="${t?.color || '#17202a'}"></label>${btn('submitNote', edit ? '更新文字' : '放上灵感板', 'check', edit ? 'edit' : 'new', 'action')}</div>`
  );
  $('#letter').focus();
}
function submitNote(id) {
  let s = $('#letter').value.trim(),
    color = $('#tone').value;
  if (!s) {
    $('#letter').focus();
    return;
  }
  popup.close();
  let t = getSelected();
  if (id === 'edit' && t?.type === 'text') {
    historyStep();
    let u = makeText(s, t.sources);
    let scale = t.w / t.len;
    Object.assign(t, u, { color, w: Math.min(950, scale * u.len) });
    if (ph(t) > BH) t.w *= (BH * 0.8) / ph(t);
    commit();
  } else addPiece({ ...makeText(s), color });
}
function paintItem(c, t) {
  let w = t.w,
    h = ph(t);
  c.save();
  c.translate(t.x, t.y);
  c.rotate((t.deg * Math.PI) / 180);
  c.translate(-w / 2, -h / 2);
  if (t.type === 'image') paint(c, t.k, t.rect, 0, 0, w, h);
  if (t.type === 'palette') {
    let u = w / t.colors.length;
    t.colors.forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(i * u, 0, u + 0.16, h);
    });
  }
  if (t.type === 'outline') {
    let p = lineInfo(t);
    c.lineWidth = Math.max(1.5, t.w / 130);
    c.strokeStyle = t.color || '#193c62';
    c.lineJoin = 'round';
    c.beginPath();
    p.s.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](((x - p.l) * w) / p.w, ((y - p.b) * h) / p.h));
    c.closePath();
    c.stroke();
  }
  if (t.type === 'text') {
    let { size, rows } = textLayout(t);
    c.font =
      (t.italic ? 'italic ' : '') +
      (t.heavy ? '700 ' : '500 ') +
      size +
      'px ' +
      (t.italic
        ? 'Baskerville, serif'
        : getComputedStyle(document.documentElement).getPropertyValue('--serif'));
    c.textBaseline = 'middle';
    c.fillStyle = t.color;
    rows.forEach((line, i) => c.fillText(line, 0, size * (i + 0.5) * 1.42, w));
  }
  c.restore();
}
function paintBoard(c, selection, scale) {
  c.fillStyle = '#fffefb';
  c.fillRect(0, 0, BW, BH);
  for (let t of saved.board) paintItem(c, t);
  if (selection && getSelected()) {
    let t = getSelected(),
      u = 1 / scale,
      w = t.w,
      h = ph(t);
    c.save();
    c.translate(t.x, t.y);
    c.rotate((t.deg * Math.PI) / 180);
    for (let [color, line] of [
      ['white', 3],
      ['#245984', 1.4],
    ]) {
      c.strokeStyle = color;
      c.lineWidth = line * u;
      c.strokeRect(-w / 2, -h / 2, w, h);
    }
    c.fillStyle = 'white';
    c.lineWidth = 1.6 * u;
    c.beginPath();
    c.arc(w / 2, h / 2, 6 * u, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
  }
}
function renderDesk() {
  if (view !== 'board' || !$('#desk')) return;
  let b = canvasFit($('#desk'));
  if (!b) return;
  let { ctx, w, h } = b;
  ctx.scale(w / BW, h / BH);
  paintBoard(ctx, true, w / BW);
}
function loadPieces() {
  const n = ++serial;
  Promise.all([...new Set(saved.board.filter((t) => t.type === 'image' && t.k).map((t) => t.k))].map(ready))
    .then(() => {
      if (n === serial) renderDesk();
    })
    .catch(loadError);
}
function nameOf(t) {
  return t.type === 'text'
    ? t.text.slice(0, 36)
    : t.type === 'palette' && t.sources?.length > 1
      ? '双图取色'
      : DB[t.k].title + { image: '', palette: ' · 色卡', outline: ' · 轮廓' }[t.type];
}
function deskPoint(e) {
  const c = $('#desk'),
    [x, y] = pointer(e, c);
  return [(x * BW) / c.clientWidth, (y * BH) / c.clientHeight];
}
function local(t, x, y) {
  let a = (-t.deg * Math.PI) / 180,
    u = x - t.x,
    v = y - t.y;
  return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
}
function grabDesk(e) {
  if (e.button !== 0 || dragPiece) return;
  let [x, y] = deskPoint(e),
    el = e.currentTarget,
    scale = BW / el.clientWidth,
    i = -1,
    resize = false;
  let sel = getSelected();
  if (sel) {
    let [u, v] = local(sel, x, y);
    if (Math.hypot(u - sel.w / 2, v - ph(sel) / 2) < 14 * scale) {
      i = selected;
      resize = true;
    }
  }
  if (!resize)
    for (let j = saved.board.length - 1; j >= 0; j--) {
      let t = saved.board[j],
        [u, v] = local(t, x, y);
      if (Math.abs(u) <= t.w / 2 + 2 * scale && Math.abs(v) <= ph(t) / 2 + 2 * scale) {
        i = j;
        break;
      }
    }
  selected = i;
  boardTools();
  renderDesk();
  if (i < 0) return;
  let t = getSelected();
  el.setPointerCapture(e.pointerId);
  dragPiece = {
    pointer: e.pointerId,
    x,
    y,
    ox: t.x,
    oy: t.y,
    w: t.w,
    h: ph(t),
    resize,
    before: snapshot(),
  };
  el.style.cursor = resize ? 'nwse-resize' : 'grabbing';
}
function moveDesk(e) {
  let p = dragPiece;
  if (!p || e.pointerId !== p.pointer) return;
  let [x, y] = deskPoint(e),
    t = getSelected();
  if (p.resize) {
    t.w = cut(((2 * Math.hypot(x - t.x, y - t.y)) / Math.hypot(p.w, p.h)) * p.w, 18, 1350);
    $('#size').value = t.w;
  } else {
    t.x = p.ox + x - p.x;
    t.y = p.oy + y - p.y;
    bound(t);
  }
  renderDesk();
}
function dropDesk(e) {
  if (!dragPiece || e.pointerId !== dragPiece.pointer) return;
  if (snapshot() !== dragPiece.before) historyStep(dragPiece.before);
  e.currentTarget.style.cursor = 'grab';
  dragPiece = null;
  commit();
}
function showBoard() {
  if (selected >= saved.board.length) selected = -1;
  main.innerHTML = `<div class="subhead"><h1>灵感板</h1><div class="inline">${btn('go', '选图', 'plus', 'catalog', 'plain')}${btn('newText', '写字', 'note', '', 'plain')}${btn('sources', '来源', '', '', 'plain')}${btn('download', '导出 PNG', 'save', '', 'action')}</div></div>
 <div class="workbench"><div class="paper"><canvas id="desk" tabindex="0" aria-label="拼贴画板。拖动素材，或在图层列表选择一层后用方向键移动，按住 Shift 加快。"></canvas>
 <div id="empty"><h2>从两件藏品开始</h2><p class="muted">留住一小块颜色、一段线条，或一闪而过的念头。</p><div class="inline">${btn('seed', '用当前对照试排', 'plus', '', 'action')}${btn('go', '自己选图', 'right', 'catalog', 'plain')}</div></div></div>
 <aside id="tools"></aside></div>
 <p class="deskFoot muted"></p>`;
  let c = $('#desk');
  c.onpointerdown = grabDesk;
  c.onpointermove = moveDesk;
  c.onpointerup = dropDesk;
  c.onpointercancel = dropDesk;
  c.ondblclick = () => {
    if (getSelected()?.type === 'text') writePiece(true);
  };
  boardObserver.observe(c.parentElement);
  loadPieces();
  boardTools();
  renderDesk();
}
function boardTools() {
  const t = getSelected(),
    n = saved.board.length,
    disabled = (v) => (v ? 'disabled' : '');
  $('#empty').hidden = !!n;
  $('[data-act="download"]').disabled = !n;
  $('.deskFoot').textContent =
    (persistOK ? '自动保存在当前浏览器。' : '当前浏览器无法保存，关闭前请先导出。') +
    '导出图像为 2400 × 1650 像素，可另存本板来源。';
  $('#tools').innerHTML =
    `<div class="toolrow">${ib('undo', '撤销', 'undo', '', 'icon', disabled(!past.length))}${ib('redo', '重做', 'redo', '', 'icon', disabled(!future.length))}<span></span>${ib('duplicate', '复制一层', 'copy', '', 'icon', disabled(!t))}${ib('raise', '移到最上层', 'up', '', 'icon', disabled(!t || selected === n - 1))}${ib('lower', '移到最下层', 'back', '', 'icon', disabled(!t || !selected))}${ib('remove', '移除所选层', 'remove', '', 'icon', disabled(!t))}</div>
 ${
   t
     ? `<h3>${esc(nameOf(t))}</h3><div class="adjust"><label>大小<input id="size" aria-label="大小" type="range" min="16" max="1350" value="${t.w}"></label><label>旋转<input id="angle" aria-label="旋转" type="range" min="-180" max="180" value="${t.deg}"><output id="deg">${t.deg}°</output></label></div>
 ${t.type === 'palette' ? `<div class="codes">${t.colors.map((v) => `<code>${v}</code>`).join(' ')}</div>` : ''}
 <div class="inline">${t.k ? btn('reopen', '从原图再取', 'zoom', '', 'plain') : btn('editText', '编辑文字', 'note', '', 'plain')}${btn('deselect', '取消选择', '', '', 'plain')}</div>`
     : `<p class="muted">${n ? '点选一层后可以拖动、旋转或缩放。拖动右下角的圆点也能改变大小。' : '在展览中点书签保存画面，或点图框选。用取色工具收集颜色。'}</p>`
 }
 <div class="layerHead"><h3>图层 <i>${u2(n)}</i></h3>${n ? btn('clear', '清空', '', '', 'plain') : ''}</div>
 <div class="layers">${saved.board
   .map((l, i) =>
     btn(
       'layer',
       `<i>${u2(i + 1)}</i><span>${esc(nameOf(l))}</span>`,
       '',
       i,
       'layer',
       `aria-pressed="${i === selected}"`
     )
   )
   .reverse()
   .join('')}</div>`;
  if (t)
    for (let [id, key] of [
      ['size', 'w'],
      ['angle', 'deg'],
    ]) {
      const input = $('#' + id);
      input.oninput = () => {
        if (!rangeStart) rangeStart = snapshot();
        t[key] = +input.value;
        $('#deg').textContent = t.deg + '°';
        renderDesk();
      };
      input.onchange = () => {
        if (rangeStart && rangeStart !== snapshot()) historyStep(rangeStart);
        rangeStart = null;
        commit(false);
        $('[data-act=undo]').disabled = !past.length;
        $('[data-act=redo]').disabled = !future.length;
      };
    }
}
function manipulate(kind) {
  let t = getSelected(),
    a = saved.board;
  if (!t) return;
  historyStep();
  if (kind === 'duplicate') {
    let copy = JSON.parse(JSON.stringify(t));
    delete copy.book;
    copy.uid = newLayerId();
    copy.x += 40;
    copy.y += 40;
    bound(copy);
    a.push(copy);
    selected = a.length - 1;
  } else {
    a.splice(selected, 1);
    if (kind === 'raise') {
      a.push(t);
      selected = a.length - 1;
    }
    if (kind === 'lower') {
      a.unshift(t);
      selected = 0;
    }
    if (kind === 'remove') selected = -1;
  }
  commit();
}
async function seed() {
  if (saved.board.length) return;
  let x = active(),
    [a, b] = x.ids;
  await Promise.all(x.ids.map(ready));
  if (saved.board.length || view !== 'board') return;
  historyStep();
  let ar = box(a, custom && matchPair?.local ? matchPair[a].fr : DB[a].fr, 1.32),
    br = box(b, custom && matchPair?.local ? matchPair[b].fr : DB[b].fr, 1.02);
  let cols = [
    [a, ar, 0.12, 0.22],
    [a, ar, 0.375, 0.304],
    [a, ar, 0.76, 0.145],
    [b, br, 0.46, 0.4],
    [b, br, 0.84, 0.66],
  ].map(([k, [i, j, w, h], u, v]) => sample(k, i + w * u, j + h * v));
  place(
    {
      ...makeText('On Looking     /     ' + (custom ? 'Étude' : u2(issue + 1))),
      w: 265,
      len: 16,
      italic: true,
      color: '#4a4a47',
    },
    [197, 76]
  );
  place({ ...makeText(x.title), w: 330, heavy: true }, [232, 162]);
  place({ ...photo(a, ar), w: 629 }, [383, 485]);
  place({ ...photo(b, br), w: 459 }, [902, 335]);
  place({ type: 'palette', colors: cols, k: a, sources: [a, b], w: 343 }, [917, 646]);
  place({ ...makeText(DB[a].title + '　×　' + DB[b].title), w: 373, color: '#41413c' }, [936, 731]);
  selected = -1;
  commit();
}
function boardKeys() {
  return [...new Set(saved.board.flatMap((t) => [t.k, ...(t.sources || [])]).filter((k) => DB[k]))];
}
function sources() {
  let list = boardKeys();
  modal(
    '本板来源',
    list.length
      ? `<p class="muted">裁切、拼贴、配色与轮廓均可回到原始藏品。文字和排布由你决定。</p><div class="sourceList">${list.map(sourceLine).join('')}</div>${btn('listSources', '另存来源清单', 'save', '', 'action')}`
      : '<p>这张板上还没有来自馆藏的素材。</p>'
  );
}
function emitFile(blob, name) {
  let url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 45000);
}
function downloadSources(keys) {
  let lines = keys.map((k) => {
    let r = DB[k];
    return [
      r.title + ' · ' + r.sub,
      r.sourceTitle,
      r.origin + ' · ' + r.number,
      r.credit,
      r.url,
      r.original,
      r.license + ' · ' + r.licenseURL,
      r.check,
      r.proof,
    ].join('\n');
  });
  emitFile(
    new Blob(
      [
        '观物  /  On Looking\n\n' +
          lines.join('\n\n') +
          '\n\n图像在观物中按原比例编码，可经取景、裁切、取色、轮廓提取与拼贴。署名及许可仅对应各自来源的图像。',
      ],
      { type: 'text/plain;charset=utf-8' }
    ),
    '观物-来源.txt'
  );
}
async function exportBoard() {
  if (!saved.board.length) return;
  await Promise.all([...new Set(saved.board.filter((t) => t.type === 'image').map((t) => t.k))].map(ready));
  let c = document.createElement('canvas');
  c.width = BW * 2;
  c.height = BH * 2;
  let g = c.getContext('2d');
  g.scale(2, 2);
  g.imageSmoothingQuality = 'high';
  paintBoard(g, false, 2);
  c.toBlob((b) => {
    if (b) emitFile(b, '观物-我的灵感板.png');
    else toast('无法生成 PNG，请重试');
  }, 'image/png');
}
function layer(n) {
  selected = +n;
  boardTools();
  renderDesk();
}
async function book(k, el) {
  if (hasBook(k)) {
    historyStep();
    saved.board = saved.board.filter((l) => l.book !== k);
    selected = -1;
    commit();
    toast('已从灵感板移除，可在板上撤销');
    return;
  }
  let fr = currentFrame(el);
  await ready(k);
  let t = photo(k, fr?._rect || box(k, DB[k].fr, 1.42));
  addPiece({ ...t, book: k });
  toast('当前画面已收进灵感板');
}
Object.assign(actions, {
  book,
  seed,
  download: exportBoard,
  sources,
  listSources: () => downloadSources(boardKeys()),
  newText: () => writePiece(),
  editText: () => writePiece(true),
  submitNote,
  clear: () =>
    modal(
      '清空灵感板？',
      `<p class="muted">当前所有图层都会移除，本次打开期间可以撤销。</p><div class="formrow">${btn('closePopup', '取消')}${btn('doClear', '清空画板', '', '', 'action')}</div>`
    ),
  doClear: () => {
    historyStep();
    saved.board = [];
    selected = -1;
    popup.close();
    commit();
  },
  layer,
  deselect: () => layer(-1),
  undo: () => travel(past, future),
  redo: () => travel(future, past),
  reopen: () => {
    let t = getSelected();
    if (t?.k) openViewer(t.k, $('#desk'), t.rect);
  },
});
for (let k of ['duplicate', 'raise', 'lower', 'remove']) actions[k] = () => manipulate(k);
document.addEventListener('keydown', (e) => {
  if (view !== 'board' || popup.open || viewer.open || e.target.matches('input,textarea') || dragPiece)
    return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    return actions[e.shiftKey ? 'redo' : 'undo']();
  }
  let t = getSelected();
  if (!t) return;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    return manipulate('remove');
  }
  let dp = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (dp) {
    e.preventDefault();
    if (!e.repeat) {
      historyStep();
      $('[data-act=undo]').disabled = false;
      $('[data-act=redo]').disabled = true;
    }
    t.x += dp[0] * (e.shiftKey ? 20 : 2);
    t.y += dp[1] * (e.shiftKey ? 20 : 2);
    bound(t);
    commit(false);
  }
});
