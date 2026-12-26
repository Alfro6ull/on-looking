// Whole-catalogue invariants for the live picker, independently of the static triples.
const assert = require("node:assert/strict");
global.window = {};
for (const f of ["palette-colors","looking/color-studies","looking/picker-samples","picker","palette-styles"]) require("../"+f+".js");
const {MuseumPicker: picker, MuseumStyles: styles, MuseumColors: colors} = window;
let total=0, locked=0, full=0;
for(const [key,study] of Object.entries(window.COLOR_STUDIES)){
  const photo={key,displayWidth:100000,displayHeight:100000};
  for(let n=1;n<=8;n++){
    const initial=picker.extract(key,n);
    const pinned=picker.extract(key,n,[initial.colors[n-1],...(n>3?[initial.colors[1]]:[])]);
    for (const raw of [initial,pinned]) {
      const before=structuredClone(raw);
      for(const style of styles.keys.slice(1)){
        const out=styles.derive(raw,style,n);
        const result=out.colors;
        assert.equal(result.length,n);
        assert.equal(new Set(result.map(c=>c.hex)).size,n);
        assert.equal(result.reduce((s,c)=>s+c.weight,0),100);
        if (raw.colors.every(c=>c.pin)) {
          assert.deepEqual(raw.colors,result.map(({plan,...c})=>c));
          assert.equal(out.style,"original");
          full++;
        } else {
          assert.equal(out.share,undefined);
          assert.equal(out.style,style);
        }
        const setup=styles.read(result[0].plan,photo);
        assert.equal(setup.style,style);
        assert.deepEqual(styles.replay(photo,setup),out);
        for(let i=0;i<n;i++){
          const c=result[i], orig=raw.colors[i];
          if(orig.pin){assert.equal(c.hex,orig.hex);locked++}
          else if(study.tonal)assert(colors.oklch(c.hex)[1]<.048);
          assert.ok(Number.isInteger(c.weight)&&c.weight>0);
          assert.equal(c.x,orig.x);
          assert.equal(c.y,orig.y);
          assert.match(c.hex,/^#[0-9A-F]{6}$/);
          if(out.style!=="original")assert.equal(c.referenceHex,orig.hex);
        }
        total++;
      }
      const reset=styles.derive(raw,"original",n);
      assert.deepEqual(reset.colors.map(({plan,...c})=>c),before.colors);
      assert.deepEqual(styles.replay(photo,styles.read(reset.colors[0].plan,photo)),reset);
      assert.deepEqual(raw,before);
    }
  }
}
console.log("PASS",total,"style cases,",locked,"unchanged pins,",full,"all locked, unique colours, 100% totals, replay and reset");
