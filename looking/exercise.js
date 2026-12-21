'use strict';

// Generate a single set of paths for the live SVG, the editable layer and
// PNG export. Persist only a bounded number and the source identifiers.
function renderExperiment(kind, n, ctx = null, credit = '') {
  const def = experiments[kind];
  let svg = '';
  const paintPath = (d, fill, stroke, width = 1, opacity = 1) => {
    if (ctx) {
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
    } else {
      svg += `<path d="${d}" fill="${fill || 'none'}"${stroke ? ` stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"` : ''} opacity="${opacity}"/>`;
    }
  };
  function ground(fill) {
    paintPath('M0 0H1080V800H0Z', fill);
  }
  function shading(stops, x1, y1, x2, y2) {
    if (ctx) {
      const g = ctx.createLinearGradient(x1, y1, x2, y2);
      for (const [p, c] of stops) g.addColorStop(p / 100, c);
      return g;
    }
    svg += `<defs><linearGradient id="wash-${kind}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([p, c]) => `<stop offset="${p}%" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
    return `url(#wash-${kind})`;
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
  if (!ctx)
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="800" viewBox="0 0 1080 800" role="img" aria-label="${def.title}，${def.control}${n}${def.unit}"><title>${def.title}</title><desc>${esc(credit)}</desc>${svg}</svg>`;
}

function exerciseLevel(kind, n, id) {
  const d = experiments[kind];
  return `<label class="exerciseLevel" for="${id}">${d.control}<output for="${id}">${n}${d.unit}</output></label><input type="range" id="${id}" min="${d.min}" max="${d.max}" value="${n}">`;
}

function illustratedExercise(t) {
  const d = experiments[t.detail];
  return (
    exerciseLevel(t.detail, t.level, 'layerLevel') +
    btn('inspectLayer', '回看两处原图', 'left', '', 'plain', `aria-label="回看${d.title}的两处原图"`)
  );
}

function exerciseSheet(route) {
  const { piece, detail, level } = route,
    d = experiments[detail];
  const { keys, rects, aspect } = routeCrops(route);
  const gap = 18,
    imgW = ((1070 * 800) / 1080 - gap) / (2 / aspect + 800 / 1080);
  const artW = 1070 - imgW,
    imgH = imgW / aspect;
  const start = BH / 2 - imgH - gap / 2;
  return {
    title: d.title,
    paper: '#f6f2e9',
    credits: [`观物 · ${d.title}　${DB[piece].title} × ${DB[keys[1]].title}`],
    layers: [
      {
        type: 'exercise',
        x: 56 + artW / 2,
        y: BH / 2,
        w: artW,
        deg: 0,
        piece,
        detail,
        level,
        portrait: route.portrait,
        label: d.title,
        sources: keys,
      },
      ...keys.map((k, i) => ({
        ...photo(k, rects[i]),
        x: BW - 56 - imgW / 2,
        y: start + imgH / 2 + i * (imgH + gap),
        w: imgW,
        deg: 0,
      })),
    ],
  };
}
