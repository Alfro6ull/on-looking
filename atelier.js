// The workbench stays separate from the two halls. Its in-memory draft never
// mutates the photo palette, saved sets or the current free mix.
(() => {
  "use strict";
  const M=window.MuseumMaterials,P=window.MuseumPatternInks,lib=window.MuseumInspiration;
  const folder=window.MuseumPaletteFolder,{esc}=folder;
  const storeKey="butterfly-museum-works-v1";
  const rows=[...M.library.values()];
  const slots={colors:"取色",shape:"取形",motif:"取纹"};
  const {weights,percentages,resize,distribute}=window.MuseumRatios;
  const counts=Array.from({length:8},(_,i)=>i+1);
  const modes={...Object.fromEntries(counts.map(i=>["raw"+i,"原图取色 · "+i+" 色"])),...lib.modes};
  const samples=(key,mode)=>mode.startsWith("raw")?window.MuseumPicker.extract(key,+mode.slice(3)).colors:lib.palette(key,mode).colors;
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
  let r={...M.preset(),style:"fan"},scope=0,slot="colors",currentPanel="",selectedMode="raw5",pageLimit=18;
  let pending,restoreButton,saved=[],exportKind="svg",unit=false,exportSize=2400;
  let busy=false,notification,editingId=null,sourceId="",exportClear=false;
  let active=0,baseline,dragStart,frame,thumbTimer;
  const holds=()=>Object.keys(slots).filter(k=>locks.has(k)).join(",");
  function restoreLocks(value){
    const list=typeof value==="string"?value.split(","):[];
    locks.clear();
    for(const s of list)if(Object.hasOwn(slots,s))locks.add(s);
  }
  const locks=new Set(),historyStack=[];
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
        <div class="loom-canvas"><canvas role="img"></canvas></div>
        <div class="loom-designs" role="group" aria-label="纹样构图">${Object.entries(M.styles).map(([k,v])=>
          '<button data-style="'+k+'"><canvas aria-hidden="true"></canvas><span>'+v+'</span></button>').join("")}</div>
      </div>
      <div class="loom-edit">
        <div class="loom-titling"><h3>自由组合</h3>
          <button data-do="undo" aria-label="撤销上一步" title="撤销上一步">${icons.undo}</button>
          <button data-do="random">${icons.random}换一组</button>
        </div>
        <div class="loom-sources"></div>
        <div class="loom-tune">
          <label><span data-count></span><input type="range" min="1" max="4" step="1" data-density></label>
          <button data-do="turn">${icons.turn}旋转</button><button data-do="variation">变奏</button>
        </div>
        <div class="loom-policy">${scopeInput()}<button data-do="credits"></button></div>
      </div>
    </div>
    <div class="loom-msg" role="status"></div>
  </section>`;
  function panel(type,title,markup){
    currentPanel=type;
    drawer.dataset.panel=type;
    drawer.innerHTML='<div class="loom-sheet"><header class="loom-head"><h2 id="loom-panel-heading">'+
      esc(title)+'</h2>'+closeBtn+'</header><div class="loom-pad">'+markup+'</div><div class="loom-msg" role="status"></div></div>';
    if(!drawer.open)drawer.showModal();
    drawer.scrollTop=0;
  }
  function draw(canvas,recipe,settings){
    P.preview(canvas,recipe,settings).catch(()=>{
      if(canvas.isConnected)notify("无法显示纹样，请重新选择素材");
    });
  }
  let lastThumbs="";
  function thumbnails(){
    const key=JSON.stringify([r.shape,r.motif,r.colors.map(c=>[c.hex,c.weight]),r.feature,r.seed,r.clear]);
    if(lastThumbs===key)return;
    lastThumbs=key;
    for(const b of desk.querySelectorAll("[data-style]")){
      draw(b.querySelector("canvas"),{...r,style:b.dataset.style,density:1,turn:0},{width:250,small:true});
    }
  }
  function paint(drag=false){
    const canvas=q(".loom-canvas canvas");
    canvas.setAttribute("aria-label",M.styles[r.style]+" · "+r.colors.length+" 色 · "+M.library.get(r.shape).label+"的形与"+M.library.get(r.motif).label+"的纹");
    q(".loom-canvas").classList.toggle("loom-checker",r.clear);
    q(".loom-canvas").dataset.kind=r.style;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>draw(canvas,r));
    clearTimeout(thumbTimer);
    thumbTimer=setTimeout(thumbnails,drag?160:0);
    for(const b of desk.querySelectorAll("[data-style]"))b.setAttribute("aria-pressed",b.dataset.style===r.style);
    q("[data-density]").value=r.density;
    q("[data-count]").textContent=r.style==="seal"?"花瓣 "+(4+r.density*2):"重复 × "+r.density;
    q("[data-clear-paper]").checked=r.clear;
    syncInks();
  }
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
  function inkControls(){
    const n=r.colors.length;
    return `<div class="loom-colors">
      <div class="loom-ink-tools">
        <label>用色 <select data-ink-count aria-label="纹样用色数量">${counts.map(i=>`<option value="${i}" ${i===n?"selected":""}>${i} 色</option>`).join("")}</select></label>
        <button data-do="equal" ${n===1?"hidden":""}>均分</button>
        <button data-do="cycle" ${n===1?"hidden":""} title="把下一色移到首位作为底色">换底色</button>
        <label class="loom-clear"><input type="checkbox" data-clear-paper>透明底</label>
      </div>
      <div role="group" class="loom-inks" aria-label="选择颜色调整用量" style="--inks:${n<=5?n:Math.ceil(n/2)}">
        ${r.colors.map((c,i)=>`<button data-pigment="${i}" style="--pigment:${c.hex};--label:${window.MuseumColors.ink(c.hex)}"></button>`).join("")}
      </div>
      <div class="loom-adjust">
        <label class="loom-tint"><input type="color" data-tint aria-label="修改选中色值"><i></i><code></code> 改色</label>
        <span class="loom-blank" hidden>透明区域</span>
        <input type="range" min="1" max="${101-n}" step="1" data-amount id="loom-amount" ${n===1?"hidden":""}>
        <output for="loom-amount"></output>
      </div>
      <p class="loom-ink-hint"></p>
    </div>`;
  }
  function syncInks(){
    const colors=r.colors, n=colors.length, ratios=percentages(colors);
    const c=colors[active], amount=q("[data-amount]");
    const labels=ratios.map(v=>v<.1?"<0.1%":Number(v.toFixed(1))+"%");
    q(".loom-inks").querySelectorAll("button").forEach((b,i)=>{
      b.textContent=labels[i];
      b.title=colors[i].hex;
      b.classList.toggle("transparent",r.clear&&n>1&&i===0);
      b.setAttribute("aria-pressed",i===active);
      b.setAttribute("aria-label",`第 ${i+1} 色 ${colors[i].hex}，${labels[i]}${!i&&n>1?r.clear?"，透明区域":"，底色":""}`);
    });
    q("[data-tint]").value=c.hex;
    q(".loom-tint code").textContent=c.hex;
    q(".loom-tint i").style.background=c.hex;
    amount.value=Math.round(ratios[active]);
    const blank=r.clear&&!active&&n>1;
    q(".loom-tint").hidden=blank;
    q(".loom-blank").hidden=!blank;
    const name=blank?"透明区域":c.hex;
    amount.setAttribute("aria-label",name+" 占比");
    amount.setAttribute("aria-valuetext",labels[active]);
    q(".loom-adjust output").textContent=labels[active];
    q(".loom-ink-hint").textContent=n===1?"单色按轮廓印刷，底纸可设为透明。":
      r.clear?"第一色留空，拖动滑杆调整面积。":"点选色块，拖动滑杆调占比。第一色是底色。";
  }
  function selectInk(i){
    active=i;
    baseline=weights(r.colors);
    syncInks();
  }
  function resizePalette(n){
    const old=r.colors, key=old[0].photoKey||r.shape;
    const colors=old.slice(0,n);
    const matches=window.MuseumPicker.extract(key,old.length).colors;
    if(old.every((c,i)=>c.photoKey===key&&c.mode==="sampled"&&c.hex===matches[i]?.hex&&c.weight===matches[i].weight)){
      return window.MuseumPicker.extract(key,n).colors;
    }
    if(n>colors.length){
      // Give each addition one average share. Mixing raw sample weights
      // with arbitrary draft weights would swamp an even or edited palette.
      for(const c of window.MuseumPicker.extract(key,8).colors){
        if(!colors.some(v=>v.hex===c.hex))colors.push(c);
        if(colors.length===n)break;
      }
      if(old.every(c=>c.weight===old[0].weight))return colors.map(c=>({...c,weight:1}));
      const next=distribute([...percentages(old),...colors.slice(old.length).map(()=>100/old.length)],100);
      return colors.map((c,i)=>({...c,weight:next[i]}));
    }
    return colors;
  }
  function adjustAmount(value){
    if(!dragStart)dragStart=r;
    const amounts=resize(baseline,active,value);
    r={...r,colors:r.colors.map((c,i)=>({...c,weight:amounts[i]}))};
    paint(true);
  }
  function commitAmount(){
    if(!dragStart)return;
    const previous=dragStart;
    dragStart=null;
    if(same(previous)!==same(r))remember(previous);
    syncHeader();
  }
  function renderSources(){
    active=Math.min(active,r.colors.length-1);
    baseline=weights(r.colors);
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
        ${s==="colors"?inkControls():""}
        ${s==="shape"?'<div class="loom-features">'+Object.entries(M.features).map(([k,v])=>'<button data-feature="'+k+'" aria-pressed="'+(r.feature===k)+'">'+v+'</button>').join("")+'</div>':""}
      </section>`).join("");
    syncHeader();
  }
  function syncHeader(){
    q("[data-do=undo]").disabled=!historyStack.length;
    q("[data-do=random]").disabled=locks.size===3;
    q("[data-do=credits]").textContent=liNames[M.tierOf(r)]+" · 看出处";
    q("[data-scope]").value=scope;
    q("[data-do=shelf]").innerHTML="作品集"+(saved.length?"<span> "+saved.length+"</span>":"");
    const id=same(r);
    q("[data-do=save]").disabled=saved.some(item=>item.id===id&&(item.keep||"")===holds());
  }
  function refresh(){renderSources();paint();}
  function remember(recipe){
    historyStack.push({recipe,owner:editingId,keep:holds()});
    if(historyStack.length>32)historyStack.shift();
  }
  // The encoded design can change, so the shelf entry has its own identity.
  // Always restore both on undo, including across saved works.
  function change(patch,repaint=true,opened=null){
    const next={...r,...patch};
    if(!M.valid(next)||M.tierOf(next)>scope){notify("该素材不在当前许可范围内");return false;}
    if(same(r)===same(next)&&!opened)return true;
    remember(r);
    if(opened){sourceId="";editingId=opened.uid;restoreLocks(opened.keep);}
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
      const p=M.preset(),fallback=samples(p.shape,"raw8");
      const patch={};
      const affected=[];
      const colors=r.colors.map((c,i)=>{
        if(!c.photoKey||M.library.get(c.photoKey).tier<=level)return c;
        affected.push("第 "+(i+1)+" 色"+(c.mode==="adjusted"?"（已调色）":""));
        return {...fallback[i],weight:c.weight};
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
      patch.colors=samples(key,"raw"+r.colors.length);
    }
    change(patch);
  }

  // Each picker intentionally changes a single source. Keep the selected
  // treatment visible so a derived palette cannot be mistaken for raw samples.
  function picker(s){
    slot=s;pageLimit=18;
    const detail={
      colors:"原图取色保留照片中的颜色和建议用量。也可以从我的配色带入调好的比例。",
      shape:"取照片中的轮廓和线段作为形状依据。自动描绘的线条是近似值。",
      motif:"取斑点的位置、大小和间距，控制图案节奏。标为「色样」的照片以取色点代替斑纹。"
    };
    if(s==="colors")selectedMode="raw"+r.colors.length;
    const controls=s==="colors"?'<label>配色<select data-mode-choice>'+options(modes,selectedMode)+'</select></label><button data-do="mix">从我的配色选</button>':"";
    panel("picker",slots[s]+" · 更换素材",'<div class="loom-filters"><input data-search type="search" aria-label="搜索素材" placeholder="搜名称、类别、作者或馆藏编号">'+scopeInput()+controls+'</div><p>'+detail[s]+'</p><p data-results role="status"></p><div class="loom-grid"></div><button data-do="more">加载更多</button>');
    populate();
  }
  function populate(){
    const words=d("[data-search]").value.toLowerCase().trim().split(/\s+/);
    const list=allowed().filter(item=>words.every(w=>item.query.includes(w)));
    d("[data-results]").textContent=list.length?list.length+" 张可选 · "+limits[scope]:"未找到素材，试试其他名称或调整许可范围";
    d(".loom-grid").innerHTML=list.slice(0,pageLimit).map(item=>{
      const {key,tier,photo,label,data}=item;
      const colors=slot==="colors"?samples(key,selectedMode):null;
      const type=slot==="motif"?data.spots.length+" "+({eye:"眼斑",sample:"色样",patch:"斑纹"})[data.type]+" · ":"";
      const active=colors?r.colors.length===colors.length&&r.colors.every((c,i)=>c.photoKey===key&&c.hex===colors[i]?.hex):key===r[slot];
      return '<button data-key="'+key+'" aria-pressed="'+active+'"><span class="loom-pair">'+
        '<img alt="" loading="lazy" src="'+esc(photo.wallSrc||photo.src)+'">'+
        (colors?chipRow(colors):thumb(item,slot))+'</span><span>'+esc(label)+'</span><small>'+type+M.tiers[tier]+'</small></button>';
    }).join("");
    d("[data-do=more]").hidden=list.length<=pageLimit;
  }
  let mixes=[];
  function mix(){
    mixes=folder.combinations().filter(a=>a.colors.length&&a.colors.every(M.legalColor));
    panel("mix","我的配色",'<button data-do="back">‹ 返回取色</button><p>带入整套颜色和比例。超过 8 色可以自己选取。</p>'+
      (mixes.length?mixes.map(({name,colors},i)=>{
        const palette=colors;
        const tier=Math.max(0,...palette.map(c=>M.library.get(c.photoKey)?.tier||0));
        const note=" · "+colors.length+" 色";
        return '<button class="loom-mix" data-mix="'+i+'">'+chipRow(palette)+esc(name)+note+' · '+liNames[tier]+'</button>';
      }).join(""):'<p>暂无可用组合。可以先在展厅收藏配色。</p>'));
  }
  function importPalette(colors,accept=palette=>apply({...r,colors:palette})){
    if(!colors.every(M.legalColor))return notify("配色来源未通过核对");
    if(colors.length<=8)return accept(M.palette(colors));
    panel("subset","选择纹样用色",`<p>这组有 ${colors.length} 色，最多可选 8 色。所选颜色按原比例折算。</p>
      <div class="loom-subset">${colors.map((c,i)=>`<button data-subset="${i}" aria-pressed="${i<8}"><i style="background:${c.hex}"></i>${c.hex}</button>`).join("")}</div>
      <button data-do="accept" class="loom-main">使用 8 色</button>`);
    const selected=new Set(counts.map(n=>n-1));
    d(".loom-subset").onclick=e=>{
      const b=e.target.closest("button");
      if(!b)return;
      const i=+b.dataset.subset;
      if(selected.has(i))selected.delete(i);
      else if(selected.size<8)selected.add(i);
      else return notify("已选满 8 色，请先取消一种颜色");
      b.setAttribute("aria-pressed",selected.has(i));
      d("[data-do=accept]").textContent=`使用 ${selected.size} 色`;
      d("[data-do=accept]").disabled=!selected.size;
    };
    pending=()=>importPalette(colors.filter((_,i)=>selected.has(i)),accept);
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
    exportClear=r.clear;
    if(r.style==="seal")unit=false;
    panel("export","导出纹样",'<div class="loom-output"><canvas role="img" aria-label="导出预览"></canvas><div><label>格式<select data-kind>'+options({svg:"SVG · 矢量",png:"PNG · 位图"},exportKind)+'</select></label>'+
      '<label>长边<select data-size>'+options({1200:"1200 px",2400:"2400 px",3600:"3600 px"},exportSize)+'</select></label>'+
      (r.style==="seal"?"":'<label><input type="checkbox" data-unit '+(unit?'checked':'')+'>'+(r.style==="border"?"边饰循环单元":"无缝循环单元")+'</label>')+
      '<label><input type="checkbox" data-export-clear '+(exportClear?'checked':'')+'>导出透明底</label></div></div>'+
      '<button class="loom-main" data-do="download">下载 '+exportKind.toUpperCase()+'</button>'+
      '<p>'+M.notes[M.tierOf(r)]+' 文件内嵌来源与许可，转存或发布时请一并保留署名信息。</p>'+creditActions());
    exportPreview();
  }
  function exportPreview(){
    const canvas=d(".loom-output canvas");
    const recipe={...r,clear:exportClear};
    canvas.classList.toggle("loom-checker",exportClear);
    draw(canvas,recipe,{unit,width:800});
    d("pre").textContent=M.attribution(recipe);
    d("[data-do=download]").textContent="下载 "+exportKind.toUpperCase();
  }
  async function download(kind){
    if(busy)return;
    busy=true;
    const b=d(kind==="txt"?"[data-do=txt]":"[data-do=download]");
    b.disabled=true;
    try{
      if(M.tierOf(r)>scope)throw Error();
      const recipe=currentPanel==="export"?{...r,clear:exportClear}:r;
      await window.MuseumMotifExport.download(recipe,kind,unit,exportSize);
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
        const item=M.decode(id);
        return '<div class="loom-saved"><button data-work="'+i+'"><canvas aria-hidden="true"></canvas><span>'+esc(name)+'<small>'+M.styles[item.style]+' · '+item.colors.length+' 色 · '+M.tiers[M.tierOf(item)]+'</small></span></button><button aria-label="删除'+esc(name)+'" data-remove="'+i+'">删除</button></div>';
      }).join(""):'<p>还没有作品。做好一幅纹样后点「保存」就能在这里找到。</p>'));
    drawer.querySelectorAll("[data-work]").forEach(b=>draw(b.querySelector("canvas"),M.decode(saved[b.dataset.work].id),{small:true,width:260}));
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
    else if(has("clear-paper"))change({clear:el.checked},false);
    else if(has("export-clear")){exportClear=el.checked;exportPreview();}
    else if(has("density"))change({density:+v},false);
    else if(has("mode-choice")){selectedMode=v;populate();}
    else if(has("unit")){unit=el.checked;exportPreview();}
    else if(has("size"))exportSize=+v;
    else if(has("kind")){exportKind=v;d("[data-do=download]").textContent="下载 "+v.toUpperCase();}
    else if(has("ink-count")){
      const colors=resizePalette(+v);
      change({colors});
      q("[data-ink-count]").focus({preventScroll:true});
    }else if(has("amount"))commitAmount();
    else if(has("tint")){
      const colors=r.colors.slice();
      if(colors[active].hex===v.toUpperCase())return;
      if(colors.some(c=>c.hex===v.toUpperCase())){
        syncInks();
        return notify("已有这个颜色。想用单色印刷，可把用色设为 1 色。");
      }
      const {photoKey:key,weight}=colors[active];
      colors[active]={...(key?{photoKey:key,mode:"adjusted"}:{mode:"custom"}),hex:v.toUpperCase(),weight};
      change({colors});
    }
  }
  desk.addEventListener("input",e=>{
    if(e.target.hasAttribute("data-amount"))adjustAmount(e.target.valueAsNumber);
  });
  desk.addEventListener("change",onChange);
  drawer.addEventListener("change",onChange);
  desk.addEventListener("click",e=>{
    if(e.target===desk)return window.MuseumEditorLayers.dismiss(desk);
    const b=e.target.closest("button");
    if(!b)return;
    commitAmount();
    const {style,pick,feature,lock,pigment,do:action}=b.dataset;
    if(pigment!==undefined)return selectInk(+pigment);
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
      case "close":window.MuseumEditorLayers.dismiss(desk);break;
      case "random":randomize();break;
      case "cycle":change({colors:[...r.colors.slice(1),r.colors[0]]});q("[data-do=cycle]").focus({preventScroll:true});break;
      case "equal":change({colors:r.colors.map(c=>({...c,weight:1}))});q("[data-do=equal]").focus({preventScroll:true});break;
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
    if(key)apply({...r,[slot]:slot==="colors"?M.palette(samples(key,selectedMode)):key});
    if(i!==undefined)importPalette(mixes[i].colors);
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
      case "copy":copy(d("pre").textContent,"署名");break;
    }
  });
  drawer.addEventListener("close",()=>{
    if(drawer.open)return;
    drawer.replaceChildren();
    pending=null;currentPanel="";
    if(restoreButton&&desk.open)q('[data-pick="'+restoreButton+'"]').focus({preventScroll:true});
    restoreButton="";
  });
  function showDesk(){
    clearTimeout(notification);
    q(".loom-msg").textContent="";
    saved=readSaved();
    refresh();
    window.MuseumEditorLayers.show(desk,()=>{
      if(drawer.open)drawer.close();
      if(/^#loom(?:\?|$)/.test(location.hash))history.replaceState(history.state,"","#gallery");
    });
  }
  function startDraft(recipe,owner=null,source=""){
    sourceId=source;
    r=recipe;active=0;dragStart=null;
    historyStack.length=0;
    editingId=owner?.uid||null;
    restoreLocks(owner?.keep);
    showDesk();
  }
  function open({key,colors}={}){
    if(!key&&!colors)return showDesk();
    const enter=palette=>{
      const recipe={...M.preset(),shape:key,motif:key,style:"print",colors:palette};
      if(!M.valid(recipe))return panel("invalid","无法制纹样","<p>素材来源未通过核对，请换一组颜色。</p>");
      const source=same(recipe);
      // Only resume the same source and amounts in this tab. A different
      // collection, trial or palette must start with a clean undo history.
      if(source===sourceId&&!editingId){
        showDesk();
        if(same(r)!==source)notify("已恢复本页刚才编辑的纹样");
        return;
      }
      const level=M.tierOf(recipe);
      const accept=()=>startDraft(recipe,null,source);
      if(level>scope)askPermission(level,accept);else accept();
    };
    if(!M.library.has(key)||colors&&!colors.every(M.legalColor)){
      return panel("invalid","无法制纹样","<p>素材来源未通过核对，请换一组颜色。</p>");
    }
    importPalette(colors||samples(key,"raw5"),enter);
  }
  function route(){
    const [name,args]=location.hash.slice(1).split("?");
    if(drawer.open)drawer.close();
    if(name!=="loom"){
      if(desk.open)desk.close();
      return;
    }
    const params=new URLSearchParams(args),id=params.get("work");
    const next=M.decode(id);
    if(next){
      scope=M.tierOf(next);
      startDraft(next,{keep:params.get("keep")});
      if(scope)notify(M.notes[scope]);
      return;
    }
    const style=Object.hasOwn(M.styles,params.get("style"))?params.get("style"):"fan";
    const key=window.MuseumCollection.byId.get(params.get("item"))?.photos[0]?.key;
    const n=+params.get("n");
    scope=0;
    if(id===null&&M.library.get(key)?.tier===0){
      startDraft({...M.preset(),style,shape:key,motif:key,colors:samples(key,"raw"+(counts.includes(n)?n:5))});
    }else{
      startDraft({...M.preset(),style});
      if(id!==null||params.has("item"))panel("invalid","无法打开作品","<p>链接不完整或含许可清单外的素材，已拒绝载入。关闭此提示可继续使用工坊。</p>");
    }
  }
  desk.addEventListener("close",commitAmount);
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
      button.innerHTML=`<canvas aria-hidden="true"></canvas><span>${esc(work.name)}</span>`;
      draw(button.firstElementChild,item,{small:true,width:320});
      button.onclick=()=>{
        scope=M.tierOf(item);
        startDraft(item,work);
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
