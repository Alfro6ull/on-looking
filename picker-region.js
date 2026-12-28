// Coordinates are full-image pixel edges. Four values describe a rectangle
// (right/bottom exclusive). A lasso is a flat list of x,y pairs, or a list
// of contours in drawing order. A {subtract: points} step erases only
// previously selected pixels. A later positive contour can paint them back.
// Always sample the display file at 1:1, never the scaled or annotated viewer.
(() => {
  "use strict";
  const maxVertices=256, maxPaths=16;
  const paths=shape=>!shape ? [] : Array.isArray(shape[0]) ? shape : [shape];
  const isRect=shape=>shape?.length===4 && !Array.isArray(shape[0]);
  function box(shape,includeCuts=false) {
    if(isRect(shape))return shape.slice();
    let left=Infinity, top=Infinity, right=0, bottom=0;
    for(const step of paths(shape)) {
      if(step.subtract && !includeCuts)continue;
      const path=step.subtract || step;
      for(let i=0;i<path.length;i+=2) {
        left=Math.min(left,path[i]); right=Math.max(right,path[i]);
        top=Math.min(top,path[i+1]); bottom=Math.max(bottom,path[i+1]);
      }
    }
    return [left,top,right,bottom];
  }
  function validPart(photo,shape,minimum) {
    if(!Array.isArray(shape) || shape.length<minimum || shape.length%2 || shape.length>2*maxVertices ||
        !shape.every(n=>Number.isInteger(n) && n>=0 && n<=65535))return false;
    const [x,y,r,b]=box(shape);
    return x<r && y<b && r<=photo.displayWidth && b<=photo.displayHeight;
  }
  function valid(photo,shape) {
    if(!Array.isArray(shape))return false;
    if(!Array.isArray(shape[0]))return validPart(photo,shape,4);
    return shape.length>=2 && shape.length<=maxPaths && shape.every(step=>{
      if(Array.isArray(step))return validPart(photo,step,6);
      return step!=null && Object.keys(step).length===1 && validPart(photo,step.subtract,6);
    });
  }
  // Share a bounded path as URL-safe 16-bit coordinates. A damaged path
  // must never be interpreted as the enclosing rectangle.
  function encodePath(shape) {
    return paths(shape).map(step=>{
      const path=step.subtract || step;
      const bytes=path.flatMap(n=>[n>>>8,n&255]);
      return (step.subtract ? "~" : "")+btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    }).join(".");
  }
  const maxCode=Math.ceil(maxVertices*16/3);
  function decodePath(code) {
    if(code.length>maxCode || !/^[\w-]+$/.test(code))throw Error();
    const bytes=atob(code.replaceAll("-","+").replaceAll("_","/"));
    if(bytes.length<12 || bytes.length%4)throw Error();
    const path=[];
    for(let i=0;i<bytes.length;i+=2)path.push(bytes.charCodeAt(i)*256+bytes.charCodeAt(i+1));
    return path;
  }
  function readShape(photo,params) {
    let shape;
    if(params.has("lasso")) {
      const code=params.get("lasso");
      if(params.has("rect") || code.length>maxPaths*(maxCode+2)-1)throw Error();
      const parts=code.split(".");
      if(parts.length>maxPaths || parts[0].startsWith("~"))throw Error();
      shape=parts.length===1 ? decodePath(code) : parts.map(s=>
        s.startsWith("~") ? {subtract:decodePath(s.slice(1))} : decodePath(s));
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
  function contains(shape,x,y) {
    // Last covering stroke wins, including for lock indicators and hit testing.
    const steps=paths(shape);
    for(let j=steps.length-1;j>=0;j--){
      const step=steps[j], cuts=intersections(step.subtract || step,y);
      for(let i=0;i<cuts.length;i+=2)if(x>cuts[i] && x<cuts[i+1])return !step.subtract;
    }
    return false;
  }
  // Each pair of edges is a selected interval [start, end). Overwrite the
  // interval and keep an edge only where the selected state changes.
  function paintSpan(edges,x,end,selected) {
    let a=0;
    while(a<edges.length && edges[a]<x)a++;
    let b=a;
    while(b<edges.length && edges[b]<=end)b++;
    const changes=[];
    if(Boolean(a%2)!==selected)changes.push(x);
    if(Boolean(b%2)!==selected)changes.push(end);
    edges.splice(a,b-a,...changes);
  }
  function width(spans) {
    let sum=0;
    for(let i=0;i<spans.length;i+=2)sum+=spans[i+1]-spans[i];
    return sum;
  }
  // Fill each contour with the even-odd rule, then compose in drawing order.
  // A cut beyond the outline must not change the bounds or sampling grid.
  function mask(shape,[left,top,,bottom]) {
    const rows=[], contours=paths(shape);
    let area=0,beforeLast=0;
    for(let row=top;row<bottom;row++) {
      const spans=[];
      for(let j=0;j<contours.length;j++) {
        const step=contours[j];
        if(j===contours.length-1 && step.subtract)beforeLast+=width(spans);
        const cuts=intersections(step.subtract || step,row+.5);
        for(let k=0;k<cuts.length;k+=2) {
          const x=Math.floor(cuts[k]+.5), end=Math.ceil(cuts[k+1]-.5);
          if(end>x)paintSpan(spans,x-left,end-left,!step.subtract);
        }
      }
      area+=width(spans);
      rows.push(spans);
    }
    return {rows,area,beforeLast};
  }
  function checkCut(steps) {
    const {area,beforeLast}=mask(steps,box(steps));
    if(!area)return "这一圈会减掉全部选区，已保留原选区。";
    if(area===beforeLast)return "没有圈到已选区域，请在亮处减选。";
    return null;
  }
  function measure(photo,shape,data) {
    if(!valid(photo,shape))throw Error("选区超出图像");
    const rect=box(shape), [left,top,right,bottom]=rect, w=right-left,h=bottom-top;
    const region=isRect(shape) ? null : mask(shape,rect);
    if(region && !region.area)throw Error("圈选范围太小");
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
  window.MuseumRegion=Object.freeze({valid,bounds,normalized,measure,load,box,contains,checkCut,paths,isRect,maxVertices,maxPaths,encodePath,readShape});
})();
