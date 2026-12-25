// Run with Node.js after rebuilding journal/swatches.js. No dependencies.
const assert = require("node:assert/strict");
global.window = {};
require("../data/catalog.js");
require("../journal/swatches.js");
require("../palette-colors.js");

const photos = window.MUSEUM_DATA.records.flatMap(r => r.photos).filter(p => p.hasImage);
const samples = window.FIELD_SWATCHES;
const modes = ["native", "muted", "vintage"];
assert.equal(Object.keys(samples).length, photos.length);
for (const photo of photos) {
  const {points, weights, crop} = samples[photo.key];
  assert.equal(Boolean(crop), Boolean(photo.wallCropped));
  const [l, t, r, b] = crop || [0, 0, 1, 1];
  assert.equal(points.length, 5);
  assert.equal(new Set(points.map(p => p[0])).size, 5);
  for (const [hex, x, y] of points) {
    assert.match(hex, /^#[0-9A-F]{6}$/);
    assert.ok(Number.isInteger(x) && x >= l * photo.displayWidth && x < r * photo.displayWidth);
    assert.ok(Number.isInteger(y) && y >= t * photo.displayHeight && y < b * photo.displayHeight);
  }
  assert.equal(weights.length, 3);
  assert.ok(weights.every(n => Number.isInteger(n) && n > 0));
  assert.equal(weights.reduce((a, b) => a + b, 0), 100);
  const variants = new Set();
  for (const mode of modes) {
    const colors = window.MuseumColors.scheme(photo.key, mode);
    assert.deepEqual(colors.map(c => c.weight), weights);
    assert.equal(new Set(colors.map(c => c.hex)).size, 3);
    colors.forEach(({hex, x, y}, i) => {
      assert.match(hex, /^#[0-9A-F]{6}$/);
      assert.deepEqual([x, y], points[i].slice(1));
      if (mode === "native") assert.equal(hex, points[i][0]);
    });
    variants.add(colors.map(c => c.hex).join(" "));
  }
  assert.equal(variants.size, modes.length, photo.key);
}
console.log("Verified", photos.length, "photos,", photos.length * modes.length, "palettes");

require("../inspiration.js");
const lib = window.MuseumInspiration;
const all = [];
const vocab = {};
const highlight = ["mist","neon","atelier"];
for (const photo of photos) {
  const seen = new Set();
  for (const mode in lib.modes) {
    const p = lib.describe(lib.palette(photo.key,mode));
    assert.equal(p.key,photo.key);
    assert.equal(p.colors.length,3);
    assert.equal(p.colors.reduce((sum,c)=>sum+c.weight,0),100);
    assert.equal(new Set(p.colors.map(c=>c.hex)).size,3);
    seen.add(p.colors.map(c=>c.hex).join());
    assert.equal(p.colors.filter(c=>c.added).length,highlight.includes(mode) ? 1 : 0);
    for (const c of p.colors) {
      assert.match(c.hex,/^#[0-9A-F]{6}$/);
      assert.equal(c.mode,mode);
      assert.equal(c.photoKey,photo.key);
      if (c.added) {
        assert.equal(c.x,undefined);
        assert.equal(c.y,undefined);
      } else {
        const point = samples[c.photoKey].points.find(([,x,y])=>x===c.x && y===c.y);
        assert.ok(point,"Missing reference "+p.id);
        if (p.original) assert.equal(c.hex,point[0]);
      }
    }
    for (const [k,allowed] of Object.entries(lib.groups)) {
      assert.ok(p.tags[k].length);
      for (const tag of p.tags[k]) {
        assert.ok(allowed.includes(tag),tag);
        (vocab[k] ??= new Set()).add(tag);
      }
    }
    assert.equal(lib.distance(p,p),0);
    all.push(p);
  }
  assert.equal(seen.size,Object.keys(lib.modes).length,photo.key);
}
for (const [k,labels] of Object.entries(lib.groups)) assert.deepEqual(vocab[k],new Set(labels));
const bird = "d62d344f324b01b84069";
const mist = lib.palette(bird,"mist");
assert.deepEqual(mist.colors.map(c=>c.hex),["#CFE2C1","#10463F","#F1794E"]);
assert.ok(mist.colors[2].added);
const filters = {place:new Set(["雨后苔林"]),mood:new Set(["清冷"]),style:new Set(["新艺术运动"]),tone:new Set(["低饱和"])};
assert.deepEqual(lib.missing(mist,filters),[]);
filters.mood.add("热烈");
assert.deepEqual(lib.missing(mist,filters),[]);
assert.ok(lib.missing(lib.palette(bird,"native"),filters).includes("style"));
assert.ok(!lib.palette(bird,"native").tags.hue.includes("橘红"));
assert.ok(mist.tags.hue.includes("橘红"));
const sides = ["a9bb2a9e164aaf512b7f","d50255879852a1f8d502"].map(k=>lib.palette(k,"native"));
const test = {place:new Set(["秋日林间"]),hue:new Set(["蓝"])};
assert.ok(sides.every(p=>lib.missing(p,test).length===1));
assert.ok(all.every(p=>lib.missing(p,{style:new Set(["赛博朋克"]),tone:new Set(["低饱和"])}).length));
console.log("Verified",all.length,"schemes, unique treatments, references, palette filters and artistic additions.");


// Validate provenance for every subject, including paintings and natural specimens.
require("../looking/collection-swatches.js");
const sourceTotals = {};
let picked = 0;
for (const [key, samples] of Object.entries(window.FIELD_SWATCHES)) {
  if (samples.picked) picked++;
  for (const mode of Object.keys(lib.modes)) {
    const p = lib.palette(key,mode);
    sourceTotals[p.source] = (sourceTotals[p.source] || 0) + 1;
    assert.equal(p.original, p.source === "原图取色");
    if (p.original) {
      assert.deepEqual(p.colors.map(c => c.hex).sort(), samples.points.slice(0,3).map(([hex])=>hex).sort());
    }
  }
}
assert.equal(picked,23);
assert.deepEqual(sourceTotals, {"原图取色":2955, "算法配色":4910, "手调配色":15});
const blue = lib.palette("a9bb2a9e164aaf512b7f","mist");
assert.equal(blue.source,"手调配色");
assert.equal(blue.colors[1].hex,"#22437A");
console.log("Verified", picked, "handpicked photos and palette sources", sourceTotals);
