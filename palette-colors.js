// Native swatches stay byte-for-byte identical to the sampled sRGB colors.
(() => {
  "use strict";
  const linear = x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
  const gamma = x => x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055;

  function oklch(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => linear(parseInt(pair, 16) / 255));
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
    const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
    const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
    const bStar = .0259040371 * l + .7827717662 * m - .808675766 * s;
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(a, bStar), Math.atan2(bStar, a)];
  }

  function srgb(L, C, h) {
    function channels(c) {
      const a = c * Math.cos(h), b = c * Math.sin(h);
      const l = (L + .3963377774 * a + .2158037573 * b) ** 3;
      const m = (L - .1055613458 * a - .0638541728 * b) ** 3;
      const s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
      return [
        4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
        -.0041960863 * l - .7034186147 * m + 1.707614701 * s
      ];
    }
    // Fit the sRGB gamut by reducing chroma at fixed hue and lightness.
    const fits = rgb => rgb.every(x => x >= 0 && x <= 1);
    let low = 0, high = C;
    if (!fits(channels(C))) {
      for (let i = 0; i < 14; i++) {
        const mid = (low + high) / 2;
        if (fits(channels(mid))) low = mid;
        else high = mid;
      }
      C = low;
    }
    return "#" + channels(C).map(x => Math.round(255 * gamma(x)).toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  function scheme(photoKey, mode, references) {
    const {points, weights} = references ? {
      points: references.map(c=>[c.hex,c.x,c.y]), weights: references.map(c=>c.weight)
    } : window.FIELD_SWATCHES[photoKey];
    const colors = weights.map((_, i) => oklch(points[i][0]));
    const order = [0, 1, 2].sort((i, j) => colors[i][0] - colors[j][0]);
    return weights.map((weight, i) => {
      const [sample, x, y] = points[i];
      const [l, c, h] = colors[i];
      const rank = order.indexOf(i);
      let hex = sample;
      if (mode === "muted") {
        // Lift the shadows, keep a legible value range even for all-brown wings.
        hex = srgb(l * .69 + [.31, .64, .91][rank] * .31, c * .48, h);
      } else if (mode === "vintage") {
        const lightness = l * .46 + [.16, .46, .79][rank] * .54;
        // Bias shadows toward indigo, midtones toward pine and highlights
        // toward amber. Blend on the hue circle so reds cross zero smoothly.
        const target = [4.72, 3.18, 1.35][rank];
        const shift = Math.atan2(Math.sin(target - h), Math.cos(target - h));
        const hue = c < .023 ? [5.25, .72, 1.39][rank] : h + shift * [.15, .21, .41][rank];
        hex = srgb(lightness, Math.min([.135, .155, .14][rank], c * .79 + [.024, .032, .035][rank]), hue);
      }
      return {hex, x, y, weight, mode, photoKey, ...(hex!==sample ? {referenceHex:sample} : {})};
    });
  }
  function ink(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => linear(parseInt(pair, 16) / 255));
    return .2126 * r + .7152 * g + .0722 * b > .18 ? "#100D0A" : "#FFFFFF";
  }
  const sum = numbers => numbers.reduce((a,b)=>a+b,0);
  const weights = colors => colors.map(c=>c.weight);

  // Fit relative amounts into whole percentage points. Keep small accents
  // printable and distribute rounding errors by largest remainder.
  function distribute(values, total) {
    const mass = sum(values);
    const target = values.map(v=>mass ? total*v/mass : total/values.length);
    const out = target.map(v=>Math.max(1,Math.floor(v)));
    let delta = total - sum(out);
    while (delta) {
      const step = Math.sign(delta);
      let best = -1;
      for (let i=0;i<out.length;i++) {
        if (step < 0 && out[i]===1) continue;
        if (best<0 || step*(target[i]-out[i]) > step*(target[best]-out[best])) best=i;
      }
      if(best<0) break;
      out[best]+=step;
      delta-=step;
    }
    return out;
  }
  function resize(baseline,active,amount) {
    const rest=distribute(baseline.filter((_,i)=>i!==active),100-amount);
    rest.splice(active,0,amount);
    return rest;
  }
  function percentages(colors) {
    const total=sum(weights(colors));
    return colors.map(c=>100*c.weight/total);
  }
  function fractions(counts) {
    const total = sum(counts);
    return counts.map(n=>n/total);
  }

  // The raw picker and each measured region use the same area compression.
  // Preserve the measured distribution separately, including zero-coverage pins.
  function suggested(share) {
    const mass = share.map(s=>s**.78);
    const total = sum(mass);
    const base = Math.floor(18/share.length);
    const exact = mass.map(m=>base+(100-base*share.length)*m/total);
    const whole = exact.map(Math.floor);
    const order = whole.map((_,i)=>i).sort((a,b)=>(exact[b]-whole[b])-(exact[a]-whole[a]));
    for (const i of order.slice(0,100-sum(whole))) whole[i]++;
    return whole;
  }

  // A design heuristic, not a measurement of the source. A more vivid colour
  // or one that stands apart from its neighbours needs less space to be seen.
  function prominence(colors, areas) {
    const lab = colors.map(c=>{
      const [l,ch,h] = oklch(c.hex);
      return {l,ch,a:ch*Math.cos(h),b:ch*Math.sin(h)};
    });
    return lab.map(p=>{
      const contrast = sum(lab.map((q,i)=>areas[i] * Math.hypot(p.l-q.l,p.a-q.a,p.b-q.b)));
      return 1 + 2.3*p.ch + .38*(1-p.l) + 1.12*contrast;
    });
  }

  function styleWeights(colors, source, refs, mode) {
    const area = suggested(source);
    if (refs.length===3) {
      const amounts = refs.map(i=>area[i]);
      const impact = prominence(colors,fractions(amounts));
      return distribute(amounts.map((v,i)=>v/impact[i]),100);
    }
    // Two transformed references and one invented accent. The accent has
    // no source pixels. Let the smallest source area guide how much detail
    // to allow. Mist favours a broad ground, clash a more even split.
    const [ground, ink] = refs.map(i=>area[i]);
    const detail = Math.min(...area);
    const impact = prominence(colors,fractions([ground,ink,detail]));
    const [breadth, emphasis] = {mist:[1.55,.68],neon:[.95,1.15],atelier:[.46,1.55]}[mode];
    const lead = 1 + breadth * Math.sqrt(ground/ink) * impact[1]/impact[0];
    const accent = emphasis * Math.sqrt(detail/(ground+ink)) * impact[1]/impact[2];
    return distribute([lead,1,accent/(1+accent)],100);
  }
  const formatShare = s => s>0 && s<.001 ? "<0.1%" : Math.round(1000*s)/10+"%";
  window.MuseumRatios = Object.freeze({sum,weights,distribute,resize,percentages,
    fractions,suggested,prominence,styleWeights,formatShare});
  window.MuseumColors = Object.freeze({scheme, ink, oklch, srgb});
})();
