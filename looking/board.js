const BW = 1200,
  BH = 825;
let selected = -1,
  past = [],
  future = [],
  dragPiece = null,
  rangeStart = null,
  serial = 0;
const boardObserver = new ResizeObserver(() => renderDesk());
const snapshot = () =>
    JSON.stringify({ layers: saved.board, paper: work().paper, credits: work().credits }),
  getSelected = () => saved.board[selected];
function historyStep(before = snapshot()) {
  if (past[past.length - 1] !== before) {
    past.push(before);
    if (past.length > 60) past.shift();
  }
  future = [];
}
function commit(rebuild = true) {
  touchWork(work());
  save();
  if (view === 'board') {
    if (rebuild) boardTools();
    else updatePracticeLink();
    renderDesk();
  }
}
function travel(a, b) {
  if (!a.length) return;
  b.push(snapshot());
  Object.assign(work(), JSON.parse(a.pop()));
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
  if (['drawing', 'grain', 'scrap'].includes(t.type)) return t.hRatio * t.w;
  if (t.type === 'exercise') return (t.w * 800) / 1080;
  if (t.type === 'image') return t.w / ((ratio(t.k) * t.rect[2]) / t.rect[3]);
  if (t.type === 'palette') return t.w * (t.hRatio ?? 0.95 / t.colors.length);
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
  if (
    t.type === 'text' &&
    saved.board.length === 2 &&
    saved.board.every((l) => l.type === 'image' && !l.deg)
  )
    positionCaption(t, saved.board);
  historyStep();
  place(t);
  commit();
}
// Space below both images is reserved for a caption. The same composition
// is used for the note thumbnail and a new, editable two-image work.
function pairedSheet(keys, rects, centered = false) {
  const layers = keys.map((k, i) => {
    const t = photo(k, rects[i] || box(k, DB[k].fr, 1.46));
    t.w = 510;
    if (ph(t) > 510) t.w *= 510 / ph(t);
    return { ...t, x: BW / 2 + (i ? 272 : -272), y: centered ? BH / 2 : 329, deg: 0 };
  });
  return { layers, paper: '#fffefb', credits: [] };
}
function positionCaption(t, layers) {
  const bottom = Math.max(...layers.map((l) => l.y + ph(l) / 2));
  if (bottom > BH - 124) return;
  const remaining = BH - bottom;
  t.w = Math.min(904, t.len * 48);
  if (ph(t) > remaining - 52) t.w *= (remaining - 52) / ph(t);
  t.x = BW / 2;
  t.y = bottom + remaining * 0.46;
  t.deg = 0;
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
    `<textarea rows="4" maxlength="150" aria-label="拼贴画板文字" id="letter" placeholder="一片蓝也有重量……">${t ? esc(t.text) : ''}</textarea><div class="formrow"><label class="muted">字色　<input id="tone" aria-label="字色" type="color" value="${t?.color || '#17202a'}"></label>${btn('submitNote', edit ? '更新文字' : '放上拼贴画板', 'check', edit ? 'edit' : 'new', 'action')}</div>`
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
function paintItem(c, t, preview = false) {
  let w = t.w,
    h = ph(t);
  c.save();
  c.translate(t.x, t.y);
  c.rotate((t.deg * Math.PI) / 180);
  c.translate(-w / 2, -h / 2);
  if (['drawing', 'grain', 'scrap'].includes(t.type)) practiceRoom.paintLayer(c, t, w, h, preview);
  if (t.type === 'exercise') {
    c.scale(w / 1080, h / 800);
    renderExperiment(t.detail, t.level, c);
  }
  if (t.type === 'image') {
    if (t.mask === 'disc') {
      c.beginPath();
      c.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI);
      c.clip();
    }
    paint(c, t.k, t.rect, 0, 0, w, h, preview ? previews[t.k] : getImage(t.k));
    if (t.keyline) {
      c.lineWidth = Math.min(w, h) * 0.009;
      c.strokeStyle = t.keyline;
      c.strokeRect(0, 0, w, h);
    }
  }
  if (t.type === 'palette') {
    const weights = t.colors.map((_, i) => t.weights?.[i] || 1),
      sum = weights.reduce((a, b) => a + b);
    let p = 0;
    t.colors.forEach((col, i) => {
      const size = ((t.vertical ? h : w) * weights[i]) / sum;
      c.fillStyle = col;
      if (t.vertical) c.fillRect(0, p, w, size + 0.16);
      else c.fillRect(p, 0, size + 0.16, h);
      p += size;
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
function paintBoard(c, selection, scale, doc = work(), preview = false) {
  c.fillStyle = doc.paper || '#fffefb';
  c.fillRect(0, 0, BW, BH);
  for (let t of doc.layers) paintItem(c, t, preview);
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
  $('#missingPiece')?.remove();
  loadDoc(work())
    .then(() => {
      if (n === serial) renderDesk();
    })
    .catch((err) => {
      if (n !== serial || view !== 'board') return;
      $('.workbench').insertAdjacentHTML(
        'beforebegin',
        `<div id="missingPiece" role="alert">${esc(err.message)}，草稿已保留。${btn('reloadPieces', '重试', '', '', 'plain')}</div>`
      );
    });
}
function nameOf(t) {
  if (t.label) return t.label;
  if (t.type === 'palette' && !DB[t.k]) return '配色';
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
        // Picking through transparent corners should select the piece underneath.
        // The paper texture itself remains available in the layers list.
        if (t.type === 'grain') continue;
        if (t.type === 'scrap') {
          const path = new Path2D();
          for (const [n, [a, b]] of t.path.entries()) path[n ? 'lineTo' : 'moveTo'](a * t.w, b * ph(t));
          path.closePath();
          const ctx = el.getContext('2d');
          ctx.save();
          ctx.resetTransform();
          const inside = ctx.isPointInPath(path, u + t.w / 2, v + ph(t) / 2);
          ctx.restore();
          if (!inside) continue;
        }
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
  main.innerHTML = `<div class="deskPath">${btn('go', '返回创作室', 'left', 'create', 'plain')}${btn('go', '我的作品', 'right', 'works', 'plain')}</div><div class="subhead"><h1 class="workTitle">${esc(work().title)}</h1><div class="inline">${btn('chooseBoardItem', '添加图片', 'plus', '', 'plain')}${btn('newText', '写字', 'note', '', 'plain')}${btn('sources', '来源', '', '', 'plain')}${btn('download', '导出 PNG', 'save', '', 'action')}</div></div>
 <div class="workStrip">${btn('workName', '改名', '', '', 'plain')}${btn('copyWork', '另存副本', 'copy', workId, 'plain')}<label>底色 <input id="paperHue" type="color" aria-label="画板底色" value="${work().paper}"></label>${btn('onBoardBorrow', '借用示范', '', '', 'plain')}${reuseLink(work())}${btn('logWork', '记下此刻', 'book', '', 'plain')}${verifiedStudy(work()) ? btn('resumeStudio', work().study.kind === 'demo' ? '回看示范' : work().study.kind === 'alternate' ? '回看对照' : '恢复保存时的试做', 'left', '', 'plain') : ''}</div>
 <div class="workbench"><div class="paper"><canvas id="desk" tabindex="0" aria-label="拼贴画板。拖动素材，或在图层列表选择一层后用方向键移动，按住 Shift 加快。"></canvas>
 <div id="empty"><h2>在这里拼贴图片和文字</h2><p class="muted">选一张图片，再拖动、旋转或写上几句话。</p><div class="inline">${btn('seed', '试试双图排版', 'plus', '', 'action')}${btn('chooseBoardItem', '从百科选图', 'right', '', 'plain')}</div></div></div>
 <aside id="tools"></aside></div>
 <p class="deskFoot muted"></p>${
   work().recoveredDrafts
     ? `<details><summary>查看旧版未提交的短句</summary>${Object.values(work().recoveredDrafts)
         .map((s) => `<p class="recordText">${esc(s)}</p>`)
         .join('')}</details>`
     : ''
 }`;
  let c = $('#desk');
  $('#paperHue').onchange = (e) => {
    historyStep();
    work().paper = e.target.value;
    commit();
  };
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
function updatePracticeLink() {
  const strip = $('.workStrip');
  strip.querySelector('[data-act=resumePractice]')?.remove();
  strip.insertAdjacentHTML('afterbegin', practiceRoom.resumeButton(work()));
}
function boardTools() {
  const t = getSelected(),
    n = saved.board.length,
    disabled = (v) => (v ? 'disabled' : '');
  $('#empty').hidden = !!n;
  $('[data-act="download"]').disabled = !n;
  $('.deskFoot').textContent = saveMessage();
  updatePracticeLink();
  $('#tools').innerHTML =
    `<div class="toolrow">${ib('undo', '撤销', 'undo', '', 'icon', disabled(!past.length))}${ib('redo', '重做', 'redo', '', 'icon', disabled(!future.length))}<span></span>${ib('duplicate', '复制一层', 'copy', '', 'icon', disabled(!t))}${ib('raise', '移到最上层', 'up', '', 'icon', disabled(!t || selected === n - 1))}${ib('lower', '移到最下层', 'back', '', 'icon', disabled(!t || !selected))}${ib('remove', '移除所选层', 'remove', '', 'icon', disabled(!t))}</div>
 ${
   t
     ? `<h3>${esc(nameOf(t))}</h3><div class="adjust"><label>大小<input id="size" aria-label="大小" type="range" min="16" max="1350" value="${t.w}"></label><label>旋转<input id="angle" aria-label="旋转" type="range" min="-180" max="180" value="${t.deg}"><output id="deg">${t.deg}°</output></label></div>
 ${t.type === 'exercise' ? illustratedExercise(t) : ''}
 ${t.type === 'palette' ? `<div class="codes">${t.colors.map((v) => `<code>${v}</code>`).join(' ')}</div>` : ''}
 <div class="inline">${t.type === 'image' ? btn('replacePhoto', '换图与取景', 'crop', '', 'plain') : t.type === 'palette' ? btn('paletteEdit', '编辑色卡', 'eyedrop', '', 'plain') : ''}${t.k ? btn('reopen', '从原图再取', 'zoom', '', 'plain') : t.type === 'text' ? btn('editText', '编辑文字', 'note', '', 'plain') : ''}${btn('deselect', '取消选择', '', '', 'plain')}</div>`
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
      ...(t.type === 'exercise' ? [['layerLevel', 'level']] : []),
    ]) {
      const input = $('#' + id);
      input.oninput = () => {
        if (!rangeStart) rangeStart = snapshot();
        t[key] = +input.value;
        if (key === 'level')
          $('#tools .exerciseLevel output').textContent = t.level + experiments[t.detail].unit;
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
  const target = workId;
  let x = active(),
    [a, b] = x.ids;
  await Promise.all(x.ids.map(ready));
  if (target !== workId || saved.board.length || view !== 'board') return;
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
function boardKeys(doc = work()) {
  return [...new Set(doc.layers.flatMap((t) => [t.k, ...(t.sources || [])]).filter((k) => DB[k]))];
}
let sourceDoc;
function sources(doc = work()) {
  sourceDoc = copyState(doc);
  const list = boardKeys(doc);
  modal(
    '作品来源',
    `<h3>${esc(doc.title)}</h3><p class="muted">${doc.credits.map(esc).join(' · ')}</p><div class="sourceList">${list.map(sourceLine).join('') || '这份作品未使用馆藏素材。'}</div>${btn('listSources', '另存来源清单', 'save', '', 'action')}`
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
function downloadSources(keys, credits = [], title = '') {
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
        '观物  /  On Looking\n' +
          title +
          '\n' +
          credits.join('\n') +
          '\n\n' +
          lines.join('\n\n') +
          '\n\n图像在观物中按原比例编码，可经取景、裁切、取色、轮廓提取与拼贴。署名及许可仅对应各自来源的图像。',
      ],
      { type: 'text/plain;charset=utf-8' }
    ),
    '观物-来源.txt'
  );
}
let lastExport;
async function exportBoard(item = work()) {
  const doc = copyState(item);
  if (!doc.layers.length) return;
  try {
    await loadDoc(doc);
  } catch (e) {
    return failedExport(doc, e);
  }
  let c = document.createElement('canvas');
  c.width = BW * 2;
  c.height = BH * 2;
  let g = c.getContext('2d');
  g.scale(2, 2);
  g.imageSmoothingQuality = 'high';
  paintBoard(g, false, 2, doc);
  c.toBlob((b) => {
    if (b) {
      lastExport = doc;
      emitFile(b, '观物-' + doc.title.replace(/[^\u3400-\u9fff\w .-]/g, '-') + '.png');
      if (!popup.open && !viewer.open) {
        const bar = $('#live');
        clearTimeout(toastId);
        bar.innerHTML = 'PNG 已导出　' + btn('exportCredits', '另存同版来源', 'save', '', 'plain');
        toastId = setTimeout(() => (bar.textContent = ''), 9000);
      }
    } else toast('无法生成 PNG，请重试');
  }, 'image/png');
}
function layer(n) {
  selected = +n;
  boardTools();
  renderDesk();
}
Object.assign(actions, {
  reloadPieces: loadPieces,
  seed,
  download: () => exportBoard(),
  sources: () => sources(),
  listSources: () => downloadSources(boardKeys(sourceDoc), sourceDoc.credits, sourceDoc.title),
  exportCredits: () => {
    downloadSources(boardKeys(lastExport), lastExport.credits, lastExport.title);
    $('#live').textContent = '';
  },
  newText: () => writePiece(),
  editText: () => writePiece(true),
  submitNote,
  clear: () =>
    modal(
      '清空拼贴画板？',
      `<p class="muted">当前所有图层都会移除，本次打开期间可以撤销。</p><div class="formrow">${btn('closePopup', '取消')}${btn('doClear', '清空画板', '', '', 'action')}</div>`
    ),
  doClear: () => {
    historyStep();
    saved.board = [];
    work().credits = [];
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
    if (t?.k) {
      if (t.samples) colorMemory[t.k] = copyState(t.samples.filter(Boolean));
      openViewer(t.k, $('#desk'), t.rect);
    }
  },
});
for (let k of ['duplicate', 'raise', 'lower', 'remove']) actions[k] = () => manipulate(k);
document.addEventListener('keydown', (e) => {
  if (
    view !== 'board' ||
    popup.open ||
    viewer.open ||
    e.target.matches('input,textarea,select') ||
    dragPiece
  )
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
