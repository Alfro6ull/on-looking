// A hand-drawn rectangle is stored in full-image pixels, right/bottom exclusive.
// Always sample the display file at 1:1, never the scaled or annotated viewer.
(() => {
  "use strict";
  function valid(photo,bounds) {
    if(!Array.isArray(bounds) || bounds.length!==4 || !bounds.every(Number.isInteger))return false;
    const [x,y,r,b]=bounds;
    return x>=0 && y>=0 && x<r && y<b && r<=photo.displayWidth && b<=photo.displayHeight;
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

  function measure(photo,rect,data) {
    if(!valid(photo,rect))throw Error("选区超出图像");
    const [left,top,right,bottom]=rect, w=right-left,h=bottom-top;
    if(data.length!==w*h*4)throw Error("选区像素不完整");
    // Roughly 12k equidistant pixels with support from their neighbours.
    const scale=Math.min(1,Math.sqrt(12288/(w*h)));
    const cols=Math.max(1,Math.round(w*scale)),rows=Math.max(1,Math.round(h*scale));
    const colors=new Map(), above=[];
    let total=0;
    for(let j=0;j<rows;j++){
      const y=Math.floor((j+.5)*h/rows);
      let prior;
      for(let i=0;i<cols;i++){
        const x=Math.floor((i+.5)*w/cols);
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
    return {key:photo.key,bounds:rect.slice(),bins:cluster([...colors.values()]),total};
  }

  async function load(photo,rect) {
    if(!valid(photo,rect))throw Error("选区超出图像");
    const image=await window.MuseumImages.read(photo);
    const [x,y,r,b]=rect,w=r-x,h=b-y;
    const canvas=document.createElement("canvas");
    canvas.width=w;canvas.height=h;
    try {
      const ctx=canvas.getContext("2d",{willReadFrequently:true});
      ctx.drawImage(image,x,y,w,h,0,0,w,h);
      return measure(photo,rect,ctx.getImageData(0,0,w,h).data);
    }finally{
      canvas.width=canvas.height=0;
    }
  }
  window.MuseumRegion=Object.freeze({valid,bounds,normalized,measure,load});
})();
