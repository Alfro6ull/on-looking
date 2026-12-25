'use strict';
// Previous versions kept notes and saved artwork as local layers. These
// renderers are only for viewing and exporting that data, never for editing.
const BW = 1200,
  BH = 825;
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
function pairedSheet(keys, rects, centered = false) {
  const layers = keys.map((k, i) => {
    const t = photo(k, rects[i] || box(k, DB[k].fr, 1.46));
    t.w = 510;
    if (ph(t) > 510) t.w *= 510 / ph(t);
    return { ...t, x: BW / 2 + (i ? 272 : -272), y: centered ? BH / 2 : 329, deg: 0 };
  });
  return { layers, paper: '#fffefb', credits: [] };
}
function paintItem(c, t, preview = false) {
  let w = t.w,
    h = ph(t);
  c.save();
  c.translate(t.x, t.y);
  c.rotate((t.deg * Math.PI) / 180);
  c.translate(-w / 2, -h / 2);
  if (['drawing', 'grain', 'scrap'].includes(t.type)) paintSavedCutout(c, t, w, h, preview);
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
function paintBoard(c, doc, preview = false) {
  c.fillStyle = doc.paper || '#fffefb';
  c.fillRect(0, 0, BW, BH);
  for (let t of doc.layers) paintItem(c, t, preview);
}
function boardKeys(doc) {
  return [...new Set(doc.layers.flatMap((t) => [t.k, ...(t.sources || [])]).filter((k) => DB[k]))];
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
      r.original || '仅提供馆方看图链接',
      r.license + ' · ' + r.licenseURL,
      r.check,
      r.proof,
      ...(r.archive?.photos
        .slice(1)
        .map((p) =>
          [
            p.title,
            p.credit,
            p.source,
            p.originalURL,
            p.license + ' · ' + p.licenseURL,
            p.conditions,
            p.evidence,
          ]
            .filter(Boolean)
            .join('\n')
        ) || []),
    ]
      .filter(Boolean)
      .join('\n');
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
          '\n\n图像在观物中按原比例编码。署名及许可仅对应各自来源的图像。',
      ],
      { type: 'text/plain;charset=utf-8' }
    ),
    '观物-来源.txt'
  );
}
let lastExport;
async function exportBoard(item) {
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
  paintBoard(g, doc);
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

actions.exportCredits = () => {
  downloadSources(boardKeys(lastExport), lastExport.credits, lastExport.title);
  $('#live').textContent = '';
};
const paintSavedCutout = (() => {
  let paperAssets;
  const ink = ['#292c30', '#8d8c87', '#f6f2e9'];
  function canvas(width, height) {
    return Object.assign(document.createElement('canvas'), { width, height });
  }
  function drawPath(c, pts) {
    c.beginPath();
    c.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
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

    return (paperAssets = { grain, sun });
  }

  return paintLayer;
})();
function renderExperiment(kind, n, ctx) {
  const paintPath = (d, fill, stroke, width = 1, opacity = 1) => {
    const path = new Path2D(d);
    ctx.globalAlpha = opacity;
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.stroke(path);
    }
  };
  function ground(fill) {
    paintPath('M0 0H1080V800H0Z', fill);
  }
  function shading(stops, x1, y1, x2, y2) {
    const g = ctx.createLinearGradient(x1, y1, x2, y2);
    for (const [p, c] of stops) g.addColorStop(p / 100, c);
    return g;
  }
  function sun(x, y, r, color) {
    paintPath(`M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 -${r * 2} 0`, color);
  }
  if (kind === 'turn') {
    ground('#192f3c');
    for (let j = 0; j < 24; j++) {
      const a = (((j - 11) * n - 20) * Math.PI) / 180;
      const xy = (x, y) => {
        x += 4 * j;
        return [540 + x * Math.cos(a) - y * Math.sin(a), 400 + x * Math.sin(a) + y * Math.cos(a)]
          .map((t) => +t.toFixed(2))
          .join(' ');
      };
      paintPath(
        `M${xy(16, -12)}C${xy(128, -172)} ${xy(272, -25)} ${xy(238, 104)}`,
        null,
        ['#f7e3b9', '#8ebabb', '#ecac66', '#adc9c2'][Math.floor(j / 6)],
        2.2 + j * 0.36
      );
    }
  } else if (kind === 'rhythm') {
    ground('#102f29');
    const weights = Array.from({ length: 13 }, (_, j) => (1 + n * 0.0026) ** j),
      total = weights.reduce((a, b) => a + b);
    let x = 83;
    for (let j = 0; j < 14; j++) {
      for (let k = 0; k < 8; k++)
        paintPath(
          `M${x.toFixed(2)} ${174 + k * 65}l32 -7 6 40 -33 4Z`,
          ['#eab649', '#d68e3c', '#679d80', '#f4d785'][j % 4],
          null,
          1,
          0.71 + 0.29 * Math.cos(k * 0.83 - j * 0.57)
        );
      if (j < 13) x += 43 + (weights[j] * (875 - 43 * 13)) / total;
    }
  } else if (kind === 'light') {
    ground('#d0c8b9');
    const d = 0.35 * n;
    const glow = shading(
      [
        [0, '#867760'],
        [39 - d, '#cebda6'],
        [39, '#fffcf1'],
        [39 + d, '#d8cec1'],
        [95, '#706554'],
        [100, '#938b80'],
      ],
      200,
      0,
      866,
      0
    );
    paintPath(
      'M226 598Q188 509 223 394Q257 271 417 126L405 97H675L665 126Q828 248 862 420Q886 560 786 680H287Z',
      glow
    );
    paintPath('M405 97a135 15 0 1 0 270 0a135 15 0 1 0 -270 0', '#665947', '#fff8e6', 4);
  } else if (kind === 'sky') {
    ground(
      shading(
        [
          [0, '#5e8296'],
          [45, '#e9ded0'],
          [78, '#f3c28e'],
          [100, '#ca8061'],
        ],
        0,
        0,
        0,
        800
      )
    );
    sun(790, 118, 54, '#fcf5d8');
    const h = n * 8;
    paintPath(
      `M0 ${h + 5}l124 -48 52 12 92 -61 66 14 24 -5 144 62 75 -14 114 39 147 -25 242 35V800H0Z`,
      '#9c8a8a'
    );
    paintPath(`M0 ${h + 24}l178 -38 126 13 64 -10 203 43 109 -17 50 4 190 -69 160 -19V800H0Z`, '#536f7a');
    paintPath(`M0 ${h + 65}q285 -42 475 -7t382 3l223 -76V800H0Z`, '#263f50');
    paintPath(`M0 ${h + 73}h351l-99 4h265l-164 6H0Z`, '#e1bc91');
  } else if (kind === 'mirror') {
    ground('#162e37');
    for (const s of [-1, 1]) {
      const x = 540 + s * (6 + n * 1.73);
      const p = (a, b) => `${x + s * a} ${b}`;
      paintPath(
        `M${p(0, 405)}C${p(5, 222)} ${p(173, 98)} ${p(302, 108)}Q${p(278, 330)} ${p(0, 405)}`,
        '#93b6a1'
      );
      paintPath(
        `M${p(0, 405)}Q${p(206, 407)} ${p(284, 661)}C${p(128, 702)} ${p(4, 547)} ${p(0, 405)}`,
        '#c88461'
      );
      for (let j = 0; j < 7; j++) {
        paintPath(
          `M${p(4, 405)}Q${p(124 - j * 13, 262 - j * 11)} ${p(288 - j * 27, 122 + j * 10)}`,
          null,
          '#162e37',
          3.5
        );
        paintPath(
          `M${p(0, 405)}Q${p(45 + j * 9, 591 - j * 17)} ${p(262 - j * 29, 643 - j * 9)}`,
          null,
          '#f3d39b',
          3
        );
      }
      paintPath(`M${p(16, 404)}Q${p(156, 317)} ${p(298, 391)}Q${p(195, 449)} ${p(16, 404)}`, '#f5d996');
      sun(x + s * 233, 390, 13, '#bf5949');
    }
  } else if (kind === 'edge') {
    ground('#f0dfc0');
    sun(775, 302, 119, '#c05639');
    paintPath('M0 461Q198 299 407 384T758 416Q893 373 1080 260V800H0Z', '#c59972');
    for (let i = 0; i < 3; i++) {
      let d = '';
      for (let j = 0; j <= 540; j++) {
        const y = 490 + i * 105 - 66 * Math.cos(j / 83 + i * 1.8) - 22 * Math.sin(j / 33 + i * 5);
        const needle =
          0.27 * Math.cos(j * 1.26) +
          0.36 * Math.sin(j * 0.56 + i) +
          0.25 * Math.cos(j * 2.89) +
          0.48 * Math.sin(j * 0.13 + i * 1.3);
        d += (j ? 'L' : 'M') + j * 2 + ' ' + Math.round(y - n * (0.47 + i * 0.12) * needle);
      }
      paintPath(d + 'V800H0Z', ['#947454', '#545845', '#253e39'][i]);
    }
  }
}
