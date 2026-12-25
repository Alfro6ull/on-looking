// Run with Node.js. Tests both the data contract and the interactive model.
const assert = require("node:assert/strict");
global.window={};
require("../palette-colors.js");
require("../looking/color-studies.js");
require("../looking/picker-samples.js");
require("../picker.js");
const {extract}=window.MuseumPicker;
const histograms=window.PICKER_SAMPLES;
assert.deepEqual(Object.keys(histograms).sort(),Object.keys(window.COLOR_STUDIES).sort());
const counts={};
let checked=0;
for (const key of Object.keys(histograms)) {
  const bytes=Buffer.from(histograms[key],"base64");
  assert.equal(bytes.length%11,0);
  const pixels=new Set();
  for (let i=0;i<bytes.length;i+=11) {
    const hex="#"+bytes.subarray(i,i+3).toString("hex").toUpperCase();
    pixels.add([hex,bytes.readUInt16BE(i+3),bytes.readUInt16BE(i+5)].join(","));
    assert.ok(bytes.readUIntBE(i+7,3)>0);
  }
  const auto=extract(key);
  counts[auto.ideal]=(counts[auto.ideal]||0)+1;
  assert.equal(auto.ideal,auto.colors.length);
  assert.deepEqual(window.MuseumPicker.preview(key),auto.colors.map(c=>c.hex));
  let before=[];
  for (let n=1;n<=8;n++) {
    const {colors,share}=extract(key,n);
    assert.equal(colors.length,n);
    assert.equal(new Set(colors.map(p=>p.hex)).size,n);
    assert.ok(Math.abs(share.reduce((a,b)=>a+b,0)-1)<1e-9);
    assert.equal(colors.reduce((v,c)=>v+c.weight,0),100);
    for (const [i,c] of colors.entries()) {
      assert.ok(pixels.has([c.hex,c.x,c.y].join(",")));
      assert.ok(Number.isInteger(c.weight)&&c.weight>=1);
      if (i<n-1) assert.equal(c.hex,before[i].hex,"Changing the count replaced a swatch");
    }
    before=colors;
    checked++;
  }
  const pins=[before[6],before[3]];
  assert.deepEqual(extract(key,2,pins).colors.map(c=>c.hex).sort(),pins.map(c=>c.hex).sort());
  const seed={...before[5],anchor:true,manual:true};
  const res=extract(key,5,[seed]).colors;
  assert.equal(res[0].hex,seed.hex);
  assert.equal(res.length,5);
  assert.equal(new Set(res.map(c=>c.hex)).size,5);
  assert.equal(res.reduce((v,c)=>v+c.weight,0),100);
}
console.log("PASS",checked,"extractions, observed shares, integer recommendations, pin retention and exact pixel references. Automatic sizes",counts);
