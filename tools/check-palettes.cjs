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

require("../looking/color-studies.js");
require("../looking/picker-samples.js");
require("../picker.js");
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
        if (p.source!=="算法配色") {
          const point = samples[c.photoKey].points.find(([,x,y])=>x===c.x && y===c.y);
          assert.ok(point,"Missing journal reference "+p.id);
          assert.equal(c.referenceHex || c.hex,point[0]);
        }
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
const filters = {place:new Set(["雨后苔林"]),mood:new Set(["清冷"]),tone:new Set(["低饱和"])};
assert.deepEqual(lib.missing(mist,filters),[]);
filters.mood.add("热烈");
assert.deepEqual(lib.missing(mist,filters),[]);
assert.ok(!("style" in lib.groups));
assert.ok(!("style" in mist.tags));
assert.ok(!lib.palette(bird,"native").tags.hue.includes("橘红"));
assert.ok(mist.tags.hue.includes("橘红"));
const sides = ["a9bb2a9e164aaf512b7f","d50255879852a1f8d502"].map(k=>lib.palette(k,"native"));
const test = {place:new Set(["秋日林间"]),hue:new Set(["蓝"])};
assert.ok(sides.every(p=>lib.missing(p,test).length===1));
assert.ok(all.every(p=>lib.missing(p,{tone:new Set(["不存在的标签"])}).length));
console.log("Verified",all.length,"schemes, unique treatments, references, palette filters and artistic additions.");


// Validate provenance for every subject, including paintings and natural specimens.
require("../looking/collection-swatches.js");
const sourceTotals = {};
let picked = 0, restrained = 0;
function lab(hex) {
  const [l,c,h] = window.MuseumColors.oklch(hex);
  return [l,c*Math.cos(h),c*Math.sin(h)];
}
for (const [key, samples] of Object.entries(window.FIELD_SWATCHES)) {
  if (samples.picked) picked++;
  const raw = window.MuseumPicker.extract(key,3).colors;
  for (const mode of Object.keys(lib.modes)) {
    const p = lib.palette(key,mode);
    sourceTotals[p.source] = (sourceTotals[p.source] || 0) + 1;
    assert.equal(p.original, p.source === "原图取色");
    if (p.original) {
      assert.deepEqual(p.colors.map(c => c.hex).sort(), samples.points.slice(0,3).map(([hex])=>hex).sort());
    } else if (p.source==="算法配色") {
      assert.equal(p.colors.reduce((s,c)=>s+c.weight,0),100);
      assert.equal(p.colors.filter(c=>c.added).length,highlight.includes(mode) ? 1 : 0);
      for (const [i,c] of p.colors.entries()) {
        if (c.added) {
          assert.ok(c.x===undefined && c.y===undefined && !c.referenceHex);
        } else {
          assert.ok(raw.some(r=>r.x===c.x && r.y===c.y && r.hex===c.referenceHex),"Lost source "+p.id);
        }
        const [l,a,b] = lab(c.hex);
        for (const other of p.colors.slice(0,i)) {
          const [x,y,z] = lab(other.hex);
          assert.ok(Math.hypot(l-x,a-y,b-z)>=.05,"Similar pairs "+p.id);
        }
        if (window.COLOR_STUDIES[key].tonal) {
          assert.ok(Math.hypot(a,b)<.046,"Saturated accent on tonal image "+p.id);
        }
      }
      if (window.COLOR_STUDIES[key].tonal) restrained++;
    }
  }
}
assert.equal(picked,23);
assert.equal(restrained,450);
console.log("Verified",restrained,"low-chroma alternatives on tonal photographs");
assert.deepEqual(sourceTotals, {"原图取色":2955, "算法配色":4910, "手调配色":15});
const blue = lib.palette("a9bb2a9e164aaf512b7f","mist");
assert.equal(blue.source,"手调配色");
assert.equal(blue.colors[1].hex,"#22437A");
console.log("Verified", picked, "handpicked photos and palette sources", sourceTotals);

// Exercise the actual public options. Only some photographs have a distinct
// detail, and derived palettes must never claim to measure invented pixels.
const ratios = window.MuseumRatios;
const splits = new Map();
let measuredTotal = 0, styledTotal = 0;
for (const [key, study] of Object.entries(window.COLOR_STUDIES)) {
  const {counts} = study;
  assert.equal(ratios.sum(counts.native),ratios.sum(counts.subject));
  assert.equal(ratios.sum(counts.journal),ratios.sum(counts.subject));
  assert.equal(!!counts.detail,!!study.detail);
  if (counts.detail) assert.ok(ratios.sum(counts.detail)<=ratios.sum(counts.subject));
  for (const mode of [...lib.options(key),"journal"]) {
    const {colors,share} = mode==="journal" ? lib.measured(key,mode) : lib.palette(key,mode);
    const weights = ratios.weights(colors);
    assert.equal(weights.length,mode==="journal"?5:3);
    assert.ok(weights.every(n=>Number.isInteger(n) && n>0));
    assert.equal(ratios.sum(weights),100);
    if (counts[mode]) {
      assert.ok(counts[mode].every(n=>Number.isInteger(n) && n>0));
      assert.deepEqual(share,ratios.fractions(counts[mode]));
      assert.deepEqual(weights,ratios.suggested(share));
      if (mode!=="journal") measuredTotal++;
    } else {
      assert.equal(share,undefined);
      styledTotal++;
    }
    if (!splits.has(mode)) splits.set(mode,new Set());
    splits.get(mode).add(weights.join());
  }
}
assert.equal(measuredTotal,2527);
assert.equal(styledTotal,4925);
for (const [mode,variants] of splits) assert.ok(variants.size>50,"Repeated fixed ratios for "+mode);
assert.equal(ratios.formatShare(.0007),"<0.1%");
assert.equal(ratios.formatShare(1/160),"0.6%");
assert.deepEqual(ratios.suggested([1]),[100]);
assert.ok(ratios.suggested([.95,.05])[1]>5);
console.log("Verified",measuredTotal,"measured and",styledTotal,"styled palettes. Distinct ratios:",
  Object.fromEntries([...splits].map(([mode,variants])=>[mode,variants.size])));

// Pinned recommendations and the source detail page must use the same three
// points, even if the journal displays them in a different order.
const journal = lib.measured(bird,"journal").colors;
const anchors = [journal[4],journal[1],journal[3]].map(c=>({...c,anchor:true}));
const picker = window.MuseumPicker;
assert.deepEqual(picker.pinnedShare(bird,anchors),picker.extract(bird,3,anchors).share);
require("../color-loans.js");
for (const [a,b] of [[1,1],[1,99],[50,50],[100,100]]) {
  const mix = [{...anchors[0],weight:a},{...anchors[1],weight:b}];
  const add = share=>window.MuseumLoans.withSuggestion(mix,mix,{candidate:anchors[2],share});
  const light = add([.6,.39,.01]), heavy = add([.01,.01,.98]);
  for (const result of [light,heavy]) {
    assert.equal(result[0].weight*b,result[1].weight*a);
    assert.ok(result.every(c=>Number.isInteger(c.weight) && c.weight>=1 && c.weight<=100));
  }
  assert.ok(heavy[2].weight>light[2].weight);
  assert.deepEqual(ratios.weights(mix),[a,b]);
}
