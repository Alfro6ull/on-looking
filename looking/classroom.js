'use strict';
function lessonCards() {
  const list = lessonGroups.find(([label]) => label === lessonGroup)?.[1] || lessonIds;
  return list
    .map((k) =>
      btn(
        'learn',
        windowImage(k, lessonCover(k), 1.34, true) +
          `<strong>${lessons[k].topic}</strong><small>${DB[k].title}</small>`,
        '',
        k,
        'classCard'
      )
    )
    .join('');
}
function lessonCover(k) {
  return {
    pitcher: [0.5, 0.365, 0.764],
    morpho: [0.472, 0.46, 0.917],
    wave: [0.48, 0.46, 0.89],
    lilies: [0.61, 0.35, 0.62],
    wheat: [0.545, 0.403, 0.885],
    thief: [0.412, 0.369, 0.69],
    heron: [0.419, 0.499, 0.706],
    maple: [0.5, 0.477, 0.89],
    bird: [0.523, 0.466, 0.94],
    fuji: [0.571, 0.459, 0.883],
  }[k];
}
function courseList() {
  return `<section id="lessons"><div class="courseHead"><h2>审美基础</h2>
 <div class="courseFilters" aria-label="按主题选课">${['全部', ...lessonGroups.map((g) => g[0])].map((label) => btn('courseFilter', label, '', label, 'editionTab', `aria-pressed="${lessonGroup === label}"`)).join('')}</div></div>
 <div id="classCards">${lessonCards()}</div></section>`;
}
function paintCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function placeOnImage(c, e) {
  const b = c.getBoundingClientRect();
  return [((e.clientX - b.left) / b.width) * c.width, ((e.clientY - b.top) / b.height) * c.height];
}
function pressed(b, on) {
  b.setAttribute('aria-pressed', String(on));
}
function classNav(k) {
  const i = lessonIds.indexOf(k);
  return `<div class="entryNav">${btn('visit', '回到逛展', 'left', 'discover', 'plain')}<div>${btn('learn', '上一课', 'left', lessonIds[(i + lessonIds.length - 1) % lessonIds.length], 'plain') + btn('learn', '下一课', 'right', lessonIds[(i + 1) % lessonIds.length], 'plain')}</div></div>`;
}
function courseSources(k, d) {
  const a = DB[k],
    [label, url] = artSources[d.source];
  return `<details class="classSource"><summary>作品、知识来源与图解说明</summary>
  <p>${a.sub} · ${a.year || a.material} · ${a.origin} · ${a.number} · ${a.license}</p>
  <div>${link(a.url, '馆藏原始记录 ↗') + link(url, label + ' ↗') + link(a.licenseURL, '图像许可 ↗')}</div>
  <p>藏品资料来自原始记录。看图解读和练习由观物编写，使用了 AI 辅助。图中辅助线是观察示意。${k === 'thief' ? '方框只标记相似位置，不是原始印版的边界。' : ''}</p>
  ${d.samples ? '<p>取样为站内原图上 21 × 21 像素的平均颜色。灰度按红、绿、蓝通道分别乘以 0.299、0.587、0.114 后相加。0 为黑，255 为白。读数只描述这张数字图像，不能还原实物颜色。' + (k === 'pitcher' ? '三档示意的分界值为 90 和 151。' : '') + '</p>' : ''}
 </details>`;
}
function showCourse(k, home = false) {
  const d = lessons[k],
    a = DB[k],
    modes = { color: '原图', ...d.modes };
  markSeen(k);
  document.title = d.topic + ' · ' + a.title + ' · 观物';
  main.innerHTML =
    (home ? exhibitionBar() : classNav(k)) +
    `<div class="oneLook classroom ${ratio(k) < 0.98 ? 'upright' : ''}" data-focus="${k}">
 <figure><div class="classWindow" style="--ratio:${ratio(k)}">
 <img class="standin" src="${a.src}" alt="${a.title}">
 <canvas id="studyImage" role="img" aria-label="${a.title}，${d.look}" hidden></canvas><div id="classDots"></div></div>
 <figcaption>${btn('read', a.title, '', k, 'objectName')}<span>${a.sub}</span>${btn('zoom', '放大与取色', 'zoom', k, 'plain')}</figcaption></figure>
 <article>
 <h1>${d.title}</h1><p>${d.look}</p>
 <p class="principle"><strong>${d.topic}</strong>${d.lesson.startsWith(d.topic) ? d.lesson.slice(d.topic.length) : '　' + d.lesson}</p>
 <div class="lessonModes">${Object.entries(modes)
   .map(
     ([key, label]) =>
       `<button disabled aria-pressed="${key === 'color'}" data-mode="${key}">${label}</button>`
   )
   .join('')}</div>
 ${d.samples ? `<div id="chips"></div><div class="inspectLine"><span id="picked" aria-live="polite">灰度从 0 到 255，越亮数值越大。点画取样。</span><button id="dotToggle" aria-pressed="true" disabled>隐藏标记</button></div>` : ''}
 <div class="lessonActions">${btn('sketch', '画一张小稿', 'right', k, 'action') + btn('fieldTip', d.exercise + '　＋', '', '', 'plain', 'aria-expanded="false" aria-controls="fieldHint"') + btn('lessonNote', '记一笔', 'note', k, 'plain') + favorite(k, true)}</div>
 <p id="fieldHint" hidden>${d.task}</p>
 <div class="lessonLinks">${btn('read', '读藏品百科', 'arrow', k, 'plain')}${courseSources(k, d)}</div></article></div>` +
    (home ? returnInvitation() : '') +
    courseList() +
    (home ? departureStrip() : '');
  const root = $('.classroom');
  ready(k)
    .then((im) => {
      if (root.isConnected) attachDiagram(root, k, d, im);
    })
    .catch((err) => {
      if (!root.isConnected) return;
      $('.classWindow', root).innerHTML = btn('reloadCourse', '图像未载入，点此重试', '', '', 'plain');
      console.warn('课程图像', err);
    });
}
function attachDiagram(root, k, d, im) {
  const pic = $('#studyImage', root),
    ctx = pic.getContext('2d', { willReadFrequently: true }),
    W = im.naturalWidth,
    H = im.naturalHeight;
  const scale = Math.min(1, 1740 / Math.max(W, H));
  pic.width = Math.round(W * scale);
  pic.height = Math.round(H * scale);
  const field = $('#classDots', root),
    chips = $('#chips', root),
    probe = paintCanvas(21, 21).getContext('2d', { willReadFrequently: true });
  let mode = 'color',
    rect = full,
    visible = true,
    choice = null;
  const val = (r, g, b) => Math.round(0.299 * r + 0.587 * g + 0.114 * b),
    three = (n) => (n < 90 ? 40 : n < 151 ? 135 : 235);
  function read(x, y) {
    probe.drawImage(
      im,
      cut(Math.round(W * x) - 10, 0, W - 21),
      cut(Math.round(H * y) - 10, 0, H - 21),
      21,
      21,
      0,
      0,
      21,
      21
    );
    const v = probe.getImageData(0, 0, 21, 21).data,
      sum = [0, 0, 0];
    for (let i = 0; i < v.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += v[i + j];
    const rgb = sum.map((n) => Math.round(n / 441));
    return {
      value: val(...rgb),
      hex:
        '#' +
        rgb
          .map((n) => n.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase(),
    };
  }
  const sw = (d.samples || []).map(([x, y, label]) => ({ x, y, label, ...read(x, y) }));
  function showDots() {
    if (!chips) return;
    const toggle = $('#dotToggle', root);
    toggle.disabled = false;
    toggle.textContent = visible ? '隐藏标记' : '显示标记';
    pressed(toggle, visible);
    field.hidden = !visible;
    field.replaceChildren();
    for (const s of [...sw, ...(choice && !sw.includes(choice) ? [choice] : [])]) {
      const x = (s.x - rect[0]) / rect[2],
        y = (s.y - rect[1]) / rect[3];
      if (x < 0 || x > 1 || y < 0 || y > 1) continue;
      const dot = document.createElement('button');
      dot.className = 'classDot';
      dot.style.left = x * 100 + '%';
      dot.style.top = y * 100 + '%';
      dot.setAttribute('aria-label', (s.label || '自选位置') + '，灰度 ' + s.value);
      pressed(dot, choice === s);
      dot.onclick = () => pick(s);
      field.append(dot);
    }
    $$('.toneChip', root).forEach((b, i) => {
      const s = sw[i],
        v = mode === 'three' ? three(s.value) : s.value;
      $('i', b).style.background = ['gray', 'three'].includes(mode) ? `rgb(${v},${v},${v})` : s.hex;
      pressed(b, choice === s);
    });
  }
  function pick(s) {
    choice = s;
    visible = true;
    if (s.x < rect[0] || s.x > rect[0] + rect[2] || s.y < rect[1] || s.y > rect[1] + rect[3]) draw('color');
    $('#picked', root).innerHTML =
      `<i style="background:${s.hex}"></i> 原图 ${s.hex}　灰度 ${s.value} / 255`;
    showDots();
  }
  if (chips) {
    sw.forEach((s) => {
      const b = document.createElement('button');
      b.className = 'toneChip';
      b.innerHTML = `<i></i>${s.label}<span>${s.value}</span>`;
      b.setAttribute('aria-label', s.label + '，灰度 ' + s.value);
      b.onclick = () => pick(s);
      chips.append(b);
    });
    $('#dotToggle', root).onclick = () => {
      visible = !visible;
      showDots();
    };
    pic.style.cursor = 'crosshair';
    pic.onclick = (e) => {
      const [x, y] = placeOnImage(pic, e),
        u = rect[0] + (x / pic.width) * rect[2],
        v = rect[1] + (y / pic.height) * rect[3];
      pick({ x: u, y: v, ...read(u, v) });
    };
  } else {
    pic.style.cursor = 'zoom-in';
    pic.onclick = () => openViewer(k, pic, rect).catch(loadError);
  }
  function draw(key) {
    mode = key;
    const w = pic.width,
      h = pic.height;
    rect = ['close', 'second', 'shape'].includes(key)
      ? box(k, key === 'second' ? d.second : d.crop, w / h)
      : full;
    paint(ctx, k, rect, 0, 0, w, h, im);
    if (['gray', 'three', 'shape'].includes(key)) {
      const pixels = ctx.getImageData(0, 0, w, h),
        v = pixels.data;
      for (let i = 0; i < v.length; i += 4) {
        const n = val(v[i], v[i + 1], v[i + 2]);
        v[i] = v[i + 1] = v[i + 2] = key === 'gray' ? n : key === 'three' ? three(n) : n < 182 ? 33 : 244;
      }
      ctx.putImageData(pixels, 0, 0);
    } else if (key === 'mark') {
      ctx.save();
      ctx.scale(w, h);
      const path = new Path2D(d.mark);
      const sky = new Path2D(path);
      sky.lineTo(1, 0);
      sky.lineTo(0.587, 0);
      const wash = ctx.createLinearGradient(0, 0.4, 0, 0.72);
      wash.addColorStop(0, '#bb481400');
      wash.addColorStop(1, '#e7752f54');
      ctx.fillStyle = wash;
      ctx.fill(sky);
      ctx.strokeStyle = '#fff5df';
      ctx.lineWidth = 0.006;
      ctx.stroke(path);
      ctx.strokeStyle = '#a43c18';
      ctx.lineWidth = 0.0038;
      ctx.stroke(path);
      ctx.restore();
    } else if (key === 'repeat') {
      ctx.save();
      ctx.scale(w, h);
      ctx.fillStyle = '#10100ddd';
      ctx.beginPath();
      ctx.rect(0, 0, 1, 1);
      for (const x of [0.054, 0.498]) ctx.rect(x, 0.033, 0.437, 0.544);
      ctx.fill('evenodd');
      ctx.lineWidth = 0.005;
      ctx.strokeStyle = '#ffefbc';
      ctx.stroke();
      ctx.restore();
    } else if (key === 'half') {
      ctx.fillStyle = '#eae6df';
      ctx.fillRect(0, 0, w * 0.47, h);
    }
    for (const b of $$('[data-mode]', root)) {
      b.disabled = false;
      pressed(b, b.dataset.mode === mode);
    }
    pic.setAttribute(
      'aria-label',
      DB[k].title + ' · ' + $('[data-mode="' + key + '"]', root).textContent + '。' + d.look
    );
    showDots();
  }
  for (const b of $$('[data-mode]', root))
    b.onclick = () => {
      draw(b.dataset.mode);
      pic.scrollIntoView({ block: 'nearest' });
    };
  draw('color');
  pic.hidden = false;
  $('.standin', root).hidden = true;
}
Object.assign(actions, {
  learn: (k) => {
    lessonKey = hasLesson(k) ? k : 'pitcher';
    showPage('lesson');
  },
  courseFilter: (label, el) => {
    lessonGroup = label;
    for (const b of $$('.courseFilters button')) pressed(b, b === el);
    $('#classCards').innerHTML = lessonCards();
  },
  fieldTip: (_, b) => {
    const hint = $('#fieldHint');
    hint.hidden = !hint.hidden;
    b.setAttribute('aria-expanded', String(!hint.hidden));
    b.textContent = b.textContent.slice(0, -1) + (hint.hidden ? '＋' : '−');
    if (!hint.hidden) hint.scrollIntoView({ block: 'nearest' });
  },
  lessonNote: (k) =>
    noteDialog({
      k,
      title: lessons[k].topic + ' · ' + DB[k].title,
      rect: full,
      reading: k,
      question: lessons[k].title,
    }),
  resumeReading: (k) => {
    if (popup.open) popup.close();
    actions.learn(k);
  },
  reloadCourse: () => showCourse($('.classroom').dataset.focus, view === 'discover'),
  sketch: (k) => {
    sketchKey = ids.includes(k) ? k : 'pitcher';
    showPage('sketch');
  },
  paper: () => showPage('cutout'),
  resumePractice: (id) => practiceRoom.resume(id),
  cutFrom: (k) => {
    practiceRoom.chooseSource(k);
    showPage('cutout');
  },
});
function lessonEntry(k) {
  return hasLesson(k)
    ? btn(
        'learn',
        `<b>${lessons[k].topic}</b><span>${lessons[k].title}</span>${icon('right')}`,
        '',
        k,
        'entryLesson'
      )
    : '';
}
function creativeChoices() {
  return `<div class="creativeChoices">
 ${btn('sketch', windowImage('pitcher', lessonCover('pitcher'), 1.4, true) + `<span><strong>画明度小稿</strong>用三种灰度画出光影${icon('right')}</span>`, '', 'pitcher', 'creativeChoice')}
 ${btn('paper', windowImage('thief', lessonCover('thief'), 1.4, true) + `<span><strong>手裁拼贴</strong>用套索剪下任意轮廓${icon('right')}</span>`, '', '', 'creativeChoice')}
 ${btn('blankDesk', windowImage('wheat', lessonCover('wheat'), 1.4, true) + `<span><strong>自由画板</strong>放图片、取色卡和文字${icon('right')}</span>`, '', '', 'creativeChoice')}</div>`;
}
