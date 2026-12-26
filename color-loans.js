// Search sets of co-occurring, measured pixels. Never invent an RGB value.
(() => {
  "use strict";
  const {oklch} = window.MuseumColors;
  const {fractions,suggested,prominence,sum,weights} = window.MuseumRatios;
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
    for (const [key,{record}] of window.MuseumMaterials.library) {
      const study = window.COLOR_STUDIES[key];
      for (const [mode,samples] of [["native",window.FIELD_SWATCHES[key].points],
                                     ["subject",study?.subject],["detail",study?.detail]]) {
        if (!samples) continue;
        const region = mode==="native" ? "journal" : mode;
        const {colors} = window.MuseumInspiration.measured(key,region);
        index.push({colors,counts:study.counts[region],lab:colors.map(c=>describe(c.hex)),id:record.id});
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
    // Both colours must occur together. A single match can't explain a third colour.
    if (anchors.length !== 2) return [];
    prepare();
    const refs = anchors.map(c=>describe(c.hex));
    const excluded = new Set(mix.map(c=>window.MuseumMaterials.library.get(c.photoKey)?.record.id));
    const current = mix.map(c=>describe(c.hex));
    const best = new Map();
    for (const group of index) {
      if (excluded.has(group.id)) continue;
      const diffs = refs.map(a=>group.lab.map(b=>error(a,b)));
      const proposals = [];
      for (const [i,d] of diffs[0].entries()) {
        if (d>.14) continue;
        for (const [j,e] of diffs[1].entries()) {
          if (i!==j && e<=.14) proposals.push({match:[i,j],cost:d+e+.5*Math.max(d,e),tier:Math.max(d,e)<=.07?0:1});
        }
      }
      for (const {match,cost,tier} of proposals) {
        for (const [i,p] of group.lab.entries()) {
          if (match.includes(i)) continue;
          const sep=Math.min(...current.map(c=>distance(p,c)));
          if (sep<.065 || refs.some(c=>distance(p,c)<.125)) continue;
          const candidate=group.colors[i];
          const score=tier*2+cost+(candidate.raw ? .025 : 0)+.009*i;
          if (best.has(group.id) && best.get(group.id).score<=score) continue;
          const slots = [...match,i];
          const matched = match.map(n=>group.colors[n]);
          const choice = candidate.raw ? {...candidate,trio:slots.join("")} : candidate;
          // For three of the five journal points, reclassify the whole
          // histogram against those three. The source link replays the same
          // pinned trio. Cache only these three fractions per combination.
          best.set(group.id,{candidate:choice,score,matched,tier,
            get share() {
              if (!candidate.raw) return fractions(slots.map(n=>group.counts[n]));
              group.trios ||= {};
              return group.trios[choice.trio] ||= window.MuseumPicker.pinnedShare(candidate.photoKey,[...matched,candidate]);
            }
          });
        }
      }
    }
    // Avoid filling the first page with nearly identical borrowed colours.
    // A real pixel can be too small to register in the histogram. Skip such
    // triples instead of presenting a 0% sample as evidence for a match.
    const ranked=[...best.values()].sort((a,b)=>a.score-b.score).filter(r=>!r.candidate.raw || r.share.every(n=>n>0));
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
  function withSuggestion(mix,anchors,{candidate,share}) {
    const amounts = weights(mix);
    const pair = weights(anchors);
    const support = sum(pair);
    const [a,b,c] = suggested(share);
    // Compare how the two anchor colours divide the space in the source
    // and in the draft. A close match lends more weight to its third colour.
    const affinity = Math.sqrt(a/(a+b)*pair[0]/support) + Math.sqrt(b/(a+b)*pair[1]/support);
    const areas = fractions([...amounts,support*c/(a+b)]);
    const pressure = prominence([...mix,candidate],areas);
    const average = sum(fractions(amounts).map((f,i)=>f*pressure[i]));
    const odds = c/(a+b)*affinity*average/pressure.at(-1);
    // Ease in dominant colours instead of allowing one addition to take
    // over a mix. Preserve the exact relative weights of the existing inks.
    const extra = support*odds/(1+1.35*odds);
    const scale = Math.max(1,Math.floor(100/sum(amounts)));
    const kept = scale===1 ? mix : mix.map(d=>({...d,weight:d.weight*scale}));
    const weight = Math.min(100,Math.max(1,Math.round(extra*scale)));
    return [...kept,{...candidate,weight}];
  }
  window.MuseumLoans=Object.freeze({recommend,withSuggestion});
})();
