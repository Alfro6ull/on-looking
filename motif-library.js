// Every input path (pick, import, saved work, shared link and export) uses the
// same per-image approval list and licence checks. No record-level inheritance.
(() => {
  "use strict";
  const lib = window.MuseumInspiration;
  const folder = window.MuseumPaletteFolder;
  const analysis = window.MUSEUM_MOTIFS;
  const tiers = ["CC0 1.0","CC BY 4.0","CC BY-SA 4.0"];
  const links = ["publicdomain/zero/1.0","licenses/by/4.0","licenses/by-sa/4.0"].map(t=>"https://creativecommons.org/"+t+"/");
  const styles = {field:"等高线",fan:"弧扇",trail:"曲带",print:"剪影",seal:"纹章",border:"边饰"};
  const features = {outline:"轮廓",lines:"结构线",patch:"斑块"};
  const library = new Map();
  for (const record of (window.MuseumCollection || window.MUSEUM_DATA).records) {
    for (const photo of record.photos) {
      const key=photo.key, data=analysis?.[key];
      const tier=tiers.indexOf(photo.license);
      if (!photo.hasImage || !photo.src || !photo.credit || !photo.source || !photo.evidence ||
        !window.FIELD_SWATCHES[key] || !data || tier<0 || data.license!==tier ||
        photo.licenseURL?.replace(/\/?$/,"/")!==links[tier]) continue;
      const {name,view}=folder.info(key);
      const label=[name,view].filter(Boolean).join(" · ");
      const query=[label,record.latin,record.binomial,record.accession,photo.title,record.museum,photo.credit,photo.license,
        window.MuseumColorDirectory?.collectionTerms(record)].join(" ").toLowerCase();
      library.set(key,{key,data,tier,photo,label,record,query,name,view});
    }
  }
  const modes=Object.keys(lib.modes);
  const hex = h=>typeof h==="string" && /^#[0-9A-F]{6}$/.test(h);
  function legalColor(c) {
    if (!c || !hex(c.hex)) return false;
    if (c.mode==="custom") return !c.photoKey;
    if (c.mode==="adjusted") return library.has(c.photoKey);
    if (!library.has(c.photoKey) || !folder.validColors([c])) return false;
    if (c.mode==="manual") return true;
    if (!modes.includes(c.mode)) return false;
    if (c.mode==="native") return window.FIELD_SWATCHES[c.photoKey].points.some(([h,x,y])=>c.hex===h && x===c.x && y===c.y);
    return lib.palette(c.photoKey,c.mode).colors.some(p=>p.hex===c.hex && c.x===p.x && c.y===p.y && !!c.added===!!p.added);
  }
  const between=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
  function valid(r) {
    return !!r && r.v===1 && library.has(r.shape) && library.has(r.motif) &&
      typeof r.style==="string" && Object.hasOwn(styles,r.style) &&
      typeof r.feature==="string" && Object.hasOwn(features,r.feature) &&
      between(r.density,1,4) && between(r.seed,0,9999) && between(r.turn,0,3) &&
      typeof r.clear==="boolean" && Array.isArray(r.colors) && r.colors.length===3 && r.colors.every(legalColor);
  }
  function triple(colors) {
    if (!colors?.length || !colors.slice(0,3).every(legalColor)) throw Error("配色来源未通过核对");
    const a=colors.slice(0,3).map(c=>({...c}));
    if(a.length===1) a.push({mode:"custom",hex:window.MuseumColors.ink(a[0].hex)});
    if(a.length===2){
      // Keep both chosen swatches. Pick an accent with perceptual separation
      // from both, even for two near-neutral samples.
      const {oklch,srgb}=window.MuseumColors;
      const lab=hex=>{const [l,c,h]=oklch(hex);return [l,c*Math.cos(h),c*Math.sin(h)];};
      const pair=a.map(c=>lab(c.hex));
      const hue=oklch(a[0].hex)[2];
      const rank=hex=>{
        const point=lab(hex);
        return Math.min(...pair.map(p=>Math.hypot(...p.map((v,i)=>v-point[i]))));
      };
      const candidates=[.46,.64,.80].flatMap(l=>[2.3,3.15,-2.2].map(shift=>srgb(l,.18,hue+shift)));
      const hex=candidates.sort((x,y)=>rank(y)-rank(x))[0];
      a.push({mode:"custom",hex});
    }
    return a;
  }
  function preset(){
    return {v:1,shape:"a9bb2a9e164aaf512b7f",motif:"d50255879852a1f8d502",
      colors:triple(lib.palette("f80096c23c11349a50dd","neon").colors),
      feature:"outline",style:"field",density:2,seed:0,turn:0,clear:false};
  }
  function sources(r) {
    if(!valid(r)) throw Error("作品包含未核准的素材");
    const uses=new Map();
    function add(key,role) {
      if(!key) return;
      if(!uses.has(key)) uses.set(key,{...library.get(key),roles:[]});
      const list=uses.get(key).roles;
      if(!list.includes(role))list.push(role);
    }
    for(const c of r.colors)add(c.photoKey,"取色");
    add(r.shape,"取形");
    add(r.motif,"取纹");
    return [...uses.values()];
  }
  const tierOf=r=>Math.max(...sources(r).map(s=>s.tier));
  const notes=[
    "照片均为 CC0，可改编及商用。建议保留来源。",
    "含 CC BY 照片。公开使用时请保留署名、出处、许可与修改说明。",
    "含 CC BY-SA 照片。请保留署名与修改说明，本工坊导出的改编图案按 CC BY-SA 4.0 共享。"
  ];
  function attribution(r) {
    const tier=tierOf(r);
    const lines=["观物 · "+styles[r.style]+" / "+features[r.feature],notes[tier]];
    if(tier===2) lines.push("Adapted artwork · CC BY-SA 4.0 · "+links[2]);
    lines.push("颜色 "+r.colors.map(c=>c.hex).join(" / "));
    if(r.colors.some(c=>c.mode==="adjusted"))lines.push("含自行修改的颜色，保留原始配色的照片来源。");
    if(r.colors.some(c=>c.mode==="custom"))lines.push("含自行选择或自动补齐的颜色。");
    for(const e of sources(r)){
      const p=e.photo;
      const changes=e.roles.map(role=>({取色:"采色与配色重组",取形:"提取并变换轮廓和线条",取纹:"提取局部斑纹特征并重新排列"})[role]);
      lines.push("",e.roles.join("、")+" · "+e.label,p.title+" · "+(e.record.accession||e.key),p.credit,
        p.source,p.license+" · "+p.licenseURL,
        "图像处理 · "+[p.displayTreatment,p.wallCropped?p.wallTreatment:"",...changes].filter(Boolean).join("，"));
    }
    return lines.join("\n");
  }
  function encode(r){
    if(!valid(r))throw Error("作品信息不完整");
    const {v,shape,motif,colors,feature,style,density,seed,turn,clear}=r;
    const palette=colors.map(c=>[c.photoKey||"",c.mode,c.hex,c.weight||1,c.x??null,c.y??null]);
    return btoa(JSON.stringify([v,shape,motif,palette,feature,style,density,seed,turn,clear])).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  }
  function decode(id){
    try {
      if(typeof id!=="string" || id.length>1800 || !/^[A-Za-z0-9_-]+$/.test(id))return null;
      const [v,shape,motif,palette,feature,style,density,seed,turn,clear]=JSON.parse(atob(id.replaceAll("-","+").replaceAll("_","/")));
      const colors=palette.map(([photoKey,mode,hex,weight,x,y])=>mode==="custom"&&!photoKey?{mode,hex}:mode==="adjusted"?{mode,hex,photoKey}:
        {photoKey,mode,hex,weight,...(x===null&&y===null?{added:true}:{x,y})});
      const r={v,shape,motif,colors,feature,style,density,seed,turn,clear};
      return valid(r)?r:null;
    } catch {return null;}
  }
  window.MuseumMaterials=Object.freeze({library,styles,features,tiers,links,notes,modes,valid,legalColor,
    triple,sources,tierOf,attribution,preset,encode,decode});
})();
