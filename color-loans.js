// Search sets of co-occurring, measured pixels. Never invent an RGB value.
(() => {
  "use strict";
  const {oklch} = window.MuseumColors;
  const index = [];
  const byHex = new Map();
  function describe(hex) {
    if (!byHex.has(hex)) {
      const [l,c,h] = oklch(hex);
      byHex.set(hex, {l,c,h,a:c*Math.cos(h),b:c*Math.sin(h)});
    }
    return byHex.get(hex);
  }
  const distance = (a,b) => Math.hypot(a.l-b.l,a.a-b.a,a.b-b.b);
  function prepare() {
    if (index.length) return;
    // Restrict the search to the same per-file licensing registry as export.
    for (const [key,{photo,record}] of window.MuseumMaterials.library) {
      const study = window.COLOR_STUDIES[key];
      for (const [mode,samples] of [["native",window.FIELD_SWATCHES[key].points],
                                     ["subject",study?.subject],["detail",study?.detail]]) {
        if (!samples) continue;
        const colors = samples.map(([hex,x,y]) => ({
          hex,x,y,photoKey:key,mode,weight:15,...(mode==="native"?{raw:true}:{})
        }));
        index.push({colors,lab:colors.map(c=>describe(c.hex)),id:record.id,key:photo.key});
      }
    }
  }
  // Neutrals have unstable hue. Compare their lightness and chroma directly.
  function error(a,b) {
    if (a.c < .03) return b.c < .06 ? distance(a,b) : Infinity;
    const turn = Math.abs(Math.atan2(Math.sin(a.h-b.h),Math.cos(a.h-b.h)));
    return b.c < .03 || turn > Math.PI/6 ? Infinity : distance(a,b);
  }
  function recommend(anchors, mix) {
    if (!anchors.length) return [];
    prepare();
    const refs = anchors.slice(0,2).map(c=>describe(c.hex));
    const excluded = new Set(mix.map(c=>window.MuseumMaterials.library.get(c.photoKey)?.record.id));
    const current = mix.map(c=>describe(c.hex));
    const best = new Map();
    for (const group of index) {
      if (excluded.has(group.id)) continue;
      const diffs = refs.map(a=>group.lab.map(b=>error(a,b)));
      const proposals = [];
      for (const [i,d] of diffs[0].entries()) {
        if (d>.14) continue;
        if (refs.length===2) {
          for (const [j,e] of diffs[1].entries()) {
            if (i!==j && e<=.14) proposals.push({match:[i,j],cost:d+e+.5*Math.max(d,e),tier:Math.max(d,e)<=.07?0:1});
          }
        }
      }
      // A single-anchor fallback is explicitly labelled, even when the pair is rare.
      for (const [a,ds] of diffs.entries()) {
        for (const [i,d] of ds.entries()) {
          if (d<=.15) proposals.push({match:[i],cost:d,tier:refs.length===2?2:d<=.07?0:1,anchor:a});
        }
      }
      for (const {match,cost,tier,anchor} of proposals) {
        for (const [i,p] of group.lab.entries()) {
          if (match.includes(i)) continue;
          const sep=Math.min(...current.map(c=>distance(p,c)));
          if (sep<.065 || refs.some(c=>distance(p,c)<.125)) continue;
          const candidate=group.colors[i];
          const score=tier*2+cost+(candidate.raw ? .025 : 0)+.009*i;
          if (best.has(group.id) && best.get(group.id).score<=score) continue;
          best.set(group.id,{candidate,score,matched:match.map(n=>group.colors[n]),anchor,tier});
        }
      }
    }
    // Avoid filling the first page with nearly identical borrowed colours.
    const ranked=[...best.values()].sort((a,b)=>a.score-b.score);
    const group=ranked.filter(r=>r.tier===ranked[0].tier);
    const distinct=[], rest=[];
    for (const row of group) {
      const tone=describe(row.candidate.hex);
      // Near-greys may differ mostly in brightness. Give chromatic options
      // a turn before showing another similar neutral.
      const duplicate=distinct.some(r=>{
        const other=describe(r.candidate.hex);
        const limit = Math.max(other.c,tone.c)<.03 ? .18 : .08;
        return distance(other,tone)<limit;
      });
      (duplicate?rest:distinct).push(row);
    }
    return distinct.concat(rest);
  }
  window.MuseumLoans=Object.freeze({recommend});
})();
