// Run with Node.js after rebuilding data/motifs.js. No browser required.
const assert = require("node:assert/strict");
global.window = {};
require("../data/catalog.js");
require("../data/wing-colors.js");
require("../color-directory.js");
require("../journal/swatches.js");
require("../palette-colors.js");
require("../looking/color-studies.js");
require("../looking/picker-samples.js");
require("../picker.js");
require("../inspiration.js");
require("../data/motifs.js");
const approved = require("./approved-photos.json");
const photos = window.MUSEUM_DATA.records.flatMap(r=>r.photos);
const index = new Map(photos.map(p=>[p.key,p]));
window.MuseumPaletteFolder = {
  info: key=>({name:index.get(key).title,view:index.get(key).view}),
  validColors: cs=>cs.every(c=>Number.isInteger(c.weight)&&c.weight>0&&c.weight<=100&&
    (c.added || (c.x>=0 && c.x<index.get(c.photoKey).displayWidth && c.y>=0 && c.y<index.get(c.photoKey).displayHeight)))
};
require("../motif-library.js");
require("../motif-patterns.js");
const M=window.MuseumMaterials, P=window.MuseumPatterns;
const lib=M.library, preset=M.preset();
const {records,galleryOrder}=window.MUSEUM_DATA;
const displayed=records.filter(r=>r.photos.some(p=>p.hasImage));
assert.equal(new Set(records.map(r=>r.id)).size,records.length);
assert.deepEqual([...galleryOrder].sort(),displayed.map(r=>r.id).sort());
assert.deepEqual(Object.keys(window.VERIFIED_WING_COLORS).sort(),[...lib.keys()].sort());
const arrivals=records.filter(r=>r.batch==="2026-12-20");
assert.equal(arrivals.length,70);
assert.equal(new Set(arrivals.map(r=>r.accession)).size,70);
const batch=arrivals.flatMap(r=>r.photos);
assert.equal(batch.length,105);
assert.equal(new Set(batch.map(p=>p.originalURL)).size,105);
for(const p of batch) {
  const material=lib.get(p.key);
  assert.equal(material?.tier,0,p.key);
  assert.ok(material.query.includes("2026-12-20"));
  assert.ok(window.VERIFIED_WING_COLORS[p.key].length);
}
assert.equal([...lib.values()].filter(item=>item.query.includes("88蝶")).length,2);
assert.equal(M.tierOf(preset),0);
assert.deepEqual(M.tiers.map(t=>approved[t].length),[187,191,84]);
assert.equal(lib.size,462);
assert.deepEqual([...lib.keys()].sort(),Object.values(approved).flat().sort());
assert.deepEqual(Object.keys(window.MUSEUM_MOTIFS).sort(),[...lib.keys()].sort());
assert.equal(photos.filter(p=>!p.hasImage).length,3);
const xy=pair=>pair.length===2&&pair.every(v=>Number.isInteger(v)&&v>=0&&v<=200);
let n=0;
for (const {key,photo:p,tier,data} of lib.values()) {
  assert.ok(approved[p.license].includes(key) && data.license===tier);
  assert.ok(data.outline.length>8 && data.outline.every(xy),key+" outline");
  assert.ok(data.veins.length>0&&data.veins.every(line=>line.length===2&&line.every(xy)),key+" segments");
  assert.ok(data.spots.length>=4 && data.spots.every(([x,y,r])=>
    x>=0&&x<p.displayWidth&&y>=0&&y<p.displayHeight&&r>0),key+" spots");
  for (const mode of M.modes) {
    const colors=window.MuseumInspiration.palette(key,mode).colors;
    assert.ok(colors.every(M.legalColor),key+" "+mode);
    for(const size of [1,2,3]){
      const parts=M.palette(colors.slice(0,size));
      assert.ok(parts.every(M.legalColor));
      assert.deepEqual(parts,colors.slice(0,size));
      assert.ok(M.valid({...preset,colors:parts}));
    }
    const recipe={...preset,colors,shape:key,motif:key};
    assert.equal(M.tierOf(recipe),tier);
    assert.equal(M.sources(recipe).length,1);
    assert.equal(M.encode(M.decode(M.encode(recipe))),M.encode(recipe));
    const note=M.attribution(recipe);
    for (const text of [p.credit,p.source,p.licenseURL,p.license,"取色、取形、取纹"])assert.ok(note.includes(text));
    n++;
  }
}
const mixed={...preset,shape:approved[M.tiers[1]][0],motif:approved[M.tiers[2]][0]};
assert.equal(M.tierOf(mixed),2);
const repaint={...preset,colors:[{hex:"#656465",mode:"adjusted",weight:30,photoKey:mixed.motif},...preset.colors.slice(1)]};
assert.equal(M.tierOf(M.decode(M.encode(repaint))),2);
const eight={...preset,colors:[...preset.colors,...[1,2,3,4].map(weight=>({mode:"custom",hex:"#F120A"+weight,weight})),repaint.colors[0]]};
assert.deepEqual(M.decode(M.encode(eight)).colors,eight.colors);
assert.equal(M.tierOf(eight),2);
assert.ok(M.attribution(eight).includes(M.library.get(mixed.motif).photo.source));
for(const weight of [0,-1,101,NaN,undefined,1.3]){
  assert.throws(()=>M.encode({...eight,colors:[...eight.colors.slice(0,7),{...eight.colors[7],weight}]}));
}
assert.throws(()=>M.palette([]));
assert.throws(()=>M.palette([...eight.colors,eight.colors[0]]));
assert.throws(()=>M.palette([...eight.colors.slice(0,7),{...eight.colors[7],photoKey:"unknown"}]));
assert.ok(!M.legalColor({mode:"custom",hex:"#FFFFFF",photoKey:mixed.motif}));
assert.equal(M.sources(mixed).length,3);
assert.ok(M.attribution(mixed).includes("Adapted artwork"));
for(const p of photos.filter(p=>!p.hasImage)){
  assert.ok(!lib.has(p.key));
  for(const slot of ["shape","motif"]) {
    const bad={...preset,[slot]:p.key};
    assert.throws(()=>M.attribution(bad));
    assert.throws(()=>P.compose(bad));
    assert.throws(()=>M.encode(bad));
  }
  const raw=JSON.parse(atob(M.encode(preset).replaceAll("-","+").replaceAll("_","/")));
  for(const value of [1,2,3]){
    const changed=structuredClone(raw);
    if(value===3)changed[3][0][0]=p.key;else changed[value]=p.key;
    assert.equal(M.decode(Buffer.from(JSON.stringify(changed)).toString("base64url")),null);
  }
}
for(const bad of [null, "", "x".repeat(2500), "<img>", "YWJj"])assert.equal(M.decode(bad),null);
for(const style of Object.keys(M.styles)){
  const render = patch=>{
    const r={...preset,style,...patch},tile=P.compose(r);
    const svg=P.svg(r,tile,{credit:M.attribution(r),unit:true});
    assert.ok(!/NaN|Infinity|undefined|<image/.test(svg));
    assert.ok(svg.includes("<path")&&svg.includes("<desc>"));
    return JSON.stringify(tile);
  };
  const expected=render({});
  for(const patch of [{seed:1},{feature:"lines"},{feature:"patch"},{shape:mixed.shape},{motif:mixed.motif},{colors:[...preset.colors].reverse()}])
    assert.ok(render(patch)!==expected,style+" ignores "+Object.keys(patch)[0]);
}
console.log("PASS",lib.size,"approved photos,",n,"palettes, 3 blocked images, attributions, links and all 6 designs");
