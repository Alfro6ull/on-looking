// On-demand palette extraction. The source coordinates always refer to the
// full-resolution display file, never to the thumbnail or a colour centroid.
(() => {
  "use strict";
  const {oklch} = window.MuseumColors;
  const lightnessScale = .84, chromaScale = 1.45;
  const cache = new Map();
  const selections = new WeakMap();
  const summaries = new Map(Object.entries(window.PICKER_PREVIEWS || {}));
  const delta = (p,q) => Math.hypot(p.l-q.l, p.a-q.a, p.b-q.b);
  function sample(c, tonal) {
    const [L,C,h] = oklch(c.hex);
    return {...c, l:L*lightnessScale, a:chromaScale*C*Math.cos(h), b:chromaScale*C*Math.sin(h),
      vivid:tonal ? 0 : Math.min(1,chromaScale*C/.20)};
  }
  const detail = key => window.DETAIL_SAMPLES?.[key];
  function histogram(key,scope) {
    const tonal = !!window.COLOR_STUDIES[key]?.tonal;
    const bytes = Uint8Array.from(atob(scope==="detail" ? detail(key).samples : window.PICKER_SAMPLES[key]), c=>c.charCodeAt(0));
    const data = new DataView(bytes.buffer);
    const bins = [];
    let total = 0;
    for (let i=0; i<bytes.length; i+=11) {
      const hex = "#" + (data.getUint32(i) >>> 8).toString(16).padStart(6,"0").toUpperCase();
      const count = data.getUint32(i+7) >>> 8;
      total += count;
      bins.push(sample({hex, x:data.getUint16(i+3), y:data.getUint16(i+5), count,
        edge:Math.min(1,bytes[i+10]/140)},tonal));
    }
    return {bins,total,tonal};
  }
  function analyze(key,scope) {
    const custom=scope?.bounds;
    const id=custom ? scope : scope==="detail" ? key+"/detail" : key;
    const store=custom ? selections : cache;
    if (store.has(id)) return store.get(id);
    const {bins,total,tonal} = custom ? {
      bins:scope.bins.map(bin=>sample(bin,false)),total:scope.total,tonal:false
    } : histogram(key,scope);
    // Keep small high-contrast details, but don't reward isolated noise.
    const cutoff = Math.min(.0012*total, bins.map(p=>p.count).sort((a,b)=>b-a)[7] ?? 0);
    const pool = bins.filter(p=>p.count>=cutoff);
    let mass = 0;
    for (const c of pool) {
      c.fraction = c.count/total;
      c.weight = c.fraction**.72 * (1+.95*c.edge+1.9*c.vivid);
      mass += c.weight;
    }
    const distances = pool.map(p=>pool.map(q=>delta(p,q)));
    const plate = {key, tonal, bins, total, pool, distances, mass};
    plate.base = rank(plate,[]);
    // A catalogue page can visit hundreds of photos. Retain full distance
    // tables for recent photos only, and small colour strips for thumbnails.
    if (!custom && cache.size>=16) cache.delete(cache.keys().next().value);
    store.set(id,plate);
    return plate;
  }

  // Compare against each existing hue from neutral to its full chroma.
  // A pale grey should not hide a small, vivid marking of the same hue.
  function hueGain(c, chosen) {
    const length = Math.hypot(c.a,c.b);
    if (length<.052) return 0;
    let nearest = length;
    for (const q of chosen) {
      const norm = q.a*q.a + q.b*q.b;
      if (!norm) continue;
      const scale = Math.max(0, Math.min(1,(c.a*q.a + c.b*q.b)/norm));
      nearest = Math.min(nearest,Math.hypot(c.a-q.a*scale,c.b-q.b*scale));
    }
    const support = Math.min(1,c.fraction/.006);
    const emphasis = chosen.length===1 ? .35 : Math.min(1,2.8/chosen.length);
    return .014 * emphasis * support * Math.min(1,(length-.052)/.13) * Math.min(1,nearest/.135);
  }

  // Use unscaled OKLab distance for near duplicates. A soft penalty still
  // lets a limited-palette work supply eight real colours on request.
  function separation(c, chosen) {
    let min = 1;
    for (const q of chosen) {
      const dl = (c.l-q.l)/lightnessScale, da = (c.a-q.a)/chromaScale, db = (c.b-q.b)/chromaScale;
      min = Math.min(min, dl*dl + da*da + db*db);
    }
    return Math.min(1,min/(.071**2))**1.3 * Math.min(1,min/(.055**2));
  }
  // Rank once so changing the requested length keeps the previous swatches.
  function rank({pool, distances, mass, tonal}, anchors) {
    const chosen = anchors.map(c=>sample(c,tonal));
    let ideal = 0;
    while (chosen.length < 8) {
      const gap = pool.map(p=>Math.min(.32,...chosen.map(q=>delta(p,q))));
      const vivid = Math.max(0,...chosen.map(p=>p.vivid));
      const light = Math.max(.58,...chosen.map(p=>p.l));
      let best, score = -1;
      pool.forEach((c,i)=>{
        if (chosen.some(v=>v.hex===c.hex)) return;
        const gain = pool.reduce((v,p,j)=>v+p.weight*Math.max(0,gap[j]-distances[i][j]),0)/mass;
        const accent = (chosen.length ? .049 : .015)*Math.max(0,c.vivid-vivid)*(.58+.42*c.edge);
        const extra = .039*Math.min(.18,Math.max(0,c.l-light))+accent+.005*c.edge+.002*c.vivid;
        const novel = chosen.length && !tonal ? hueGain(c,chosen) : 0;
        const reach = chosen.length===1 ? Math.min(.009,Math.abs(c.l-chosen[0].l)*.023) : 0;
        const value = (gain + (extra+novel+reach)*Math.min(1,gap[i]/.16)) * separation(c,chosen);
        if (value>score) { score=value; best=c; }
      });
      if (!best)break;
      if (!ideal && chosen.length>=2 && score<.013) ideal=chosen.length;
      chosen.push(best);
    }
    return {chosen, ideal:ideal||chosen.length};
  }
  // The two distributions deliberately have different semantics. Only the
  // creative recommendation travels to the mix, studio and saved collection.
  function ratios(plate, points) {
    const observed = points.map(()=>0);
    for (const bin of plate.bins) {
      const d = points.map(p=>delta(bin,p));
      observed[d.indexOf(Math.min(...d))] += bin.count;
    }
    const share = observed.map(n=>n/plate.total);
    return {share,weights:window.MuseumRatios.suggested(share)};
  }

  function extract(key, n=0, pins=[], scope="subject") {
    if(scope?.bounds){
      if(scope.key!==key)throw Error("选区与照片不匹配");
    }else if (scope!=="detail" || !detail(key)) scope="subject";
    const plate = analyze(key,scope);
    // Small, flat patches may contain fewer distinct pixels than requested.
    // Keep outside locks but never invent extra sampled colours to fill slots.
    const limit=scope.bounds?Math.min(8,new Set([...plate.pool,...pins].map(c=>c.hex)).size):8;
    const size = Math.min(limit,Math.max(n || plate.base.ideal, pins.length));
    const isPin = c=>pins.some(p=>p.hex===c.hex);
    const seeded = pins.filter(c=>c.anchor);
    const order = seeded.length===size ? seeded.map(c=>sample(c,plate.tonal))
      : seeded.length ? rank(plate,seeded).chosen : plate.base.chosen;
    // Locking an existing swatch alone must not reshuffle its neighbours.
    let slots = size-pins.length;
    const chosen = order.filter(p=>isPin(p)||slots-- > 0);
    for (const p of pins) if (!chosen.some(c=>p.hex===c.hex)) chosen.push(sample(p,plate.tonal));
    const {share,weights} = ratios(plate,chosen);
    const colors = chosen.map(({hex,x,y},i)=>{
      const pin = pins.find(p=>p.hex===hex);
      return {hex,x:pin?.x??x,y:pin?.y??y,photoKey:key,mode:"sampled",raw:true,weight:weights[i],
        ...(pin ? {pin:pins.indexOf(pin)+1,anchor:!!pin.anchor,manual:!!pin.manual} : {})};
    });
    return {colors,share,ideal:plate.base.ideal,scope,limit};
  }

  // A link describes choices and image coordinates only. Hand-picked pixels
  // are read from the source image again, never trusted from a URL.
  function encode(params,n,colors,scope) {
    const shape=Array.isArray(scope)?scope:scope?.path || scope?.bounds;
    params.delete("rect"); params.delete("lasso");
    if(shape && window.MuseumRegion.isRect(shape))params.set("rect",shape.join(","));
    else if(shape)params.set("lasso",window.MuseumRegion.encodePath(shape));
    if(shape || scope==="detail") params.set("scope",shape?"custom":"detail"); else params.delete("scope");
    const pins = colors.filter(c=>c.pin).sort((a,b)=>a.pin-b.pin);
    if (n) params.set("n",n); else params.delete("n");
    if (pins.length) params.set("pins",pins.map(c=>(c.manual?"m":c.anchor?"a":"p")+c.x+","+c.y).join("."));
    else params.delete("pins");
  }
  // Recompute only for missing previews or when building the cache. Editing
  // still uses the full histogram, independent of the grid and search index.
  function summary(key) {
    if (!summaries.has(key)) {
      const {chosen,ideal}=analyze(key).base;
      const {colors,share} = extract(key,3);
      summaries.set(key,{strip:chosen.slice(0,ideal).map(c=>c.hex),trio:colors,share});
    }
    return summaries.get(key);
  }
  const preview = key => summary(key).strip;
  const trio = key => summary(key).trio;
  const trioShare = key => summary(key).share;
  // A recommendation already knows all three points. Skip building a full
  // distance table and ranking eight candidates just to measure those points.
  function pinnedShare(key,points) {
    const plate = cache.get(key) || histogram(key);
    return ratios(plate,points.map(p=>sample(p,plate.tonal))).share;
  }
  window.MuseumPicker = Object.freeze({extract,encode,detail,preview,trio,trioShare,pinnedShare});
})();
