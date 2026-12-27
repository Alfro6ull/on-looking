// Coordinates are full-image pixel edges. Four values describe a rectangle
// (right/bottom exclusive), six or more are the x,y pairs of a closed lasso.
// Always sample the display file at 1:1, never the scaled or annotated viewer.
(() => {
  "use strict";
  const maxVertices=256;
  function box(shape) {
    if(shape.length===4)return shape.slice();
    let left=Infinity, top=Infinity, right=0, bottom=0;
    for(let i=0;i<shape.length;i+=2) {
      left=Math.min(left,shape[i]); right=Math.max(right,shape[i]);
      top=Math.min(top,shape[i+1]); bottom=Math.max(bottom,shape[i+1]);
    }
    return [left,top,right,bottom];
  }
  function valid(photo,shape) {
    if(!Array.isArray(shape) || shape.length<4 || shape.length%2 || shape.length>2*maxVertices ||
        !shape.every(n=>Number.isInteger(n) && n>=0 && n<=65535))return false;
    const [x,y,r,b]=box(shape);
    return x<r && y<b && r<=photo.displayWidth && b<=photo.displayHeight;
  }
  // Share a bounded path as URL-safe 16-bit coordinates. A damaged path
  // must never be interpreted as the enclosing rectangle.
  function encodePath(path) {
    const bytes=path.flatMap(n=>[n>>>8,n&255]);
    return btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  }
  function readShape(photo,params) {
    let shape;
    if(params.has("lasso")) {
      const code=params.get("lasso");
      if(params.has("rect") || code.length>Math.ceil(maxVertices*16/3) || !/^[\w-]+$/.test(code))throw Error();
      const bytes=atob(code.replaceAll("-","+").replaceAll("_","/"));
      if(bytes.length<12 || bytes.length%4)throw Error();
      shape=[];
      for(let i=0;i<bytes.length;i+=2)shape.push(bytes.charCodeAt(i)*256+bytes.charCodeAt(i+1));
    }else{
      const rect=params.get("rect") || "";
      if(!/^\d+,\d+,\d+,\d+$/.test(rect))throw Error();
      shape=rect.split(",").map(Number);
    }
    if(!valid(photo,shape))throw Error("无法读取选区");
    return shape;
  }
  function bounds(photo,[x,y,w,h]) {
    const W=photo.displayWidth,H=photo.displayHeight;
    const left=Math.min(W-1,Math.max(0,Math.round(x*W)));
    const top=Math.min(H-1,Math.max(0,Math.round(y*H)));
    return [left,top,Math.min(W,Math.max(left+1,Math.round((x+w)*W))),
      Math.min(H,Math.max(top+1,Math.round((y+h)*H)))];
  }
  function normalized(photo,[x,y,r,b]) {
    return [x/photo.displayWidth,y/photo.displayHeight,(r-x)/photo.displayWidth,(b-y)/photo.displayHeight];
  }

  // Split along the OKLab axis with the greatest weighted variance. Keep
  // identical RGBs together and choose a real pixel near the group mean.
  const axes=["l","a","b"];
  function group(points) {
    const mean=[0,0,0], second=[0,0,0];
    let count=0;
    for(const p of points){
      count+=p.count;
      for(let i=0;i<3;i++){
        const v=p[axes[i]];
        mean[i]+=p.count*v;
        second[i]+=p.count*v*v;
      }
    }
    const variance=second.map((v,i)=>v-mean[i]*mean[i]/count);
    const score=Math.max(...variance);
    return {points,mean:mean.map(v=>v/count),count,score:points.length>1?score:-1,axis:axes[variance.indexOf(score)]};
  }
  function cluster(samples) {
    const groups=[group(samples)];
    while(groups.length<42) {
      const g=groups.reduce((a,b)=>a.score>=b.score?a:b);
      if(g.score<0)break;
      const list=g.points.sort((a,b)=>a[g.axis]-b[g.axis] || a.rgb-b.rgb);
      let mid=0, mass=0;
      while(mid<list.length-1 && mass<g.count/2)mass+=list[mid++].count;
      groups.splice(groups.indexOf(g),1,group(list.slice(0,mid)),group(list.slice(mid)));
    }
    return groups.map(({points,count,mean:[l,a,b]})=>{
      let nearest, cost=Infinity, edges=0;
      for(const p of points) {
        edges+=p.edge;
        const d=(p.l-l)**2+(p.a-a)**2+(p.b-b)**2;
        if(d<cost){nearest=p;cost=d}
      }
      return {hex:nearest.hex,x:nearest.x,y:nearest.y,count,edge:Math.min(1,edges/(count*.14))};
    });
  }

  // Intersect scanlines with the actual outline, using the same even-odd
  // rule as the viewer. Sample only interior pixel centres, without edge
  // smoothing or background matte colours from the preview canvas.
  function intersections(path,y) {
    const cuts=[];
    for(let i=0,j=path.length-2;i<path.length;j=i,i+=2) {
      const a=path[j+1], b=path[i+1];
      if((a>y)!==(b>y))cuts.push(path[j]+(path[i]-path[j])*(y-a)/(b-a));
    }
    return cuts.sort((a,b)=>a-b);
  }
  function contains(path,x,y) {
    const cuts=intersections(path,y);
    for(let i=0;i<cuts.length;i+=2)if(x>cuts[i] && x<cuts[i+1])return true;
    return false;
  }
  function mask(path,[left,top,,bottom]) {
    const rows=[];
    let area=0;
    for(let row=top;row<bottom;row++) {
      const cuts=intersections(path,row+.5);
      const spans=[];
      for(let k=0;k<cuts.length;k+=2) {
        const x=Math.floor(cuts[k]+.5), end=Math.ceil(cuts[k+1]-.5);
        if(end<=x)continue;
        spans.push(x-left,end-left);
        area+=end-x;
      }
      rows.push(spans);
    }
    if(!area)throw Error("圈选范围太小");
    return {rows,area};
  }
  function measure(photo,shape,data) {
    if(!valid(photo,shape))throw Error("选区超出图像");
    const rect=box(shape), [left,top,right,bottom]=rect, w=right-left,h=bottom-top;
    const region=shape.length>4 ? mask(shape,rect) : null;
    if(data.length!==w*h*4)throw Error("选区像素不完整");
    // Roughly 12k equidistant pixels with support from their neighbours.
    const scale=Math.min(1,Math.sqrt(12288/(region?.area || w*h)));
    const cols=Math.max(1,Math.round(w*scale)),rows=Math.max(1,Math.round(h*scale));
    const colors=new Map(), above=[];
    let total=0;
    for(let j=0;j<rows;j++){
      const y=Math.floor((j+.5)*h/rows);
      const spans=region?.rows[y];
      let prior,k=0;
      for(let i=0;i<cols;i++){
        const x=Math.floor((i+.5)*w/cols);
        if(spans){
          while(k<spans.length && x>=spans[k+1])k+=2;
          if(k===spans.length || x<spans[k]){above[i]=prior=null;continue}
        }
        const offset=(y*w+x)*4;
        if(data[offset+3]===0){above[i]=prior=null;continue}
        const rgb=(data[offset]<<16)+(data[offset+1]<<8)+data[offset+2];
        let p=colors.get(rgb);
        if(!p){
          const hex="#"+rgb.toString(16).padStart(6,"0").toUpperCase();
          const [L,C,H]=window.MuseumColors.oklch(hex);
          p={rgb,hex,l:.84*L,a:1.45*C*Math.cos(H),b:1.45*C*Math.sin(H),count:0,edge:0,center:Infinity};
          colors.set(rgb,p);
        }
        const d=((i+.5)/cols-.5)**2+((j+.5)/rows-.5)**2;
        if(d<p.center){p.x=left+x;p.y=top+y;p.center=d}
        for(const q of [prior,above[i]])if(q && q!==p){
          const edge=Math.hypot(p.l-q.l,p.a-q.a,p.b-q.b)*.25;
          p.edge+=edge;
          q.edge+=edge;
        }
        prior=above[i]=p;
        p.count++;
        total++;
      }
    }
    if(!total)throw Error("选区内没有可取的颜色");
    return {key:photo.key,bounds:rect,bins:cluster([...colors.values()]),total,
      ...(region ? {path:shape.slice(),area:region.area} : {})};
  }

  async function load(photo,shape) {
    if(!valid(photo,shape))throw Error("选区超出图像");
    const image=await window.MuseumImages.read(photo);
    const [x,y,r,b]=box(shape),w=r-x,h=b-y;
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    try {
      const ctx=canvas.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(image,x,y,w,h,0,0,w,h);
      return measure(photo,shape,ctx.getImageData(0,0,w,h).data);
    }finally{
      canvas.width=canvas.height=0;
    }
  }
  window.MuseumRegion=Object.freeze({valid,bounds,normalized,measure,load,box,contains,maxVertices,encodePath,readShape});
})();
