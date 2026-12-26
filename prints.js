// Each drawing is a continuous-tone plate. The same plate can be printed with
// any set of inks, without assigning fixed areas to background, motif or trim.
(() => {
  "use strict";
  const scenes = {garden:"植物插画",textile:"织物纹样",cover:"书籍封面"};
  const width = 864, height = 1080, size = width * height;
  const plates = new Map();

  function draw(ctx, scene) {
    ctx.scale(width / 480, height / 600);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const tau = 2 * Math.PI;
    const gray = n => typeof n === "number" ? `rgb(${n},${n},${n})` : n;
    function gradient(x,y,a,b,...tones) {
      const g = ctx.createLinearGradient(x,y,a,b);
      tones.forEach((v,i) => g.addColorStop(i/(tones.length-1),gray(v)));
      return g;
    }
    function shape(d, fill, stroke, weight = 1) {
      const p = typeof d === "string" ? new Path2D(d) : d;
      if (fill != null) { ctx.fillStyle = gray(fill); ctx.fill(p); }
      if (stroke != null) { ctx.lineWidth = weight; ctx.strokeStyle = gray(stroke); ctx.stroke(p); }
    }
    function oval(x,y,w,h,fill,stroke,weight) {
      const p = new Path2D();
      p.ellipse(x,y,w,h,0,0,tau);
      shape(p,fill,stroke,weight);
    }
    function at(x,y,angle,sx,sy,fn) {
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(angle*Math.PI/180);
      ctx.scale(sx,sy);
      fn();
      ctx.restore();
    }
    function leaf(x,y,angle,w,h) {
      at(x,y,angle,w,h,() => {
        const blade = new Path2D("M0 0 C-74 -49 -22 -123 7 -172 C3 -123 83 -57 0 0Z");
        shape(blade,gradient(-32,-51,30,-119,8,65,132),3,1.8);
        ctx.clip(blade);
        shape("M0 0 Q-6 -99 7 -172 H80 V0Z",gradient(-11,-15,41,-147,29,117,165));
        shape("M0 0 Q-6 -99 7 -172",null,233,2);
        for (let j=0; j<13; j++) {
          const u = -14-j*10, x = j<7?-2:1+(j-8)*.9;
          shape(`M${x} ${u}q-22 -17 -39 -55 M${x} ${u-3}q27 -16 44 -51`,null,202,1.2);
        }
      });
    }
    function flower(x,y,angle,w,h) {
      at(x,y,angle,w,h,() => {
        for (let j=0; j<9; j++) at(0,0,j*40,1,j%3===0?1.03:.94,()=>{
          const petal = new Path2D("M-5 4C-27 -22 -61 -81 -45 -113Q-42 -129 -25 -128Q-8 -141 0 -126Q12 -144 24 -132Q52 -133 46 -87Q40 -49 5 4Z");
          shape(petal,gradient(0,-9,32,-137,27,116+j*4,245,157),9,2);
          ctx.clip(petal);
          for (let i=-5;i<=5;i++) {
            const end = 109 - 37*(i%2)**2 - Math.abs(i)*3;
            shape(`M${i*2} -14 Q${i*8+9} -67 ${i*8} -${end}`,null,
              gradient(0,-14,0,-end,251,160,53), i%2 ? 1.5 : 1);
          }
          shape("M-9 -112 Q7 -135 24 -121 Q9 -127 -9 -112",253);
        });
        oval(0,0,29,28,6,249,2);
        for (let j=0;j<28;j++) at(0,0,j*360/28,1,1,()=>{
          const end = j%2 ? -37 : -30;
          shape(`M0 -13 Q-4 -21 0 ${end}`,null,10,1.9);
          oval(0,end,2.8,4,244,4,1.2);
        });
        oval(0,0,17,16,79,218,2);
        for(let i=0;i<45;i++) {
          const r=Math.sqrt(i)*2.1;
          oval(r*Math.cos(i*2.4), r*Math.sin(i*2.4),1.35,1.5,254);
        }
      });
    }
    function garden() {
      shape("M0 0H480V600H0Z",gradient(0,0,400,562,247,212,142));
      shape("M209 642Q315 364 146 181 M275 628 Q124 355 355 321 M308 650 Q484 375 366 135 M196 621 Q142 524 32 433",
        null,13,7);
      shape("M209 642Q315 364 146 181 M275 628 Q124 355 355 321 M308 650 Q484 375 366 135",
        null,146,2);
      leaf(239,502,-52,1.17,1.38);
      leaf(212,412,-16,.74,1.03);
      leaf(233,347,5,.92,1.36);
      leaf(251,281,42,.69,1.08);
      leaf(402,301,26,.70,1.24);
      leaf(402,252,-42,.51,.73);
      leaf(367,509,19,.82,1.07);
      leaf(154,552,-76,1.1,1.14);
      leaf(113,508,-26,.68,.79);
      leaf(321,619,53,1.26,1.52);
      leaf(258,611,8,.86,1.21);
      leaf(207,619,-62,1.26,1.41);
      at(367,138,-18,.8,.8,()=>{
        oval(0,-41,30,49,gradient(-30,-60,27,-39,42,174,250,89),9,2);
        for(let i=-2;i<=2;i++) shape(`M0 2Q${i*22} -59 0 -90`,null,59,1.4);
        shape("M0 8 Q-36 -7 -33 -55 Q-10 -45 0 -18 Q17 -51 34 -59 Q32 -8 0 8Z",gradient(-32,0,32,-60,8,96),3,2);
      });
      flower(338,332,-7,.91,.82);
      flower(151,174,13,1.12,1.05);
      flower(37,439,-23,.53,.5);
    }

    function textile() {
      shape("M0 0H480V600H0Z",8);
      // Overlapping fans repeat in alternating half drops.
      for (let row=0;row<=7;row++) for (let col=-1;col<4;col++) {
        at(80+col*160+(row%2)*80,45+row*90,0,1,1,()=>{
          const fan = "M-80 17 C-80 -47 -31 -57 0 -90 C31 -57 80 -47 80 17 L0 100Z";
          shape(fan,gradient(-52,-71,46,44,164,69,20),244,3.3);
          shape("M-74 14C-71 -41 -28 -52 0 -81C28 -52 71 -41 74 14",null,12,2);
          for(let i=-4;i<=4;i++) at(0,31,19*i,1,i===0?1.16:1,()=>{
            shape("M0 0Q-26 -64 0 -89Q26 -64 0 0Z",gradient(0,-9,0,-89,25,225,93),0,2);
            shape("M0 -33Q-12 -54 0 -76 Q12 -54 0 -33",gradient(0,-30,0,-76,226,31));
            oval(0,-64,2.2,3.6,246);
          });
          oval(0,31,31,31,gradient(-22,12,16,55,79,240),9,3);
          for(let i=0;i<10;i++) at(0,31,i*36,1,1,()=>oval(0,-16,3.6,8.6,26));
          oval(0,31,9,9,250,12,2);
        });
      }
    }

    function cover() {
      shape("M0 0H480V600H0Z",gradient(40,34,90,333,252,217,113));
      oval(319,247,76,76,gradient(319,171,319,308,255,199,68),12,2);
      for (let j=0;j<10;j++) {
        const y = 210+j*6, r = Math.sqrt(74**2-(247-y)**2);
        shape(`M${319-r} ${y}h${2*r}`,null,16,1+j*.25);
      }
      shape("M0 301L76 263L99 266L190 195L224 232L242 235L324 312L418 260L480 249V401H0Z",
        gradient(110,202,146,368,16,116,201),8,2);
      shape("M97 269L190 195L224 232L242 235L269 260L203 224L214 250L182 222L147 254L167 225Z",249);
      shape("M0 277L95 340L172 304L218 311L320 258L352 271L480 209V426H0Z",gradient(213,248,223,386,26,109,181),4,2);
      shape("M0 322L87 286L135 301L298 353L412 305L480 292V412H0Z",gradient(0,277,17,392,17,55,114),5,2);
      shape("M0 372H480V600H0Z",gradient(245,372,239,579,235,116,45));
      for (let j=0;j<82;j++) {
        const x=(j*73)%440, y=375+(j*17)%132;
        shape(`M${x} ${y}h${j%8*5+8}`,null,j%3===0?5:248,1.4+(j%3)*.35);
      }
      for (let j=0;j<26;j++) {
        const r= (1-j/33)*(24+22*Math.cos(j*7));
        shape(`M${316-r} ${378+j*4}h${2*r}`,null,255,2.3);
      }
      function pine(x,y,h) {
        at(x,y,0,h/120,h/120,()=>{
          shape("M-3 0L0 -120L4 0Z",0);
          for (let j=0;j<11;j++) {
            const u=j*9-120, s=6+j*1.9;
            shape(`M0 ${u}l${-s} ${s}l${s*.52} -3l${-s*.6} 10L0 ${u+s*.65}l${s*1.13} ${s*.62}l${-s*.45} -9l${s*.54} 5Z`,3);
          }
        });
      }
      shape("M0 319L232 397H0ZM480 359L329 427H480Z",27);
      for(let j=0;j<24;j++) {
        pine(j*9,340+j*2.45,(28-j)*(2.8+Math.sin(j*7)));
        pine(480-j*6,382+j*1.9,(25-j)*(2+Math.cos(j*3)));
      }
      shape("M0 417Q133 508 222 488T480 455V600H0Z",gradient(0,477,0,590,51,0));
      for(let i=0;i<6;i++) at(88+27*i,179-24*Math.sin(i*.75),8,1-i*.08,1,()=>{
        shape("M-18 -5Q-5 -4 0 0Q6 -7 16 -8Q5 -4 0 5Q-8 -2 -18 -5",0);
      });
      ctx.textAlign="center";
      ctx.fillStyle=gray(0);
      ctx.font="italic 74px Georgia, serif";
      ctx.fillText("On Looking",240,111,396);
      ctx.fillStyle=gray(255);
      ctx.font="32px serif";
      ctx.fillText("观  物",240,551);
      shape("M19 300V19H461V300",null,3,2);
      shape("M19 300V581H461V300 M81 538H166M314 538H399",null,253,2);
    }
    ({garden,textile,cover})[scene]();
  }

  // Counting sort the plate once. A stable grain breaks ties without cutting
  // horizontal stripes across flat tones. One rank corresponds to one pixel.
  function plate(scene) {
    if (plates.has(scene)) return plates.get(scene);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d",{willReadFrequently:true});
    draw(ctx,scene);
    const gray = ctx.getImageData(0,0,width,height).data;
    const bins = new Uint16Array(size), offsets = new Uint32Array(260*128);
    let seed = 979;
    for (let i=0; i<size; i++) {
      seed = (Math.imul(1664525,seed)+1013904223) >>> 0;
      bins[i] = gray[i*4]*128 + (seed >>> 23);
      offsets[bins[i]]++;
    }
    for(let i=0, start=0; i<offsets.length; i++) {
      const n = offsets[i];
      offsets[i] = start;
      start += n;
    }
    const order = new Uint32Array(size);
    for(let i=0; i<size; i++) order[offsets[bins[i]]++] = i;
    plates.set(scene,order);
    return order;
  }

  // Keep the source list intact for the picker and sort only the printing
  // order, unless the visitor has explicitly swapped two areas.
  function inkOrder(colors) {
    const inks=colors.map(({hex,inkSlot},i)=>({i,inkSlot,light:window.MuseumColors.oklch(hex)[0]}));
    const manual=inks.every(c=>Number.isInteger(c.inkSlot) && c.inkSlot>=0 && c.inkSlot<inks.length) &&
      new Set(inks.map(c=>c.inkSlot)).size===inks.length;
    inks.sort((a,b)=>manual?a.inkSlot-b.inkSlot:a.light-b.light);
    return inks.map(c=>c.i);
  }

  function printer(canvas) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d",{alpha:false});
    const image = ctx.createImageData(width,height);
    const pixels = new Uint32Array(image.data.buffer);
    const inkAt = new Uint16Array(size);
    const bytes = new Uint8ClampedArray(4), packed = new Uint32Array(bytes.buffer);
    function paint(scene,colors) {
      const order = plate(scene);
      const total = colors.reduce((n,c)=>n+c.weight,0);
      const inks = inkOrder(colors);
      let start = 0, weight = 0;
      for(const i of inks) {
        const ink=colors[i];
        weight += ink.weight;
        const end = Math.round(weight*size/total);
        const rgb = ink.hex.slice(1).match(/../g).map(h=>parseInt(h,16));
        bytes.set([...rgb,255]);
        // A single ink is printed in tints on light or dark paper.
        if (inks.length === 1) {
          const light = window.MuseumColors.oklch(ink.hex)[0] > .66;
          const paper = light ? 18 : 252;
          for(let j=0;j<size;j++) {
            const opacity = light ? j/size : 1-j/size;
            for (let k=0;k<3;k++) bytes[k] = paper+(rgb[k]-paper)*opacity;
            pixels[order[j]] = packed[0];
          }
          inkAt.fill(0);
        } else {
          const value = packed[0];
          for(let j=start;j<end;j++) {
            const pos = order[j];
            pixels[pos] = value;
            inkAt[pos] = i;
          }
        }
        start = end;
      }
      ctx.putImageData(image,0,0);
    }
    function pick(x,y) {
      return inkAt[Math.min(height-1,Math.floor(y*height))*width+Math.min(width-1,Math.floor(x*width))];
    }
    return {paint,pick};
  }
  window.MuseumPrints = Object.freeze({scenes,printer,inkOrder});
})();
