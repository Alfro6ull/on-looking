'use strict';
// The gallery and the catalogue share the exact colours, source coordinates,
// saved sets and mix. Do not sample the thumbnail or the similarity index.
const paletteLibrary = window.MuseumInspiration;
const paletteFolder = window.MuseumPaletteFolder;
const holding = (k) => window.MuseumCollection.byId.get(DB[k].hall || k);
const imageOf = (k) => holding(k).photos[0];

function previewStrip(k) {
  const points = window.FIELD_SWATCHES[imageOf(k).key].points;
  return `<button class="previewStrip" data-act="read" data-id="${k}" aria-label="查看${esc(DB[k].title)}的五色色卡">
    ${points.map(([hex]) => `<i style="background:${hex}"></i>`).join('')}</button>`;
}

function galleryLinks(k) {
  const id = encodeURIComponent(holding(k).id);
  return [
    ['gallery', '复古展厅', '&hall=cabinet'],
    ['gallery', '自然手账', '&hall=journal'],
    ['study', '灵感配色', '&photo=1'],
    ['book', '馆藏档案', ''],
  ].map(([route, label, extra]) =>
    `<a href="butterflies.html#${route}?id=${id}${extra}">${label}</a>`
  ).join('');
}

function palettePanel(k) {
  const {modes, real, art} = paletteLibrary;
  const options = (list) => list.map(m => `<option value="${m}">${modes[m]}</option>`).join('');
  return `<section class="holdingPalette" aria-label="灵感配色">
    <div class="swatchHeading"><h2>色卡</h2>
      <select aria-label="切换配色方案" id="swatchMode">
        <option value="samples">原图五色</option>
        <optgroup label="原色搭配">${options(real)}</optgroup>
        <optgroup label="艺术衍生">${options(art)}</optgroup>
      </select>
    </div>
    <div id="swatches"></div>
    <div id="swatchOrigin" aria-live="polite"></div>
    <div class="swatchTools">
      <button data-act="keepSet"></button>
      <button data-act="copySet">复制配色</button>
      <button data-act="trySet">作品试色</button>
      <button data-act="similarSet">找相似</button>
      <button data-act="toLoom">制纹样</button>
    </div>
  </section>`;
}

function currentSet() {
  const mode = $('#swatchMode').value;
  const key = imageOf(readingKey).key;
  if (mode !== 'samples') return paletteLibrary.palette(key, mode);
  const colors = window.FIELD_SWATCHES[key].points.map(([hex, x, y]) =>
    ({hex, x, y, photoKey:key, mode:'native', weight:20}));
  return { key, colors, mode, title:'原图五色', original:true };
}

function syncSwatches() {
  if (!$('#swatchMode')) return;
  const {colors} = currentSet();
  const saved = paletteFolder.contains(colors);
  $('[data-act=keepSet]').textContent = saved ? '已收藏 · 查看' : '收藏整套';
  for (const b of $$('[data-act=addSwatch]')) {
    const color = colors[Number(b.dataset.id)];
    const mixed = paletteFolder.inMix(color);
    b.textContent = mixed ? '✓' : '＋';
    b.setAttribute('aria-label', color.hex + (mixed ? ' 已加入，查看配色夹' : ' 加入自由拼色'));
  }
}
document.addEventListener('palettechange', syncSwatches);

const pinTracker = new ResizeObserver(placeColorPin);
function placeColorPin() {
  const pin = $('#samplePin');
  if (!pin || pin.hidden) return;
  const im = $('.whole img');
  const {displayWidth:w, displayHeight:h} = imageOf(readingKey);
  const scale = Math.min(im.clientWidth / w, im.clientHeight / h);
  pin.style.left = (im.clientWidth / 2 + (Number(pin.dataset.x) + .5 - w / 2) * scale) + 'px';
  pin.style.top = (im.clientHeight / 2 + (Number(pin.dataset.y) + .5 - h / 2) * scale) + 'px';
}

