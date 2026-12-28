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

// Red and green form a U. Magenta fills the notch, inside the bounding
// rectangle but outside the freehand path. Many rows have two spans.
const path=[120,20,136,20,136,52,168,52,168,20,184,20,184,68,120,68];
for(let y=0;y<48;y++)for(let x=0;x<64;x++) {
  const background=x>=16 && x<48 && y<32;
  data.set(background?[255,0,255,255]:x<32?[255,0,0,255]:[0,255,0,255],(y*64+x)*4);
}
const lasso=crop.measure(photo,path,data);
assert.deepEqual(lasso.bounds,rect);
assert.deepEqual(lasso.path,path);
assert.equal(lasso.area,2048);
assert.equal(lasso.total,2048);
assert(!lasso.bins.some(c=>c.hex==="#FF00FF"));
assert(crop.measure(photo,rect,data).bins.some(c=>c.hex==="#FF00FF"));
const duo=picker.extract(photo.key,8,[],lasso);
assert.deepEqual(duo.share,[.5,.5]);
assert.deepEqual(duo.colors.map(c=>c.hex).sort(),["#00FF00","#FF0000"]);
for(const c of duo.colors)assert(c.x<136 || c.x>=168 || c.y>=52);
const triangle=crop.measure(photo,[120,20,184,20,120,68],data);
assert(triangle.bins.every(c=>(c.x-119.5)/64+(c.y-19.5)/48<1));
assert.equal(triangle.area,1536);
assert.throws(()=>crop.measure(photo,[120,20,152,44,184,68],data));
assert(!crop.valid(photo,[120,20,184,20,120,68,10]));
assert(!crop.valid(photo,[120,20,184,20,120,801]));
assert(!crop.valid(photo,Array(258).fill([120,20]).flat()));
// Trace the same outline with more vertices to exercise the full path limit.
const detailed=[];
for(let i=0;i<path.length;i+=2) {
  const x=path[i], y=path[i+1], dx=path[(i+2)%path.length]-x, dy=path[(i+3)%path.length]-y;
  const step=Math.abs(dx)===64?2:1;
  for(let j=0;j<Math.abs(dx)+Math.abs(dy);j+=step)detailed.push(x+j*Math.sign(dx),y+j*Math.sign(dy));
}
assert.equal(detailed.length,2*crop.maxVertices);
for(const points of [path,detailed]) {
  const selection=crop.measure(photo,points,data);
  assert.equal(selection.area,lasso.area);
  assert.deepEqual(selection.bins,lasso.bins);
  const r=picker.extract(photo.key,8,[outside],selection);
  for(const style of styles.keys) {
    const out=styles.derive(r,style,8);
    const plan=styles.read(out.colors[0].plan,photo);
    assert.deepEqual(plan.scope,points);
    assert.deepEqual(styles.replay(photo,plan,selection),out);
    assert.throws(()=>styles.replay(photo,plan,triangle));
    assert.throws(()=>styles.replay(photo,plan,crop.measure(photo,rect,data)));
    styles.write(query,plan);
    assert(!query.has("rect"));
    assert.deepEqual(crop.readShape(photo,query),points);
  }
}
picker.encode(query,8,raw.colors,rect);
assert(!query.has("lasso"));
assert.deepEqual(crop.readShape(photo,query),rect);
for(const value of ["","_","ab","abc!","AAAA","AAAA".repeat(400),crop.encodePath(rect)]) {
  assert.throws(()=>crop.readShape(photo,new URLSearchParams({lasso:value})));
}
console.log("PASS lasso mask, concave gaps, proportions, missing pixels, invalid shapes and replay");

// A magenta gap separates two colour fields. Two overlapping loops on
// the left should give exactly the same samples as one loop covering it.
const strip=(x,r)=>[x,20,r,20,r,68,x,68];
for(let i=0;i<64*48;i++){
  const x=i%64;
  data.set(x<24?[255,0,0,255]:x>=56?[0,255,0,255]:[255,0,255,255],i*4);
}
const wings=[strip(120,144),strip(176,184)];
const union=crop.measure(photo,wings,data);
for(const shape of [wings,[strip(120,136),strip(128,144),wings[1]],
    [wings[1],wings[0],wings[0],strip(125,130)],Array(crop.maxPaths/2).fill(wings).flat()]){
  assert(!crop.isRect(shape));
  const selected=crop.measure(photo,shape,data);
  assert.deepEqual(selected.bounds,rect);
  assert.equal(selected.total,32*48);
  assert.equal(selected.area,32*48);
  assert.deepEqual(selected.bins,union.bins);
  assert(crop.contains(shape,130.5,34.5) && crop.contains(shape,179.5,34.5));
  assert(!crop.contains(shape,150.5,34.5));
  const pair=picker.extract(photo.key,8,[],selected);
  assert.deepEqual(pair.colors.map(c=>c.hex),["#FF0000","#00FF00"]);
  assert.deepEqual(pair.share,[.75,.25]);
  for(const style of styles.keys) {
    const result=styles.derive(pair,style,8);
    const plan=styles.read(result.colors[0].plan,photo);
    assert.deepEqual(plan.scope,shape);
    assert.deepEqual(styles.replay(photo,plan,selected),result);
    assert.throws(()=>styles.replay(photo,plan,{...selected,path:shape.flat()}));
    styles.write(query,plan);
    assert(!query.has("rect"));
    assert.deepEqual(crop.readShape(photo,query),shape);
  }
}
const code=crop.encodePath(wings[0]);
for(const shape of [[path], [path,rect], [path,null], [path,[path]], [...Array(crop.maxPaths+1).fill(path)]])
  assert(!crop.valid(photo,shape));
