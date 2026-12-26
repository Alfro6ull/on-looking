// The unit of discovery is one treatment of one photograph, never a specimen-wide union.
(() => {
  "use strict";
  const {scheme, oklch, srgb} = window.MuseumColors;
  const {fractions,suggested,styleWeights} = window.MuseumRatios;
  const degree = Math.PI / 180;
  const modes = {
    native: "原生色", wing: "换主色", spot: "放大点缀",
    mist: "柔光", neon: "夜光", atelier: "撞色", muted: "低饱和", vintage: "浓郁复古"
  };
  const real = ["native", "wing", "spot"];
  const art = ["mist", "neon", "atelier", "muted", "vintage"];
  const names = {...modes, native:"手账三色", subject:"主体取色", detail:"局部取色"};
  const label = p => p.tonal && p.mode==="atelier" ? "明暗对比" : names[p.mode];
  function options(key) {
    const info = window.COLOR_STUDIES?.[key];
    return ["native", ...(info?.subject ? ["subject"] : []), ...(info?.detail ? ["detail"] : []), "muted","vintage","mist","neon","atelier"];
  }
  const groups = {
    place: ["雨后苔林","午夜海岸","暮色花园","雪山晨光","秋日林间","海边日落","晴空海湾","月下花园"],
    mood: ["清冷","宁静","神秘","温柔","热烈","浪漫","明快","沉静"],
    tone: ["低饱和","鲜艳","高对比","柔和","冷色调","暖色调","冷暖撞色","浅色系","深色系"],
    hue: ["绿","青","蓝","紫","粉","红","橘红","橙","黄","褐","黑","白","灰"]
  };

  // Editorial titles, hex values and references. The same dynamic amount
  // model now runs on both the handpicked and generated versions.
  // Coordinates for a new accent are deliberately absent.
  const studies = {
    d62d344f324b01b84069: {
      native: ["夜林"], wing: ["新叶"], spot: ["晴午"],
      mist: ["薄雾", ["#CFE2C1","#10463F","#F1794E"], [1,0]],
      neon: ["极光", ["#251441","#46EBD5","#D18BFF"], [0,1]],
      atelier: ["古董花园", ["#632233","#D6B466","#9BCBB9"], [0,2]]
    },
    a9bb2a9e164aaf512b7f: {
      native: ["蝶蓝"], wing: ["晴海"], spot: ["冰晶"],
      mist: ["雪后天光", ["#E5E6FC","#22437A","#D57476"], [2,0]],
      neon: ["深海电光", ["#111456","#10D4F3","#FF659D"], [0,1]],
      atelier: ["蓝调日落", ["#2241AA","#E7DEFF","#FF9346"], [0,2]]
    },
    d50255879852a1f8d502: {
      native: ["朽木"], wing: ["亚麻"],
      mist: ["麦浪", ["#EDDFB4","#65432C","#3E8879"], [1,0]],
      neon: ["炉火", ["#321C29","#F79557","#BAC2FF"], [0,2]],
      atelier: ["赤陶", ["#B05136","#F2DCAB","#284F66"], [2,1]]
    },
    f80096c23c11349a50dd: {
      native: ["草纸"], wing: ["松烟"],
      mist: ["稻田来信", ["#EEE8CD","#514D35","#B75035"], [0,1]],
      neon: ["月下银杏", ["#262F32","#E5D788","#E5829A"], [1,0]],
      atelier: ["铅白与赭", ["#D2C299","#522B19","#4C6CB9"], [0,1]]
    },
    "7844e2f300f32d223e97": {
      native: ["蓝眼斑"], spot: ["湖心"],
      mist: ["浅滩", ["#BCD6E1","#602D1E","#FFD678"], [2,0]],
      neon: ["夜焰", ["#21264F","#FF793D","#74F5E3"], [2,0]],
      atelier: ["靛蓝与柿", ["#254FA2","#F39C58","#FFF2CA"], [2,0]]
    }
  };
  const families = [
    ["胭脂","海棠","蔷薇","绯红"],["赤陶","杏花","焰火","柿子"],["琥珀","麦芽","余晖","金砂"],
    ["草木","若叶","流萤","青柠"],["松石","薄荷","极光","碧玉"],["湖水","晴空","潮汐","钴蓝"],
    ["鸢尾","风铃","星云","夜紫"],["莓果","樱花","霓虹","桃红"]
  ];
  function family(h) {
    const angle = (h / degree + 360) % 360;
    return Math.max(0, [30,62,101,161,210,262,318,348].findIndex(end => angle < end));
  }
  const cache = new Map();
  function measured(key,mode) {
    const study = window.COLOR_STUDIES[key];
    const journal = mode==="journal";
    const points = journal || mode==="native" ? window.FIELD_SWATCHES[key].points : study[mode];
    const share = fractions(study.counts[mode]);
    const amounts = suggested(share);
    const colors = points.slice(0,share.length).map(([hex,x,y],i)=>({
      hex,x,y,photoKey:key,mode:journal?"native":mode,weight:amounts[i],...(journal?{raw:true}:{})
    }));
    return {colors,share};
  }
  // Constrain the palette to the source's colourfulness. In a monochrome
  // photograph, separate the three roles by value and retain the paper tint.
  function restrain(colors, lab, mode, tonal) {
    const peak = Math.max(...lab.map(p=>p[1]));
    const limit = tonal ? Math.min(.043,peak*1.1) : peak*(1.15+Math.min(1,peak*6.5));
    if (!tonal && limit>=.25) return colors;
    const tint = lab.find(p=>p[1]===peak)[2];
    return colors.map((c,i)=>{
      let [l,ch,h] = oklch(c.hex);
      if (tonal) {
        if (mode==="neon" && i===2) l=.51;
        if (mode==="atelier" && i===2) l=oklch(colors[0].hex)[0]>.5 ? .97 : .13;
        const base = c.referenceHex && oklch(c.referenceHex);
        h = base && base[1]>.007 ? base[2] : tint;
        ch = Math.min(ch,base ? base[1]*1.1 : peak*.55);
      }
      return {...c,hex:srgb(l,Math.min(ch,limit),h)};
    });
  }
  function creative(key,mode,raw,lab,selected,live=false) {
    let refs;
    // Score a small vivid marking against the broad ground. Use a contrasting
    // swatch as ink, and a freely introduced third hue. No randomized seeds.
    const vivid = [0,1,2].sort((a,b) => lab[b][1] - lab[a][1]);
    const primary = mode === "atelier" && lab[2][1] > .055 ? 2 : vivid[0];
    const [L,C,h] = lab[primary];
    const contrast = vivid.filter(i => i !== primary).sort((a,b) => lab[a][0] - lab[b][0]);
    const dark = contrast[0], pale = contrast[1];
    const hue = C < .02 ? (lab[0][0] > .5 ? 85 : 242) * degree : h;
    const f = family(hue);
    // Let a secondary wing marking steer the contrast, even when the dominant
    // hue is the same across many specimens. Keep neutral shadows stable.
    const secondary = lab[vivid.find(i => i !== primary)];
    const turn = secondary[2] - hue;
    const offset = Math.atan2(Math.sin(turn),Math.cos(turn)) * Math.min(1,secondary[1] / .09);
    // Keep the contrast visible when the two original hues are almost opposite.
    const shift = (112 + lab[pale][0] * 68) * degree + offset * .55;
    const accent = hue + (live ? shift : Math.max(108*degree,shift));
    const inkHue = hue + .38 + offset * .38;
    let hexes;
    if (mode === "mist") {
      refs = [primary, dark];
      hexes = [srgb(.82 + L*.12, .032 + C*.24, hue), srgb(.25 + lab[dark][0]*.19, .045 + lab[dark][1]*.34, inkHue),
        srgb(.64 + L*.055, .164, accent)];
    } else if (mode === "neon") {
      refs = [dark, primary];
      hexes = [srgb(.19 + lab[dark][0]*.17, .079, hue - 1.05 + offset*.45),
        srgb(.67 + L*.20, .158 + C*.29, hue + .12), srgb(.79,.184,accent - .7)];
    } else {
      const light = L > .64;
      refs = [primary, light ? dark : pale];
      hexes = [srgb(light ? .62 + L*.22 : .34 + L*.18,.104 + C*.29,hue),
        srgb(light ? .23 + lab[dark][0]*.13 : .87 + lab[pale][0]*.085,.067,inkHue),
        srgb(light ? .52 : .72,.178,accent + .29)];
    }
    const title = families[f][art.indexOf(mode) + 1] + ["轻雾","之夜","拼贴"][art.indexOf(mode)];
    if (selected) [,hexes,refs] = selected;
    const colors = hexes.map((hex,i) => {
      const base = raw[refs[i]];
      const origin = base ? {x:base.x,y:base.y,referenceHex:base.hex} : {added:true};
      return {hex,mode,photoKey:key,...origin};
    });
    return {colors,title,refs};
  }

  // Use the original study's light/dark relationship, but measure its
  // proportions again. A local crop must never inherit the full image's hues.
  function anchors(key,mode,scope) {
    const local=scope==="detail" || !!scope?.bounds;
    const {colors:raw,share}=local ? window.MuseumPicker.extract(key,3,[],scope) : palette(key);
    const {colors,refs}=creative(key,mode,raw,raw.map(c=>oklch(c.hex)),local?null:studies[key]?.[mode],true);
    const amounts=styleWeights(colors,share,refs,mode);
    return colors.map((c,i)=>({...c,weight:amounts[i]}));
  }
  function palette(key, mode = "native") {
    const id = key + "/" + mode;
    if (cache.has(id)) return cache.get(id);
    if (mode === "detail" || mode === "subject" || mode === "native") {
      if (mode==="detail" && !window.COLOR_STUDIES[key].detail) return palette(key);
      const {colors,share} = measured(key,mode);
      const p = {id,key,mode,colors,share,title:studies[key]?.[mode]?.[0] || colorPair(colors),source:"原图取色",original:true};
      cache.set(id,p);
      return p;
    }
    const selected = studies[key]?.[mode];
    const original = real.includes(mode);
    const derived = !original && !selected;
    // Style previews and search use the same unpinned three pixels. Journal
    // swatches and editorial colour studies keep their own source coordinates.
    const raw = derived ? window.MuseumPicker.trio(key) : palette(key).colors;
    const areas = derived ? window.MuseumPicker.trioShare(key) : palette(key).share;
    const lab = raw.map(c => oklch(c.hex));
    const tonal = derived && (!!window.COLOR_STUDIES?.[key]?.tonal || lab.every(p=>p[1]<.035));
    let colors, title, refs;
    if (real.includes(mode)) {
      // Let the tiny accent lead, then use the darker or lighter remaining sample as ink.
      const ink = Math.abs(lab[2][0]-lab[0][0]) >= Math.abs(lab[2][0]-lab[1][0]) ? 0 : 1;
      const order = mode === "wing" ? [1,0,2] : mode === "spot" ? [2,ink,1-ink] : [0,1,2];
      const ratio = suggested(areas).sort((a,b)=>b-a);
      colors = order.map((i, j) => ({...raw[i], mode, weight:ratio[j]}));
    } else if (mode === "vintage" || mode === "muted") {
      refs = [0,1,2];
      colors = scheme(key, mode, raw);
    } else {
      ({colors,title,refs}=creative(key,mode,raw,lab,selected));
    }
    if (derived) colors = restrain(colors,lab,mode,tonal);
    if (refs) {
      const amounts = styleWeights(colors,areas,refs,mode);
      colors.forEach((c,i)=>{ c.weight=amounts[i]; });
      if (refs.length===3) colors.sort((a,b)=>b.weight-a.weight);
    }
    const source = original ? "原图取色" : selected?.[1] ? "手调配色" : "算法配色";
    const result = {id,key,mode,colors,title:selected?.[0] || (!tonal && title) || colorPair(colors),original,source,tonal};
    cache.set(id, result);
    return result;
  }

  // Hue labels describe rendered colors. Wing tags come only from the reviewed photo catalog.
  function hueName([l,c,h]) {
    if (l < .19) return "黑";
    if (c < .025) return l > .86 ? "白" : l < .33 ? "黑" : "灰";
    const deg = (h / degree + 360) % 360;
    if (deg <= 35 || deg > 335) return l > .69 && (c < .14 || deg > 335) ? "粉" : "红";
    if (deg < 91 && l < .59 && c < .15) return "褐";
    return deg < 49 ? "橘红" : deg < 72 ? "橙" : deg < 109 ? "黄" : deg < 171 ? "绿" :
      deg < 224 ? "青" : deg < 281 ? "蓝" : "紫";
  }
  // Give the untitled swatches a name independent of whichever mood matched.
  const pigments = {
    黑:["墨黑","炭黑"], 灰:["岩灰","银灰"], 白:["米白","月白"], 褐:["栗褐","陶褐"],
    红:["绛红","朱红"], 橘红:["砖红","橘红"], 橙:["赭橙","杏橙"], 黄:["秋黄","麦黄"],
    绿:["松绿","芽绿"], 青:["石青","湖青"], 蓝:["靛蓝","天蓝"], 紫:["墨紫","藤紫"], 粉:["蔷薇","樱粉"]
  };
  function colorPair(colors) {
    const labels = colors.map(c => {
      const pt = oklch(c.hex);
      return pigments[hueName(pt)][pt[0] > .63 ? 1 : 0];
    });
    const [a,b] = [...new Set(labels)];
    return b ? a+"与"+b : a;
  }
  // Index the same editable three-colour result that opens from a search.
  // Reserve the printed picks and their fixed studies for the journal.
  function browse(key) {
    const picker=window.MuseumPicker;
    const subject={colors:picker.trio(key),share:picker.trioShare(key),scope:"subject"};
    const scopes=picker.detail(key)?["subject","detail"]:["subject"];
    return [...scopes,...art].map(mode=>{
      const original=scopes.includes(mode);
      const raw=mode==="detail" ? picker.extract(key,3,[],mode) : subject;
      const result=window.MuseumStyles.derive(raw,original?"original":mode,3);
      const curated=studies[key]?.[mode]?.[1];
      const hand=curated && result.colors.every((c,i)=>c.hex===curated[i]);
      return describe({...result,id:key+"/"+mode,key,mode,original,tonal:window.MuseumStyles.gray(raw),
        title:hand ? studies[key][mode][0] : colorPair(result.colors),
        source:original?"原图取色":hand?"手调配色":"算法配色"});
    });
  }
  const places = {
    绿:["雨后苔林","暮色花园"], 青:["晴空海湾","午夜海岸"], 蓝:["晴空海湾","午夜海岸"],
    紫:["雪山晨光","月下花园"], 粉:["暮色花园","月下花园"], 红:["海边日落","暮色花园"],
    橘红:["海边日落","暮色花园"], 橙:["海边日落","秋日林间"], 黄:["雪山晨光","秋日林间"],
    褐:["秋日林间","秋日林间"]
  };
  function describe(p) {
    if (p.tags) return p;
    const {colors,mode} = p;
    const points = colors.map(c => oklch(c.hex));
    const hue = [...new Set(points.map(hueName))];
    const average = fn => points.reduce((v,pt,i) => v + colors[i].weight * fn(pt) / 100, 0);
    const saturation = average(pt => pt[1]);
    const span = Math.max(...points.map(pt => pt[0])) - Math.min(...points.map(pt => pt[0]));
    const deep = points[0][0] < .49, bright = points[0][0] > .74;
    const warm = pt => pt[2] > -20*degree && pt[2] < 109*degree;
    const warmPart = average(pt => pt[1] > .025 && warm(pt) ? pt[1] : 0);
    const coolPart = average(pt => pt[1] > .025 && !warm(pt) ? pt[1] : 0);
    const cold = coolPart > warmPart;
    const peak = Math.max(...points.map(pt => pt[1]));
    const soft = saturation < .088 && peak < .19 && mode !== "neon";
    const tone = [cold ? "冷色调" : "暖色调"];
    if (soft) tone.push("低饱和");
    if (saturation > .106 || peak > .19) tone.push("鲜艳");
    if (span > .46) tone.push("高对比");
    if (span < .36 || (soft && bright)) tone.push("柔和");
    if (warmPart > .017 && coolPart > .017) tone.push("冷暖撞色");
    if (bright || deep) tone.push(deep ? "深色系" : "浅色系");
    const dominant = hue.find(h => places[h]) || (cold ? "蓝" : "褐");
    const place = [places[dominant][deep ? 1 : 0]];
    if (dominant === "黄" && !cold) place[0] = soft ? "秋日林间" : "海边日落";
    if (deep && cold) place.push("午夜海岸");
    if (bright && soft && cold && !hue.includes("绿")) place.push("雪山晨光");
    if (hue.includes("绿") && soft) place.push("雨后苔林");
    const mood = [deep ? (soft ? "沉静" : "神秘") : soft ? "宁静" : "明快"];
    if (cold) mood.push("清冷");
    if (!cold && !soft) mood.push("热烈");
    if (hue.includes("粉") || hue.includes("紫") || (bright && !cold)) mood.push("浪漫");
    if (bright && soft) mood.push("温柔");
    if (mode === "neon") mood.push("神秘");
    const featured = {
      d62d344f324b01b84069: {native:"雨后苔林",mist:"雨后苔林",neon:"午夜海岸",atelier:"暮色花园"},
      a9bb2a9e164aaf512b7f: {mist:"雪山晨光",atelier:"海边日落"},
      d50255879852a1f8d502: {mist:"秋日林间",neon:"海边日落"},
      f80096c23c11349a50dd: {native:"秋日林间",mist:"秋日林间",neon:"月下花园"},
      "7844e2f300f32d223e97": {mist:"晴空海湾",neon:"海边日落",atelier:"晴空海湾"}
    }[p.key]?.[mode];
    if (featured) place.splice(0,place.length,featured);
    p.tags = {place:[...new Set(place)],mood:[...new Set(mood)], tone, hue};
    p.vector = points.map(([l,c,h],i) => [l,c*Math.cos(h),c*Math.sin(h),colors[i].weight / 100]);
    return p;
  }
  function distance(a,b) {
    const target = describe(b).vector;
    return describe(a).vector.reduce((sum,pt,i) => sum + (3-i) * pt.reduce((acc,n,j) =>
      acc + (n-target[i][j])**2,0),0);
  }
  function missing(p, filters) {
    const {tags} = describe(p);
    return Object.keys(filters).filter(group => filters[group].size &&
      !tags[group].some(tag => filters[group].has(tag)));
  }
  window.MuseumInspiration = Object.freeze({names,label,options,modes,real,art,browse,palette,anchors,measured,describe,groups,missing,distance,hueName});
})();
