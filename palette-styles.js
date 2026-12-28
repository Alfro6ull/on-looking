// One live palette. Source pixels, recoloured references and newly composed
// accents have distinct provenance, even after saving a single swatch.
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

  const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const hexOf=([l,a,b])=>srgb(clamp(l,.06,.97),Math.hypot(a,b),Math.atan2(b,a));
  const hueGap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))/Math.PI;
  const nearest=(hex,list)=>{
    const p=lab(hex);
    return list.reduce((d,t)=>Math.min(d,dist(p,lab(t.hex))),1);
  };
  const desc=(a,b)=>b.score-a.score;
  // With manual constraints the old accent can be too similar to a locked
  // colour. Prefer it when it still makes an effective contrasting pair.
  function contrast(study,keepers,mode) {
    const chosen=study[2].hex;
    const [l,c,h]=oklch(chosen);
    const lock=keepers.filter(q=>q.pin).map(q=>({q,lch:oklch(q.hex)}))
      .sort((a,b)=>b.lch[1]*Math.sqrt(b.q.weight)-a.lch[1]*Math.sqrt(a.q.weight))[0];
    if(!lock)return chosen;
    const [light,chroma,hue]=lock.lch;
    const lone=keepers.length===1;
    const hueBase=chroma>.038?hue:oklch(study[0].hex)[2];
    const L=lone && Math.abs(light-l)<.24 ? (light>.54 ? .35 : .79) : l;
    const tints=[chosen,...[0,135,155,180,-155,-135].map(angle=>
      srgb(L,clamp(c,.105,mode==="mist" ? .155 : .19),angle ? hueBase+angle*Math.PI/180:h))];
    const best=tints.map((hex,i)=>{
      const [v,col,angle]=oklch(hex);
      const gap=nearest(hex,keepers);
      const hueScore=hueGap(hueBase,angle)*Math.min(1,chroma/.065,col/.095);
      const score=1.5*Math.min(.27,gap)+.47*hueScore+(lone ? .6 : 0)*Math.min(.38,Math.abs(v-light))+(i===0 ? .21 : 0);
      return {hex,score};
    }).sort(desc)[0];
    return best.hex;
  }
  function arrange(raw,mode,study) {
    const src=raw.colors,n=src.length,locked=src.filter(c=>c.pin);
    const free=src.map((c,i)=>i).filter(i=>!src[i].pin);
    const slots=src.map(p=>p.pin ? {...p} : null);
    const taken=()=>slots.filter(Boolean);
    const place=(i,item)=>{slots[i]={...item};free.splice(free.indexOf(i),1)};
    // Anchor the same ground / ink pair as the original study. When a pin
    // already supplies one, spend the other positions on a different role.
    const leads=study.slice(0,2).map((s,i)=>({...s,leadIndex:i}));
    const pair=leads.filter(s=>nearest(s.hex,locked)>.074);
    if(free.length<=2 && locked.length) pair.sort((a,b)=>nearest(b.hex,locked)-nearest(a.hex,locked));
    if(n===2 && !locked.length)pair.sort((a,b)=>dist(lab(b.hex),lab(study[2].hex))-dist(lab(a.hex),lab(study[2].hex)));
    for(const lead of pair){
      if(free.length<=1)break;
      if(nearest(lead.hex,taken())<.055)continue;
      const j=lead.leadIndex===0 ? 0 : Math.floor((free.length-1)*.6);
      place(free[j],lead);
    }
    // A creative colour occupies one of the requested positions. Even a
    // palette with seven locked swatches never becomes a ninth colour.
    const accentAt=free[free.length-1];
    let accent=contrast(study,taken(),mode);
    if(nearest(accent,taken())<.059) {
      const [l,c,h]=oklch(accent);
      accent=[.13,-.13,.24,-.24,.36,-.36].map(offset=>srgb(clamp(l+offset,.18,.88),c,h))
        .map(hex=>({hex,score:Math.min(.16,nearest(hex,taken()))})).sort(desc)[0].hex;
    }
    place(accentAt,{hex:accent,weight:study[2].weight,added:true});
    // Keep intermediate tones tied to the actual extra colours extracted
    // from the picture. Spread them across the two anchor colours in OKLab.
    const l=lab(study[0].hex),r=lab(study[1].hex);
    const low=Math.min(...src.map(c=>lab(c.hex)[0])),high=Math.max(...src.map(c=>lab(c.hex)[0]));
    const extras=free.slice();
    for(const [j,i] of extras.entries()){
      const v=lab(src[i].hex), light=(v[0]-low)/Math.max(.25,high-low);
      const fraction=(j+1)/(extras.length+1);
      const tilt=l[0]>r[0]?1-light:light;
      const ideal=.55*fraction+.45*tilt;
      const candidates=[];
      for(const t of [ideal,.20,.38,.57,.77,.88,.1]){
        const between=blend(l,r,t);
        for(const alpha of [.18,.36,.54]){
          const mix=blend(between,v,alpha);
          const hex=hexOf(mix);
          const gap=nearest(hex,taken());
          const score=Math.min(.144,gap)-.045*Math.abs(ideal-t)-.051*Math.abs(alpha-.36);
          candidates.push({hex,score});
        }
      }
      const next=candidates.sort(desc)[0];
      place(i,{hex:next.hex,weight:src[i].weight});
    }
    if(n===3 && !locked.length)return slots;
    // Estimate an accent budget from the observed area and visual prominence.
    // Split the rest among grounded hues, preserving all locked hex values.
    const rawArea=src.map(c=>c.weight);
    const impact=prominence(slots,fractions(rawArea));
    const small=Math.min(...rawArea);
    const emphasis=clamp(1.04+(.09*(small-8)/8)+.18*(1.64-impact[accentAt]),.82,1.32);
    const accentSize=Math.round(n===2 ? clamp(study[2].weight*2.15,21,44) :
      clamp(study[2].weight*emphasis,6,mode==="mist" ? 13 : 22));
    const votes=slots.map((s,i)=>{
       if(s.pin)return Math.pow(s.weight,.79)*Math.pow(100/n,.21)*1.18/impact[i];
       if(s.leadIndex!==undefined)return s.weight*(.84+.16*Math.sqrt(rawArea[i]*n/100))/impact[i];
       return (.58*rawArea[i]+.42*100/n)*.85/impact[i];
    });
    const part=distribute(votes.filter((_,i)=>i!==accentAt),100-accentSize);
    part.splice(accentAt,0,accentSize);
    return slots.map((s,i)=>({...s,weight:part[i]}));
  }

  const keys=Object.keys(names);
  const label=(mode,tonal)=>mode==="atelier" && tonal ? "明暗对比" : names[mode];
  const gray=(raw)=>(!raw.scope?.bounds && !!window.COLOR_STUDIES[raw.colors[0].photoKey].tonal) ||
    raw.colors.every(c=>oklch(c.hex)[1]<.034);
  function recipe(raw,mode,n) {
    // Individual swatches may leave the set. Keep enough context to reconstruct
    // the source even after mixing photos, saving a subset or changing weights.
    const pins=raw.colors.filter(c=>c.pin).sort((a,b)=>a.pin-b.pin);
    return JSON.stringify([mode,n,pins.map(p=>[p.x,p.y,p.hex,p.manual?"m":p.anchor?"a":"p"]),raw.scope?.path || raw.scope?.bounds || raw.scope]);
  }
  function derive(raw,mode,n) {
    const tonal=gray(raw);
    const name=label(mode,tonal);
    const plan=recipe(raw,mode,n);
    if (mode==="original" || raw.colors.every(c=>c.pin)) {
      return {colors:raw.colors.map(c=>({...c,plan})),share:raw.share,style:"original",name:names.original};
    }
    const key=raw.colors[0].photoKey;
    const creative=raw.colors.length>1 && (!raw.scope?.bounds || raw.scope.bins.length>=3) && !tonal && ["mist","neon","atelier"].includes(mode);
    const result=creative ? arrange(raw,mode,window.MuseumInspiration.anchors(key,mode,raw.scope))
      : transform(raw,mode,tonal);
    const colors=result.map((c,i)=>{
      const base={photoKey:key,hex:c.hex,weight:c.weight,mode:"styled",styleIndex:i,plan};
      if(c.added)return {...base,added:true};
      // A lead may have come from a different pixel than the one at this
      // position in the input. Keep its actual source for the locator.
      const ref=c.referenceHex ? c : raw.colors[i];
      return {...base,x:ref.x,y:ref.y,referenceHex:ref.referenceHex || ref.hex,
        ...(c.pin?{pin:c.pin,manual:c.manual,anchor:c.anchor}:{})};
    });
    return {colors,style:mode,name};
  }
  function read(plan,photo) {
    // A full contour can hold 256 pairs of 16-bit pixel coordinates.
    if (typeof plan!=="string" || plan.length>3600*(window.MuseumRegion?.maxPaths || 1)) return null;
    try {
      const [style,n,items,scope="subject"]=JSON.parse(plan);
      if(scope!=="subject" && !(scope==="detail" && window.MuseumPicker.detail(photo.key))
          && !window.MuseumRegion?.valid(photo,scope))return null;
      if (!keys.includes(style) || !Number.isInteger(n) || n<0 || n>8 ||
          !Array.isArray(items) || items.length>(n || 8)) return null;
      const pins=items.map(([x,y,hex,flag],i)=>{
        if (!Number.isInteger(x) || x<0 || x>=photo.displayWidth ||
            !Number.isInteger(y) || y<0 || y>=photo.displayHeight ||
            typeof hex!=="string" || !/^#[A-F0-9]{6}$/.test(hex) || !["p","m","a"].includes(flag)) throw Error();
        return {x,y,hex,pin:i+1,manual:flag==="m",anchor:flag!=="p"};
      });
      if (new Set(pins.map(c=>c.hex)).size!==pins.length) return null;
      return {style,n,pins,scope};
    } catch {return null}
  }
  // Public study links carry positions only. The picker verifies each colour
  // by sampling its own copy of the photo, including manually chosen points.
  function write(params,setup) {
    window.MuseumPicker.encode(params,setup.n,setup.pins,setup.scope);
    params.set("palette","sampled");
    params.set("colors","raw");
    if (setup.style!=="original") params.set("style",setup.style);
    else params.delete("style");
  }
  function replay(photo,setup,region) {
    if(Array.isArray(setup.scope) && JSON.stringify(region?.path || region?.bounds)!==JSON.stringify(setup.scope))throw Error("取色范围不符");
    const raw=window.MuseumPicker.extract(photo.key,setup.n,setup.pins,region || setup.scope);
    return derive(raw,setup.style,setup.n);
  }
  window.MuseumStyles=Object.freeze({keys,label,gray,derive,read,write,replay});
})();