for(const value of [code+".","."+code,code+".."+code,code+".invalid",Array(crop.maxPaths+1).fill(code).join(".")])
  assert.throws(()=>crop.readShape(photo,new URLSearchParams({lasso:value})));
// Multiple complex contours must survive the size checks on saved palettes.
const dense=crop.measure(photo,[detailed,detailed,detailed],data);
const longPlan=styles.derive(picker.extract(photo.key,8,[],dense),"original",8).colors[0].plan;
assert(longPlan.length>3600);
assert.deepEqual(styles.read(longPlan,photo).scope,dense.path);
console.log("PASS multi-lasso union, overlap, area weighting, separate contours, saved plans and links");

// Circle everything first, then erase the magenta body. The result must be
// identical to drawing just the two wings, including their relative area.
const erase=subtract=>({subtract});
const all=strip(120,184), body=strip(144,176);
const hollow=[all,erase(body)];
const clipped=[all,erase(strip(144,165)),erase(strip(160,176))];
assert(!crop.checkCut(hollow));
for(const shape of [hollow,clipped,[all,erase(body),erase(body)]]){
  assert(!crop.contains(shape,160.5,42.5));
  assert(crop.contains(shape,183.5,42.5));
  const s=crop.measure(photo,shape,data);
  assert.deepEqual(s.bounds,rect);
  assert.equal(s.area,union.area);
  assert.deepEqual(s.bins,union.bins);
  const pair=picker.extract(photo.key,8,[],s);
  assert.deepEqual(pair.share,[.75,.25]);
  for(const style of styles.keys){
    const result=styles.derive(pair,style,8);
    const plan=styles.read(result.colors[0].plan,photo);
    assert.deepEqual(plan.scope,shape);
    styles.write(query,plan);
    const restored=crop.readShape(photo,query);
    assert.deepEqual(restored,shape);
    assert.deepEqual(styles.replay(photo,plan,crop.measure(photo,restored,data)),result);
    assert.throws(()=>styles.replay(photo,plan,union));
  }
}
const edge=erase([114,12,128,12,128,79,114,79]);
const trimmed=crop.measure(photo,[...clipped,edge],data);
assert.deepEqual(trimmed.bounds,rect);
assert.equal(trimmed.area,24*48);
const addBack=[...hollow,strip(150,160)];
assert.equal(crop.measure(photo,addBack,data).area,42*48);
assert(crop.contains(addBack,156.5,20.5));
assert(!crop.contains(addBack,164.5,20.5));
assert(crop.checkCut([...hollow,erase(body)]));
assert(crop.checkCut([all,erase(strip(210,222))]));
assert(crop.checkCut([all,erase(all)]));
assert.throws(()=>crop.measure(photo,[all,erase(all)],data));
for(const shape of [[erase(body),all],[all,erase(rect)],[all,erase([body])],[all,erase(null)],[all,{subtract:body,extra:0}]]){
  assert(!crop.valid(photo,shape));
}
for(const value of ["~"+code, "~"+code+"."+code,code+".~",code+".~~"+code]){
  assert.throws(()=>crop.readShape(photo,new URLSearchParams({lasso:value})));
}
// Compare a sequence of overlapping add/subtract strokes with a direct
// per-pixel reference. A later addition can restore part of an earlier hole.
const sequence=[all];
for(let i=1;i<crop.maxPaths;i++){
  const a=114+i*13%59,b=12+i*11%54,r=a+7+i*17%28,t=b+9+i*5%20;
  const loop=[a,b,r,b,r,t,a,t];
  sequence.push(i%3?erase(loop):loop);
}
let expected=0;
const box=crop.box(sequence);
for(let y=box[1];y<box[3];y++)for(let x=box[0];x<box[2];x++){
  let yes=false;
  for(const step of sequence){
    const [l,t,r,,,,,b]=step.subtract || step;
    if(l<=x && x<r && t<=y && y<b)yes=!step.subtract;
  }
  assert.equal(crop.contains(sequence,x+.5,y+.5),yes);
  if(yes)expected++;
}
const pixels=new Uint8ClampedArray((box[2]-box[0])*(box[3]-box[1])*4).fill(255);
assert.equal(crop.measure(photo,sequence,pixels).area,expected);
console.log("PASS subtraction, holes, partial overlap, re-add, no-op and full erasure, replay and pixel reference");
