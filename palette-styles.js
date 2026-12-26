// Local styles are transformations of the current photograph's sampled colours.
// Keep catalogue studies in MuseumInspiration separate from these live settings.
(() => {
  "use strict";
  const colors=window.MuseumColors, ratios=window.MuseumRatios;
  const {oklch,srgb}=colors;
  const {weights,distribute,prominence,fractions}=ratios;
  const names={original:"原色",muted:"低饱和",vintage:"浓郁复古",mist:"柔光",neon:"夜光",atelier:"撞色"};
  const rad=Math.PI/180;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const lab=hex=>{
    const [l,c,h]=oklch(hex);
    return [l,c*Math.cos(h),c*Math.sin(h)];
  };
  const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
  const turn=(h,target,t)=>h+t*Math.atan2(Math.sin(target-h),Math.cos(target-h));
  function transform(raw,mode,tonal){
    const source=raw.colors;
    const n=source.length;
    if(mode==="original" || source.every(p=>p.pin))return source.map(c=>({...c}));
    const slots=source.map((p,i)=>{
      const [l,c,h]=oklch(p.hex);
      return {i,l,c,h,lock:!!p.pin,weight:p.weight,pt:lab(p.hex)};
    });
    const chroma=Math.max(...slots.map(s=>s.c));
    const gray=tonal||chroma<.034;
    const lo=Math.min(...slots.map(s=>s.l)),hi=Math.max(...slots.map(s=>s.l));
    const spread=Math.max(.32,hi-lo);
    const candidates=slots.filter(s=>!s.lock);
    const keyScore=s=>(.022+s.c)*Math.sqrt(s.weight)*(s.lock?1.8:1);
    const key=slots.reduce((a,b)=>keyScore(a)>=keyScore(b)?a:b);
    const markScore=s=>(s.c+.036)*(.6+dist(s.pt,key.pt))/Math.sqrt(s.weight+5);
    const mark=candidates.filter(s=>s!==key||candidates.length===1)
      .sort((a,b)=>markScore(b)-markScore(a))[0] || candidates[0];
    const vivid=slots.reduce((a,b)=>a.c>b.c?a:b);
    const output=source.map(c=>({...c}));
    const used=slots.filter(s=>s.lock).map(s=>({p:s.pt,hex:source[s.i].hex}));
    // Keep the locked pixels and all source slots in their original order.
    // Use the image's tonal range to grade the result, retaining small differences.
    for(const role of [...candidates].sort((a,b)=>b.weight-a.weight||a.i-b.i)){
      const {i,l,c,h}=role;
      const t=n===1 ? l : clamp(.5+(l-(lo+hi)/2)/spread,0,1);
      const accent=role===mark && n>1;
      const hue=key.c>.02?key.h:vivid.h;
      let L=l,C=c,H=h;
      if(mode==="muted"){
        L=.86*l+.078; C=.44*c;
      }else if(mode==="vintage"){
        L=.12+.41*l+.32*t;
        C=c*.72+.021+.014*Math.sin(Math.PI*t);
        H=turn(h,(t<.42?289:73)*rad,.24+.21*Math.abs(t-.5));
      }else if(mode==="mist"){
        L=.49+.28*l+.19*t;
        C=.52*c+.008;
        H=turn(h,hue,.13);
        if(accent && c>.065){L-=.066;C*=1.12}
      }else if(mode==="neon"){
        const lit=accent || n===1 || (c>.12 && t>.66);
        L=lit ? .56+.30*l:.12+.22*l+.18*t;
        C=lit?c*1.14+.034:c*.55+.027;
        H=turn(h,lit?hue:278*rad,lit ? .12:.43);
      }else if(mode==="atelier"){
        L=clamp(.73*l+.39*t-.055,.14,.92);
        C=.92*c+.015;
        if(accent){
          const flank=Math.sin(h-hue)<0?-1:1;
          H=turn(hue+flank*153*rad,h,.14);
          C=clamp(.86*chroma,.07,.19);
          L=clamp(.32+.43*(1-key.l)+.2*(t-.5),.39,.83);
        }
      }
      if(gray){
        H=h;
        C=Math.min(.042,c*(mode==="muted" ? .53:mode==="mist" ? .72:1.02));
        if(mode==="atelier")L=clamp(.64*l+.58*t-.1,.10,.94);
      }else C=Math.min(C,1.45*chroma,.245);
      // If two transformed colours collapse into one, try nearby lightnesses,
      // moving the unlocked colour with the smaller area first.
      const gap=Math.min(.061,.87*Math.min(.071,...slots.filter(s=>s!==role).map(s=>dist(role.pt,s.pt))));
      let best=null;
      for(const offset of [0,.022,-.022,.044,-.044,.066,-.066,.088,-.088,.115,-.115,.145,-.145,.185,-.185,.23,-.23,.29,-.29,.37,-.37,.46,-.46,.56,-.56]){
        const hex=srgb(clamp(L+offset,.045,.985),C,H);
        if(used.some(q=>q.hex===hex))continue;
        const p=lab(hex);
        const sep=Math.min(1,...used.map(q=>dist(p,q.p)));
        const cost=Math.abs(offset)+5*Math.max(0,Math.max(.033,gap)-sep);
        if(best===null||cost<best.cost)best={hex,p,cost};
        if(cost===0)break;
      }
      output[i].hex=best.hex;
      used.push(best);
    }
    const original=weights(source);
    const f=fractions(original);
    const before=prominence(source,f),after=prominence(output,f);
    const amount=distribute(original.map((w,i)=>w*before[i]/after[i]),100);
    return output.map((s,i)=>({...s,weight:amount[i]}));
  }

  const keys=Object.keys(names);
  const label=(mode,tonal)=>mode==="atelier" && tonal ? "明暗对比" : names[mode];
  const gray=(raw)=>!!window.COLOR_STUDIES[raw.colors[0].photoKey].tonal ||
    raw.colors.every(c=>oklch(c.hex)[1]<.034);
  function recipe(raw,mode,n) {
    // Individual swatches may leave the set. Keep enough context to reconstruct
    // the source even after mixing photos, saving a subset or changing weights.
    const pins=raw.colors.filter(c=>c.pin).sort((a,b)=>a.pin-b.pin);
    return JSON.stringify([mode,n,pins.map(p=>[p.x,p.y,p.hex,p.manual?"m":p.anchor?"a":"p"])]);
  }
  function derive(raw,mode,n) {
    const tonal=gray(raw);
    const name=label(mode,tonal);
    const plan=recipe(raw,mode,n);
    if (mode==="original" || raw.colors.every(c=>c.pin)) {
      return {colors:raw.colors.map(c=>({...c,plan})),share:raw.share,style:"original",name:names.original};
    }
    const colors=transform(raw,mode,tonal).map((c,i)=>{
      const {raw:original,...color}=c;
      return {...color,mode:"styled",referenceHex:raw.colors[i].hex,plan};
    });
    return {colors,style:mode,name};
  }
  function read(plan,photo) {
    if (typeof plan!=="string" || plan.length>400) return null;
    try {
      const [style,n,items]=JSON.parse(plan);
      if (!keys.includes(style) || !Number.isInteger(n) || n<0 || n>8 ||
          !Array.isArray(items) || items.length>(n || 8)) return null;
      const pins=items.map(([x,y,hex,flag],i)=>{
        if (!Number.isInteger(x) || x<0 || x>=photo.displayWidth ||
            !Number.isInteger(y) || y<0 || y>=photo.displayHeight ||
            typeof hex!=="string" || !/^#[A-F0-9]{6}$/.test(hex) || !["p","m","a"].includes(flag)) throw Error();
        return {x,y,hex,pin:i+1,manual:flag==="m",anchor:flag!=="p"};
      });
      if (new Set(pins.map(c=>c.hex)).size!==pins.length) return null;
      return {style,n,pins};
    } catch {return null}
  }
  // Public study links carry positions only. The picker verifies each colour
  // by sampling its own copy of the photo, including manually chosen points.
  function write(params,setup) {
    window.MuseumPicker.encode(params,setup.n,setup.pins);
    params.set("palette","sampled");
    params.set("colors","raw");
    if (setup.style!=="original") params.set("style",setup.style);
    else params.delete("style");
  }
  function replay(photo,setup) {
    const raw=window.MuseumPicker.extract(photo.key,setup.n,setup.pins);
    return derive(raw,setup.style,setup.n);
  }
  window.MuseumStyles=Object.freeze({keys,label,gray,derive,read,write,replay});
})();
