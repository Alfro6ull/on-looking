// On-demand palette extraction. The source coordinates always refer to the
// full-resolution display file, never to the thumbnail or a colour centroid.
(() => {
  "use strict";
  const {oklch} = window.MuseumColors;
  const cache = new Map();
  const previews = new Map();
  const delta = (p,q) => Math.hypot(p.l-q.l, p.a-q.a, p.b-q.b);
  function sample(c, tonal) {
    const [L,C,h] = oklch(c.hex);
    return {...c, l:L*.84, a:1.45*C*Math.cos(h), b:1.45*C*Math.sin(h),
      vivid:tonal ? 0 : Math.min(1,1.45*C/.20)};
  }
  function analyze(key) {
    if (cache.has(key)) return cache.get(key);
    const tonal = !!window.COLOR_STUDIES[key]?.tonal;
    const bytes = Uint8Array.from(atob(window.PICKER_SAMPLES[key]), c=>c.charCodeAt(0));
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
    // Keep small high-contrast details, but don't reward isolated noise.
    const cutoff = Math.min(.0012*total, bins.map(p=>p.count).sort((a,b)=>b-a)[7]);
    const pool = bins.filter(p=>p.count>=cutoff);
    let mass = 0;
    for (const c of pool) {
      c.weight = (c.count/total)**.72 * (1+.95*c.edge+1.9*c.vivid);
      mass += c.weight;
    }
    const distances = pool.map(p=>pool.map(q=>delta(p,q)));
    const plate = {key, tonal, bins, total, pool, distances, mass};
    plate.base = rank(plate,[]);
    // A catalogue page can visit hundreds of photos. Retain full distance
    // tables for recent photos only, and small colour strips for thumbnails.
    if (cache.size>=16) cache.delete(cache.keys().next().value);
    cache.set(key,plate);
    return plate;
  }

  // Each pass adds one representative to the current set. The prefix is
  // independent of the requested length. Never synthesize missing colours.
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
        const accent = (chosen.length ? .052 : .015)*Math.max(0,c.vivid-vivid)*(.58+.42*c.edge);
        const extra = .039*Math.min(.18,Math.max(0,c.l-light))+accent+.005*c.edge+.002*c.vivid;
        const value = (gain+extra*Math.min(1,gap[i]/.16))*Math.min(1,gap[i]/.066);
        if (value>score) { score=value; best=c; }
      });
      if (!ideal && chosen.length>=2 && score<.013) ideal=chosen.length;
      chosen.push(best);
    }
    return {chosen, ideal:ideal||8};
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
    // Compress very large areas and give each accent a usable share.
    const mass = share.map(s=>s**.78);
    const sum = mass.reduce((a,b)=>a+b,0);
    const base = Math.floor(18/points.length);
    const weights = mass.map(m=>base+(100-base*points.length)*m/sum);
    const whole = weights.map(Math.floor);
    const order = weights.map((v,i)=>i).sort((a,b)=>(weights[b]-whole[b])-(weights[a]-whole[a]));
    for (const i of order.slice(0,100-whole.reduce((a,b)=>a+b,0))) whole[i]++;
    return {share,weights:whole};
  }

  function extract(key, n=0, pins=[]) {
    const plate = analyze(key);
    const size = Math.max(n || plate.base.ideal, pins.length);
    const isPin = c=>pins.some(p=>p.hex===c.hex);
    const seeded = pins.filter(c=>c.anchor);
    const order = seeded.length ? rank(plate,seeded).chosen : plate.base.chosen;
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
    return {colors,share,ideal:plate.base.ideal};
  }

  // A link describes choices and image coordinates only. Hand-picked pixels
  // are read from the source image again, never trusted from a URL.
  function encode(params,n,colors) {
    const pins = colors.filter(c=>c.pin).sort((a,b)=>a.pin-b.pin);
    if (n) params.set("n",n); else params.delete("n");
    if (pins.length) params.set("pins",pins.map(c=>(c.manual?"m":c.anchor?"a":"p")+c.x+","+c.y).join("."));
    else params.delete("pins");
  }
  function preview(key) {
    if (!previews.has(key)) {
      const {chosen,ideal}=analyze(key).base;
      previews.set(key,chosen.slice(0,ideal).map(c=>c.hex));
    }
    return previews.get(key);
  }
  window.MuseumPicker = Object.freeze({extract,encode,preview});
})();
