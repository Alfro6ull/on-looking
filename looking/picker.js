// Original-pixel view of the collection detail. The journal keeps its fixed
// printed swatches. A change here never edits the selected-colours workspace.
(() => {
  "use strict";
  const engine = window.MuseumPicker;
  const folder = window.MuseumPaletteFolder;
  const icon = d => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
  const locked = icon("M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3");
  const unlocked = icon("M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 14v3");
  const copy = icon("M9 8h11v13H9zM6 16H4V3h11v2");
  const samePoint = (a,b) => a.x===b.x && a.y===b.y;
  const pct = x => x>0 && x<.001 ? "&lt;0.1%" : Number((100*x).toFixed(1))+"%";

  function html() {
    return `<section class="all-samples original-picker" aria-label="原图取色">
      <div class="pick-count" role="group" aria-label="取色数量">
        <span>取色数量</span>
        <button type="button" data-count="0" aria-label="自动决定取色数量">自动</button>
        ${Array.from({length:8},(_,i)=>`<button type="button" data-count="${i+1}" aria-label="取 ${i+1} 色">${i+1}</button>`).join("")}
      </div>
      <div class="pick-strip" role="group" aria-label="选择颜色，在原图查看取色位置"></div>
      <div class="pick-line">
        <button type="button" data-hex><i></i><code></code>${copy}</button>
        <button type="button" data-pin></button>
        <button type="button" data-extra="0"></button>
      </div>
      <div class="pick-notice">
        <button type="button" data-jump hidden><span class="pick-thumbnail"><img alt=""><i></i></span><span></span></button>
        <span class="sample-method" role="status"></span><button type="button" data-release hidden>全部解锁</button>
      </div>
      <div class="pick-bars" aria-live="polite"></div>
      <details class="pick-breakdown">
        <summary>查看各色比例</summary>
        <div class="pick-table"></div>
        <p>取色区内的像素按最相近的颜色分组，换一组颜色，占比也会变。建议用量给细节色多留一些空间。收藏整套会保留这组比例，单独选几色搭配时会重新折算。</p>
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
    let pins=[], active=0, colors=[], share=[], revision=0;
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
      const color=colors[active];
      const chosen=folder.inMix(color);
      const extra=el("[data-extra]");
      extra.dataset.extra=active;
      extra.textContent=chosen ? "✓ 已加入" : "＋ 加入搭配";
      extra.setAttribute("aria-pressed", chosen);
      extra.setAttribute("aria-label",(chosen ? "取消选择 " : "加入已选 ")+color.hex);
    }
    function write(params) {
      engine.encode(params,n,colors);
      if (enabled()) {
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
    function bar(label,values,text) {
      return `<div><span>${label}</span><span class="pick-graph" aria-hidden="true">${colors.map((c,i)=>
        `<i data-bar="${i}" style="background:${c.hex};flex:${values[i]}" class="${i===active?"highlight":""}"></i>`).join("")}</span><b>${text}</b></div>`;
    }
    function select(i,commit=true) {
      active=i;
      const c=colors[i];
      const marker=thumb.querySelector("i");
      marker.style.left=(c.x+.5)*100/photo.displayWidth+"%";
      marker.style.top=(c.y+.5)*100/photo.displayHeight+"%";
      marker.style.background=c.hex;
      jump.lastElementChild.textContent=pins.length ? `已锁 ${pins.length} 色 · 看原图` : "查看原图取色点";
      Array.from(strip.children).forEach((b,j)=>{
        b.setAttribute("aria-pressed",j===i);
        b.tabIndex=j===i ? 0 : -1;
      });
      el("[data-hex] code").textContent=c.hex;
      el("[data-hex] i").style.background=c.hex;
      el("[data-hex]").setAttribute("aria-label","复制 "+c.hex);
      button.innerHTML=c.pin ? locked+"解锁此色" : unlocked+"锁定此色";
      button.setAttribute("aria-pressed",!!c.pin);
      el("[data-release]").hidden=pins.length===0 || (pins.length===1 && !!c.pin);
      status.textContent=pins.length===0 ? "点色块看取色位置，点原图锁定喜欢的颜色" :
        pins.length===colors.length ? (pins.length===8 ? "已锁定全部 8 色" : `已锁定 ${pins.length} 色，增加色数可继续取色`) :
        `已锁定 ${pins.length} 色，自动补齐 ${colors.length-pins.length} 色`;
      el(".pick-bars").innerHTML=bar("取色区占比",share,"≈ "+pct(share[i]))+
        bar("建议用量",colors.map(v=>v.weight),c.weight+"%");
      el(".pick-table").querySelectorAll("[data-show]").forEach(b=>{
        const here=+b.dataset.show===i;
        b.setAttribute("aria-pressed",here);
        b.tabIndex=here ? 0 : -1;
      });
      sync();
      if(enabled()) locate(c);
      if(commit)persist();
    }
    function draw(focus,commit=true) {
      ++revision;
      const result=engine.extract(photo.key,n,pins);
      colors=result.colors; share=result.share;
      if(n && n<pins.length)n=pins.length;
      const index=focus?colors.findIndex(c=>samePoint(c,focus)):-1;
      const size=colors.length;
      for(const b of root.querySelectorAll("[data-count]")){
        const value=+b.dataset.count;
        b.setAttribute("aria-pressed",n===value);
        b.tabIndex=n===value ? 0 : -1;
        b.disabled=value!==0 && value<pins.length;
        if(!value)b.setAttribute("aria-label","自动决定取色数量，推荐 "+result.ideal+" 色");
      }
      panel.closest(".study").querySelector("[data-colors=raw] span").textContent=size+" 色";
      strip.innerHTML=colors.map((c,i)=>`<button type="button" data-sample="${i}" aria-label="${c.hex}${c.pin?" 已锁定":""}，查看取色位置和比例" style="background:${c.hex};color:${window.MuseumColors.ink(c.hex)}">
        ${c.pin?locked:""}<code aria-hidden="true">${c.hex}</code></button>`).join("");
      el(".pick-table").innerHTML=`<table><thead><tr><th>原图色值</th><th>占比估算</th><th>建议用量</th></tr></thead>
        <tbody>${colors.map((c,i)=>`<tr><td><button type="button" data-show="${i}"><i style="background:${c.hex}"></i><code>${c.hex}</code></button></td><td>${pct(share[i])}</td><td>${c.weight}%</td></tr>`).join("")}</tbody></table>`;
      select(index<0 ? Math.min(active,size-1) : index,commit);
      update(colors);
    }
    function toggle() {
      const c=colors[active];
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
      if("count" in d) {
        const before=colors.length;
        n=+d.count;
        draw(c);
        if(!c.pin && colors.length>before)select(colors.length-1);
      } else if("sample" in d) select(+d.sample);
      else if("show" in d) select(+d.show);
      else if("pin" in d)toggle();
      else if("release" in d){pins=[];draw(c);button.focus({preventScroll:true})}
      else if("jump" in d){
        imageButton.scrollIntoView({block:"center"});
        imageButton.focus({preventScroll:true});
      } else if("hex" in d)folder.copy(c.hex);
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
      engine.encode(args,n,colors);
      args.set("point",[colors[active].x,colors[active].y].join(","));
      return args;
    }
    return {sync,pick,write,snapshot,ready,show:()=>select(active),current:()=>colors[active],count:()=>n,
      trial:()=>({active,share}),
      close:()=>observer.disconnect()};
  }
  window.OriginalPicker={html,mount};
})();
