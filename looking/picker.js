// Original-pixel view of the collection detail. The journal keeps its fixed
// printed swatches. A change here never edits the selected-colours workspace.
(() => {
  "use strict";
  const engine = window.MuseumPicker;
  const styles = window.MuseumStyles;
  const derivedStyles = styles.keys.filter(key=>key!=="original");
  const folder = window.MuseumPaletteFolder;
  const icon = d => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  const locked = icon("M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3");
  const unlocked = icon("M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 14v3");
  const copy = icon("M9 8h11v13H9zM6 16H4V3h11v2");
  const samePoint = (a,b) => a.x===b.x && a.y===b.y;
  const pct = window.MuseumRatios.formatShare;

  function html() {
    return `<section class="all-samples original-picker" aria-label="藏品配色">
      <div class="pick-toolbar">
        <div class="pick-types" role="group" aria-label="配色类型">
          <button type="button" data-palette-type="original">原图色</button>
          <button type="button" data-palette-type="derived">衍生色</button>
        </div>
        <div class="pick-result" aria-live="polite"><h3></h3><span>建议用量</span></div>
      </div>
      <div class="style-list" role="group" aria-label="选择衍生风格" hidden>
        ${derivedStyles.map(style=>`<button type="button" data-style="${style}"></button>`).join("")}
      </div>
      <p class="style-summary" role="status"></p>
      <div class="pick-strip" role="group" aria-label="查看取色位置和配色比例"></div>
      <div class="pick-line">
        <div class="pick-current">
          <button type="button" data-hex><i></i><code></code>${copy}</button>
          <div class="pick-change"></div>
          <dl class="study-ratios" aria-live="polite" aria-atomic="true"></dl>
          <div class="pick-actions">
            <button type="button" data-pin></button>
            <button type="button" data-extra="0"></button>
          </div>
        </div>
      </div>
      <details class="picker-adjust">
        <summary>取色设置<span></span></summary>
        <div class="pick-settings">
          <div class="pick-source">
            <div class="pick-range" role="group" aria-label="取色范围">
              <span>取色范围</span>
              <button type="button" data-scope="subject">主体</button>
              <button type="button" data-scope="detail">推荐局部</button>
              <button type="button" data-act="frameColors" aria-haspopup="dialog">
                ${icon("M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M8 8h8v8H8z")}<span>矩形框选</span>
              </button>
              <button type="button" data-act="lassoColors" aria-haspopup="dialog">
                ${icon("M7 16C1 14 1 6 8 4c5-2 13 0 13 6 0 5-6 8-11 7M10 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm-2 2.5c1 3 7 2.5 8-1")}<span>自由圈选</span>
              </button>
            </div>
            <div class="pick-count" role="group" aria-label="取色数量">
              <span>取色数量</span>
              <button type="button" data-count="0" aria-label="自动决定取色数量">自动</button>
              ${Array.from({length:8},(_,i)=>`<button type="button" data-count="${i+1}" aria-label="取 ${i+1} 色">${i+1}</button>`).join("")}
            </div>
            <div class="pick-heading"><h3>锁定原色</h3><span class="lock-total"></span>
              <button type="button" data-release hidden>全部解锁</button>
            </div>
            <div class="pick-locks" role="group" aria-label="锁定或解锁原色"></div>
            <div class="pick-notice">
              <button type="button" data-jump hidden><span class="pick-thumbnail"><img alt=""><i></i></span><span></span></button>
              <span class="sample-method" role="status"></span>
            </div>
          </div>
        </div>
      </details>
      <details class="pick-breakdown">
        <summary>查看各色比例</summary>
        <div class="pick-bars"></div>
        <div class="pick-table"></div>
        <p></p>
      </details>
    </section>`;
  }
  function mount({panel,photo,readPixel,update,locate}) {
    const root=panel.querySelector(".original-picker");
    const el=sel=>root.querySelector(sel);
    const params=new URLSearchParams(location.hash.split("?")[1]);
    const enabled=()=>panel.closest(".study").dataset.colorView==="raw";
    const detail=engine.detail(photo.key);
    const source=!enabled() && params.get("palette");
    let scope=detail && (params.get("scope")==="detail" || source==="detail") ? "detail" : "subject";
    el("[data-scope=detail]").hidden=!detail;
    const frame=el("[data-act=frameColors]");
    const lasso=el("[data-act=lassoColors]");
    lasso.dataset.id=frame.dataset.id=panel.closest(".study").querySelector("[data-act=zoom]").dataset.id;
    const wantsCrop=params.get("scope")==="custom";
    let lastRect, lastPath;
    function useRegion(selection) {
      scope=selection;
      if(selection.path) lastPath=selection.path;
      else lastRect=selection.bounds;
    }
    const bounds=()=>scope.bounds || (scope==="detail"?detail.bounds:null);
    const argsCount=Number(params.get("n") || (source?3:0));
    let n=Number.isInteger(argsCount) && argsCount>=1 && argsCount<=8 ? argsCount : 0;
    let limit=8;
    const slot=Number(params.get("slot"));
    const bySlot=params.has("slot") && Number.isInteger(slot) && slot>=0 && slot<8;
    let pins=[], active=bySlot ? slot : 0, colors=[], share=[], revision=0, choices, output;
    const outsidePins=path=>path ? pins.filter(c=>!window.MuseumRegion.contains(path,c.x+.5,c.y+.5)).length : 0;
    const requested=params.get("style") || source;
    let style=styles.keys.includes(requested)?requested:"original";
    let lastDerived=style==="original" ? derivedStyles[0] : style;
    const original=el("[data-palette-type=original]");
    const derived=el("[data-palette-type=derived]");
    const styleList=el(".style-list");
    const locks=el(".pick-locks");
    const details=panel.querySelector(".palette-details");
    const button=el("[data-pin]");
    const strip=el(".pick-strip");
    const status=el(".sample-method");
    const imageButton=panel.closest(".study").querySelector(".sample");
    // A read-only crop of the original photo. Pointer input stays on the full-size image.
    const loupe=document.createElement("div");
    loupe.className="study-loupe";
    loupe.innerHTML=`<span aria-hidden="true"><img alt=""></span><button type="button"><code></code>${copy}</button>`;
    const zoom=loupe.querySelector("img");
    zoom.src=photo.src;
    const copyPoint=loupe.querySelector("button");
    const pointCode=copyPoint.querySelector("code");
    copyPoint.onclick=()=>folder.copy(pointCode.textContent);
    el(".pick-line").append(loupe);
    // A strip opens the unmodified palette. Offer the current colour next
    // to the photo on narrow screens, where the full controls are below it.
    const quickCopy=bySlot && !params.has("palette") ? document.createElement("button") : null;
    if(quickCopy){
      quickCopy.type="button";
      quickCopy.className="strip-copy";
      quickCopy.innerHTML=`<i></i><code></code>${copy}`;
      quickCopy.onclick=()=>folder.copy(output.colors[active].hex);
      panel.closest(".study").querySelector(".sample-hint").after(quickCopy);
    }
    const jump=el("[data-jump]");
    const thumb=el(".pick-thumbnail");
    const scale=Math.min(58/photo.displayWidth,36/photo.displayHeight);
    thumb.style.width=photo.displayWidth*scale+"px";
    thumb.style.height=photo.displayHeight*scale+"px";
    thumb.querySelector("img").src=photo.src;
    let inView=true;
    const observer=new IntersectionObserver(([entry])=>{
      inView=entry.intersectionRatio>=.5;
      jump.hidden=inView || !!output?.colors[active]?.added;
    },{rootMargin:"-70px 0px 0px",threshold:.5});
    observer.observe(imageButton);

    // If one proportional segment can't fit a percentage and a touch target,
    // number all swatches equally and print each weight below its own colour.
    function sizeStrip(width) {
      if(!width || !output)return;
      const smallest=Math.min(...output.colors.map(c=>c.weight));
      strip.classList.toggle("is-indexed",width*smallest/100 < 66);
    }
    let resizeFrame;
    const stripObserver=new ResizeObserver(([entry])=>{
      cancelAnimationFrame(resizeFrame);
      resizeFrame=requestAnimationFrame(()=>sizeStrip(entry.contentRect.width));
    });
    stripObserver.observe(strip);

    function sync() {
      // Keep the same buttons and handlers in the journal/source view.
      if(enabled() && !root.contains(details)){
        el(".pick-line").after(details);
      }
      const color=output.colors[active];
      const chosen=folder.inMix(color);
      const extra=el("[data-extra]");
      extra.dataset.extra=active;
      extra.textContent=chosen ? "✓ 已加入" : "＋ 加入此色";
      extra.setAttribute("aria-pressed", chosen);
      extra.setAttribute("aria-label",(chosen ? "已加入，取消选择 " : "加入此色 ")+color.hex);
    }
    function write(params) {
      engine.encode(params,n,colors,scope);
      if(style!=="original")params.set("style",style);
      else params.delete("style");
      if (enabled()) {
        params.delete("trace");
        params.set("palette","sampled");
        params.set("colors","raw");
        params.delete("scheme");
        // A composed colour has no source pixel. Restore the result by slot,
        // without ever interpreting a reference point as a new manual pin.
        if(output.style==="original"){
          params.set("point",[colors[active].x,colors[active].y].join(","));
          params.delete("slot");
        }else{
          params.set("slot",active);
          params.delete("point");
        }
        params.delete("added");
      }
    }
    function persist() {
      const args=new URLSearchParams(location.hash.split("?")[1]);
      write(args);
      history.replaceState(history.state,"","#study?"+args);
    }
    function bar(label,swatches,values,text) {
      return `<div><span>${label}</span><span class="pick-graph" aria-hidden="true">${swatches.map((c,i)=>
        `<i data-bar="${i}" style="background:${c.hex};flex:${values[i]}" class="${i===active?"highlight":""}"></i>`).join("")}</span><b>${text}</b></div>`;
    }
    function select(i,commit=true) {
      active=i;
      const c=colors[i];
      const result=output.colors[i];
      const changed=output.style!=="original";
      const marker=thumb.querySelector("i");
      const reference=result.referenceHex || result.hex;
      loupe.hidden=!!result.added;
      copyPoint.hidden=reference===result.hex;
      jump.hidden=inView || !!result.added;
      if(!result.added){
        const x=(result.x+.5)*100/photo.displayWidth;
        const y=(result.y+.5)*100/photo.displayHeight;
        zoom.style.transform=`translate(-${x}%, -${y}%)`;
        pointCode.textContent=reference;
        copyPoint.setAttribute("aria-label","复制取样点原色 "+reference);
        marker.style.left=x+"%";
        marker.style.top=y+"%";
        marker.style.background=reference;
      }
      jump.lastElementChild.textContent="看原图";
      Array.from(strip.children).forEach((b,j)=>{
        b.setAttribute("aria-pressed",j===i);
        b.tabIndex=j===i ? 0 : -1;
      });
      el(".pick-change").textContent=result.added ? "创作色 · 原图中无取色点" :
        reference!==result.hex ? `原色 ${reference} → ${result.hex}` : "";
      // Styled colours can refer to a different source pixel, or to none.
      // Never attribute the area of the displaced slot to a new colour.
      const sourceIndex=colors.findIndex(p=>samePoint(p,result) && p.hex===reference);
      const area=sourceIndex>=0 ? share[sourceIndex] : null;
      el(".study-ratios").innerHTML=(area==null ? "" :
        `<dt>${reference===result.hex?"取色区占比":"原色占比"}</dt><dd>${area>0 && area<.001?"":"约 "}<b>${pct(area)}</b></dd>`)+
        `<dt>建议用量</dt><dd><b>${result.weight}%</b></dd>`;
      for(const control of [el("[data-hex]"),quickCopy]){
        if(!control)continue;
        control.querySelector("code").textContent=result.hex;
        control.querySelector("i").style.background=result.hex;
        control.setAttribute("aria-label",(control===quickCopy?"复制当前颜色 ":"复制 ")+result.hex);
      }
      button.hidden=sourceIndex!==i;
      const pinLabel=(c.pin?"解锁":"锁定")+(changed?"原色":"此色");
      button.innerHTML=(c.pin?locked:unlocked)+pinLabel;
      button.setAttribute("aria-label",pinLabel+" "+c.hex);
      button.setAttribute("aria-pressed",!!c.pin);
      el("[data-release]").hidden=!pins.length;
      const outside=outsidePins(scope.path);
      status.textContent=outside ? "保留了 "+outside+" 个圈外锁定色" : n>limit ? "选区内颜色较少，当前可取 "+limit+" 色" :
        scope.bounds && pins.length ? "已保留 "+pins.length+" 个锁定色" : pins.length>1 ? "至少取 "+pins.length+" 色，解锁后可减少" : "点图取色 · 点色块锁定";
      const creative=output.colors.some(v=>v.added);
      el(".pick-bars").innerHTML=(creative?"":bar(changed?"原色占比":"取色区占比",colors,share,"≈ "+pct(share[i])))+
        bar("建议用量",output.colors,output.colors.map(v=>v.weight),result.weight+"%");
      el(".pick-table").querySelectorAll("[data-show]").forEach(b=>{
        const here=+b.dataset.show===i;
        b.setAttribute("aria-pressed",here);
        b.tabIndex=here ? 0 : -1;
      });
      sync();
      if(enabled()) locate(result.added?null:result,bounds(),scope.path);
      if(commit)persist();
    }
    function renderStyle(index,commit,refresh=false) {
      const size=colors.length;
      const full=pins.length===size;
      output=choices.get(style);
      const creative=output.colors.some(c=>c.added);
      // A full set of locks temporarily yields the source pixels. Keep the
      // requested style so unlocking a swatch restores the same treatment.
      const changed=output.style!=="original";
      original.setAttribute("aria-pressed",!changed);
      derived.setAttribute("aria-pressed",changed);
      derived.disabled=full;
      styleList.hidden=!changed;
      el(".pick-result h3").textContent=size+" 色";
      el(".style-summary").textContent=full ? "原色已全部锁定，解锁任一色即可使用衍生色。" :
        changed && pins.length ? "已锁 "+pins.length+" 色，仅调整 "+(size-pins.length)+" 色" : "";
      for(const b of styleList.children){
        b.setAttribute("aria-pressed",b.dataset.style===output.style);
        if(!refresh)continue;
        const option=choices.get(b.dataset.style);
        const name=full ? styles.label(b.dataset.style,styles.gray(output)) : option.name;
        b.disabled=full;
        b.setAttribute("aria-label",name+" "+size+" 色");
        b.innerHTML=folder.strip(option.colors)+"<span>"+name+"</span>";
      }
      strip.style.setProperty("--shares",output.colors.map(c=>`minmax(0,${c.weight}fr)`).join(" "));
      strip.innerHTML=output.colors.map((c,i)=>`<button type="button" data-sample="${i}" title="${c.hex}" aria-label="第 ${i+1} 色 ${c.hex}${c.pin?" 已锁定":""}，建议用量 ${c.weight}%，${c.added?"创作色，无取色点":"查看取色位置"}" style="background:${c.hex};color:${window.MuseumColors.ink(c.hex)}">
        <span>${c.pin?locked:c.added?"创作色":""}</span><b aria-hidden="true">${i+1}</b><strong>${c.weight}%</strong></button>`).join("");
      sizeStrip(strip.clientWidth);
      // With an introduced hue there is no one-to-one area correspondence.
      // Keep measured amounts separate from the suggested usage table.
      el(".pick-table").innerHTML=creative ? `<table><thead><tr><th>配色</th><th>来源</th><th>建议用量</th></tr></thead>
        <tbody>${output.colors.map((c,i)=>`<tr><td><button type="button" data-show="${i}"><i style="background:${c.hex}"></i><code>${c.hex}</code></button></td>
          <td>${c.added?"创作色":c.pin?"锁定原色":`<code>${c.referenceHex}</code>`}</td><td>${c.weight}%</td></tr>`).join("")}</tbody></table>
        <h4>原图取色区占比</h4><div class="measured-list">${colors.map((c,i)=>`<span><i style="background:${c.hex}"></i><code>${c.hex}</code> ${pct(share[i])}</span>`).join("")}</div>` :
        `<table><thead><tr><th>原图色值</th>${changed?"<th>配色</th>":""}<th>取色区占比</th><th>建议用量</th></tr></thead>
        <tbody>${colors.map((c,i)=>`<tr><td><button type="button" data-show="${i}"><i style="background:${c.hex}"></i><code>${c.hex}</code></button></td>
          ${changed?`<td><code>${output.colors[i].hex}</code></td>`:""}<td>${pct(share[i])}</td><td>${output.colors[i].weight}%</td></tr>`).join("")}</tbody></table>`;
      el(".pick-breakdown p").textContent=creative ?
        "创作色用来增加反差，不对应原图像素。建议用量根据取色区的颜色分布和整组配色的明暗、鲜艳程度与对比度计算。" : changed ?
        "取色区占比估算原色面积。建议用量结合原色面积和调色后的明暗、鲜艳程度、对比度计算。锁定只保留色值，用量随整组颜色调整。":
        "取色区内的样本按最相近的颜色分组，换一组颜色，占比也会变。建议用量给细节色多留一些空间。";
      select(index,commit);
      update(output.colors);
    }
    function draw(focus,commit=true) {
      ++revision;
      const result=engine.extract(photo.key,n,pins,scope);
      colors=result.colors; share=result.share; limit=result.limit;
      if(n && n<pins.length)n=pins.length;
      const index=focus?colors.findIndex(c=>samePoint(c,focus)):-1;
      const size=colors.length;
      choices=new Map(styles.keys.map(key=>[key,styles.derive(result,key,n)]));
      root.style.setProperty("--n",size);
      root.style.setProperty("--compact",size>5?Math.ceil(size/2):size);
      el(".lock-total").textContent=pins.length?`已锁 ${pins.length} 色`:"";
      locks.innerHTML=colors.map((c,i)=>`<button type="button" data-lock="${i}" aria-label="${c.pin?"解锁":"锁定"}原色 ${c.hex}" aria-pressed="${!!c.pin}" style="background:${c.hex};color:${window.MuseumColors.ink(c.hex)}">${c.pin?locked:unlocked}</button>`).join("");
      for(const b of root.querySelectorAll("[data-count]")){
        const value=+b.dataset.count;
        b.setAttribute("aria-pressed",n===value);
        b.tabIndex=n===value ? 0 : -1;
        b.disabled=value!==0 && value<pins.length;
        if(!value)b.setAttribute("aria-label","自动决定取色数量，推荐 "+result.ideal+" 色");
      }
      for(const b of root.querySelectorAll("[data-scope]"))b.setAttribute("aria-pressed",b.dataset.scope===scope);
      const framed=!!scope.bounds && !scope.path;
      frame.setAttribute("aria-pressed",framed);
      frame.querySelector("span").textContent=framed ? "调整框选" : "矩形框选";
      lasso.setAttribute("aria-pressed",!!scope.path);
      lasso.querySelector("span").textContent=scope.path ? "调整圈选" : "自由圈选";
      const steps=window.MuseumRegion.paths(scope.path);
      const region=steps.some(step=>step.subtract) ? "选区取色" : steps.length>1 ? "合并 "+steps.length+" 处" :
        scope.path?"自由圈选":scope.bounds?"矩形框选":scope==="detail"?"推荐局部":"主体";
      el(".picker-adjust summary span").textContent=[region,size+" 色",el(".lock-total").textContent].filter(Boolean).join(" · ");
      renderStyle(index<0 ? Math.min(active,size-1) : index,commit,true);
    }
    function toggle(i=active) {
      const c=colors[i];
      if(c.pin) {
        pins=pins.filter(p=>p.hex!==c.hex);
        if(!pins.some(p=>p.manual)) pins.forEach(p=>p.anchor=false);
      }else pins.push({hex:c.hex,x:c.x,y:c.y});
      draw(c);
    }
    function pick(p,commit=true) {
      const known=colors.findIndex(c=>c.hex===p.hex && samePoint(p,c));
      if(known>=0 && colors[known].pin){select(known,commit);return true}
      if(pins.length>=colors.length && !pins.some(c=>c.hex===p.hex)){
        locate(colors[active],bounds(),scope.path);
        folder.message(colors.length<8?"已全部锁定，增加色数或先解锁一色":"已锁定八色，请先解锁一色");
        return false;
      }
      if(known>=0) pins.push({hex:p.hex,x:p.x,y:p.y});
      else {
        pins=pins.filter(c=>c.hex!==p.hex);
        pins.forEach(c=>c.anchor=true);
        pins.push({...p,manual:true,anchor:true});
      }
      draw(p,commit);
      return true;
    }

    // Support arrow keys in the palette controls and the expanded proportions.
    root.addEventListener("keydown",e=>{
      const group=e.target.closest(".pick-types,.style-list,.pick-count,.pick-strip,.pick-table");
      if(!group || !e.target.matches("button") || e.altKey || e.metaKey || e.ctrlKey)return;
      const items=Array.from(group.querySelectorAll("button:enabled"));
      const i=items.indexOf(e.target), end=items.length-1;
      const next={ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:end}[e.key];
      if(next===undefined)return;
      e.preventDefault();
      const b=items[(next+items.length)%items.length];
      b.click();
      b.focus();
    });
    root.addEventListener("click",e=>{
      if(e.target.hasAttribute("data-bar"))return select(+e.target.dataset.bar);
      const b=e.target.closest("button");
      if(!b)return;
      const d=b.dataset, c=colors[active];
      const top=window.scrollY;
      // Changing the locks can show or hide the style row above the controls.
      const anchorY=b.matches("[data-pin],[data-count],[data-lock],[data-scope]") ? b.getBoundingClientRect().top : null;
      let anchorButton=b;
      if("scope" in d) {
        if(scope===d.scope)return;
        scope=d.scope;
        active=0;
        draw(c.pin?c:null);
      } else if("count" in d) {
        const before=colors.length;
        n=+d.count;
        draw(c);
        if(!c.pin && colors.length>before)select(colors.length-1);
      } else if("paletteType" in d || "style" in d) {
        if(b.getAttribute("aria-pressed")==="true")return;
        if(d.style) lastDerived=d.style;
        style=d.paletteType==="original" ? "original" : lastDerived;
        const sheet=panel.closest('[role="tabpanel"]');
        sheet.style.minHeight="";
        renderStyle(active,true);
        // Near the page end a shorter result can clamp scrollY. Reserve only
        // the missing space below the controls so the next tap stays in place.
        const missing=Math.ceil(top+window.innerHeight-document.documentElement.scrollHeight);
        if(missing>0)sheet.style.minHeight=`min(100dvh, ${sheet.offsetHeight+missing}px)`;
      } else if("lock" in d) {
        toggle(+d.lock);
        anchorButton=locks.children[+d.lock];
        locks.children[active]?.focus({preventScroll:true});
      } else if("sample" in d) select(+d.sample);
      else if("show" in d) select(+d.show);
      else if("pin" in d)toggle();
      else if("release" in d){pins=[];draw(c);locks.children[active]?.focus({preventScroll:true})}
      else if("jump" in d){
        imageButton.scrollIntoView({block:"center"});
        imageButton.focus({preventScroll:true});
        return;
      } else if("hex" in d)return folder.copy(output.colors[active].hex);
      // Mobile WebKit can scroll the focused main element into view during
      // a synchronous subtree replacement. Keep the controls under the finger.
      const anchor=anchorY===null || !anchorButton ? top : window.scrollY+anchorButton.getBoundingClientRect().top-anchorY;
      if(window.scrollY!==anchor)window.scrollTo({top:anchor,behavior:"instant"});
    });
    function position(s) {
      const [x,y]=s.split(",").map(Number);
      if(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<photo.displayWidth&&y<photo.displayHeight)return {x,y};
    }
    async function restore(){
      const token=revision;
      const coords=[];
      for(const item of (params.get("pins")||"").split(".").slice(0,8)){
        if(!/^[map]\d+,\d+$/.test(item))continue;
        const p=position(item.slice(1));
        if(p)coords.push({...p,manual:item[0]==="m",anchor:item[0]!=="p"});
      }
      const target=!bySlot && params.get("palette")==="sampled" && position(params.get("point")||"");
      const valid=()=>root.isConnected && revision===token;
      if(wantsCrop){
        const region=await window.MuseumRegion.load(photo,window.MuseumRegion.readShape(photo,params));
        if(!valid())return;
        useRegion(region);
      }
      const saved=[];
      for(const p of coords){
        const hex=await readPixel(p.x,p.y);
        if(!valid())return;
        if(hex&&!saved.some(v=>hex===v.hex))saved.push({...p,hex});
      }
      if(!valid())return;
      pins=saved;
      if(bySlot)active=slot;
      draw(target,false);
      if(target&&!scope.path&&!colors.some(c=>samePoint(c,target))){
        const pending=revision;
        const hex=await readPixel(target.x,target.y);
        if(hex&&root.isConnected&&revision===pending)pick({...target,hex},false);
      }
    }
    draw(null,false);
    if(wantsCrop){
      panel.inert=true;
      panel.setAttribute("aria-busy","true");
      status.textContent="正在读取选区…";
    }
    const ready=(wantsCrop || params.has("pins")||params.get("palette")==="sampled"?restore():Promise.resolve()).catch(()=>{
      if(!root.isConnected)return;
      scope="subject";pins=[];active=0;
      draw(null,true);
      folder.message(wantsCrop?"无法读取选区，已恢复主体取色":"未能恢复取色点，可在原图上重新选色");
    }).finally(()=>{
      panel.inert=false;
      panel.removeAttribute("aria-busy");
    });
    const region={
      initial:mode=>mode==="lasso" ? lastPath : scope==="detail" ? detail.bounds : lastRect,
      preview(selection) {
        const raw=engine.extract(photo.key,n,pins,selection);
        return {...styles.derive(raw,style,n),pins:pins.length,short:n>raw.limit,outside:outsidePins(selection.path)};
      },
      apply(selection) {
        if(!root.isConnected || selection.key!==photo.key)return;
        useRegion(selection);
        active=0;
        draw(null);
        (selection.path ? lasso : frame).focus({preventScroll:true});
        panel.closest(".study").querySelector('[role="tablist"]')?.scrollIntoView({block:"nearest"});
      }
    };
    function snapshot(){
      const args=new URLSearchParams();
      write(args);
      return args;
    }
    return {sync,pick,write,snapshot,ready,region,shape:()=>scope.path || scope.bounds,show:()=>select(active),current:()=>colors[active],count:()=>n,
      customized:()=>scope!=="subject" || !!n || !!pins.length || output.style!=="original",
      style:()=>output,trial:()=>({active,share:output.share,recommended:true}),
      close(){observer.disconnect();stripObserver.disconnect();cancelAnimationFrame(resizeFrame)}};
  }
  window.OriginalPicker={html,mount};
})();
