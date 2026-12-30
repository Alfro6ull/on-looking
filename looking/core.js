'use strict';
const $ = (s, el = document) => el.querySelector(s),
  $$ = (s, el = document) => [...el.querySelectorAll(s)],
  main = $('#main'),
  viewer = $('#viewer'),
  popup = $('#popup');
const cut = (n, a, b) => Math.max(a, Math.min(b, n)),
  esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    ),
  u2 = (n) => String(n).padStart(2, '0');
const paths = {
  left: 'M22 12H2m5-5-5 5 5 5',
  right: 'M2 12h20m-5-5 5 5-5 5',
  down: 'M3 8l9 9 9-9',
  plus: 'M12 3v18M3 12h18',
  minus: 'M3 12h18',
  close: 'M4 4l16 16m0-16L4 20',
  zoom: 'M16 16l5 5 M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0',
  book: 'M5.5 3h13v18L12 16.5 5.5 21z',
  arrow: 'M5 19 19 5M5 5h14v14',
  shuffle: 'M1 4h7l7 6m4 4 6 6h8m-3-3 3 3-3 3M1 20h7L24 4h9m-3-3 3 3-3 3',
  crop: 'M2 6h16v16M6 2v16h16',
  lasso: 'M7 16C1 14 1 6 8 4c5-2 13 0 13 6 0 5-6 8-11 7M10 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm-2 2.5c1 3 7 2.5 8-1',
  move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  eyedrop: 'm13 6 5 5m-6-6 7 7m-3-3 5-5-1-1-5 5m-2-1L4 16l-1 5 5-1 9-9',
  check: 'M3 12l6 6L21 5',
  undo: 'M3 9h12a6 6 0 0 1 0 12h-4M8 4 3 9l5 5',
  redo: 'M21 9H9a6 6 0 0 0 0 12h4M16 4l5 5-5 5',
  save: 'M12 2v14m-5-5 5 5 5-5M3 16v5h18v-5',
  note: 'M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4',
  remove: 'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  copy: 'M8 8h12v13H8zM4 17V3h12',
  up: 'M4 11l8-8 8 8M12 3v16M3 21h18',
  back: 'M4 13l8 8 8-8M12 21V5M3 3h18',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
};
function icon(k) {
  return `<svg aria-hidden="true" viewBox="0 0 ${k === 'shuffle' ? 34 : 24} 24" fill="none" stroke="currentColor" stroke-width="${['left', 'right'].includes(k) ? 1.13 : 1.56}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
}

function btn(act, label, glyph = '', id = '', cls = 'action line', attr = '') {
  return `<button class="${cls}" data-act="${act}" data-id="${esc(id)}" ${attr}>${glyph ? icon(glyph) : ''}${label}</button>`;
}
function ib(act, label, glyph, id = '', cls = 'icon', attr = '') {
  return btn(act, '', glyph, id, cls, `title="${esc(label)}" aria-label="${esc(label)}" ${attr}`);
}
function link(url, title) {
  return `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(title)}</a>`;
}
const images = {},
  actions = {},
  full = [0, 0, 1, 1];
let routing = false,
  view = 'catalog',
  query = '',
  category = '全部',
  persistOK = true;

let toastId;
function loadError(error) {
  console.warn('观物', error);
  toast('未能载入图像，请检查连接后重试');
}
function toast(s) {
  let el = viewer.open ? $('.viewerToast') : $('#live');
  clearTimeout(toastId);
  $('#live').textContent = '';
  el.textContent = s;
  toastId = setTimeout(() => (el.textContent = ''), 2300);
}
// Alternate photographs belong to their holding. Cache pixels per photo
// without adding another catalogue row, favourite or search result.
const alternatePhotos = new Map();
for (const k of ids) {
  const d = DB[k];
  const record = MuseumCollection.byId.get(d.hall || k);
  for (const p of record.photos.slice(1)) {
    if (!p.hasImage) continue;
    alternatePhotos.set(p.key, {
      ...d, owner:k, src:p.src, thumb:p.src, width:p.displayWidth, height:p.displayHeight,
      original:p.originalURL, sourceTitle:p.title, credit:p.credit, proof:p.evidence,
      url:p.source || d.url, license:p.license, licenseURL:p.licenseURL, check:p.conditions,
    });
  }
}
const imageKey = (k, photoKey) => alternatePhotos.get(photoKey)?.owner === k ? photoKey : k;
const imageAsset = key => alternatePhotos.get(key) || DB[key];

function getImage(k) {
  if (!images[k] || (images[k].complete && !images[k].naturalWidth)) {
    let im = new Image();
    im.src = imageAsset(k).src;
    images[k] = im;
  }
  return images[k];
}
function ratio(k) {
  const image = imageAsset(k);
  return image.width / image.height;
}
async function ready(k) {
  const im = getImage(k);
  if (!im.complete || !im.naturalWidth) await im.decode();
  return im;
}
// An optional fourth value anchors the top edge on images with printed labels.
function box(k, fr, aspect) {
  let [cx, cy, width, top] = fr || imageAsset(k).fr,
    r = ratio(k) / aspect,
    w = Math.min(width, 1, 1 / r),
    h = w * r;
  return [cut(cx - w / 2, 0, 1 - w), cut(top ?? cy - h / 2, 0, 1 - h), w, h];
}
function paint(ctx, k, rect, x, y, w, h, im = getImage(k)) {
  let iw = im.naturalWidth,
    ih = im.naturalHeight;
  if (!iw) return;
  const [a, b, c, d] = rect;
  ctx.drawImage(im, a * iw, b * ih, c * iw, d * ih, x, y, w, h);
}
function canvasFit(c, cap = 2) {
  let d = Math.min(window.devicePixelRatio || 1, cap),
    w = c.clientWidth,
    h = c.clientHeight;
  if (!w || !h) return null;
  let W = Math.round(w * d),
    H = Math.round(h * d);
  if (c.width !== W) c.width = W;
  if (c.height !== H) c.height = H;
  const ctx = c.getContext('2d');
  ctx.setTransform(W / w, 0, 0, H / h, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  return { ctx, w, h };
}
const previews = {};
async function thumbnail(k) {
  let im = previews[k];
  if (!im || (im.complete && !im.naturalWidth)) {
    im = new Image();
    im.src = imageAsset(k).thumb;
    previews[k] = im;
  }
  if (!im.complete || !im.naturalWidth) await im.decode();
  return im;
}
const pages = {
  catalog: () => showCatalog(),
  entry: () => MuseumHall.render(),
  gallery: () => MuseumHall.render(),
  palettes: () => showPalettes(),
  favorites: () => showFavorites(),
  revisit: () => showRevisit(),
};
function showPage(next = 'catalog', top = true, itemOptions) {
  if (!routing) rememberPage();
  view = Object.hasOwn(pages, next) ? next : 'catalog';
  if (view === 'catalog' && !routing && query.trim() && !colorResults.active()) colorResults.prepare();
  if (!routing) storeRoute(false, itemOptions);
  clearTimeout(toastId);
  $('#live').textContent = '';
  const onWall = view === 'gallery' || view === 'entry';
  const section = view === 'revisit' ? 'favorites' : view;
  for (const el of $$('.site-tools [data-act=visit]')) {
    if (el.dataset.id === section) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  }
  document.body.classList.toggle('light', !onWall);
  document.body.dataset.page = view;
  main.hidden = onWall;
  if (onWall) {
    main.replaceChildren();
  } else {
    MuseumHall.leave();
    main.className = 'wrap ' + view;
  }
  pages[view]();
  syncBrowse();
  if (top && !onWall) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}
document.addEventListener('click', (e) => {
  let el = e.target.closest('button[data-act]');
  if (!el || el.disabled || !saved) return;
  let fn = actions[el.dataset.act];
  if (fn) Promise.resolve(fn(el.dataset.id, el, e)).catch(loadError);
});
function randomEntry() {
  const group = matches();
  if (!group.length) return toast('清空筛选后再试试');
  actions.read(group[Math.floor(Math.random() * group.length)]);
}
Object.assign(actions, {
  go: (id) => { if (id === 'catalog') { query = ''; category = '全部'; } showPage(id); },
  shuffle: randomEntry,
  closePopup: dismissPopup,
});
function dismissPopup() {
  if (history.state?.candidates) history.back();
  else popup.close();
}
popup.oncancel = (e) => {
  e.preventDefault();
  dismissPopup();
};
function modal(title, body) {
  popup.innerHTML = `<div class="modalTitle"><h2 id="popupTitle">${title}</h2>${ib('closePopup', '关闭', 'close')}</div>${body}`;
  popup.showModal();
}
