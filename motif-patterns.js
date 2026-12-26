// Vector pattern engine. A work combines photo geometry, ordered marks and
// independent pigments. The same tile is used on screen and in both exports.
(() => {
  "use strict";
  const M=window.MuseumMaterials;
  const {sin,cos,PI,abs,min,max,hypot,round}=Math;
  const rad=PI/180;
  const f=n=>Math.round(n*100)/100;
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join("");
  const g=(t,body)=>'<g transform="'+t+'">'+body+'</g>';
  const at=(x,y,angle,size,body)=>g('translate('+f(x)+' '+f(y)+') rotate('+f(angle)+') scale('+f(size)+')',body);
  const path=(d,fill,stroke="none",w=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  const dot=(x,y,r,color)=>'<circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+f(r)+'" fill="'+color+'"/>';
  const circle=(r,color,w)=>'<circle r="'+f(r)+'" stroke="'+color+'" fill="none" stroke-width="'+w+'"/>';
  const use=(key,extra="")=>'<use xlink:href="#'+key+'" '+extra+'/>';
  const polygon=points=>"M"+points.map(p=>p.join(" ")).join("L")+"Z";
  function features(r){
    const geom=M.library.get(r.shape).data, data=M.library.get(r.motif).data;
    const ps=data.spots, largest=max(...ps.map(p=>p[2])), lengths=[0];
    for(let i=1;i<ps.length;i++){
      lengths[i]=lengths[i-1]+hypot(ps[i][0]-ps[i-1][0],ps[i][1]-ps[i-1][1]);
    }
    const spots=ps.map(([x,y,size],i)=>({x,y,k:.28+.72*size/largest,
      t:.65*lengths[i]/(lengths.at(-1)||1)+.35*i/(ps.length-1)}));
    const xs=geom.outline.map(p=>p[0]),ys=geom.outline.map(p=>p[1]);
    const aspect=(max(...ys)-min(...ys))/(max(...xs)-min(...xs));
    const edge=Array.from({length:24},(_,i)=>{
      const a=PI*i/12;
      const support=pts=>max(...pts.map(([x,y])=>(x-100)*cos(a)+(y-100)*sin(a)));
      const base=support(geom.outline);
      const detail=r.feature==="lines"?support(geom.veins.flat()):r.feature==="patch"?
        support(geom.outline.filter((_,j)=>j%4===0)):base;
      return (.5*base+.5*detail-77)/55;
    });
    const slope=geom.veins.reduce((a,[[x,y],[u,v]])=>a+sin(2*Math.atan2(v-y,u-x)),0)/geom.veins.length;
    const phase=.67*aspect+slope+({outline:0,lines:1.21,patch:2.42})[r.feature]+r.seed*.79;
    return {geom,spots,edge,aspect,phase};
  }

  // Marching squares with shared edge indices. The external row closes contours
  // along the tile boundary. End samples of every row and column are periodic.
  function isolines(values,nx,ny,step,iso,simplify){
    const stride=nx+3, links=new Map(), coords=new Map();
    function point(i,j,a,b){
      const edge=2*min(i,j)+(abs(i-j)===1?0:1);
      if(!coords.has(edge)){
        const t=(iso-a)/(b-a);
        const x=i%stride+(j%stride-i%stride)*t-1;
        const y=Math.floor(i/stride)+(Math.floor(j/stride)-Math.floor(i/stride))*t-1;
        coords.set(edge,[f(max(0,min(nx,x))*step),f(max(0,min(ny,y))*step)]);
      }
      return edge;
    }
    function join(i,j){
      if(!links.has(i))links.set(i,[]);
      if(!links.has(j))links.set(j,[]);
      links.get(i).push(j);links.get(j).push(i);
    }
    for(let y=0;y<ny+2;y++)for(let x=0;x<nx+2;x++){
      const i=y*stride+x,j=i+1,k=j+stride,l=k-1;
      const a=values[i],b=values[j],c=values[k],d=values[l];
      const A=a<iso,B=b<iso,C=c<iso,D=d<iso;
      if(A===B&&B===C&&C===D)continue;
      const sides=[];
      if(A!==B)sides.push(point(i,j,a,b));
      if(B!==C)sides.push(point(j,k,b,c));
      if(C!==D)sides.push(point(k,l,c,d));
      if(D!==A)sides.push(point(l,i,d,a));
      if(sides.length===4){
        if(((a+b+c+d)/4<iso)!==A)sides.push(sides.shift());
        join(sides[2],sides[3]);
      }
      join(sides[0],sides[1]);
    }
    let result="";
    for(const start of links.keys()){
      let node=start,last;
      const points=[];
      while(links.has(node)){
        const next=links.get(node).find(a=>links.has(a)),xy=coords.get(node);
        if(!last || xy[0]!==last[0] || xy[1]!==last[1])points.push(xy);
        last=xy;links.delete(node);node=next;
      }
      const loop=simplify?simplify(points):points;
      if(loop.length>=3)result+="M"+loop.map(p=>p.join(" ")).join("L")+"Z";
    }
    return result;
  }

  function field({spots,edge,phase,aspect},[paper,ink,glaze]){
    const w=208,h=320,step=2,nx=w/step,ny=h/step;
    const range=key=>{
      const a=spots.map(s=>s[key]),lo=min(...a),size=max(...a)-lo;
      return p=>size?(p[key]-lo)/size:.5;
    };
    const X=range("x"),Y=range("y");
    const centres=spots.map(p=>[w*(.21+.58*X(p)),h*(.08+.84*Y(p)),6+p.k*14]);
    // Periodic cubic interpolation keeps slopes continuous across samples.
    const values=new Float32Array((nx+3)*(ny+3)).fill(1e6);
    for(let i=0;i<=ny;i++)for(let j=0;j<=nx;j++){
      const u=j/nx,v=i/ny,a=2*PI*u,b=2*PI*v;
      const wave=v*24,k=Math.floor(wave);
      const t=wave-k,p=edge[(k+23)%24],q=edge[k%24],r=edge[(k+1)%24],s=edge[(k+2)%24];
      const profile=q+.5*t*((r-p)+t*(2*p-5*q+4*r-s+t*(3*(q-r)+s-p)));
      const x=j*step+13*profile+10*sin(b*2+phase)+4*cos(a+3*b+phase);
      const y=i*step+(9+min(aspect,2)*4)*sin(a+b+phase)+3*cos(4*b+phase);
      let sum=0;
      for(const [cx,cy,r] of centres){
        const dx=abs(x-cx),dy=abs(y-cy);
        // Blend periodic copies instead of truncating distance at the half-tile.
        const ax=min(dx,w-dx),ay=min(dy,h-dy);
        const kernel=(u,v)=>Math.exp((r-hypot(u,v))*.112);
        sum+=kernel(ax,ay);
        if(ax>w*.28)sum+=kernel(w-ax,ay);
        if(ay>h*.31)sum+=kernel(ax,h-ay);
        if(ax>w*.28&&ay>h*.31)sum+=kernel(w-ax,h-ay);
      }
      values[(i+1)*(nx+3)+j+1]=-Math.log(sum)/.112;
    }
    const iso=t=>isolines(values,nx,ny,step,t);
    const bands=(a,b,color)=>path(iso(b)+iso(a),color);
    const art=bands(-8,-5,ink)+bands(-3,2,glaze)+bands(6,8,ink)+bands(13,15,ink)+
      bands(21,30,ink)+bands(33,34.5,ink)+bands(42,46,glaze)+bands(54,56,ink)+bands(64,66,ink);
    return {w,h,body:'<g fill-rule="evenodd">'+art+'</g>'};
  }

  function compose(r, pigments){
    if(!M.valid(r))throw Error("图案素材不完整");
    const input=features(r),{geom,spots,edge,phase,aspect}=input;
    const colors=pigments || r.colors.map(c=>c.hex),[paper,ink=window.MuseumColors.ink(paper),glaze=ink]=colors;
    if(r.style==="field")return field(input,colors);
    const outline=polygon(geom.outline);
    const ridges=geom.veins.map(v=>'M'+v.join("L")).join("");
    const cn=spots.length;
    const spot=(i)=>spots[(i+r.seed)%cn];
    function eye(size,hot,tall=1){
      return g("scale("+f(size)+" "+f(size*tall)+")",dot(0,0,1.12,paper)+dot(0,0,1,hot?glaze:ink)+
        dot(0,0,.79,paper)+dot(0,0,.58,hot?ink:glaze)+dot(0,-.03,.4,paper)+dot(-.115,-.2,.135,ink));
    }
    function wing(){
      const filled=r.feature!=="lines";
      let marks=path(outline,filled?ink:paper,ink,2);
      if(r.feature!=="patch")marks+=path(ridges,"none",filled?paper:ink,filled?1.8:2.5);
      else marks+=geom.veins.map(([[x,y],[u,v]],i)=>{
        const width=4+spot(i).k*7,len=hypot(u-x,v-y);
        return at(x,y,Math.atan2(v-y,u-x)/rad,1,path(
          "M0 0Q"+f(len*.63)+" "+f(width)+" "+f(len)+" 0Q"+f(len*.52)+" "+f(-width)+" 0 0",i%3?paper:glaze));
      }).join("");
      // Place beads along the actual left and right silhouette intersections.
      const X=spots.map(p=>p.x),Y=geom.outline.map(p=>p[1]),height=max(...Y)-min(...Y);
      marks+=spots.map((p,i)=>{
        const y=min(...Y)+height*(.14+.72*(p.t*.43+.57*i/(cn-1)));
        const cut=[];
        geom.outline.forEach(([x1,y1],j)=>{
          const [x2,y2]=geom.outline[(j+1)%geom.outline.length];
          if((y1>y)!==(y2>y))cut.push(x1+(x2-x1)*(y-y1)/(y2-y1));
        });
        if(cut.length<2)return "";
        const size=(2+5*spot(i).k)*min(1,height/19/cn);
        const v=.53+.27*(p.x-min(...X))/(max(...X)-min(...X)||1)+.1*sin(phase+i);
        return [min(...cut),max(...cut)].map(x=>at(100+(x-100)*v,y,0,1,eye(size,true,1.1))).join("");
      }).join("");
      return '<g id="wing" transform="translate(-100 -100)"><g clip-path="url(#wingspan)">'+marks+'</g>'+path(outline,"none",ink,1.9)+'</g>';
    }
    const defs='<clipPath id="wingspan">'+path(outline,ink)+'</clipPath>'+wing();
    const butterfly=(x,y,a,s)=>at(x,y,a,s,use("wing"));
    const rotate=(a,art)=>g("rotate("+f(a)+")",art);
    const rule=(x1,y1,x2,y2,color,width)=>path("M"+f(x1)+" "+f(y1)+"L"+f(x2)+" "+f(y2),"none",color,width);
    const burst=(n,inner,outer)=>repeat(n,i=>rotate(360*i/n,rule(0,-inner,0,-outer-6*edge[i%24],ink,i%3?.7:1.5)));
    const flower=(x,y,a,s)=>{
      const petals=repeat(8,i=>rotate(45*i+phase*3,path('M0 -4Q-9 -18 0 -27Q9 -18 0 -4',i%2?glaze:ink)));
      return at(x,y,a,s,petals+eye(7,true));
    };

    if(r.style==="seal"){
      const n=4+r.density*2;
      const ring=repeat(n,i=>rotate(360*i/n,
        butterfly(0,-144,180,.43)+at(0,-205,0,1,eye(5+spot(i).k*6,true,1.16))));
      const centre=circle(91,ink,1.3)+circle(86,glaze,2.3)+butterfly(0,0,0,.77);
      const ticks=repeat(96,i=>rotate(i*3.75,dot(0,-228,i%4?1.5:2.4,i%4?ink:glaze)));
      return {w:480,h:480,defs,body:at(240,240,0,1,burst(144,95,114)+circle(222,ink,1)+ticks+
        circle(235,ink,1)+circle(188,glaze,2)+ring+centre)};
    }
    if(r.style==="border"){
      const ornament=repeat(2,i=>g(i?"translate(400 0) scale(-1 1)":"translate(0 0)",
        path('M0 99C116 102 29 21 114 36Q138 42 121 59T90 51M0 94Q89 89 126 133Q98 161 68 144T59 119',
          "none",ink,2.6)+flower(76,63,0,.58)+flower(53,124,15,.43)+
        spots.map((s,i)=>at(9+110*s.t,165-5*sin(i+phase),0,1,eye(3+4*s.k,i%2))).join("")));
      const bands=[8,14,179,185].map(y=>rule(0,y,400,y,ink,1.6)).join("");
      return {w:400,h:193,defs,body:bands+ornament+butterfly(200,96,0,.83)+flower(0,96,0,.95)+flower(400,96,0,.95)};
    }
    if(r.style==="print"){
      const sprig=repeat(2,i=>rotate(i*180,
        path('M0 -5 Q10 -24 0 -48 T0 -88 Q7 -99 12 -91 T8 -85',"none",ink,1.5)+
        repeat(4,j=>at(0,-18-j*13,j%2?32:-33,1,
          path('M0 0Q-10 -9 0 -20Q10 -9 0 0',j%2?ink:glaze)))+
        dot(-9,-77,2.5,glaze)+dot(10,-53,2,ink)))+flower(0,0,phase*8,.57);
      const unit='<g id="unit">'+butterfly(0,0,0,.91)+'</g><g id="sprig">'+sprig+'</g>';
      let body="";
      for(let y=0;y<3;y++)for(let x=0;x<2;x++){
        body+=at(x*248+(y%2?124:0),y*153,0,1,use("unit"));
        body+=at(x*248+(y%2?0:124),y*153,0,1,use("sprig"));
      }
      return {w:248,h:306,defs:defs+unit,body};
    }
    if(r.style==="fan"){
      const arch=(y,color,width)=>path("M-"+y+" 0A"+y+" "+y+" 0 0 1 "+y+" 0","none",color,width);
      const clip='<clipPath id="fan-clip"><path d="M-97 -64A116 116 0 0 1 97 -64A116 116 0 0 0 0 -11A116 116 0 0 0 -97 -64Z"/></clipPath>';
      let rays=repeat(63,i=>rotate((i-31)*1.91,rule(0,-13,0,-95-edge[i%24]*7,ink,i%3?.62:1.12)));
      const beads=repeat(51,i=>rotate((i-25)*2.05,dot(0,-105.6,i%3?.81:1.22,ink)));
      const petals=spots.map((p,i)=>{
        const k=spot(i).k, size=(5.3+5*k)*min(1,7/cn);
        const y=round(76+8*cos((p.t-.5)*PI)+5*edge[round(11*p.t)]+3*sin(phase+i));
        const feather=path('M0 0C-2 -33 -18 -51 0 -68C18 -51 2 -33 0 0',paper,ink,1.2)+
          path("M0 -12Q-6 -28 0 -38Q6 -28 0 -12",ink)+at(0,-51,0,1,eye(size*.87,k>.8,1.13));
        return rotate((p.t-.5)*84,at(0,51-y,0,1,feather));
      }).join("");
      const tile='<g id="fan" clip-path="url(#fan-clip)">'+rays+arch(112,ink,1.2)+arch(108,ink,.75)+
        arch(103,glaze,1.5)+beads+petals+arch(24,glaze,3)+arch(19,ink,1)+'</g>';
      let body="";
      for(let j=0;j<=4;j++)for(let i=-1;i<=2;i++){
        body+=g('translate('+(194*i+(j%2)*97)+' '+(63*j)+') scale('+(j%2?-1:1)+' 1)',use("fan"));
      }
      return {w:194,h:126,defs:clip+tile,body};
    }
    // Quarter circles meet on edge midpoints in either orientation.
    const line=(radius,c,w)=>path("M"+radius+" 0A"+radius+" "+radius+" 0 0 1 0 "+radius,"none",c,w);
    const rail=line(93,ink,66)+line(93,paper,62)+line(93,ink,58)+line(93,paper,45)+
      line(93,ink,42)+line(93,paper,1.4)+repeat(42,i=>rotate((i+.5)*90/42,
        dot(67,0,i%3?.82:1.55,i%3?paper:glaze)+dot(119,0,i%3?.82:1.55,i%3?paper:glaze)))+
      spots.map((p,i)=>rotate(6.7+p.t*76.6,at(93+2*sin(phase+i)+3*edge[i],0,90,1,
        eye((3.4+spot(i).k*6.1)*min(1,7/cn),i%2,1.54)))).join("");
    const block='<g id="quarter">'+rail+'</g>';
    const turns=[0,1,1,0,1,0,0,1,0,0,1,1,0,1,0,1];
    const body=repeat(16,i=>at(i%4*186+93,Math.floor(i/4)*186+93,90*turns[(i+r.seed)%16],1,
      at(-93,-93,0,1,use("quarter"))+at(93,93,180,1,use("quarter"))+butterfly(0,0,-45,.216)));
    return {w:744,h:744,defs:defs+block,body};
  }

  function layout(r,tile,unit,width){
    const spin=r.turn*90, swapped=r.turn%2;
    const w=swapped?tile.h:tile.w,h=swapped?tile.w:tile.h;
    const count=unit||r.style==="seal"?1:r.density;
    const nx=r.style==="border"&&swapped?1:count;
    const ny=r.style==="border"?(swapped?count:1):unit||r.style==="seal"?1:max(1,round(count*w/h*.75));
    const W=w*nx,H=h*ny,ratio=width/max(W,H);
    return {w,h,nx,ny,W,H,spin,px:round(W*ratio),py:round(H*ratio)};
  }
  function svg(r,tile,{unit=false,width=2400,credit=""}={}){
    const {w,h,W,H,spin,px,py}=layout(r,tile,unit,width);
    const escaped=credit.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    const turn='translate('+w/2+' '+h/2+') rotate('+spin+') translate('+(-tile.w/2)+' '+(-tile.h/2)+')';
    const ground=r.clear?"":'<rect width="'+W+'" height="'+H+'" fill="'+(tile.paper || r.colors[0].hex)+'"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+
      px+'" height="'+py+'" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" stroke-linejoin="round">'+
      '<title>观物 · '+M.styles[r.style]+'</title><desc>'+escaped+'</desc><defs>'+(tile.defs||"")+
      '<pattern id="cloth" patternUnits="userSpaceOnUse" width="'+w+'" height="'+h+'" overflow="hidden">'+g(turn,tile.body)+
      '</pattern></defs>'+ground+'<rect width="'+W+'" height="'+H+'" fill="url(#cloth)"/></svg>';
  }
  window.MuseumPatterns=Object.freeze({compose,svg,layout,isolines});
})();
