// Pixel fixtures for hand-drawn regions. These contain no full-picture samples.
const assert = require('node:assert/strict');
global.window = { COLOR_STUDIES: {} };
for (const name of ['palette-colors','picker-region','picker','palette-styles','inspiration'])
  require('../'+name+'.js');
const {MuseumRegion: crop, MuseumPicker: picker, MuseumStyles: styles}=window;
const photo={displayWidth:400,displayHeight:300,key:'fixture'};
window.COLOR_STUDIES[photo.key]={};
const rect=[120,20,184,68];
const data=new Uint8ClampedArray(64*48*4);
function fixture(count) {
  for(let i=0;i<data.length/4;i++) {
    const n=i%count;
    data.set([n*31%256,n*127%256,n*51%256,255],i*4);
  }
  return crop.measure(photo,rect,data);
}
assert.deepEqual(crop.bounds(photo,crop.normalized(photo,rect)),rect);
assert.deepEqual(crop.bounds(photo,[.9999,.9999,.0001,.0001]),[399,299,400,300]);
for (const r of [[-1,0,4,4],[0,4,0,4],[0,1,401,2],[2,3,1,4],[2,3,4,5.3],null,[]]) {
  assert(!crop.valid(photo,r));
  assert.throws(()=>crop.measure(photo,r,data));
}
assert.throws(()=>crop.measure(photo,rect,data));
const outside={x:1,y:1,hex:"#AA0033"};
let cases=0;
for(const count of [1,2,3,4,7,8,20,211]){
  const selection=fixture(count);
  assert.equal(selection.total,data.length/4);
  assert.equal(selection.total,selection.bins.reduce((sum,c)=>sum+c.count,0));
  assert.throws(()=>picker.extract('wrong',2,[],selection));
  for(let n=0;n<=8;n++)for(const pins of [[],[outside],[{...outside,manual:true,anchor:true}]]){
    const raw=picker.extract(photo.key,n,pins,selection);
    if(n)assert.equal(raw.colors.length,Math.min(n,count+pins.length));
    assert.equal(raw.colors.length,new Set(raw.colors.map(c=>c.hex)).size);
    assert(Math.abs(raw.share.reduce((a,b)=>a+b)-1)<1e-9);
    for(const c of raw.colors){
      if(c.pin)assert.equal(c.hex,outside.hex);
      else{
        assert(c.x>=rect[0] && c.y>=rect[1] && c.x<rect[2] && c.y<rect[3]);
        const i=4*((c.y-rect[1])*64+c.x-rect[0]);
        assert.equal(c.hex,'#'+Buffer.from(data.slice(i,i+3)).toString('hex').toUpperCase());
      }
    }
    for (const mode of styles.keys){
      const result=styles.derive(raw,mode,n);
      assert.equal(result.colors.length,raw.colors.length);
      assert.equal(result.colors.reduce((sum,c)=>sum+c.weight,0),100);
      assert.equal(result.colors.filter(c=>c.pin && c.hex===outside.hex).length,pins.length);
      const plan=styles.read(result.colors[0].plan,photo);
      assert.deepEqual(plan.scope,rect);
      assert.throws(()=>styles.replay(photo,plan));
      assert.deepEqual(styles.replay(photo,plan,selection),result);
      cases++;
    }
  }
}
data.fill(255);
for(let i=0;i<64*48*3/4;i++) data.fill(0,i*4,i*4+3);
const raw=picker.extract(photo.key,8,[],crop.measure(photo,rect,data));
assert.deepEqual(raw.share.toSorted(),[.25,.75]);
const query=new URLSearchParams();
picker.encode(query,8,raw.colors,raw.scope);
assert.equal(query.get("rect"),rect.join(","));
picker.encode(query,8,raw.colors,"subject");
assert(!query.has("scope") && !query.has("rect"));
console.log("PASS",cases,"region styles, clipping, flat patches, outside locks, real pixels, ratios and replay");
