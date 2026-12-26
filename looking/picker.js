// Original-pixel view of the collection detail. The journal keeps its fixed
// printed swatches. A change here never edits the selected-colours workspace.
(() => {
  "use strict";
  const engine = window.MuseumPicker;
  const styles = window.MuseumStyles;
  const folder = window.MuseumPaletteFolder;
  const icon = d => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  const locked = icon("M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3");
  const unlocked = icon("M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 14v3");
  const copy = icon("M9 8h11v13H9zM6 16H4V3h11v2");
  const samePoint = (a,b) => a.x===b.x && a.y===b.y;
  const pct = window.MuseumRatios.formatShare;

  function html() {
    return `<section class="all-samples original-picker" aria-label="原图取色">
      <div class="pick-count" role="group" aria-label="取色数量">
        <span>取色数量</span>
        <button type="button" data-count="0" aria-label="自动决定取色数量">自动</button>
        ${Array.from({length:8},(_,i)=>`<button type="button" data-count="${i+1}" aria-label="取 ${i+1} 色">${i+1}</button>`).join("")}
      </div>
      <div class="pick-heading"><h3>原图色块</h3><span class="lock-total"></span>
        <button type="button" data-release hidden>全部解锁</button>
      </div>
      <div class="pick-locks" role="group" aria-label="锁定或解锁原色"></div>
      <div class="pick-notice">
        <button type="button" data-jump hidden><span class="pick-thumbnail"><img alt=""><i></i></span><span></span></button>
        <span class="sample-method" role="status"></span>
      </div>
      <section class="style-picker" aria-label="选择配色风格">
        <div class="pick-heading"><h3>配色风格</h3><span class="style-summary"></span></div>
        <div class="style-list" role="group" aria-label="切换风格">
          ${styles.keys.map(style=>`<button type="button" data-style="${style}"></button>`).join("")}
        </div>
      </section>
      <div class="pick-heading pick-result"><h3 aria-live="polite"></h3><span class="pick-change"></span></div>
      <div class="pick-strip" role="group" aria-label="查看取色位置和配色比例"></div>
      <div class="pick-line">
        <button type="button" data-hex><i></i><code></code>${copy}</button>
        <button type="button" data-pin></button>
        <button type="button" data-extra="0"></button>
      </div>
      <div class="pick-bars" aria-live="polite"></div>
      <details class="pick-breakdown">
        <summary>查看各色比例</summary>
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
    const argsCount=Number(params.get("n"));
    let n=Number.isInteger(argsCount) && argsCount>=1 && argsCount<=8 ? argsCount : 0;
    let pins=[], active=0, colors=[], share=[], revision=0, choices, output;
    let style=styles.keys.includes(params.get("style"))?params.get("style"):"original";
    const locks=el(".pick-locks");
    const button=el("[data-pin]");
    const strip=el(".pick-strip");
    const status=el(".sample-method");
    const imageButton=panel.closest(".study").querySelector(".sample");
    const jump=el("[data-jump]");
    const thumb=el(".pick-thumbnail");
    const scale=Math.min(58/photo.displayWidth,36/photo.displayHeight);
    thumb.style.width=photo.displayWidth*scale+"px";
    thumb.style.height=photo.displayHeight*scale+"px";
    thumb.querySelector("img").src=photo.src;
    const observer=new IntersectionObserver(([entry])=>{
      jump.hidden=entry.intersectionRatio>=.5;
    },{rootMargin:"-70px 0px 0px",threshold:.5});
    observer.observe(imageButton);

    function sync() {
      const color=output.colors[active];
      const chosen=folder.inMix(color);
      const extra=el("[data-extra]");
      extra.dataset.extra=active;
      extra.textContent=chosen ? "✓ 已加入" : "＋ 加入搭配";
      extra.setAttribute("aria-pressed", chosen);
      extra.setAttribute("aria-label",(chosen ? "取消选择 " : "加入已选 ")+color.hex);
    }
    function write(params) {
      engine.encode(params,n,colors);
      if(style!=="original")params.set("style",style);
      else params.delete("style");
      if (enabled()) {
        params.delete("trace");
        params.set("palette","sampled");
        params.set("colors","raw");
        params.delete("scheme");
        params.set("point",[colors[active].x,colors[active].y].join(","));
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
      marker.style.left=(c.x+.5)*100/photo.displayWidth+"%";
      marker.style.top=(c.y+.5)*100/photo.displayHeight+"%";
      marker.style.background=c.hex;
      jump.lastElementChild.textContent="看原图";
      Array.from(strip.children).forEach((b,j)=>{
        b.setAttribute("aria-pressed",j===i);
        b.tabIndex=j===i ? 0 : -1;
      });
      el(".pick-change").innerHTML=c.pin?locked+" 已锁定 "+c.hex:changed?
        `<i style="background:${c.hex}"></i>${c.hex} → <i style="background:${result.hex}"></i>${result.hex}`:
        "点色块查看取色位置";
      el("[data-hex] code").textContent=result.hex;
      el("[data-hex] i").style.background=result.hex;
      el("[data-hex]").setAttribute("aria-label","复制 "+result.hex);
      button.innerHTML=c.pin ? locked+"解锁原色" : unlocked+"锁定原色";
      button.setAttribute("aria-label",(c.pin?"解锁":"锁定")+"原色 "+c.hex);
      button.setAttribute("aria-pressed",!!c.pin);
      el("[data-release]").hidden=!pins.length;
      status.textContent=pins.length>1 ? "至少取 "+pins.length+" 色，解锁后可减少" : "点图取色 · 点色块锁定";
      el(".pick-bars").innerHTML=bar(changed?"原色占比":"取色区占比",colors,share,"≈ "+pct(share[i]))+
        bar("建议用量",output.colors,output.colors.map(v=>v.weight),result.weight+"%");
      el(".pick-table").querySelectorAll("[data-show]").forEach(b=>{
        const here=+b.dataset.show===i;
        b.setAttribute("aria-pressed",here);
        b.tabIndex=here ? 0 : -1;
      });
      sync();
      if(enabled()) locate(c);
      if(commit)persist();
    }
    function renderStyle(index,commit,refresh=false) {
      const size=colors.length;
      const full=pins.length===size;
      output=choices.get(style);
      el(".style-summary").textContent=full ? "已全锁，解锁后可调色" : output.style==="original" ? "保留原图色值" :
        (pins.length?"保留 "+pins.length+" 色 · ":"")+"调整 "+(size-pins.length)+" 色";
      el(".pick-result h3").textContent=output.name+" · "+size+" 色";
      for(const b of root.querySelectorAll("[data-style]")){
        b.setAttribute("aria-pressed",b.dataset.style===output.style);
        if(!refresh)continue;
        const option=choices.get(b.dataset.style);
        const name=full ? styles.label(b.dataset.style,styles.gray(output)) : option.name;
        b.disabled=full;
        b.setAttribute("aria-label",name+" "+size+" 色");
        b.innerHTML=folder.strip(option.colors)+"<span>"+name+"</span>";
      }
      const changed=output.style!=="original";
      strip.innerHTML=output.colors.map((c,i)=>`<button type="button" data-sample="${i}" aria-label="${c.hex}${c.pin?" 已锁定":""}，建议用量 ${c.weight}%，查看取色位置" style="background:${c.hex};color:${window.MuseumColors.ink(c.hex)}">
        <span>${c.pin?locked:""}</span><strong>${c.weight}%</strong><code aria-hidden="true">${c.hex}</code></button>`).join("");
      el(".pick-table").innerHTML=`<table><thead><tr><th>原图色值</th>${changed?"<th>配色</th>":""}<th>取色区占比</th><th>建议用量</th></tr></thead>
        <tbody>${colors.map((c,i)=>`<tr><td><button type="button" data-show="${i}"><i style="background:${c.hex}"></i><code>${c.hex}</code></button></td>
          ${changed?`<td><code>${output.colors[i].hex}</code></td>`:""}<td>${pct(share[i])}</td><td>${output.colors[i].weight}%</td></tr>`).join("")}</tbody></table>`;
      el(".pick-breakdown p").textContent=changed ?
        "取色区占比估算原色面积。建议用量结合原色面积和调色后的明暗、鲜艳程度、对比度计算。锁定只保留色值，用量随整组颜色调整。":
        "取色区内的样本按最相近的颜色分组，换一组颜色，占比也会变。建议用量给细节色多留一些空间。";
      select(index,commit);
      update(output.colors);
    }
    function draw(focus,commit=true) {
      ++revision;
      const result=engine.extract(photo.key,n,pins);
      colors=result.colors; share=result.share;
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
      panel.closest(".study").querySelector("[data-colors=raw] span").textContent=size+" 色";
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
        locate(colors[active]);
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

    // Keep a single tab stop per strip, including the expanded proportions.
    root.addEventListener("keydown",e=>{
      const group=e.target.closest(".pick-count,.pick-strip,.pick-table");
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
      if("count" in d) {
        const before=colors.length;
        n=+d.count;
        draw(c);
        if(!c.pin && colors.length>before)select(colors.length-1);
      } else if("style" in d) {
        style=d.style;
        renderStyle(active,true);
      } else if("lock" in d) {
        toggle(+d.lock);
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
      if(window.scrollY!==top)window.scrollTo({top,behavior:"instant"});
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
      const target=params.get("palette")==="sampled" && position(params.get("point")||"");
      const valid=()=>root.isConnected && revision===token;
      const saved=[];
      for(const p of coords){
        const hex=await readPixel(p.x,p.y);
        if(!valid())return;
        if(hex&&!saved.some(v=>hex===v.hex))saved.push({...p,hex});
      }
      if(!valid())return;
      pins=saved;
      draw(target,false);
      if(target&&!colors.some(c=>samePoint(c,target))){
        const pending=revision;
        const hex=await readPixel(target.x,target.y);
        if(hex&&root.isConnected&&revision===pending)pick({...target,hex},false);
      }
    }
    draw(null,false);
    const ready=(params.has("pins")||params.get("palette")==="sampled"?restore():Promise.resolve()).catch(()=>{
      if(root.isConnected)folder.message("未能恢复取色点，可在原图上重新选色");
    });
    function snapshot(){
      const args=new URLSearchParams();
      write(args);
      args.set("point",[colors[active].x,colors[active].y].join(","));
      return args;
    }
    return {sync,pick,write,snapshot,ready,show:()=>select(active),current:()=>colors[active],count:()=>n,
      style:()=>output,trial:()=>({active,share:output.share,recommended:true}),
      close:()=>observer.disconnect()};
  }
  window.OriginalPicker={html,mount};
})();
