'use strict';
// Keep unfinished drawing and cutout surfaces in this page only. Explicit
// saves use the existing local library. No user image enters a URL or backup.
const practiceRoom = (() => {
  const canvas = paintCanvas,
    press = pressed,
    coord = placeOnImage,
    clamp = cut;
  const pads = new Map(),
    ims = {},
    ink = ['#292c30', '#8d8c87', '#f6f2e9'];
  const colors = ['#e9e3d6', '#bc9164', '#273d54'],
    W = 900,
    H = 1012;
  let paperPad, paperAssets, requestedSource, requestedWork;
  // A drawing can be reopened as strokes. Only paper compositions that
  // still fit the original portrait sheet can round-trip through the lasso.
  function format(d) {
    const [first, ...pieces] = d.layers;
    if (!first) return '';
    if (first.type === 'drawing' && !pieces.length && ids.includes(first.sources?.[0])) return 'sketch';
    if (
      first.type !== 'grain' ||
      !pieces.length ||
      !colors.includes(d.paper) ||
      first.deg ||
      first.w !== BW ||
      first.y !== BH / 2 ||
      first.x !== BW / 2
    )
      return '';
    const width = (W * BH) / H;
    return pieces.every(
      (t) =>
        t.type === 'scrap' &&
        Math.abs(t.x - BW / 2) <= width / 2 + 0.001 &&
        t.w >= width * 0.06 - 0.001 &&
        t.w <= width * 1.35 + 0.001
    )
      ? 'cutout'
      : '';
  }
  function resumeButton(d) {
    const kind = format(d);
    return kind
      ? btn('resumePractice', kind === 'sketch' ? '继续画小稿' : '继续手裁', '', d.id, 'plain')
      : '';
  }
  function resume(id) {
    const d = saved.works[id],
      kind = d && !d.removed && format(d);
    if (!kind) return toast('作品有变动，请从画板打开。');
    const k = kind === 'sketch' ? d.layers[0].sources[0] : null;
    const open = () => {
      requestedWork = copyState(d);
      if (k) actions.sketch(k);
      else actions.paper();
    };
    const old = k ? pads.get(k) : paperPad;
    if (!old || !old.hasChanged(d)) return open();
    modal(
      '打开保存的版本？',
      `<p>这会替换页面里还没保存的${k ? '小稿' : '拼贴'}。你可以先返回练习，把当前版本存好。</p><div class="formrow">${btn('closePopup', '取消')}<button id="currentPractice">回到当前练习</button><button class="action" id="loadPractice">打开保存的版本</button></div>`
    );
    $('#currentPractice').onclick = () => {
      popup.close();
      if (k) actions.sketch(k);
      else actions.paper();
    };
    $('#loadPractice').onclick = () => {
      popup.close();
      open();
    };
  }

  function chooseSource(k) {
    requestedSource = k;
  }

  function pointerStart(c, e) {
    if (!e.isPrimary || e.button !== 0) return false;
    c.setPointerCapture(e.pointerId);
    return true;
  }
  function drawPath(c, pts) {
    c.beginPath();
    c.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
  }
  function save(c, name) {
    c.toBlob((blob) => {
      if (blob) {
        emitFile(blob, name + '.png');
        toast('已生成 PNG');
      } else toast('画面仍保留在本页，请重新导出');
    }, 'image/png');
  }
  function picker(id, k) {
    return `<select aria-label="${id === 'referenceKey' ? '选择小稿参照' : '选择手裁图片'}" id="${id}">${!k ? '<option value="">从 80 件藏品中选图</option>' : ''}${ids.map((t) => `<option value="${t}" ${k === t ? 'selected' : ''}>${DB[t].cat} · ${DB[t].title}</option>`).join('')}</select>`;
  }
  function show(view, k) {
    const sketch = view === 'sketch';
    document.title = sketch ? '明度小稿 · ' + DB[k].title + ' · 观物' : '手裁拼贴 · 观物';
    main.innerHTML = `<div class="entryNav">${btn('go', '创作室', 'left', 'create', 'plain')}<div>${sketch ? btn(hasLesson(k) ? 'learn' : 'read', hasLesson(k) ? '回到这一课' : '读藏品百科', '', k, 'plain') : ''}${btn('go', '我的作品', 'right', 'works', 'plain')}</div></div><div id="toolArea"></div>`;
    const area = $('#toolArea');
    const cached = sketch ? pads.get(k) : paperPad;
    const source = sketch ? null : requestedSource;
    const prior = requestedWork;
    requestedSource = requestedWork = null;
    if (cached && !prior) {
      area.append(cached);
      cached.querySelector('dialog[open]')?.close();
      if (source) cached.selectImage(source);
      return;
    }
    area.innerHTML = '<p class="muted" role="status">正在打开画纸…</p>';
    const keys = sketch ? [k] : [...new Set(['pitcher', 'wave', ...(prior ? docImages(prior) : [])])];
    Promise.all(keys.map(ready))
      .then((imgs) => {
        if (!area.isConnected) return;
        const root = document.createElement('div');
        area.replaceChildren(root);
        root.className = 'artTool';
        keys.forEach((id, i) => (ims[id] = imgs[i]));
        if (sketch) {
          painter(root, k, prior);
          pads.set(k, root);
        } else {
          collage(root, prior, source);
          paperPad = root;
          if (source) root.selectImage(source);
        }
        if (prior) toast('已打开保存的版本。再存会新建作品。');
      })
      .catch((e) => {
        if (!area.isConnected) return;
        console.warn(e);
        area.innerHTML = '<button class="plain">画纸未载入，点此重试</button>';
        area.firstChild.onclick = () => {
          requestedWork = prior;
          requestedSource = source;
          show(view, k);
        };
      });
  }
  function stroke(target, s) {
    target.fillStyle = target.strokeStyle = ink[s.color];
    target.lineWidth = s.width;
    target.lineCap = target.lineJoin = 'round';
    if (s.points.length === 1) {
      target.beginPath();
      target.arc(...s.points[0], s.width / 2, 0, Math.PI * 2);
      target.fill();
    } else {
      drawPath(target, s.points);
      target.stroke();
    }
  }
  function saveDrawing(c, k, strokes) {
    const hRatio = c.height / c.width,
      w = Math.min(1080, 755 / hRatio);
    makeWork(DB[k].title + ' · 明度小稿', {
      paper: '#e7e4dd',
      credits: ['观物 · 明度小稿，笔触由用户绘制，参照《' + DB[k].title + '》'],
      layers: [
        {
          type: 'drawing',
          sources: [k],
          label: '三色小稿',
          x: BW / 2,
          y: BH / 2,
          w,
          deg: 0,
          hRatio,
          width: c.width,
          height: c.height,
          strokes,
        },
      ],
    });
  }
  function savePaper(state) {
    const scale = BH / H;
    const layers = [{ type: 'grain', label: '纸纹', x: BW / 2, y: BH / 2, w: BW, hRatio: BH / BW, deg: 0 }];
    for (const t of state.layers) {
      const [l, u, w, h] = t.box,
        red = t.key === 'red';
      // Coordinates are stored relative to each cutout so a layer can move
      // independently and needs no full-size bitmap in the notebook.
      layers.push({
        type: 'scrap',
        label: red ? '朱红圆纸' : DB[t.key].title + ' · 手裁',
        ...(red ? {} : { k: t.key, rect: t.box }),
        x: BW / 2 + (t.x - W / 2) * scale,
        y: t.y * scale,
        w: (t.size / 100) * W * scale,
        hRatio: h / w / (red ? 1 : ratio(t.key)),
        deg: t.angle,
        path: t.points.map(([x, y]) => [(x - l) / w, (y - u) / h]),
      });
    }
    makeWork('手裁拼贴', {
      layers,
      paper: colors[state.paper],
      credits: ['观物 · 手裁拼贴，纸纹由程序绘制'],
    });
  }
  function paintLayer(c, t, w, h, preview) {
    if (t.type === 'drawing') {
      c.fillStyle = ink[2];
      c.fillRect(0, 0, w, h);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      c.scale(w / t.width, h / t.height);
      for (const s of t.strokes) stroke(c, s);
      return;
    }
    const { grain, sun } = materials();
    if (t.type === 'grain') {
      c.drawImage(grain, 0, 0, w, h);
      return;
    }
    drawPath(
      c,
      t.path.map(([x, y]) => [x * w, y * h])
    );
    c.closePath();
    c.save();
    c.fillStyle = '#f6eee1';
    c.shadowColor = '#140d0688';
    c.shadowBlur = 9;
    c.shadowOffsetY = 4;
    c.fill();
    c.restore();
    c.lineJoin = 'round';
    c.lineWidth = t.k ? 3 : 0.7;
    c.strokeStyle = '#fffaf0';
    c.stroke();
    c.clip();
    if (t.k) paint(c, t.k, t.rect, 0, 0, w, h, preview ? previews[t.k] : getImage(t.k));
    else c.drawImage(sun, 0, 0, w, h);
    c.globalAlpha = 0.28;
    c.drawImage(grain, 0, 0, w, h);
  }

  function painter(root, k, prior) {
    const $ = (q) => root.querySelector(q),
      all = (q) => Array.from(root.querySelectorAll(q));
    root.innerHTML = `<section id="paint" class="practiceSpread">
 <figure>
  <div class="practicePicture" id="sheet"><canvas id="draft" width="900" height="1012" aria-label="用三档灰色画明度小稿"></canvas></div>
  <figcaption><button id="ghost" aria-pressed="true">隐藏淡稿</button><button id="reference" aria-pressed="false">看原画</button><button id="undoPaint">撤销</button><button id="wipePaint">清空</button></figcaption>
 </figure>
 <article><h1>只画三种明暗</h1>
  <p>${lessons[k]?.sketch || '眯眼看一遍，先画最大的一块暗色。接着加入中灰，最后留出亮处。先别画纹理和小细节。'}</p>
  <p>隐藏淡稿，看看只凭这几块形状，能不能认出主体。</p><div class="selectSubject">${picker('referenceKey', k)}</div>
  <div id="inks" aria-label="画笔颜色"></div>
  <label for="brushWidth">笔宽<output id="brushVal"></output></label><input id="brushWidth" type="range" min="6" max="160" value="64">
  <div class="more"><button id="saveDraft" class="action">保存小稿 PNG　↓</button><button id="keepDrawing" class="plain">${prior ? '另存为新作品' : '存到我的作品'}</button></div>
  <p class="fine" id="paintTip" role="status">淡稿不随图导出。刷新前请保存作品。</p>
 </article>
</section>
`;
    $('#referenceKey').onchange = (e) => {
      const next = e.target.value;
      e.target.value = k;
      actions.sketch(next);
    };
    const c = $('#draft'),
      ctx = c.getContext('2d'),
      strokes = prior?.layers[0].strokes || [];
    root.hasChanged = (d) => !!strokes.length && !same(strokes, d.layers[0].strokes);
    c.width = Math.round(Math.min(1440, 1260 * ratio(k)));
    c.height = Math.round(c.width / ratio(k));
    $('#sheet').style.setProperty('--ratio', ratio(k));
    let color = 0,
      showGhost = true,
      ref = false,
      pen = null,
      cleared = null;
    $('#keepDrawing').onclick = () => saveDrawing(c, k, strokes);
    function redraw(target = ctx, exporting = false) {
      target.fillStyle = ink[2];
      target.fillRect(0, 0, c.width, c.height);
      if (!exporting && (ref || showGhost)) {
        target.globalAlpha = ref ? 1 : 0.33;
        target.drawImage(ims[k], 0, 0, c.width, c.height);
        target.globalAlpha = 1;
      }
      if (!ref || exporting) for (const s of strokes) stroke(target, s);
      $('#undoPaint').disabled = (!strokes.length && !cleared) || ref;
      $('#keepDrawing').disabled =
        $('#wipePaint').disabled =
        $('#saveDraft').disabled =
          !strokes.length || ref;
      $('#ghost').disabled = ref;
      press($('#ghost'), showGhost);
      $('#ghost').textContent = showGhost ? '隐藏淡稿' : '显示淡稿';
      press($('#reference'), ref);
      $('#reference').textContent = ref ? '回到小稿' : '看原画';
      c.style.cursor = ref ? 'default' : 'crosshair';
    }
    function choose(n) {
      color = n;
      if (ref) {
        ref = false;
        redraw();
      }
      all('#inks button').forEach((b, j) => press(b, j === n));
    }
    $('#inks').innerHTML = ink
      .map((hex, i) => `<button><i style="background:${hex}"></i>${['深色', '中灰', '留白'][i]}</button>`)
      .join('');
    all('#inks button').forEach((b, i) => (b.onclick = () => choose(i)));
    choose(0);
    $('#brushWidth').oninput = (e) => ($('#brushVal').textContent = e.target.value);
    $('#brushVal').textContent = $('#brushWidth').value;
    $('#undoPaint').onclick = () => {
      if (strokes.length) strokes.pop();
      else if (cleared) {
        strokes.push(...cleared);
        cleared = null;
      }
      redraw();
    };
    $('#wipePaint').onclick = () => {
      cleared = strokes.splice(0);
      redraw();
    };
    $('#ghost').onclick = () => {
      showGhost = !showGhost;
      redraw();
    };
    $('#reference').onclick = () => {
      ref = !ref;
      redraw();
    };
    c.onpointerdown = (e) => {
      if (ref || !pointerStart(c, e)) return;
      $('#paintTip').textContent = '淡稿不随图导出。刷新前请保存作品。';
      pen = { color, width: +$('#brushWidth').value, points: [coord(c, e)] };
      strokes.push(pen);
      stroke(ctx, pen);
    };
    c.onpointermove = (e) => {
      if (!pen || !c.hasPointerCapture(e.pointerId)) return;
      const next = coord(c, e);
      stroke(ctx, { ...pen, points: [pen.points.at(-1), next] });
      pen.points.push(next);
    };
    c.onlostpointercapture = () => {
      pen = null;
      redraw();
    };
    $('#saveDraft').onclick = () => {
      const out = canvas(c.width, c.height);
      redraw(out.getContext('2d'), true);
      save(out, '观物-明度小稿');
    };
    redraw();
  }
  function materials() {
    if (paperAssets) return paperAssets;
    let seed = 123456;
    const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const grain = canvas(1350, 1518),
      g = grain.getContext('2d');
    const pixels = g.createImageData(grain.width, grain.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = (rnd() + rnd() + rnd() - 1.5) * 1.14;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v > 0 ? 255 : 17;
      pixels.data[i + 3] = Math.abs(v) * 27;
    }
    g.putImageData(pixels, 0, 0);
    for (let i = 0; i < 21500; i++) {
      const x = rnd() * grain.width,
        y = rnd() * grain.height,
        a = rnd() * Math.PI * 2,
        len = 2 + rnd() ** 3 * 32,
        dx = Math.cos(a) * len,
        dy = Math.sin(a) * len;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + dx * 0.54 + rnd() * 4 - 2, y + dy * 0.5 + rnd() * 5 - 2, x + dx, y + dy);
      g.strokeStyle = rnd() > 0.5 ? '#fffdf4' : '#523b22';
      g.lineWidth = 0.33 + rnd() * 1.45;
      g.globalAlpha = 0.03 + rnd() * 0.14;
      g.stroke();
    }
    const sun = canvas(540, 540),
      s = sun.getContext('2d');
    s.fillStyle = '#b54c31';
    s.fillRect(0, 0, 540, 540);
    s.globalAlpha = 0.78;
    s.drawImage(grain, 0, 0);
    ims.red = sun;

    return (paperAssets = { grain, sun });
  }
  function collage(root, prior, source) {
    const $ = (q) => root.querySelector(q),
      all = (q) => Array.from(root.querySelectorAll(q));
    root.innerHTML = `<section class="practiceSpread" id="cut">
 <figure>
  <div class="practicePicture"><canvas id="paperDesk" width="1350" height="1518" aria-label="自由拼贴纸面。拖动纸片调整位置，点按选中纸片。" tabindex="0"></canvas></div>
  <figcaption><button id="undoCut">撤销</button><button id="redoCut">重做</button><button id="emptyCut">清空纸面</button><button id="sampleCut">示范构图</button></figcaption>
 </figure>
 <article>
  <h1>用手裁一块</h1>
  <p>选张图，用鼠标或手指圈住想留下的部分。松手合拢轮廓，剪下后就能在纸上挪动。</p>
  <div id="sources" aria-label="选一张图剪裁"></div>
  <div class="paperPick">${picker('cutKey')}<label class="importPhoto">剪自己的照片<input type="file" id="privateImage" accept="image/png,image/jpeg,image/webp"></label></div>
<div id="papers"><b>纸张</b><button data-paper="0">米白纤维</button><button data-paper="1">牛皮纸</button><button data-paper="2">靛蓝纸</button></div>
  <label for="scale">大小<output id="sizeOut"></output></label><input id="scale" min="6" max="135" value="60" type="range">
  <label for="rotate">旋转<output id="angleOut"></output></label><input id="rotate" min="-180" max="180" value="0" type="range">
  <div class="paperTools"><button id="above">移到上层</button><button id="below">移到下层</button><button id="clone">复制</button><button id="remove">移除</button></div>
  <div class="more"><button id="saveCut" class="action">保存拼贴 PNG　↓</button><button class="plain" id="keepCut">${prior ? '分层另存为新作品' : '分层存到我的作品'}</button></div>
  <p class="fine" id="cutTip" role="status"></p>
 <details><summary>纸纹、照片和保存范围</summary><p>纸张纤维由程序模拟。存入作品后，纸片会放到横向画板上，可逐层编辑。自己的照片仅在当前页面临时处理，含个人照片的拼贴可下载 PNG。刷新前请保存。</p></details>
 </article>
</section>
<dialog id="lasso" aria-labelledby="cutTitle">
 <div class="bar"><h2 id="cutTitle">套索裁切</h2><button id="cancelCut">取消</button></div>
 <p id="cutHelp">在图上画一圈，松手后自动闭合。</p>
 <canvas id="blade" width="960" height="1080" aria-label="按住并拖动，沿任意形状圈出要保留的部分"></canvas>
 <div class="bar"><button id="restartCut">重新圈选</button><button class="action" id="applyCut">剪下并放到纸上　→</button></div>
</dialog>`;
    const { grain } = materials();

    const desk = $('#paperDesk'),
      ctx = desk.getContext('2d'),
      blade = $('#blade'),
      bctx = blade.getContext('2d'),
      dlg = $('#lasso');
    let state = { paper: 0, layers: [], selected: -1 },
      past = [],
      future = [],
      drag = null,
      rangeBefore = null,
      imKey,
      edge = [],
      cutting = false;
    const snapshot = () => JSON.stringify(state),
      selected = () => state.layers[state.selected];
    function remember(before) {
      if (before === snapshot()) return;
      past.push(before);
      if (past.length > 60) past.shift();
      future = [];
      releasePhotos();
    }
    function change(fn) {
      const prev = snapshot();
      fn();
      remember(prev);
      refresh();
    }
    function travel(a, b) {
      if (!a.length) return;
      b.push(snapshot());
      state = JSON.parse(a.pop());
      refresh();
    }
    function piece(key, points, x, y, size, angle = 0) {
      const xs = points.map((p) => p[0]),
        ys = points.map((p) => p[1]);
      const l = Math.min(...xs),
        r = Math.max(...xs),
        t = Math.min(...ys),
        b = Math.max(...ys);
      return { key, points, box: [l, t, r - l, b - t], x, y, size, angle };
    }
    function sample() {
      const woman = [
        [173, 679],
        [194, 551],
        [224, 469],
        [239, 438],
        [255, 402],
        [255, 378],
        [227, 365],
        [197, 397],
        [130, 417],
        [112, 402],
        [109, 371],
        [87, 339],
        [86, 277],
        [108, 311],
        [142, 346],
        [195, 325],
        [199, 309],
        [254, 273],
        [255, 243],
        [277, 189],
        [333, 157],
        [356, 155],
        [376, 174],
        [387, 204],
        [383, 258],
        [422, 302],
        [451, 357],
        [440, 370],
        [465, 441],
        [476, 458],
        [465, 481],
        [431, 483],
        [414, 472],
        [410, 497],
        [404, 523],
        [329, 532],
        [301, 566],
        [261, 638],
        [236, 711],
        [174, 714],
      ].map(([x, y]) => [x / 660, y / 742]);
      const water = [
        [0, 0.72],
        [0.034, 0.49],
        [0.121, 0.475],
        [0.181, 0.391],
        [0.246, 0.354],
        [0.224, 0.298],
        [0.23, 0.238],
        [0.304, 0.18],
        [0.33, 0.14],
        [0.41, 0.102],
        [0.46, 0.156],
        [0.484, 0.21],
        [0.545, 0.241],
        [0.559, 0.312],
        [0.521, 0.279],
        [0.536, 0.345],
        [0.455, 0.284],
        [0.477, 0.357],
        [0.424, 0.305],
        [0.39, 0.41],
        [0.404, 0.509],
        [0.43, 0.6],
        [0.56, 0.733],
        [0.7, 0.73],
        [0.81, 0.64],
        [0.89, 0.535],
        [0.99, 0.419],
        [0.99, 0.747],
        [0.954, 0.82],
        [0.76, 0.897],
        [0.43, 0.972],
        [0.315, 0.944],
        [0.241, 0.969],
        [0.108, 0.935],
        [0.021, 0.886],
      ];
      const disk = Array.from({ length: 100 }, (_, j) => {
        const a = (j * Math.PI) / 50;
        return [0.5 + 0.498 * Math.cos(a), 0.5 + 0.498 * Math.sin(a)];
      });
      state.layers = [
        piece('red', disk, 545, 304, 48),
        piece('pitcher', woman, 437, 493, 56, -4),
        piece('wave', water, 451, 676, 86, -5),
      ];
      state.selected = -1;
    }
    function mapping(item) {
      const im = ims[item.key],
        [l, t, w, h] = item.box;
      const width = (item.size * W) / 100 / w,
        height = (width * im.height) / im.width;
      const x = -(l + w / 2) * width,
        y = -(t + h / 2) * height;
      return { im, width, height, x, y, pts: item.points.map(([u, v]) => [x + u * width, y + v * height]) };
    }
    function render(c = ctx) {
      c.save();
      c.setTransform(1.5, 0, 0, 1.5, 0, 0);
      c.fillStyle = colors[state.paper];
      c.fillRect(0, 0, W, H);
      c.drawImage(grain, 0, 0, W, H);
      for (const item of state.layers) {
        const { im, width, height, x, y, pts } = mapping(item);
        c.save();
        c.translate(item.x, item.y);
        c.rotate((item.angle * Math.PI) / 180);
        drawPath(c, pts);
        c.closePath();
        c.save();
        c.fillStyle = '#f6eee1';
        c.shadowColor = '#140d06a6';
        c.shadowBlur = 12;
        c.shadowOffsetY = 6;
        c.shadowOffsetX = 1;
        c.fill();
        c.restore();
        c.lineJoin = 'round';
        c.lineWidth = item.key === 'red' ? 0.6 : 4.7;
        c.strokeStyle = '#fffaf0';
        c.stroke();
        c.clip();
        c.drawImage(im, x, y, width, height);
        c.restore();
      }
      c.globalAlpha = 0.28;
      c.drawImage(grain, 0, 0, W, H);
      c.restore();
    }
    function refresh() {
      render();
      const current = selected();
      for (const id of ['scale', 'rotate', 'remove', 'above', 'below', 'clone'])
        $('#' + id).disabled = !current;
      $('#above').disabled = !current || state.selected === state.layers.length - 1;
      $('#below').disabled = state.selected <= 0;
      const customPhoto = state.layers.some((t) => t.key.startsWith('image-'));
      $('#keepCut').disabled = customPhoto || !state.layers.length;
      $('#emptyCut').disabled = $('#saveCut').disabled = !state.layers.length;
      $('#undoCut').disabled = !past.length;
      $('#redoCut').disabled = !future.length;
      $('#scale').value = current?.size || 6;
      $('#rotate').value = current?.angle || 0;
      $('#sizeOut').textContent = current ? current.size + '%' : '—';
      $('#angleOut').textContent = current ? current.angle + '°' : '—';
      $('#cutTip').textContent = current
        ? '选中第 ' +
          (state.selected + 1) +
          ' 层 · ' +
          (DB[current.key]?.title || (current.key === 'red' ? '朱红圆纸' : '自己的照片'))
        : state.layers.length
          ? '拖动纸片来移动，点选后可以调整大小和角度。'
          : '点图片剪下第一块，或试试示范构图。';
      if (customPhoto) $('#cutTip').textContent = '含个人照片，仅在本页处理。请在刷新前下载 PNG。';
      all('[data-paper]').forEach((b, i) => press(b, state.paper === i));
    }
    function hit(x, y) {
      for (let i = state.layers.length - 1; i >= 0; i--) {
        const t = state.layers[i],
          a = (-t.angle * Math.PI) / 180,
          dx = x - t.x,
          dy = y - t.y;
        const path = new Path2D();
        mapping(t).pts.forEach((p, j) => path[j ? 'lineTo' : 'moveTo'](...p));
        path.closePath();
        if (
          ctx.isPointInPath(path, dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a))
        )
          return i;
      }
      return -1;
    }
    desk.onpointerdown = (e) => {
      if (!pointerStart(desk, e)) return;
      const [x, y] = coord(desk, e).map((n) => n / 1.5);
      state.selected = hit(x, y);
      drag = selected() ? { before: snapshot(), dx: x - selected().x, dy: y - selected().y } : null;
      refresh();
    };
    desk.onpointermove = (e) => {
      if (!drag || !desk.hasPointerCapture(e.pointerId)) return;
      const [x, y] = coord(desk, e).map((n) => n / 1.5);
      selected().x = clamp(x - drag.dx, 0, W);
      selected().y = clamp(y - drag.dy, 0, H);
      render();
    };
    desk.onlostpointercapture = () => {
      if (drag) {
        remember(drag.before);
        drag = null;
        refresh();
      }
    };
    desk.onkeydown = (e) => {
      const keys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (!selected() || !Object.hasOwn(keys, e.key)) return;
      e.preventDefault();
      const [dx, dy] = keys[e.key],
        step = e.shiftKey ? 15 : 3;
      change(() => {
        selected().x = clamp(selected().x + dx * step, 0, W);
        selected().y = clamp(selected().y + dy * step, 0, H);
      });
    };
    for (const [id, prop] of [
      ['scale', 'size'],
      ['rotate', 'angle'],
    ]) {
      const control = $('#' + id);
      control.oninput = () => {
        if (!selected()) return;
        if (!rangeBefore) rangeBefore = snapshot();
        selected()[prop] = +control.value;
        refresh();
      };
      control.onchange = () => {
        if (rangeBefore) remember(rangeBefore);
        rangeBefore = null;
        refresh();
      };
    }
    for (const [id, delta] of [
      ['above', 1],
      ['below', -1],
    ]) {
      $('#' + id).onclick = () =>
        change(() => {
          const idx = state.selected,
            t = state.layers.splice(idx, 1)[0];
          state.selected += delta;
          state.layers.splice(state.selected, 0, t);
        });
    }
    $('#remove').onclick = () =>
      change(() => {
        state.layers.splice(state.selected, 1);
        state.selected = -1;
      });
    $('#clone').onclick = () =>
      change(() => {
        const t = selected();
        state.selected =
          state.layers.push({ ...t, x: clamp(t.x + 32, 0, W), y: clamp(t.y + 32, 0, H) }) - 1;
      });
    $('#sampleCut').onclick = () => change(sample);
    $('#emptyCut').onclick = () =>
      change(() => {
        state.layers = [];
        state.selected = -1;
      });
    all('[data-paper]').forEach(
      (b, i) =>
        (b.onclick = () =>
          change(() => {
            state.paper = i;
          }))
    );
    $('#undoCut').onclick = () => travel(past, future);
    $('#redoCut').onclick = () => travel(future, past);
    $('#keepCut').onclick = () => savePaper(state);
    $('#saveCut').onclick = () => save(desk, '观物-手裁拼贴');
    function largeEnough() {
      if (edge.length < 3) return false;
      let area = 0;
      edge.forEach(([x, y], i) => {
        const [u, v] = edge[(i + 1) % edge.length];
        area += x * v - y * u;
      });
      return Math.abs(area) > 100;
    }
    function outline() {
      bctx.drawImage(ims[imKey], 0, 0, blade.width, blade.height);
      if (edge.length) {
        bctx.save();
        drawPath(bctx, edge);
        bctx.closePath();
        if (!cutting && largeEnough()) {
          bctx.rect(0, 0, blade.width, blade.height);
          bctx.fillStyle = 'rgba(21,20,19,.65)';
          bctx.fill('evenodd');
          drawPath(bctx, edge);
          bctx.closePath();
        }
        bctx.lineWidth = 5;
        bctx.strokeStyle = '#17130f';
        bctx.stroke();
        bctx.lineWidth = 3;
        bctx.strokeStyle = '#fff';
        bctx.setLineDash([10, 7]);
        bctx.stroke();
        bctx.restore();
      }
      $('#applyCut').disabled = cutting || !largeEnough();
      $('#restartCut').disabled = !edge.length;
      $('#cutHelp').textContent = cutting
        ? '松手时，终点会连回起点。'
        : largeEnough()
          ? '保留亮起的部分。可以直接再画一圈。'
          : edge.length
            ? '选区太小了，试着画一个更大的圈。'
            : '沿着想保留的形状画一圈，松手自动闭合。';
    }
    function openCut(key) {
      imKey = key;
      const im = ims[key],
        scale = 1250 / Math.max(im.width, im.height);
      blade.width = Math.max(1, Math.round(im.width * scale));
      blade.height = Math.max(1, Math.round(im.height * scale));
      edge = [];
      cutting = false;
      dlg.showModal();
      outline();
    }
    function point(e) {
      return coord(blade, e).map((v, i) => clamp(v, 0, i ? blade.height : blade.width));
    }
    blade.onpointerdown = (e) => {
      if (!pointerStart(blade, e)) return;
      edge = [point(e)];
      cutting = true;
      outline();
    };
    blade.onpointermove = (e) => {
      if (!cutting || !blade.hasPointerCapture(e.pointerId)) return;
      const [x, y] = point(e),
        p = edge.at(-1);
      if (Math.hypot(x - p[0], y - p[1]) > 1) {
        edge.push([x, y]);
        outline();
      }
    };
    blade.onpointerup = (e) => {
      if (!cutting || !e.isPrimary) return;
      edge.push(point(e));
      cutting = false;
      outline();
    };
    blade.onpointercancel = () => {
      edge = [];
      cutting = false;
      outline();
    };
    $('#restartCut').onclick = () => {
      edge = [];
      outline();
    };
    $('#cancelCut').onclick = () => dlg.close();
    $('#applyCut').onclick = () => {
      if (!largeEnough()) return;
      change(() => {
        const t = piece(
          imKey,
          edge.map(([x, y]) => [x / blade.width, y / blade.height]),
          450,
          506,
          57
        );
        const r = (t.box[3] * blade.height) / (t.box[2] * blade.width);
        t.size = Math.max(6, Math.round(Math.min(t.size, 72 / r)));
        state.selected = state.layers.push(t) - 1;
      });
      dlg.close();
      desk.scrollIntoView({ block: 'nearest' });
    };

    let request = 0;
    // Retain personal pictures only while their paper or undo history needs them.
    function releasePhotos() {
      const history = [...past, ...future, snapshot()];
      for (const k of Object.keys(ims)) {
        if (k.startsWith('image-') && !history.some((s) => s.includes(JSON.stringify(k)))) delete ims[k];
      }
    }
    dlg.onclose = releasePhotos;
    async function selectImage(k) {
      const n = ++request;
      try {
        const img = await ready(k);
        if (n !== request || !root.isConnected || dlg.open) return;
        ims[k] = img;
        openCut(k);
      } catch {
        toast('图片未能打开，请重新选取');
      }
    }
    root.selectImage = selectImage;
    $('#cutKey').onchange = (e) => {
      if (e.target.value) selectImage(e.target.value);
      e.target.value = '';
    };
    for (const [k, label] of [
      ['pitcher', '维米尔'],
      ['wave', '北斋的浪'],
      ['fern', '铁线蕨'],
      ['thief', '草莓小偷'],
    ]) {
      const b = document.createElement('button');
      b.innerHTML = `<img alt="" src="${DB[k].thumb}">${label}`;
      b.onclick = () => selectImage(k);
      $('#sources').append(b);
    }
    $('#privateImage').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      try {
        const nRequest = ++request;
        const i = new Image();
        i.src = url;
        await i.decode();
        if (nRequest !== request || !root.isConnected || dlg.open) return;
        const n = Math.min(1, 2400 / Math.max(i.width, i.height)),
          src = canvas(Math.max(1, Math.round(i.width * n)), Math.max(1, Math.round(i.height * n)));
        src.getContext('2d').drawImage(i, 0, 0, src.width, src.height);
        const key = 'image-' + uniqueKey();
        ims[key] = src;
        openCut(key);
      } catch {
        $('#cutTip').textContent = '无法读取这张图片。请换一张 PNG、JPEG 或 WebP。';
      } finally {
        URL.revokeObjectURL(url);
        e.target.value = '';
      }
    };
    function restorePaper(doc) {
      const scale = BH / H;
      const layers = doc.layers.slice(1).map((t) => {
        const rect = t.rect || [0.002, 0.002, 0.996, 0.996],
          [l, u, w, h] = rect;
        const points = t.path.map(([x, y]) => [x * w + l, y * h + u]);
        return {
          key: t.k || 'red',
          points,
          box: rect,
          x: W / 2 + (t.x - BW / 2) / scale,
          y: t.y / scale,
          size: Math.round((t.w * 100) / (scale * W)),
          angle: t.deg,
        };
      });
      return { paper: colors.indexOf(doc.paper), layers, selected: -1 };
    }
    // Compare the composition, ignoring pointer selection and rounding noise.
    const signature = (s) =>
      JSON.stringify([s.paper, s.layers], (key, v) => (typeof v === 'number' ? Math.round(v * 1e6) : v));
    sample();
    const original = signature(state);
    if (prior) state = restorePaper(prior);
    else if (source) state = { paper: 0, layers: [], selected: -1 };
    root.hasChanged = (d) => {
      const now = signature(state);
      return state.layers.length > 0 && now !== original && now !== signature(restorePaper(d));
    };
    releasePhotos();
    refresh();
  }
  return { show, paintLayer, chooseSource, resumeButton, resume };
})();
