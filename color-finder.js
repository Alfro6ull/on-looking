// Compare the reviewed wing-color categories without leaving the current room.
(() => {
  "use strict";
  const directory = window.MuseumColorDirectory;
  const folder = window.MuseumPaletteFolder;
  const records = new Map((window.MUSEUM_DATA?.records || []).map(r => [r.id, r]));
  const order = (window.MUSEUM_DATA?.galleryOrder || []).map(id => records.get(id));
  const dialog = document.createElement("dialog");
  dialog.className = "color-finder";
  dialog.setAttribute("aria-labelledby", "finder-title");
  const groups = [["all", "全部"], ...directory.groups];
  dialog.innerHTML = `<div class="finder-sheet">
    <header>
      <div class="finder-title"><h2 id="finder-title">按翅色找配色</h2>
        <button type="button" data-folder>查看配色夹</button>
        <button type="button" data-close aria-label="关闭翅色筛选" autofocus>×</button>
      </div>
      <div class="color-directory-options" role="group" aria-label="按翅色筛选">${groups.map(([id, label, color]) =>
        `<button type="button" data-wing="${id}">${color ? `<i style="--color-chip:${color}"></i>` : ""}${label}</button>`).join("")}
      </div>
      <p role="status"></p>
    </header>
    <ul></ul>
  </div>`;
  const results = dialog.querySelector("ul");
  const status = dialog.querySelector("[role=status]");
  let choice = "all";
  let matches = [];
  function updateButton(button, color) {
    const included = folder.inMix(color);
    button.textContent = included ? "✓" : "+";
    button.disabled = included;
    button.title = color.hex + (included ? " 已在自由拼色中" : " 加入自由拼色");
    button.setAttribute("aria-label", button.title);
  }
  function render() {
    const selected = new Set(choice === "all" ? [] : [choice]);
    dialog.querySelectorAll("[data-wing]").forEach(button => {
      button.setAttribute("aria-pressed", button.dataset.wing === choice);
    });
    matches = [];
    results.replaceChildren();
    const list = document.createDocumentFragment();
    for (const record of order) {
      const match = directory.matchingPhoto(record, selected);
      if (!match) continue;
      const {photo, index} = match;
      const colors = window.MuseumColors.scheme(photo.key, "native");
      const item = document.createElement("li");
      const link = document.createElement("a");
      const picture = document.createElement("img");
      const title = document.createElement("span");
      title.textContent = record.name || record.latin || record.id;
      link.href = "#study?" + new URLSearchParams({id: record.id, photo: index + 1, hall: document.body.dataset.hall});
      picture.loading = "lazy";
      picture.alt = "";
      picture.src = photo.wallSrc || photo.src;
      link.append(picture, title);
      const strip = document.createElement("div");
      strip.className = "finder-samples";
      for (const color of colors) {
        const swatch = document.createElement("button");
        swatch.type = "button";
        swatch.style.backgroundColor = color.hex;
        swatch.style.color = window.MuseumColors.ink(color.hex);
        swatch.dataset.swatch = matches.push(color) - 1;
        updateButton(swatch, color);
        strip.append(swatch);
      }
      item.append(link, strip);
      list.append(item);
    }
    results.append(list);
    status.textContent = `${results.childElementCount} 件标本 · 点图看整套，点 ＋ 拼色`;
    dialog.scrollTop = 0;
  }
  document.addEventListener("click", event => {
    if (!event.target.closest(".find-colors")) return;
    document.body.append(dialog);
    render();
    dialog.showModal();
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog || event.target.closest("a, [data-close]")) {
      dialog.close();
      return;
    }
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-folder")) {
      dialog.close();
      folder.open();
    } else if (button.dataset.wing) {
      choice = button.dataset.wing;
      render();
    } else if (button.hasAttribute("data-swatch")) {
      const color = matches[button.dataset.swatch];
      folder.add(color, true);
      updateButton(button, color);
      status.textContent = `${color.hex} 已加入自由拼色`;
    }
  });
  dialog.addEventListener("close", () => { if (!dialog.open) dialog.remove(); });
  window.addEventListener("hashchange", () => { if (dialog.open) dialog.close(); });
})();
