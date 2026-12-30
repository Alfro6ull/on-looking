(() => {
  "use strict";
  const folder = window.MuseumPaletteFolder;
  const lib = window.MuseumInspiration;
  const {formatShare} = window.MuseumRatios;
  function ratioGuide({colors,share,mode}, expanded) {
    let note;
    if (share) {
      const region = {detail:"选中的局部",subject:"主体取色区",native:"手账取色区"}[mode];
      note = `面积按${region}内的样本估算。建议用量会放大小面积的颜色。在「试色」里可切换比例。`;
    } else {
      note = colors.some(c=>c.added)
        ? "先看两种参考色的面积，再按调色后的明暗、鲜艳程度和对比度分配用量。新增颜色的用量参考原图中最小一块颜色的占比。"
        : "从原图三色的面积出发，按调色后的明暗、鲜艳程度和对比度调整用量。越醒目的颜色，需要的面积越小。";
    }
    return `<details class="scheme-guide" ${expanded?"open":""}>
      <summary><strong>建议用量</strong><span>${share?"对比取色区占比":"用量怎么算"}</span></summary>
      ${share?`<table><thead><tr><th>颜色</th><th>取色区占比</th><th>建议用量</th></tr></thead>
        <tbody>${colors.map((c,i)=>`<tr><th scope="row"><i style="background:${c.hex}"></i>${c.hex}</th>
          <td>${formatShare(share[i])}</td><td>${c.weight}%</td></tr>`).join("")}</tbody></table>`:""}
      <p>${note}</p>
    </details>`;
  }
  const schemeButtons = (key,options) => options.map(style => {
    const option = lib.palette(key, style);
    const label = lib.label(option);
    const title = option.source + " · " + option.title;
    return `<button type="button" data-mode="${style}" title="${folder.esc(title)}"
      aria-label="切换到${label}，${folder.esc(title)}">
      ${folder.strip(option.colors)}<span>${label}</span>
    </button>`;
  }).join("");
  const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  const duplicate = icon("M9 8h11v13H9zM6 16H4V3h11v2");
  const add = icon("M4 12h16M12 4v16");
  const check = icon("m4 12 5 5L20 6");
  let mode = "native";
  let current;

  function preview(photo) {
    if (!window.FIELD_SWATCHES[photo.key]) return "";
    return folder.strip(window.MuseumPicker.preview(photo.key).map(hex=>({hex,weight:1})));
  }
  function panel(photo, studyHref = "") {
    const data = window.FIELD_SWATCHES[photo?.key];
    if (!data) return "";
    return `<section class="palette-panel ${studyHref ? "journal-palette" : ""}" aria-label="配色">
      ${studyHref ? `<details class="all-samples" open>
        <summary>原图五色</summary>
        <p class="sample-method">${data.picked ? "手选取样点" : "算法自动选点"} · 点色块查看原图位置并复制色值</p>
        <div class="journal-swatches">${data.points.map(([hex], i) =>
          `<div><button type="button" data-sample="${i}" aria-label="定位并复制原色 ${hex}"><span class="journal-ink" style="--ink:${hex}"></span><code>${hex}</code></button>
            <button type="button" data-extra="${i}"></button></div>`).join("")}
        </div>
        <div class="raw-actions">
          <button type="button" data-save-raw>保存五色</button>
          <button type="button" data-copy-raw>复制五色</button>
          <button type="button" data-try-raw>五色试色</button>
        </div>
      </details>` : window.OriginalPicker.html()}
      ${studyHref ? `<div class="journal-palette-heading"><h2 id="palette-title">配色方案</h2>
        <a href="${studyHref}&amp;tab=colors">近观取色 ${icon("m9 5 7 7-7 7")}</a>
      </div>
      <div class="scheme-options" role="group" aria-label="切换配色方案">${schemeButtons(photo.key,lib.options(photo.key))}</div>` :
      `<div class="source-heading"><h3></h3><button type="button" data-edit-palette>从原图调色 ${icon("m9 5 7 7-7 7")}</button></div>`}
      <div class="palette-details"><p class="palette-origin" aria-live="polite"></p>
      <div class="palette-scheme"></div>
      <div class="palette-actions">
        <button type="button" class="palette-save"></button>
        <button type="button" class="palette-copy">复制色值</button>
        <button type="button" data-try aria-haspopup="dialog">试色</button>
        <button type="button" data-tools aria-expanded="false" aria-controls="schemeTools">更多 ${icon("m6 9 6 6 6-6")}</button>
      </div>
      <div id="schemeTools" class="try-bar" hidden>
        <button type="button" data-copy-usage>复制含比例</button>
        <button type="button" data-akin>找相似配色</button>
        <button type="button" data-share>复制分享链接</button>
      </div>
      <div class="palette-more">
        <button type="button" data-folder hidden></button>
        <button type="button" data-add-set></button>
      </div>
      </div>
    </section>`;
  }

  function dismissBookmarkNotice() {
    const live=document.querySelector("#live");
    if(live?.querySelector("[data-act=savePickedPalette],[data-act=pinReason]"))live.replaceChildren();
  }
  function sync() {
    if (!current) return;
    // A bookmark shortcut only applies to the selection it was offered for.
    dismissBookmarkNotice();
    const {panel, colors, samples} = current;
    const raw = panel.closest(".study")?.dataset.colorView === "raw";
    const selection = raw ? samples : colors;
    const saved = folder.contains(selection);
    const picked = folder.selected();
    const action = folder.mixAction(selection);
    const desk = panel.querySelector("[data-folder]");
    desk.hidden = !picked.length;
    desk.innerHTML = picked.length ? folder.strip(picked) + `查看已选 ${picked.length} 色` + icon("m9 5 7 7-7 7") : "";
    const bulk = panel.querySelector("[data-add-set]");
    bulk.innerHTML = action ? (action.replace ? "" : add) + action.label : "";
    bulk.hidden = !action || selection.length === 1;
    desk.parentElement.hidden = desk.hidden && bulk.hidden && !desk.parentElement.querySelector("[data-tools]");
    bulk.title = action?.replace ? "替换已选颜色和用量，可撤销" : "保留其他已选颜色，按建议用量加入这 " + selection.length + " 色";
    const rawSave = panel.querySelector("[data-save-raw]");
    const savedLabel = folder.persistent ? "已保存 · 查看" : "仅本页 · 重试";
    if (rawSave) rawSave.textContent = folder.contains(samples) ? savedLabel : "保存五色";
    const count=selection.length;
    panel.querySelector(".palette-save").innerHTML = saved ? (folder.persistent ? check : "") + savedLabel : `保存这 ${count} 色`;
    panel.querySelector(".palette-copy").textContent = `复制 ${count} 色`;
    panel.querySelector("[data-try]").textContent = count>3 ? `试 ${count} 色` : "试色";
    panel.querySelector("[data-akin]").hidden=raw;
    current.picker?.sync();
    for (const button of panel.querySelectorAll(".palette-row [data-add], .journal-swatches [data-extra]")) {
      const color = button.hasAttribute("data-add") ? colors[button.dataset.add] : samples[button.dataset.extra];
      const included = folder.inMix(color);
      button.innerHTML = included ? check + "已选" : add + "选色";
      button.setAttribute("aria-pressed", included);
      button.title = included ? `取消选择 ${color.hex}` : `选取 ${color.hex}`;
      button.setAttribute("aria-label", button.title);
    }
  }
  document.addEventListener("palettechange", sync);

  function draw() {
    const {panel, photo} = current;
    const entry = lib.palette(photo.key, mode);
    const colors = current.colors = entry.colors;
    const ranked = [...colors].sort((a,b)=>b.weight-a.weight);
    const roles = colors.map(c=>["主色","辅色","点缀"][ranked.indexOf(c)]);
    const heading=panel.querySelector(".source-heading h3");
    if (heading) heading.textContent=lib.label(entry);
    const expanded = panel.querySelector(".scheme-guide")?.open;
    for (const b of panel.querySelectorAll("[data-mode]")) {
      b.setAttribute("aria-pressed", b.dataset.mode === mode);
    }
    const description = {
      native: "取自手账色卡的前三色",
      subject: window.COLOR_STUDIES[photo.key]?.tonal ? "按明暗层次取色" : "综合画面面积和色彩对比取色",
      detail: "取自图中一处色彩有变化的局部",
      muted: "降低原色的鲜艳度，保留明暗层次",
      vintage: "暗处偏靛蓝，亮处偏暖黄",
      mist: "提亮底色，加入一抹对比色",
      neon: "压暗底色，提亮点缀色",
      atelier: "强化色相对比，加入新色"
    };
    const tonalDescription = {
      muted:"柔化明暗，保留原图灰调", vintage:"压深暗部，保留原图色调",
      mist:"提亮底色，用深色勾勒细节", neon:"大面积暗色，留一处亮光", atelier:"拉开亮部和暗部的距离"
    };
    current.caption = entry.original ? description[mode] : entry.source + " · " +
      (entry.source==="手调配色" ? entry.title : entry.tonal ? tonalDescription[mode] : description[mode]);
    panel.querySelector(".palette-origin").textContent = current.caption;
    panel.querySelector(".palette-scheme").innerHTML = `${ratioGuide(entry,expanded)}<div class="palette-strip">${colors.map(({hex, weight}, i) =>
      `<button type="button" data-point="${i}" style="background:${hex};flex:${weight}" aria-label="查看${roles[i]}来源，建议用量 ${weight}%"></button>`).join("")}</div>
      ${colors.map(({hex, weight}, i) => `<div class="palette-row">
        <button type="button" data-point="${i}" title="查看颜色来源" aria-label="查看${roles[i]}来源，建议用量 ${weight}%">
          <i style="background:${hex}"></i>${roles[i]}${colors[i].added ? '<small class="added-tag">加色</small>' : ""}<span>${weight}%</span>
        </button>
        <button type="button" data-copy="${i}" aria-label="复制${roles[i]} ${hex}"><code>${hex}</code>${duplicate}</button>
        <button type="button" data-add="${i}"></button>
      </div>`).join("")}`;
    sync();
  }

  function journalLinks(panel, params) {
    const args = new URLSearchParams(params);
    args.set("from","gallery");
    args.set("tab","colors");
    for (const a of panel.querySelectorAll(".journal-palette-heading a, .journal-specimen .frame-link")) {
      a.href = "#study?" + args;
    }
  }
  function syncLink(selectedMode, point) {
    const {route, panel} = current;
    const args = new URLSearchParams(location.hash.split("?")[1]);
    args.set("hall", document.body.dataset.hall);
    args.set("id", route.record.id);
    args.set("photo", route.photoIndex + 1);
    args.set("palette", selectedMode);
    if (route.mode === "study") args.set("colors", panel.closest(".study").dataset.colorView);
    if (selectedMode==="manual") args.set("scheme",mode);
    else args.delete("scheme");
    if (point?.added) args.set("added","1");
    else args.delete("added");
    if (point && !point.added) args.set("point", [point.x, point.y].join(","));
    else args.delete("point");
    history.replaceState(history.state, "", `#${route.mode}?${args}`);
    if (route.mode === "gallery") journalLinks(panel,args);
  }

  function manual(x, y, hex, restore = false) {
    if (!current) return;
    if (mountedRaw()) {
      current.picker.pick({x,y,hex},!restore);
      return true;
    }
    current.reset();
    syncLink("manual", {x, y});
    return false;
  }

  function mount(route) {
    const photo = route.record.photos[route.photoIndex];
    const mainPanel = document.querySelector("#museum .palette-panel");
    if (!mainPanel || !photo) return;
    // On an open double-page spread keep the artwork by the specimen and
    // move the working color list beneath the observation notes.
    const panel = mainPanel.closest(".journal-spread") || mainPanel;
    const details = mainPanel.querySelector(".palette-details");
    const right = panel.querySelector(".journal-right-inner");
    const spread = matchMedia("(min-width:941px)");
    function placeDetails() {
      const split = !!right && spread.matches;
      details.classList.toggle("palette-panel", split);
      (split ? right : mainPanel).append(details);
    }
    if (right) {
      placeDetails();
      spread.addEventListener("change",placeDetails);
    }
    const image = document.querySelector(".sample img, .journal-mount img");
    const holder = image.parentElement;
    const params = new URLSearchParams(location.hash.split("?")[1]);
    const sourceMode = params.get("palette");
    const chosenMode = sourceMode==="manual" ? params.get("scheme") : sourceMode;
    mode = lib.options(photo.key).includes(chosenMode) ? chosenMode : "native";
    const data = window.FIELD_SWATCHES[photo.key];
    const {colors:samples, share:journalShare} = lib.measured(photo.key,"journal");
    current = {photo, panel, samples, route, reset, mark, colors:[], caption:""};
    if (!mountedRaw()) draw();
    const overlay = document.createElement("span");
    overlay.className = "sample-overlay";
    overlay.setAttribute("aria-hidden", "true");
    holder.append(overlay);
    const [l, t, r, b] = (holder.classList.contains("journal-mount") && data.crop) || [0, 0, 1, 1];
    function dot({x, y, hex, referenceHex}) {
      const left = ((x + .5) / photo.displayWidth - l) / (r - l);
      const top = ((y + .5) / photo.displayHeight - t) / (b - t);
      return `<i style="left:${100 * left}%;top:${100 * top}%;--point:${referenceHex || hex}"></i>`;
    }
    // The image is letterboxed, and the journal can use a cropped plate.
    function fit() {
      if (!image.naturalWidth) return;
      const scale = Math.min(image.clientWidth / image.naturalWidth, image.clientHeight / image.naturalHeight);
      overlay.style.width = image.naturalWidth * scale + "px";
      overlay.style.height = image.naturalHeight * scale + "px";
    }
    const observer = new ResizeObserver(fit);
    observer.observe(image);
    image.addEventListener("load", fit);
    fit();

    function reset(index = -1, explicit = false) {
      panel.querySelectorAll("[data-point]").forEach(button => {
        button.setAttribute("aria-pressed", !explicit && Number(button.dataset.point) === index);
      });
      const origin = panel.querySelector(".palette-origin");
      const selected = explicit ? samples[index] : current.colors[index];
      const point = selected?.added ? null : selected;
      origin.classList.toggle("with-locator", !!selected);
      if (!point) {
        if (selected?.added) origin.innerHTML = `<span>${lib.palette(photo.key, mode).source} · 加色 ${selected.hex}<small>为这套配色新增，照片中没有取样点。</small></span><button type="button" data-reset-point aria-label="收起来源">×</button>`;
        else origin.textContent = current.caption;
        return;
      }
      const scale = Math.min(88 / photo.displayWidth, 56 / photo.displayHeight);
      const left = (point.x + .5) / photo.displayWidth;
      const top = (point.y + .5) / photo.displayHeight;
      const entry = lib.palette(photo.key, mode);
      const kind = explicit || entry.original ? "原图色值" : entry.source === "手调配色" ? "手调参考色" : "算法参考色";
      origin.innerHTML = `<span class="photo-locator" style="width:${photo.displayWidth * scale}px;height:${photo.displayHeight * scale}px">
        <img alt="" src="${photo.src}"><i style="left:${left * 100}%;top:${top * 100}%"></i></span>
        <span>${kind} ${point.referenceHex || point.hex}<small>${point.referenceHex ?
          `<i class="reference-chip" style="background:${point.referenceHex}"></i> → <i class="reference-chip" style="background:${point.hex}"></i> ${point.hex}` :
          `取样点 (${point.x}, ${point.y})`}</small></span>
        <button type="button" data-reset-point aria-label="关闭取样定位">×</button>`;
    }
    function mark(index = -1, explicit = false) {
      const point = (explicit ? samples : current.colors)[index];
      overlay.innerHTML = point ? point.added ? "" : dot(point) :
        current.colors.filter(c=>!c.added).map(dot).join("");
      overlay.classList.toggle("isolated", !!point);
      overlay.hidden = !!point?.added || (!point && route.mode === "study" && !(["subject","detail"].includes(mode) && panel.closest(".study")?.dataset.colorView === "source"));
      reset(index,explicit);
      const marker = holder.querySelector(".sample-marker");
      if (marker) marker.hidden = true;
      const result = document.querySelector("#sample-result");
      if (result) result.hidden = true;
    }
    const [x, y] = (params.get("point") || "").split(",").map(Number);
    if (route.mode==="study") {
      const mounted=current;
      // Keep secondary actions below the three main palette actions.
      const more = panel.querySelector(".palette-more");
      more.append(panel.querySelector("[data-tools]"));
      more.after(panel.querySelector("#schemeTools"));
      mounted.picker=window.OriginalPicker.mount({
        panel,photo,readPixel:route.readPixel,
        update(colors) { mounted.samples=colors; sync(); },
        locate(c,bounds,path) {
          if (panel.querySelector(".palette-origin.with-locator")) reset();
          let region="";
          if (path) {
            const steps=window.MuseumRegion.paths(path);
            const outlines=steps.map(step=>{
              const points=step.subtract || step;
              const polygon=`<polygon vector-effect="non-scaling-stroke" points="${points.join(' ')}"/>`;
              return `<g${step.subtract?' class="cut"':''}>${polygon}${polygon}</g>`;
            }).join("");
            let shade="";
            if (steps.some(step=>step.subtract)) {
              const layers=steps.map(step=>
                `<path d="M${(step.subtract || step).join(' ')}Z" fill-rule="evenodd" fill="${step.subtract?'white':'black'}"/>`
              ).join("");
              shade=`<mask id="lasso-shade"><rect width="100%" height="100%" fill="white"/>${layers}</mask>
                <rect width="100%" height="100%" mask="url(#lasso-shade)" fill="#100e0b" opacity=".38"/>`;
            }
            region=`<svg class="pick-lasso" viewBox="0 0 ${photo.displayWidth} ${photo.displayHeight}" preserveAspectRatio="none" aria-hidden="true">${shade}${outlines}</svg>`;
          } else if (bounds) {
            const [x,y,endX,endY]=bounds;
            const w=photo.displayWidth/100, h=photo.displayHeight/100;
            region=`<span class="pick-region" style="left:${x/w}%;top:${y/h}%;width:${(endX-x)/w}%;height:${(endY-y)/h}%"></span>`;
          }
          overlay.innerHTML=region+(c?dot(c):"");
          overlay.classList.add("isolated");
          overlay.hidden=!c && !region;
          holder.querySelector(".sample-marker").hidden=true;
          document.querySelector("#sample-result").hidden=true;
          if (c) route.setPoint(c);
        }
      });
    }
    if (mountedRaw() && sourceMode!=="manual") {
      if (params.has("trace") && sourceMode==="sampled") {
        const mounted=current;
        mounted.picker.ready.then(()=>{
          if (current!==mounted || !mountedRaw()) return;
          const index=samples.findIndex(p=>p.x===x && p.y===y);
          if (index>=0 && mounted.picker.current()?.hex===samples[index].hex) {
            mark(index,true);
            panel.querySelector(".pick-breakdown").open=true;
          }
        });
      } else if(sourceMode==="native" && params.has("point")){
        const index=samples.findIndex(p=>p.x===x&&p.y===y);
        if(index>=0){
          current.picker.pick({hex:samples[index].hex,x,y},false);
          mark(index,true);
        }
      }
    } else if (sourceMode !== "manual") {
      if(params.has("trace")) panel.querySelector(".scheme-guide").open=true;
      const idx = current.colors.findIndex(p => params.has("added") ? p.added : p.x === x && p.y === y);
      if (idx < 0 && params.has("point")) mark(samples.findIndex(p=>p.x===x && p.y===y),true);
      else mark(idx);
    } else overlay.hidden = true;
    if (route.mode === "gallery" && sourceMode) {
      const dest = new URLSearchParams(params);
      dest.set("id",route.record.id);
      dest.set("hall","journal");
      dest.set("photo",route.photoIndex + 1);
      journalLinks(panel,dest);
    }

    const click = event => {
      const button = event.target.closest("button");
      if (!button?.closest(".palette-panel")) return;
      const raw = mountedRaw();
      const colors = raw ? current.samples : current.colors;
      const {mode: style, point, copy, add, sample, extra} = button.dataset;
      if (sample !== undefined && raw) return;
      if (button.hasAttribute("data-edit-palette")) {
        edit();
        panel.querySelector(".picker-adjust").open = true;
        panel.querySelector("[data-count][aria-pressed=true]").focus();
        return;
      }
      const name = folder.info(photo.key).name;
      if (button.hasAttribute("data-tools")) {
        const tools = panel.querySelector("#schemeTools");
        tools.hidden = !tools.hidden;
        button.setAttribute("aria-expanded", !tools.hidden);
        return;
      }
      if (button.hasAttribute("data-add-set")) {
        const action=folder.mixAction(colors);
        return action ? folder.addSet(colors,action) : folder.open();
      }
      if (button.hasAttribute("data-save-raw")) return folder.save(samples, name + " · 原图五色");
      if (button.hasAttribute("data-copy-raw")) return folder.copySet(samples);
      if (button.hasAttribute("data-try-raw")) return window.MuseumStudio.custom({colors:samples, name,share:journalShare});
      if (style || button.hasAttribute("data-reset-point")) {
        if (raw && !style) return changeView();
        if (style) {
          mode = style;
          draw();
          panel.querySelector('[data-mode="'+style+'"]').focus({preventScroll:true});
        }
        mark();
        syncLink(mode);
      } else if (point !== undefined) {
        const index = button.getAttribute("aria-pressed") === "true" ? -1 : Number(point);
        mark(index);
        syncLink(mode,colors[index]);
      } else if (copy !== undefined) folder.copy(colors[copy].hex);
      else if (add !== undefined) folder.toggle(colors[add]);
      else if (sample !== undefined) {
        mark(Number(sample),true);
        syncLink(mode, samples[sample]);
        folder.copy(samples[sample].hex);
      } else if (extra !== undefined) folder.toggle(current.samples[extra]);
      else if (button.hasAttribute("data-try")) {
        if(raw)window.MuseumStudio.custom({colors,name:name+" · "+current.picker.style().name,...current.picker.trial()});
        else window.MuseumStudio.open(photo.key,mode);
      }
      else if (button.hasAttribute("data-copy-usage")) folder.copySet(colors,true);
      else if (button.hasAttribute("data-akin")) window.MuseumFinder.similar(lib.palette(photo.key,mode));
      else if (button.hasAttribute("data-share")) {
        const url = new URL(location.href);
        const args = new URLSearchParams({id:route.record.id, photo:route.photoIndex+1, hall:document.body.dataset.hall, palette:mode});
        if (raw)current.picker.write(args);
        url.hash = "study?" + args;
        folder.copy(url.href);
      }
      else if (button.matches(".palette-save")){
        const custom=raw && current.picker.shape();
        const method=custom ? (window.MuseumRegion.isRect(custom)?" · 框选":" · 圈选") : "";
        const title=raw ? name+method+" · "+current.picker.style().name+" "+colors.length+" 色" : undefined;
        folder.save(colors,title,undefined,!!custom);
      }
      else if (button.matches(".palette-copy")) folder.copySet(colors);
      else if (button.matches("[data-folder]")) folder.open();
    };
    panel.addEventListener("click", click);
    if (params.has("print")) {
      // Let the current hashchange finish closing the previous view first.
      const mounted=current;
      setTimeout(async () => {
        await mounted.picker?.ready;
        if (current!==mounted) return;
        window.MuseumStudio.restore(params, mountedRaw() ?
          {colors:mounted.samples,name:folder.info(photo.key).name,...mounted.picker.trial()} : null);
      },0);
    }
    return () => {
      dismissBookmarkNotice();
      if (right) {
        spread.removeEventListener("change",placeDetails);
        details.classList.remove("palette-panel");
        mainPanel.append(details);
      }
      panel.removeEventListener("click", click);
      observer.disconnect();
      current.picker?.close();
      image.removeEventListener("load", fit);
      overlay.remove();
      current = null;
    };
  }
  function mountedRaw(){
    return current?.panel.closest(".study")?.dataset.colorView==="raw";
  }
  function edit(){
    if (!current?.picker || mountedRaw())return;
    current.panel.closest(".study").dataset.colorView="raw";
    changeView();
  }
  function changeView(){
    if(!current)return;
    current.mark();
    current.panel.querySelector("#schemeTools").hidden=true;
    current.panel.querySelector("[data-tools]").setAttribute("aria-expanded","false");
    if(mountedRaw())current.picker.show();
    else syncLink(mode);
    sync();
  }
  window.MuseumPalette = Object.freeze({mount, preview, panel, manual, sync, edit,
    region:()=>current?.picker?.region,
    active:()=>mountedRaw()?current.picker?.current():null,
    snapshot:()=>mountedRaw()?current.picker?.snapshot():null,
    study: () => current?.route.mode==="study" ? {key:current.photo.key,colors:mountedRaw()?current.samples:current.colors,
      customized:mountedRaw() && !current.panel.inert && current.picker?.customized(),
      mode:mountedRaw()?"sampled":mode,style:mountedRaw()?current.picker?.style().style:null,count:current.picker?.count()} : null
  });
})();
