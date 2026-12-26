// One repeating tile supplies both the live colour separations and the
// editable contour layers in an exported SVG. No photographs are rasterised.
(() => {
  "use strict";
  const P=window.MuseumPatterns, M=window.MuseumMaterials;
  const {sum,weights}=window.MuseumRatios;
  const cache=new Map(), requests=new WeakMap();
  const surface=(w,h)=>{
    const c=document.createElement("canvas");
    c.width=w;c.height=h;
    return c;
  };

  // Periodic box filters preserve the join across opposite edges. Combine
  // lines at three scales to retain outlines and give empty areas depth.
  function blur(data,w,h,radius) {
    const temp=new Float32Array(data.length), result=new Float32Array(data.length);
    function pass(src,dst,n,m) {
      for(let j=0;j<m;j++) {
        const offset=j*n;
        let total=0;
        for(let k=-radius;k<=radius;k++)total+=src[offset+(n+k)%n];
        for(let i=0;i<n;i++){
          dst[i*m+j]=total/(2*radius+1);
          total+=src[offset+(i+radius+1)%n]-src[offset+(i+n-radius)%n];
        }
      }
    }
    pass(data,temp,w,h);pass(temp,result,h,w);
    return result;
  }
  function depth(pixels,w,h){
    const line=new Float32Array(w*h), side=Math.min(w,h);
    for(let i=0;i<line.length;i++)line[i]=255-pixels[4*i];
    const soften=(src,r)=>blur(blur(src,w,h,r),w,h,r);
    const fine=soften(line,1), middle=soften(fine,Math.ceil(side/64)), wide=soften(middle,Math.ceil(side/9));
    // Break ties in large flat areas with a smooth, periodic modulation.
    const wave=Array.from({length:w},(_,i)=>Math.cos(i*2*Math.PI/w));
    const tone=new Uint16Array(w*h), counts=new Uint32Array(65536);
    for(let y=0,i=0;y<h;y++){
      const a=2*Math.PI*y/h, v=Math.cos(a);
      for(let x=0;x<w;x++,i++){
        const texture=2+v+wave[x];
        const level=.09*line[i]+.24*fine[i]+.36*middle[i]+.31*wide[i];
        tone[i]=1+Math.round(level*249+texture*450);
        counts[tone[i]]++;
      }
    }
    for(let i=1;i<counts.length;i++)counts[i]+=counts[i-1];
    return {tone,counts};
  }

  async function prepare(r,small) {
    // These three greys describe the geometry (ground, strokes, and marks).
    // The actual printing inks are assigned independently below.
    const tile=P.compose(r,["#FFFFFF","#000000","#787878"]);
    tile.paper="#FFFFFF";
    const source={...r,turn:0,clear:false};
    const width=small?280:r.style==="trail"?1000:r.style==="seal"?864:680;
    const {px,py}=P.layout(source,tile,true,width);
    const drawing=surface(px,py);
    const ctx=drawing.getContext("2d",{willReadFrequently:true});
    const img=new Image();
    const svg=P.svg(source,tile,{unit:true,width});
    const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
    try{
      img.src=url;
      await img.decode();
      ctx.drawImage(img,0,0);
      return {w:tile.w,h:tile.h,nx:px,ny:py,...depth(ctx.getImageData(0,0,px,py).data,px,py)};
    } finally { URL.revokeObjectURL(url); }
  }
  function plate(r,small=false){
    if(!M.valid(r))throw Error("作品信息不完整");
    const key=[r.shape,r.motif,r.feature,r.style,r.seed,r.style==="seal"?r.density:0,small].join("/");
    const value=cache.get(key) || prepare(r,small).catch(err=>{cache.delete(key);throw err;});
    cache.delete(key);
    cache.set(key,value);
    if(cache.size>14)cache.delete(cache.keys().next().value);
    return value;
  }
  function inks(r,{counts,tone}){
    if(r.colors.length===1){
      const {hex}=r.colors[0];
      return {paper:r.clear?null:window.MuseumColors.ink(hex), layers:[{hex,cut:9100}]};
    }
    const [ground,...accents]=r.colors;
    const light=hex=>window.MuseumColors.oklch(hex)[0];
    const contrast=c=>Math.abs(light(c.hex)-light(ground.hex));
    // The strongest contrast goes to the fine lines. The colour at the
    // beginning of the palette is always the removable ground.
    accents.sort((a,b)=>contrast(a)-contrast(b));
    const total=sum(weights(r.colors));
    let used=ground.weight;
    const layers=accents.map(({hex,weight})=>{
      const target=tone.length*used/total;
      let lo=0,hi=counts.length-1;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(counts[mid]<target)lo=mid+1;
        else hi=mid;
      }
      used+=weight;
      return {hex,cut:lo-.5+(target-counts[lo-1])/(counts[lo]-counts[lo-1])};
    });
    return {paper:r.clear?null:ground.hex,layers};
  }
  function previewTile(r,field){
    const {tone,nx,ny}=field;
    const {paper,layers}=inks(r,field);
    const tile=surface(nx,ny), ctx=tile.getContext("2d");
    const img=ctx.createImageData(nx,ny), pixels=new Uint32Array(img.data.buffer);
    const ink=new Uint32Array(65536);
    const ints=new Uint32Array(1), channels=new Uint8Array(ints.buffer);
    for(const {hex,cut} of [{hex:paper,cut:0},...layers]) {
      if(!hex)continue;
      channels.set([...hex.slice(1).match(/../g).map(v=>parseInt(v,16)),255]);
      ink.fill(ints[0],Math.ceil(cut));
    }
    for(let i=0;i<tone.length;i++)pixels[i]=ink[tone[i]];
    ctx.putImageData(img,0,0);
    return tile;
  }
  async function preview(canvas,r,{unit=false,width=1440,small=false}={}){
    const ticket={};
    requests.set(canvas,ticket);
    delete canvas.dataset.ready;
    const field=await plate(r,small);
    if(requests.get(canvas)!==ticket || !canvas.isConnected)return;
    const tile=previewTile(r,field);
    const {px,py,nx,ny,spin}=P.layout(r,field,unit,width);
    // Use whole device pixels per repeat to avoid hairlines between tiles.
    const w=Math.round(px/nx),h=Math.round(py/ny);
    canvas.width=w*nx;canvas.height=h*ny;
    const ctx=canvas.getContext("2d");
    ctx.imageSmoothingQuality="high";
    ctx.translate(w/2,h/2);
    ctx.rotate(spin*Math.PI/180);
    const [a,b]=r.turn%2?[h,w]:[w,h];
    ctx.drawImage(tile,-a/2,-b/2,a,b);
    ctx.resetTransform();
    for(let x=1;x<nx;x++)ctx.drawImage(canvas,0,0,w,h,x*w,0,w,h);
    for(let y=1;y<ny;y++)ctx.drawImage(canvas,0,0,canvas.width,h,0,y*h,canvas.width,h);
    canvas.dataset.ready="true";
  }

  // Simplify straight runs to within a fraction of a sampling cell. Keep
  // corners and closed islands while avoiding huge SVGs on intricate motifs.
  function simplify(points) {
    const n=points.length;
    if(n<5)return points;
    const keep=new Uint8Array(n);
    keep[0]=keep[n-1]=1;
    function section(a,b){
      const [x,y]=points[a], dx=points[b][0]-x,dy=points[b][1]-y;
      const len=dx*dx+dy*dy;
      let best=.22**2, k=-1;
      for(let j=a+1;j<b;j++){
        const u=points[j][0]-x,v=points[j][1]-y;
        const t=len?Math.min(1,Math.max(0,(u*dx+v*dy)/len)):0;
        const d=(u-t*dx)**2+(v-t*dy)**2;
        if(d>best){best=d;k=j;}
      }
      if(k>=0){keep[k]=1;section(a,k);section(k,b);}
    }
    section(0,n-1);
    return points.filter((_,i)=>keep[i]);
  }
  async function svg(r,options){
    const field=await plate(r),{w,h,nx,ny,tone}=field;
    const {paper,layers}=inks(r,field);
    const values=new Float32Array((nx+3)*(ny+3)).fill(-1);
    for(let y=0;y<=ny;y++){
      const i=(y+1)*(nx+3)+1;
      const start=y%ny*nx;
      values.set(tone.subarray(start,start+nx),i);
      values[i+nx]=tone[start];
    }
    const paths=layers.map(({hex,cut})=>{
      const d=P.isolines(values,nx,ny,1,cut,simplify);
      return `<path fill="${hex}" d="${d}"/>`;
    }).join("");
    const body=`<g transform="scale(${w/nx} ${h/ny})" fill-rule="evenodd">${paths}</g>`;
    return P.svg(r,{w,h,paper,body},options);
  }
  window.MuseumPatternInks=Object.freeze({preview,svg});
})();
