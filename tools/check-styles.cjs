// Whole-catalogue invariants for the live picker, independently of the static triples.
const assert = require("node:assert/strict");
global.window = {};
for (const f of ["palette-colors","journal/swatches","looking/collection-swatches","looking/color-studies","looking/picker-samples","looking/detail-samples","picker","palette-styles","inspiration"]) require("../"+f+".js");
const {MuseumPicker: picker, MuseumStyles: styles, MuseumColors: colors} = window;
let total=0, locked=0, full=0, found=0;
for(const [key,study] of Object.entries(window.COLOR_STUDIES)){
  const photo={key,displayWidth:100000,displayHeight:100000};
  assert.equal(!!picker.detail(key),!!study.detail);
  for(const entry of window.MuseumInspiration.browse(key)){
    const setup=styles.read(entry.colors[0].plan,photo);
    assert.equal(setup.n,3);
    assert.equal(setup.scope,entry.mode==="detail"?"detail":"subject");
    assert.equal(setup.style,entry.original?"original":entry.mode);
    assert.deepEqual(styles.replay(photo,setup).colors,entry.colors);
    found++;
  }
  for (const scope of study.detail?["subject","detail"]:["subject"]) for(let n=1;n<=8;n++){
    const initial=picker.extract(key,n,[],scope);
    assert.equal(initial.scope,scope);
    if(scope==="detail"){
      const [l,t,r,b]=picker.detail(key).bounds;
      assert(initial.colors.every(c=>l<=c.x && c.x<r && t<=c.y && c.y<b));
    }
    const pinned=picker.extract(key,n,[initial.colors[n-1],...(n>3?[initial.colors[1]]:[])],scope);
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
        const accent=n>1 && !styles.gray(raw) && ["mist","neon","atelier"].includes(style);
        assert.equal(result.filter(c=>c.added).length,accent?1:0);
        assert.equal(setup.style,style);
        assert.equal(setup.scope,scope);
        assert.deepEqual(styles.replay(photo,setup),out);
        for(let i=0;i<n;i++){
          const c=result[i], orig=raw.colors[i];
          if(orig.pin){assert.equal(c.hex,orig.hex);locked++}
          else if(study.tonal)assert(colors.oklch(c.hex)[1]<.048);
          assert.ok(Number.isInteger(c.weight)&&c.weight>0);
          assert.match(c.hex,/^#[0-9A-F]{6}$/);
          if(out.style==="original")continue;
          assert.equal(c.styleIndex,i);
          if (c.added) {
            assert(!c.pin && !("x" in c || "y" in c || "referenceHex" in c));
          } else {
            const pixels=[...raw.colors,...(scope==="detail"?picker.extract(key,3,[],scope).colors:
              window.MuseumInspiration.palette(key).colors)];
            assert(pixels.some(p=>p.x===c.x && p.y===c.y && p.hex===c.referenceHex));
            if(orig.pin || !accent)assert.deepEqual([c.x,c.y,c.referenceHex],[orig.x,orig.y,orig.hex]);
          }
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
console.log("PASS",found,"editable search previews,",total,"style cases,",locked,"unchanged pins,",full,"all locked, unique colours, 100% totals, replay and reset");
