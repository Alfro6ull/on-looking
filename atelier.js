// The workbench stays separate from the two halls. Its in-memory draft never
// mutates the photo palette, saved sets or the current free mix.
(() => {
  "use strict";
  const M=window.MuseumMaterials,P=window.MuseumPatterns,lib=window.MuseumInspiration;
  const folder=window.MuseumPaletteFolder,{esc}=folder;
  const storeKey="butterfly-museum-works-v1";
  const rows=[...M.library.values()];
  const slots={colors:"取色",shape:"取形",motif:"取纹"};
  const roles=["底色","图案","点缀"];
  const limits=["仅 CC0","含署名 · BY","含同许可共享 · BY-SA"];
  const liNames=["CC0","BY","BY-SA"];
  const icon=(d)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
  const icons={
    yes:icon("M7 10V7a5 5 0 1 1 10 0v3M5 10h14v11H5zM12 14v3"),
    no:icon("M7 10V7a5 5 0 0 1 9-3M5 10h14v11H5zM12 14v3"),
    random:icon("M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-6c1-2 2-2 4-2h3m-3-3 3 3-3 3"),
    save:icon("M5 3h14v18l-7-4-7 4Z"),
    export:icon("M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"),
    turn:icon("M20 6v6h-6M20 12a8 8 0 1 0-2 5"),
    undo:icon("M4 11l5-5M4 11l5 5M5 11h9q7 0 7 7"),
    close:icon("M6 6l12 12M6 18L18 6"),
    plus:icon("M12 4v16M4 12h16"),
    chevron:icon("M9 6l6 6-6 6")
  };
  const options=(dict,value)=>Object.entries(dict).map(([k,v])=>'<option value="'+k+'" '+(k==value?'selected':'')+'>'+esc(v)+'</option>').join("");
  function dialog(cls){
    const el=document.createElement("dialog");
    el.className="loom "+cls;
    el.setAttribute("aria-labelledby",cls+"-heading");
    document.body.append(el);
    return el;
  }
  const desk=dialog("loom-work"),drawer=dialog("loom-panel");
  const q=s=>desk.querySelector(s),d=s=>drawer.querySelector(s);
  const closeBtn='<button class="loom-x" data-do="close" aria-label="关闭" autofocus>'+icons.close+'</button>';
  const scopeInput=()=>'<label class="loom-scope">素材许可<select data-scope>'+options(limits,scope)+'</select></label>';
  let r={...M.preset(),style:"fan"},scope=0,slot="colors",currentPanel="",selectedMode="native",pageLimit=18;
  let pending,restoreButton,saved=[],liveUrl,exportKind="svg",unit=false,exportSize=2400;
  let busy=false,notification,cardUrls=[],editingId=null;
  const holds=()=>Object.keys(slots).filter(k=>locks.has(k)).join(",");
  function restoreLocks(value){
    const list=typeof value==="string"?value.split(","):[];
    locks.clear();
    for(const s of list)if(Object.hasOwn(slots,s))locks.add(s);
  }
  const locks=new Set(),historyStack=[],thumbs=new Map();
  const same=r=>M.encode(r);
  function readSaved(){
    try {
      const data=JSON.parse(localStorage.getItem(storeKey)||"[]");
      if(!Array.isArray(data))return [];
      return data.filter(o=>o&&typeof o.name==="string"&&M.decode(o.id))
        .map(o=>({...o,uid:typeof o.uid==="string"?o.uid:o.id}));
    } catch{return [];}
  }
  function persist(data){
    try {localStorage.setItem(storeKey,JSON.stringify(data));saved=data;return true;}
    catch {notify("当前浏览器无法保存，请复制链接或下载文件");return false;}
  }
  function notify(text){
    const el=(drawer.open?drawer:desk).querySelector(".loom-msg");
    clearTimeout(notification);
    document.querySelectorAll(".loom-msg").forEach(a=>a.textContent="");
    if(el){el.textContent=text;notification=setTimeout(()=>el.textContent="",3500);}
  }
  desk.innerHTML=`<section class="loom-sheet">
    <header class="loom-head"><h2 id="loom-work-heading">纹样工坊</h2>
      <button data-do="shelf">作品集</button><button data-do="save">${icons.save}保存</button>
      <button data-do="share">分享</button><button class="loom-main" data-do="export">${icons.export}导出</button>${closeBtn}
    </header>
    <div class="loom-layout">
      <div class="loom-left">
        <div class="loom-canvas"><img alt=""></div>
        <div class="loom-designs" role="group" aria-label="纹样构图">${Object.entries(M.styles).map(([k,v])=>
          '<button data-style="'+k+'"><img alt=""><span>'+v+'</span></button>').join("")}</div>
      </div>
      <div class="loom-edit">
        <div class="loom-titling"><h3>自由组合</h3>
          <button data-do="undo" aria-label="撤销上一步" title="撤销上一步">${icons.undo}</button>
          <button data-do="random">${icons.random}换一组</button>
        </div>
        <div class="loom-policy">${scopeInput()}<button data-do="credits"></button></div>
        <div class="loom-sources"></div>
        <div class="loom-tune">
          <label><span data-count></span><input type="range" min="1" max="4" step="1" data-density></label>
          <button data-do="turn">${icons.turn}旋转</button><button data-do="variation">变奏</button>
        </div>
        <label class="loom-clear"><input type="checkbox" data-clear-paper>透明底</label>
        <span class="loom-contrast" role="status"></span>
      </div>
    </div>
    <div class="loom-msg" role="status"></div>
  </section>`;
  function panel(type,title,markup){
    currentPanel=type;
    cardUrls.forEach(release);cardUrls=[];
    drawer.dataset.panel=type;
    drawer.innerHTML='<div class="loom-sheet"><header class="loom-head"><h2 id="loom-panel-heading">'+
      esc(title)+'</h2>'+closeBtn+'</header><div class="loom-pad">'+markup+'</div><div class="loom-msg" role="status"></div></div>';
    if(!drawer.open)drawer.showModal();
    drawer.scrollTop=0;
  }
  // A modal may be replaced or closed in the same tick as image decoding.
  // Detach the old view first and let in-flight blob requests settle.
  function release(url){setTimeout(()=>URL.revokeObjectURL(url),1800);}
  function makeURL(svg){return URL.createObjectURL(new Blob([svg],{type:"image/svg+xml;charset=utf-8"}));}
  function urlFor(item,thumb=false){
    const tile=P.compose(item);
    return makeURL(P.svg(item,tile,{width:thumb?400:1680}));
  }
  function paint(){
    const next=urlFor(r);
    const img=q(".loom-canvas img");
    img.src=next;img.alt=M.styles[r.style]+" · "+M.library.get(r.shape).label+"的形与"+M.library.get(r.motif).label+"的纹";
    if(liveUrl)release(liveUrl);liveUrl=next;
    q(".loom-canvas").classList.toggle("loom-checker",r.clear);
    q(".loom-canvas").dataset.kind=r.style;
    q(".loom-canvas").style.setProperty("--sheet",r.clear?"transparent":r.colors[0].hex);
    const key=JSON.stringify([r.shape,r.motif,r.colors.map(c=>c.hex),r.feature,r.seed]);
    for(const b of desk.querySelectorAll("[data-style]")){
      const style=b.dataset.style;
      b.setAttribute("aria-pressed",style===r.style);
      const old=thumbs.get(style);
      if(old?.key===key)continue;
      const url=urlFor({...r,style,density:1,turn:0,clear:false},true);
      if(old)release(old.url);
      thumbs.set(style,{key,url});b.querySelector("img").src=url;
    }
    q("[data-density]").value=r.density;
    q("[data-count]").textContent=r.style==="seal"?"花瓣 "+(4+r.density*2):"重复 × "+r.density;
    q("[data-clear-paper]").checked=r.clear;
    const [a,b]=r.colors.map(c=>window.MuseumColors.oklch(c.hex)[0]);
    q(".loom-contrast").textContent=absDiff(a,b)<.22&&!r.clear?"主辅明暗接近，可对调颜色":"";
  }
  function absDiff(a,b){return Math.abs(a-b);}
  function chipRow(colors){
    return '<span class="loom-chips">'+colors.map(c=>'<i style="background:'+c.hex+'"></i>').join("")+'</span>';
  }
  function thumb(item,kind){
    const {data,photo}=item;
    if(kind==="shape"){
      return '<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M'+data.outline.join("L")+'Z" fill="#315646"/><path stroke="#e7d5a3" stroke-width="2.2" d="'+data.veins.map(v=>'M'+v.join("L")).join("")+'"/></svg>';
    }
    if(kind==="motif"){
      const xs=data.spots.map(p=>p[0]),ys=data.spots.map(p=>p[1]),rs=data.spots.map(p=>p[2]);
      const rel=(n,values)=>(n-Math.min(...values))/(Math.max(...values)-Math.min(...values)||1);
      return '<svg viewBox="0 0 100 80" aria-hidden="true">'+data.spots.map(([x,y,t])=>
        '<circle cx="'+(12+rel(x,xs)*76)+'" cy="'+(12+rel(y,ys)*56)+'" r="'+(4+7*t/Math.max(...rs))+'" stroke="#315646" stroke-width="2" fill="#e7b47c"/>').join("")+'</svg>';
    }
    return '<img loading="lazy" alt="" src="'+esc(photo.wallSrc||photo.src)+'">';
  }
  function colorTitle(colors){
    const first=colors[0];
    const found=M.library.get(first.photoKey);
    if(!found || !colors.every(c=>c.photoKey===first.photoKey && c.mode===first.mode))return "自选配色";
    if(first.mode==="adjusted")return found.name+" · 自选色";
    if(first.mode==="sampled")return found.name+" · 原图取色";
    return found.name+" · "+(first.mode==="manual"?"自由取色":lib.palette(first.photoKey,first.mode).title);
  }
  function renderSources(){
    const color=r.colors[0];
    const normal=r.colors.every(c=>c.photoKey===color.photoKey)&&M.library.has(color.photoKey);
    const parts={colors:colorTitle(r.colors),shape:M.library.get(r.shape).label,motif:M.library.get(r.motif).label};
    const locked=s=>locks.has(s);
    const itemOf=s=>s==="colors"?normal?M.library.get(color.photoKey):null:M.library.get(r[s]);
    const label=s=>{
      const item=itemOf(s);
      if(!item)return "我的配色或自选色";
      const detail=s==="shape"?M.features[r.feature]:s==="motif"?item.data.spots.length+" 处"+({eye:"眼斑",sample:"色样",patch:"斑纹"})[item.data.type]:item.view;
      return [detail,liNames[item.tier]].filter(Boolean).join(" · ");
    };
    q(".loom-sources").innerHTML=Object.keys(slots).map(s=>`
      <section class="loom-source">
        <div class="loom-row">
          <button data-pick="${s}" aria-label="${slots[s]}，${esc(parts[s])}，更换素材">
            <span class="loom-thumb">${itemOf(s)?thumb(itemOf(s),s):chipRow(r.colors)}</span>
            <span class="loom-label"><b>${slots[s]}</b><small>${esc(label(s))}</small><span>${esc(parts[s])}</span></span>
            ${icons.chevron}
          </button>
          <button data-lock="${s}" aria-label="锁定${slots[s]}，换一组时保留" title="换一组时保留${slots[s]}" aria-pressed="${locked(s)}">${locked(s)?icons.yes:icons.no}</button>
        </div>
        ${s==="colors"?`<div class="loom-inks">${r.colors.map((c,i)=>'<label title="修改'+roles[i]+' '+c.hex+'"><input aria-label="修改'+roles[i]+'" type="color" value="'+c.hex+'" data-ink="'+i+'"><span style="background:'+c.hex+';color:'+window.MuseumColors.ink(c.hex)+'">'+roles[i]+'</span></label>').join("")}<button data-do="cycle" aria-label="轮换用色" title="轮换用色">⇄</button></div>`:""}
        ${s==="shape"?'<div class="loom-features">'+Object.entries(M.features).map(([k,v])=>'<button data-feature="'+k+'" aria-pressed="'+(r.feature===k)+'">'+v+'</button>').join("")+'</div>':""}
      </section>`).join("");
    syncHeader();
  }
  function syncHeader(){
    q("[data-do=undo]").disabled=!historyStack.length;
    q("[data-do=random]").disabled=locks.size===3;
    q("[data-do=credits]").textContent=liNames[M.tierOf(r)]+" · 看出处";
    q("[data-scope]").value=scope;
    q("[data-do=shelf]").textContent="作品集"+(saved.length?" "+saved.length:"");
    const id=same(r);
    q("[data-do=save]").disabled=saved.some(item=>item.id===id&&(item.keep||"")===holds());
  }
  function refresh(){renderSources();paint();}
  // The encoded design can change, so the shelf entry has its own identity.
  // Always restore both on undo, including across saved works.
  function change(patch,repaint=true,opened=null){
    const next={...r,...patch};
    if(!M.valid(next)||M.tierOf(next)>scope){notify("该素材不在当前许可范围内");return false;}
    if(same(r)===same(next)&&!opened)return true;
    historyStack.push({recipe:r,owner:editingId,keep:holds()});
    if(historyStack.length>32)historyStack.shift();
    if(opened){editingId=opened.uid;restoreLocks(opened.keep);}
    r=next;
    if(repaint)refresh();else{paint();syncHeader();}
    return true;
  }
  function askPermission(level,accept){
    panel("permission","确认素材范围",'<p>'+M.notes[level]+'</p><p>素材范围将从「'+limits[scope]+'」放宽到「'+limits[level]+'」。之后换一组也会使用新范围。</p><div class="loom-actions"><button data-do="close">取消</button><button class="loom-main" data-do="accept">使用并查看组合</button></div>');
    pending=()=>{scope=level;accept();};
  }
  function setScope(level){
    const replace=M.tierOf(r)>level;
    if(replace){
      const p=M.preset();
      const patch={};
      const affected=[];
      const colors=r.colors.map((c,i)=>{
        if(!c.photoKey||M.library.get(c.photoKey).tier<=level)return c;
        affected.push(roles[i]+(c.mode==="adjusted"?"（已调色）":""));
        return p.colors[i];
      });
      if(affected.length)patch.colors=colors;
      for(const s of ["shape","motif"])if(M.library.get(r[s]).tier>level)patch[s]=p[s];
      const names=affected.concat(Object.keys(patch).filter(k=>k!=="colors").map(k=>slots[k]));
      const caution=affected.some(name=>name.includes("已调色"))?"<p>在照片配色上调色后，仍保留原始来源。可先取消并保存当前作品。</p>":"";
      panel("permission","缩小素材范围",'<p>「'+names.join("、")+'」含超出范围的来源。切换后，这些位置将改用 CC0 示例，其他选择会保留。</p>'+caution+'<div class="loom-actions"><button data-do="close">取消</button><button class="loom-main" data-do="accept">替换并切换</button></div>');
      pending=()=>{scope=level;change(patch);};
      q("[data-scope]").value=scope;
    }else{
      scope=level;syncHeader();
      if(drawer.open&&currentPanel==="picker"){pageLimit=18;populate();}
      else notify(limits[scope]+" · "+allowed().length+" 张照片");
    }
  }
  const allowed=()=>rows.filter(item=>item.tier<=scope);
  const choose=items=>items[Math.floor(Math.random()*items.length)];
  function randomize(){
    const list=allowed(),patch={};
    for(const s of ["shape","motif"])if(!locks.has(s))patch[s]=choose(list.filter(e=>e.key!==r[s])).key;
    if(!locks.has("colors")){
      const key=choose(list.filter(e=>e.key!==r.colors[0].photoKey)).key;
      patch.colors=M.triple(lib.palette(key,choose(["mist","neon","atelier","wing","spot"])).colors);
    }
    change(patch);
  }

  // Each picker intentionally changes a single source. Keep the selected
  // treatment visible so a derived palette cannot be mistaken for raw samples.
  function picker(s){
    slot=s;pageLimit=18;
    const detail={
      colors:"按颜色顺序取底色、图案和点缀。原生色来自照片，其他方案会重排或调整颜色。",
      shape:"取照片中的轮廓和线段作为形状依据。自动描绘的线条是近似值。",
      motif:"取斑点的位置、大小和间距，控制图案节奏。标为「色样」的照片以取色点代替斑纹。"
    };
    const controls=s==="colors"?'<label>配色<select data-mode-choice>'+options(lib.modes,selectedMode)+'</select></label><button data-do="mix">从我的配色选</button>':"";
    panel("picker",slots[s]+" · 更换素材",'<div class="loom-filters"><input data-search type="search" aria-label="搜索素材" placeholder="搜名称、类别、作者或馆藏编号">'+scopeInput()+controls+'</div><p>'+detail[s]+'</p><p data-results role="status"></p><div class="loom-grid"></div><button data-do="more">加载更多</button>');
    populate();
  }
  function populate(){
    const words=d("[data-search]").value.toLowerCase().trim().split(/\s+/);
    const list=allowed().filter(item=>words.every(w=>item.query.includes(w)));
    d("[data-results]").textContent=list.length?list.length+" 张可选 · "+limits[scope]:"未找到素材，试试其他名称或调整许可范围";
    d(".loom-grid").innerHTML=list.slice(0,pageLimit).map(item=>{
      const {key,tier,photo,label,data}=item;
      const colors=slot==="colors"?lib.palette(key,selectedMode).colors:null;
      const type=slot==="motif"?data.spots.length+" "+({eye:"眼斑",sample:"色样",patch:"斑纹"})[data.type]+" · ":"";
      const active=colors?r.colors.every((c,i)=>c.photoKey===key&&c.hex===colors[i]?.hex):key===r[slot];
      return '<button data-key="'+key+'" aria-pressed="'+active+'"><span class="loom-pair">'+
        '<img alt="" loading="lazy" src="'+esc(photo.wallSrc||photo.src)+'">'+
        (colors?chipRow(colors.slice(0,3)):thumb(item,slot))+'</span><span>'+esc(label)+'</span><small>'+type+M.tiers[tier]+'</small></button>';
    }).join("");
    d("[data-do=more]").hidden=list.length<=pageLimit;
  }
  let mixes=[];
  function mix(){
    mixes=folder.combinations().filter(a=>a.colors.length&&a.colors.slice(0,3).every(M.legalColor));
    panel("mix","我的配色",'<button data-do="back">‹ 返回取色</button><p>依次使用前三色，少于三色时自动补齐。可在「作品试色」里调整顺序。</p>'+
      (mixes.length?mixes.map(({name,colors},i)=>{
        const palette=M.triple(colors);
        const tier=Math.max(0,...palette.map(c=>M.library.get(c.photoKey)?.tier||0));
        const note=colors.length<3?" · 补 "+(3-colors.length)+" 色":"";
        return '<button class="loom-mix" data-mix="'+i+'">'+chipRow(palette)+esc(name)+note+' · '+liNames[tier]+'</button>';
      }).join(""):'<p>暂无可用组合。可以先在展厅收藏配色。</p>'));
  }
  function showCredits(){
    const level=M.tierOf(r);
    const info=M.sources(r).map(({label,photo:p,roles,data})=>{
      const detail=roles.includes("取纹")?({eye:"按照片标注的眼斑",sample:"用原图取色点估计节奏",patch:"自动识别的局部对比斑点"})[data.type]:"";
      return '<section class="loom-credit"><img loading="lazy" src="'+esc(p.wallSrc||p.src)+'" alt="'+esc(label)+'"><div><b>'+roles.join("、")+' · '+esc(label)+'</b>'+
        '<p>'+esc(p.title)+'<br>'+esc(p.credit)+'</p><a target="_blank" rel="noopener" href="'+esc(p.source)+'">原图记录 ↗</a>　<a target="_blank" rel="noopener" href="'+esc(p.licenseURL)+'">'+esc(p.license)+' ↗</a>'+
        (detail?'<p>'+detail+' · '+data.spots.length+' 处</p>':'')+'</div></section>';
    }).join("");
    panel("credits","出处与许可",'<p>'+M.notes[level]+'</p>'+info+
      '<p>工坊根据轮廓、近似线段和斑点生成设计图案。配色可重排、调色或自选，结构线与斑点仅作设计参考。</p>'+creditActions());
  }
  const creditActions=()=>'<details><summary>查看完整署名与改动</summary><pre>'+esc(M.attribution(r))+'</pre></details><div class="loom-actions"><button data-do="txt">下载署名 TXT</button><button data-do="copy">复制署名</button></div>';
  function showExport(){
    if(r.style==="seal")unit=false;
    panel("export","导出纹样",'<div class="loom-output"><img alt="导出预览"><div><label>格式<select data-kind>'+options({svg:"SVG · 矢量",png:"PNG · 位图"},exportKind)+'</select></label>'+
      '<label>长边<select data-size>'+options({1200:"1200 px",2400:"2400 px",3600:"3600 px"},exportSize)+'</select></label>'+
      (r.style==="seal"?"":'<label><input type="checkbox" data-unit '+(unit?'checked':'')+'>'+(r.style==="border"?"边饰循环单元":"无缝循环单元")+'</label>')+
      '<label><input type="checkbox" data-clear-paper '+(r.clear?'checked':'')+'>透明底</label></div></div>'+
      '<button class="loom-main" data-do="download">下载 '+exportKind.toUpperCase()+'</button>'+
      '<p>'+M.notes[M.tierOf(r)]+' 文件内嵌来源与许可，转存或发布时请一并保留署名信息。</p>'+creditActions());
    exportPreview();
  }
  function exportPreview(){
    const img=d(".loom-output img");
    const url=makeURL(P.svg(r,P.compose(r),{unit,width:600}));
    cardUrls.push(url);img.src=url;img.classList.toggle("loom-checker",r.clear);
    d("[data-do=download]").textContent="下载 "+exportKind.toUpperCase();
  }
  async function download(kind){
    if(busy)return;
    busy=true;
    const b=d(kind==="txt"?"[data-do=txt]":"[data-do=download]");
    b.disabled=true;
    try{
      if(M.tierOf(r)>scope)throw Error();
      await window.MuseumMotifExport.download(r,kind,unit,exportSize);
      if(b.isConnected)notify("已生成 "+kind.toUpperCase()+" 文件");
    }catch{if(b.isConnected)notify("导出失败，请尝试较小尺寸或 SVG");}
    finally{busy=false;b.disabled=false;}
  }
  async function copy(value,what){
    try{await navigator.clipboard.writeText(value);notify("已复制"+what);}
    catch{
      panel("copy","复制"+what,'<p>请手动复制以下内容</p><textarea readonly aria-label="'+what+'">'+esc(value)+'</textarea>');
      const a=d("textarea");a.focus();a.select();
    }
  }
  function share(){
    const url=new URL(location.href);
    url.hash="loom?work="+same(r)+(locks.size?"&keep="+holds():"");
    copy(url.href,"作品链接");
  }
  function uniqueName(title,list){
    let candidate=title;
    for(let i=2;list.some(item=>item.name===candidate);i++)candidate=title.slice(0,42)+" · "+i;
    return candidate;
  }
  function save(){
    const previous=saved.find(item=>item.uid===editingId);
    const title=previous?.name||uniqueName(M.library.get(r.shape).name+" · "+M.styles[r.style],saved);
    const actions=previous?'<div class="loom-actions"><button class="loom-main" value="update">更新原作</button><button value="new">另存副本</button></div>':'<button class="loom-main" value="new">保存作品</button>';
    panel("save","保存到作品集",'<form><label>作品名<input type="text" maxlength="48" required value="'+esc(title)+'" name="title"></label><p>作品保存在当前浏览器中。复制分享链接可在其他设备继续编辑。</p>'+actions+'</form>');
    d("input").focus();d("input").select();
  }
  function shelf(){
    saved=readSaved();
    panel("shelf","作品集",'<p>保存在当前浏览器中。选择一幅作品继续编辑。</p>'+
      (saved.length?saved.map(({name,id},i)=>{
        const item=M.decode(id),url=urlFor(item,true);cardUrls.push(url);
        return '<div class="loom-saved"><button data-work="'+i+'"><img alt="" loading="lazy" src="'+url+'"><span>'+esc(name)+'<small>'+M.styles[item.style]+' · '+M.tiers[M.tierOf(item)]+'</small></span></button><button aria-label="删除'+esc(name)+'" data-remove="'+i+'">删除</button></div>';
      }).join(""):'<p>还没有作品。做好一幅纹样后点「保存」就能在这里找到。</p>'));
  }
  function remove(i){
    const item=saved[i];
    panel("permission","删除作品",'<p>要从此浏览器删除「'+esc(item.name)+'」吗？</p><div class="loom-actions"><button data-do="shelf">取消</button><button data-do="accept">确认删除</button></div>');
    pending=()=>{if(persist(readSaved().filter(a=>a.uid!==item.uid))){syncHeader();shelf();}};
  }
  function apply(next,opened){
    if(!M.valid(next))return notify("素材信息不完整或不在许可清单内");
    const level=M.tierOf(next);
    const accept=()=>{
      drawer.close();
      change(next,true,opened);
      syncHeader();
    };
    if(level>scope)askPermission(level,accept);else accept();
  }
  function undo(){
    if(!historyStack.length)return;
    const {recipe,owner,keep}=historyStack.at(-1),level=M.tierOf(recipe);
    const accept=()=>{
      historyStack.pop();r=recipe;editingId=owner;restoreLocks(keep);refresh();
    };
    if(level>scope)askPermission(level,accept);else accept();
  }

  drawer.addEventListener("submit",event=>{
    event.preventDefault();
    const name=d("[name=title]").value.trim(),id=same(r);
    if(!name)return notify("请填写作品名");
    const update=event.submitter?.value==="update";
    const all=readSaved();
    if(update&&!all.some(item=>item.uid===editingId))return notify("原作已变更，请另存副本");
    const uid=update?editingId:(window.crypto.randomUUID?.()||Date.now()+"-"+Math.random());
    const rest=all.filter(item=>item.uid!==uid);
    const title=uniqueName(name,rest);
    if(persist([{name:title,id,uid,keep:holds()},...rest])){
      editingId=uid;drawer.close();syncHeader();notify((update?"已更新「":"已保存「")+title+"」");
    }
  });
  drawer.addEventListener("input",e=>{
    if(e.target.hasAttribute("data-search")){pageLimit=18;populate();}
  });
  function onChange(e){
    const el=e.target,v=el.value,has=name=>el.hasAttribute("data-"+name);
    if(has("scope"))setScope(+v);
    else if(has("clear-paper")){
      change({clear:el.checked},false);
      if(drawer.open)exportPreview();
    }else if(has("density"))change({density:+v},false);
    else if(has("mode-choice")){selectedMode=v;populate();}
    else if(has("unit")){unit=el.checked;exportPreview();}
    else if(has("size"))exportSize=+v;
    else if(has("kind")){exportKind=v;d("[data-do=download]").textContent="下载 "+v.toUpperCase();}
    else if(has("ink")){
      const colors=r.colors.slice();
      if(colors[el.dataset.ink].hex===v.toUpperCase())return;
      const key=colors[el.dataset.ink].photoKey;
      colors[el.dataset.ink]={...(key?{photoKey:key,mode:"adjusted"}:{mode:"custom"}),hex:v.toUpperCase()};
      change({colors});
    }
  }
  desk.addEventListener("change",onChange);
  drawer.addEventListener("change",onChange);
  desk.addEventListener("click",e=>{
    if(e.target===desk)return desk.close();
    const b=e.target.closest("button");
    if(!b)return;
    const {style,pick,feature,lock,do:action}=b.dataset;
    if(style)change({style},false);
    if(pick){restoreButton=pick;picker(pick);}
    if(feature){change({feature});q('[data-feature="'+feature+'"]').focus({preventScroll:true});}
    if(lock){
      if(locks.has(lock))locks.delete(lock);else locks.add(lock);
      b.setAttribute("aria-pressed",locks.has(lock));
      b.innerHTML=locks.has(lock)?icons.yes:icons.no;
      syncHeader();notify(locks.has(lock)?"换一组时保留"+slots[lock]:"已解锁"+slots[lock]);
    }
    switch(action){
      case "close":desk.close();break;
      case "random":randomize();break;
      case "cycle":change({colors:[r.colors[1],r.colors[2],r.colors[0]]});q("[data-do=cycle]").focus({preventScroll:true});break;
      case "undo":undo();break;
      case "turn":change({turn:(r.turn+1)%4},false);break;
      case "variation":change({seed:(r.seed+1)%10000},false);break;
      case "save":save();break;
      case "shelf":shelf();break;
      case "share":share();break;
      case "credits":showCredits();break;
      case "export":showExport();break;
    }
  });
  drawer.addEventListener("click",e=>{
    if(e.target===drawer)return drawer.close();
    const b=e.target.closest("button");
    if(!b)return;
    const {key,mix:i,work,remove:index,do:action}=b.dataset;
    if(key)apply({...r,[slot]:slot==="colors"?M.triple(lib.palette(key,selectedMode).colors):key});
    if(i!==undefined)apply({...r,colors:M.triple(mixes[i].colors)});
    if(work!==undefined)apply(M.decode(saved[work].id),saved[work]);
    if(index!==undefined)remove(+index);
    switch(action){
      case "close":drawer.close();break;
      case "accept":{const fn=pending;drawer.close();fn?.();break;}
      case "more":pageLimit+=18;populate();d(".loom-grid").children[pageLimit-18]?.focus();break;
      case "mix":mix();break;
      case "back":picker("colors");break;
      case "shelf":shelf();break;
      case "download":download(exportKind);break;
      case "txt":download("txt");break;
      case "copy":copy(M.attribution(r),"署名");break;
    }
  });
  drawer.addEventListener("close",()=>{
    if(drawer.open)return;
    drawer.replaceChildren();
    pending=null;currentPanel="";
    cardUrls.forEach(release);cardUrls=[];
    if(restoreButton&&desk.open)q('[data-pick="'+restoreButton+'"]').focus({preventScroll:true});
    restoreButton="";
  });
  function open({key,colors}={}){
    saved=readSaved();
    if(!desk.open){
      refresh();desk.showModal();desk.scrollTop=0;
    }
    if(key||colors){
      try{
        const patch=key?{shape:key,motif:key,style:"print"}:{};
        if(colors)patch.colors=M.triple(colors);
        apply({...r,...patch},key?{uid:null,keep:""}:null);
      }catch{notify("配色信息不完整，未载入");}
    }
  }
  function route(){
    const [name,args]=location.hash.slice(1).split("?");
    if(name!=="loom"){
      if(drawer.open)drawer.close();
      if(desk.open)desk.close();
      return;
    }
    if(drawer.open)drawer.close();
    const params=new URLSearchParams(args),id=params.get("work");
    const next=M.decode(id);
    if(next){
      r=next;scope=M.tierOf(r);historyStack.length=0;editingId=null;restoreLocks(params.get("keep"));
      if(desk.open)refresh();
    }
    if(id===null&&Object.hasOwn(M.styles,params.get("style")))change({style:params.get("style")},false);
    open();
    if(id!==null&&!next)panel("invalid","无法打开作品","<p>链接不完整或含许可清单外的素材，已拒绝载入。关闭此提示可继续使用工坊。</p>");
    else if(next&&scope)notify(M.notes[scope]);
  }
  desk.addEventListener("close",()=>{
    if(/^#loom(?:\?|$)/.test(location.hash))history.replaceState(history.state,"","#gallery");
  });
  window.addEventListener("storage",e=>{
    if(e.key!==storeKey&&e.key!==null)return;
    saved=readSaved();syncHeader();
    if(drawer.open&&currentPanel==="shelf")shelf();
  });
  document.querySelector(".loom-open")?.addEventListener("click",()=>open(window.MuseumPalette.study()||{}));
  function renderShelf(parent) {
    if(!parent) return;
    const works=readSaved();
    parent.replaceChildren();
    if(!works.length) return;
    const section=document.createElement("section");
    section.className="shelf pattern-shelf";
    section.innerHTML=`<h2>保存的纹样<small>${works.length} 幅</small></h2><div></div>`;
    parent.append(section);
    for(const work of works){
      const item=M.decode(work.id);
      const button=document.createElement("button");
      button.innerHTML=`<img alt=""><span>${esc(work.name)}</span>`;
      const img=button.firstElementChild, url=urlFor(item,true);
      img.onload=img.onerror=()=>release(url);
      img.src=url;
      button.onclick=()=>{
        r=item;scope=M.tierOf(r);editingId=work.uid;restoreLocks(work.keep);
        historyStack.length=0;open();
      };
      section.lastElementChild.append(button);
    }
  }
  desk.addEventListener("close",()=>{
    const parent=document.getElementById("savedPatterns");
    if(!parent) return;
    renderShelf(parent);
    document.querySelector("#main .emptyPocket").hidden=!!document.querySelector("#main .shelf,#main .kept-palettes");
  });
  window.MuseumLoom=Object.freeze({open,renderShelf,saved:readSaved});
  window.addEventListener("hashchange",route);
  route();
})();