function renderSwatches(k) {
  const selector = $('#swatchMode');
  selector.onchange = () => renderSwatches(k);
  const {colors, original, mode} = currentSet();
  const roles = ['主色', '辅色', '点缀'];
  $('#samplePin').hidden = true;
  pinTracker.disconnect();
  pinTracker.observe($('.whole img'));
  $('#swatches').innerHTML = colors.map(({hex, weight, added}, i) =>
    `<div>
      <button class="traceSwatch" data-act="traceSwatch" data-id="${i}" style="background:${hex}"
        aria-label="${added ? '查看创作加色' : '定位取色点'} ${hex}" aria-pressed="false">
        ${mode === 'samples' ? '' : `<span style="color:${window.MuseumColors.ink(hex)}">${added ? '加色' : roles[i]} ${weight}%</span>`}
      </button>
      <button class="hexCopy" data-act="copySwatch" data-id="${i}" aria-label="复制 ${hex}">${hex}</button>
      <button data-act="addSwatch" data-id="${i}"></button>
    </div>`).join('');
  $('#swatchOrigin').textContent = mode === 'samples'
    ? '点色块看取色位置，点色值复制，＋ 加入自由拼色。'
    : (original ? '取自原图' : '艺术衍生') + ' · 百分比为建议用量。';
  syncSwatches();
}

Object.assign(actions, {
  traceSwatch: (i, el) => {
    if (el.getAttribute('aria-pressed') === 'true') return renderSwatches(readingKey);
    const {colors, original} = currentSet();
    const {x, y, added, hex} = colors[i];
    for (const button of $$('.traceSwatch')) button.setAttribute('aria-pressed', String(button === el));
    const pin = $('#samplePin');
    pin.hidden = Boolean(added);
    if (added) {
      $('#swatchOrigin').textContent = `${hex} 是创作加色，在原图中没有取样点。`;
      return;
    }
    pin.dataset.x = x;
    pin.dataset.y = y;
    const raw = window.FIELD_SWATCHES[imageOf(readingKey).key].points.find(([,a,b]) => a === x && b === y);
    pin.style.background = raw[0];
    placeColorPin();
    $('#swatchOrigin').textContent = (original ? '原图取色 ' : '衍生自原色 ') + raw[0] + `　取样点 (${x}, ${y})`;
    if (pin.getBoundingClientRect().top < 0) pin.scrollIntoView({block:'center'});
  },
  copySwatch: (i) => paletteFolder.copy(currentSet().colors[i].hex),
  addSwatch: (i) => paletteFolder.add(currentSet().colors[i]),
  copySet: () => paletteFolder.copySet(currentSet().colors),
  keepSet: () => {
    const {title, colors} = currentSet();
    paletteFolder.save(colors, DB[readingKey].title + ' · ' + title);
  },
  trySet: () => {
    const set = currentSet();
    if (set.mode === 'samples') window.MuseumStudio.custom({colors:set.colors, name:DB[readingKey].title});
    else window.MuseumStudio.open(set.key, set.mode);
  },
  similarSet: () => {
    const set = currentSet();
    window.MuseumFinder.similar(set.mode === 'samples' ? paletteLibrary.palette(set.key) : set);
  },
  toLoom: () => {
    const {key, colors} = currentSet();
    window.MuseumLoom.open({key, colors});
  },
  mixPick: () => {
    const point = lens.picks.at(-1);
    if (!point) return;
    const {key, displayWidth:w, displayHeight:h} = imageOf(lens.k);
    const color = {photoKey:key, mode:'manual', hex:point.hex, weight:10,
      x:Math.min(w-1, Math.floor(point.x*w)), y:Math.min(h-1, Math.floor(point.y*h))};
    if (paletteFolder.inMix(color)) return paletteFolder.open();
    paletteFolder.add(color, true);
    $('[data-act=mixPick]').textContent = '已加入 · 查看配色夹';
  },
});
