(() => {
  "use strict";
  const folder = window.MuseumPaletteFolder;
  const styles = ["native", "muted", "vintage"];
  const roles = ["主色", "辅色", "点缀"];
  const icon = path => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
  const bookmark = icon("M5 3h14v18l-7-5-7 5Z");
  const duplicate = icon("M9 8h11v13H9zM6 16H4V3h11v2");
  const add = icon("M4 12h16M12 4v16");
  const check = icon("m4 12 5 5L20 6");
  const finderButton = `<button type="button" class="find-colors" aria-haspopup="dialog">
    <span aria-hidden="true"><i></i><i></i><i></i></span>按翅色找</button>`;
  let mode = "native";
  let current;

  function preview(photo) {
    if (!window.FIELD_SWATCHES[photo.key]) return "";
    return folder.strip(window.MuseumColors.scheme(photo.key, "native"));
  }
  function panel(photo, studyHref = "") {
    const data = window.FIELD_SWATCHES[photo?.key];
    if (!data) return "";
    return `<section class="palette-panel ${studyHref ? "journal-palette" : ""}" aria-labelledby="palette-title">
      <div class="journal-palette-heading"><h2 id="palette-title">灵感配色</h2>
        ${finderButton}
        ${studyHref ? `<a href="${studyHref}">近观取色 ${icon("m9 5 7 7-7 7")}</a>` : ""}
      </div>
      <div class="palette-modes" role="group" aria-label="配色风格">
        ${styles.map(m => `<button type="button" data-mode="${m}">${folder.modes[m]}</button>`).join("")}
      </div>
      <p class="palette-origin" aria-live="polite"></p>
      <div class="palette-scheme"></div>
      <div class="palette-actions">
        <button type="button" class="palette-save"></button>
        <button type="button" class="palette-copy">复制配色</button>
      </div>
      <div class="palette-more">
        <button type="button" data-folder aria-haspopup="dialog">查看配色夹 ${icon("m9 5 7 7-7 7")}</button>
        <span>＋ 加入自由拼色</span>
      </div>
      <details class="all-samples"><summary>照片色样 · 5 色</summary>
        <div class="journal-swatches">${data.points.map(([hex], i) =>
          `<div><button type="button" data-sample="${i}" aria-label="复制原生色 ${hex}"><span class="journal-ink" style="--ink:${hex}"></span><code>${hex}</code></button>
            <button type="button" data-extra="${i}"></button></div>`).join("")}
        </div>
      </details>
    </section>`;
  }

  function sync() {
    if (!current) return;
    const {panel, colors, samples} = current;
    const saved = folder.contains(colors);
    panel.querySelector(".palette-save").innerHTML = saved ? check + "已收藏整套" : bookmark + "收藏整套";
    for (const button of panel.querySelectorAll("[data-add], [data-extra]")) {
      const color = button.hasAttribute("data-add") ? colors[button.dataset.add] : samples[button.dataset.extra];
      const included = folder.inMix(color);
      button.innerHTML = included ? check : add;
      button.title = included ? `${color.hex} 已加入，查看配色夹` : `将 ${color.hex} 加入自由拼色`;
      button.setAttribute("aria-label", button.title);
    }
  }
  document.addEventListener("palettechange", sync);

  function draw() {
    const {panel, photo} = current;
    const colors = current.colors = window.MuseumColors.scheme(photo.key, mode);
    panel.querySelectorAll("[data-mode]").forEach(button => {
      button.setAttribute("aria-pressed", button.dataset.mode === mode);
    });
    panel.querySelector(".palette-origin").textContent =
      (mode === "native" ? "照片实采" : "OKLCH 衍生色") + " · 建议用色比例";
    panel.querySelector(".palette-scheme").innerHTML = `<div class="palette-strip">${colors.map(({hex, weight}, i) =>
      `<button type="button" data-point="${i}" style="background:${hex};flex:${weight}" aria-label="定位${roles[i]}取样点"></button>`).join("")}</div>
      ${colors.map(({hex, weight}, i) => `<div class="palette-row">
        <button type="button" data-point="${i}" title="查看照片取样位置" aria-label="定位${roles[i]}取样点">
          <i style="background:${hex}"></i>${roles[i]}<span>${weight}%</span>
        </button>
        <button type="button" data-copy="${i}" aria-label="复制${roles[i]} ${hex}"><code>${hex}</code>${duplicate}</button>
        <button type="button" data-add="${i}"></button>
      </div>`).join("")}`;
    sync();
  }

  function syncLink(selectedMode, point) {
    const {route, panel} = current;
    if (route.mode === "plaque") return;
    const args = new URLSearchParams(location.hash.split("?")[1]);
    args.set("hall", document.body.dataset.hall);
    args.set("id", route.record.id);
    args.set("photo", route.photoIndex + 1);
    args.set("palette", selectedMode);
    if (point) args.set("point", [point.x, point.y].join(","));
    else args.delete("point");
    history.replaceState(history.state, "", `#${route.mode}?${args}`);
    const study = panel.querySelector(".journal-palette-heading a");
    if (study) study.href = `#study?${args}`;
  }

  function manual(x, y) {
    if (!current) return;
    current.reset();
    syncLink("manual", {x, y});
  }

  function mount(route) {
    const photo = route.record.photos[route.photoIndex];
    const panel = document.querySelector("#museum .palette-panel");
    if (!panel || !photo) return;
    const image = document.querySelector(".sample img, .journal-mount img");
    const holder = image.parentElement;
    const params = new URLSearchParams(location.hash.split("?")[1]);
    const sourceMode = params.get("palette");
    mode = styles.includes(sourceMode) ? sourceMode : "native";
    const data = window.FIELD_SWATCHES[photo.key];
    const samples = data.points.map(([hex, x, y]) => ({hex, x, y, mode: "native", photoKey: photo.key, weight: 10}));
    current = {photo, panel, samples, route, reset};
    draw();

    const overlay = document.createElement("span");
    overlay.className = "sample-overlay";
    overlay.setAttribute("aria-hidden", "true");
    holder.append(overlay);
    const [l, t, r, b] = (holder.classList.contains("journal-mount") && data.crop) || [0, 0, 1, 1];
    function dot({x, y, hex}) {
      const left = ((x + .5) / photo.displayWidth - l) / (r - l);
      const top = ((y + .5) / photo.displayHeight - t) / (b - t);
      return `<i style="left:${100 * left}%;top:${100 * top}%;--point:${hex}"></i>`;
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

    function reset(index = -1) {
      panel.querySelectorAll("[data-point]").forEach(button => {
        button.setAttribute("aria-pressed", Number(button.dataset.point) === index);
      });
      const origin = panel.querySelector(".palette-origin");
      const point = samples[index];
      origin.classList.toggle("with-locator", !!point);
      if (!point) {
        origin.textContent = (mode === "native" ? "照片实采" : "OKLCH 衍生色") + " · 建议用色比例";
        return;
      }
      const scale = Math.min(88 / photo.displayWidth, 56 / photo.displayHeight);
      const left = (point.x + .5) / photo.displayWidth;
      const top = (point.y + .5) / photo.displayHeight;
      const kind = mode !== "native" && index < 3 ? "衍生自" : "照片实采";
      origin.innerHTML = `<span class="photo-locator" style="width:${photo.displayWidth * scale}px;height:${photo.displayHeight * scale}px">
        <img alt="" src="${photo.src}"><i style="left:${left * 100}%;top:${top * 100}%"></i></span>
        <span>${kind} ${point.hex}<small>取样点 (${point.x}, ${point.y})</small></span>
        <button type="button" data-reset-point aria-label="关闭取样定位">×</button>`;
    }
    function mark(index = -1) {
      const point = samples[index];
      overlay.innerHTML = point ? dot(point) : samples.slice(0, 3).map(dot).join("");
      overlay.classList.toggle("isolated", !!point);
      overlay.hidden = false;
      reset(index);
      const marker = holder.querySelector(".sample-marker");
      if (marker) marker.hidden = true;
      const result = document.querySelector("#sample-result");
      if (result) result.hidden = true;
    }
    const [x, y] = (params.get("point") || "").split(",").map(Number);
    if (sourceMode !== "manual") mark(samples.findIndex(p => p.x === x && p.y === y));
    else overlay.hidden = true;
    if (route.mode === "gallery" && sourceMode) {
      panel.querySelector(".journal-palette-heading a").href = "#study?" + params;
    }

    const click = event => {
      const button = event.target.closest("button");
      if (!button) return;
      const {colors} = current;
      const {mode: style, point, copy, add, sample, extra} = button.dataset;
      if (style || button.hasAttribute("data-reset-point")) {
        if (style) {
          mode = style;
          draw();
        }
        mark();
        syncLink(mode);
      } else if (point !== undefined) {
        const index = button.getAttribute("aria-pressed") === "true" ? -1 : Number(point);
        mark(index);
        syncLink(mode, samples[index]);
      } else if (copy !== undefined) folder.copy(colors[copy].hex);
      else if (add !== undefined) folder.add(colors[add]);
      else if (sample !== undefined) {
        mark(Number(sample));
        syncLink(mode, samples[sample]);
        folder.copy(samples[sample].hex);
      } else if (extra !== undefined) folder.add(samples[extra]);
      else if (button.matches(".palette-save")) folder.save(colors);
      else if (button.matches(".palette-copy")) folder.copySet(colors);
      else if (button.matches("[data-folder]")) folder.open();
    };
    panel.addEventListener("click", click);
    return () => {
      panel.removeEventListener("click", click);
      observer.disconnect();
      image.removeEventListener("load", fit);
      overlay.remove();
      current = null;
    };
  }
  window.MuseumPalette = Object.freeze({mount, preview, panel, manual, finderButton});
})();
