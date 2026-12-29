'use strict';
// The gallery and the catalogue share the exact colours, source coordinates,
// saved sets and mix. Do not sample the thumbnail or the similarity index.
const paletteFolder = window.MuseumPaletteFolder;
const holding = (k) => window.MuseumCollection.byId.get(DB[k].hall || k);
const imageOf = (k) => holding(k).photos[0];

function previewStrip(k) {
  const colors = window.MuseumPicker.preview(imageOf(k).key);
  // Hard stops keep the exact sampled colours without an element per swatch.
  const stops = colors.map((hex, i) => `${hex} ${100*i/colors.length}% ${100*(i+1)/colors.length}%`);
  return `<button class="previewStrip" data-act="read" data-tab="colors" data-id="${k}" aria-label="查看${esc(DB[k].title)}的原图取色，共 ${colors.length} 色"
    style="background-image:linear-gradient(to right,${stops.join(',')})"></button>`;
}

Object.assign(actions, {
  lockPick: () => {
    const point=lens.picks.at(-1);
    if(!point)return;
    const {key,displayWidth:w,displayHeight:h}=lens.photo;
    viewer.addEventListener('close',()=>{
      if(MuseumPalette.study()?.key!==key)return;
      $('#itemTab-colors').click();
      MuseumPalette.edit();
      MuseumPalette.manual(Math.min(w-1,Math.floor(point.x*w)),Math.min(h-1,Math.floor(point.y*h)),point.hex);
    },{once:true});
    dismissViewer();
  },
  mixPick: () => {
    const point = lens.picks.at(-1);
    if (!point) return;
    const {key, displayWidth:w, displayHeight:h} = lens.photo;
    const color = {photoKey:key, mode:'manual', hex:point.hex, weight:10,
      x:Math.min(w-1, Math.floor(point.x*w)), y:Math.min(h-1, Math.floor(point.y*h))};
    if (paletteFolder.inMix(color)) return paletteFolder.open();
    paletteFolder.add(color, true);
    $('[data-act=mixPick]').textContent = '已选 · 搭配颜色';
  },
});
