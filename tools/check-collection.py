"""Exercise one collection across display modes, palettes and saved items."""

from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import argparse


def exercise(browser, base, width, out):
    mobile = width < 700
    ctx = browser.new_context(
        viewport={"width": width, "height": 844 if mobile else 950},
        reduced_motion="reduce",
        accept_downloads=True,
        is_mobile=mobile,
        has_touch=mobile,
    )
    p = ctx.new_page()
    p.set_default_timeout(32000 if base.startswith("https") else 9000)
    folder = "butterfly-museum-palettes-v1"
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)[:160]))
    p.on("response", lambda r: errors.append((r.status, r.url[:135])) if r.status >= 400 else None)
    js = p.evaluate

    def act(q):
        p.locator(q).first.click()

    def snap(name):
        assert not errors, errors
        if out:
            p.screenshot(path=out / f"{width}-{name}.png")
        assert js("document.documentElement.scrollWidth <= innerWidth+1"), name

    def view(page, marker):
        p.goto(base + page, wait_until="domcontentloaded")
        p.wait_for_selector(marker)
        assert not errors, errors

    try:
        view("", "#grid .entryCard")
        assert js("matches().length===900 && matches().every((k,i)=>holding(k).id===MuseumCollection.galleryOrder[i])")
        assert p.locator('[data-layout][aria-pressed="true"]').get_attribute('data-layout') == 'grid'
        act('[data-layout="cabinet"]')
        p.wait_for_selector(".wall .main .frame-link")
        assert p.locator(".site-tools button").all_text_contents() == ["找配色", "我的收藏"]
        frame = p.locator(".exhibits:visible .main")
        assert (
            len(
                {
                    frame.locator(selector).get_attribute("href")
                    for selector in (".frame-link", ".plaque", ".palette-preview")
                }
            )
            == 1
        )
        act("[data-layout=grid]")
        assert p.locator(".previewStrip").count() == 898
        assert js("MuseumCollection.records.length") == 900
        assert js("MuseumCollection.galleryOrder.length") == 900
        assert js("MuseumMaterials.library.size") == 985
        assert (
            js(
                "MuseumCollection.records.flatMap(r=>r.photos).filter(p=>p.hasImage!==!!FIELD_SWATCHES[p.key]).length"
            )
            == 0
        )
        assert js("""()=>MuseumCollection.records.every(r=>r.photos.every(p=>!p.hasImage||
            (MuseumMaterials.library.get(p.key)?.photo===p && MuseumPaletteFolder.info(p.key).photo === p &&
            FIELD_SWATCHES[p.key].points.length===5 && Object.keys(MuseumInspiration.modes).every(m=>
            MuseumPaletteFolder.validColors(MuseumInspiration.palette(p.key,m).colors)))))""")
        assert js("new Set(ids.map(k=>holding(k).id)).size") == 900
        print("PASS 985 photographs across catalogue, palettes and pattern editor", flush=True)
        p.wait_for_function(
            "Array.from(document.querySelectorAll('.cardThumb img')).slice(0,4).every(i=>i.naturalWidth)"
        )
        snap("home")
        act(".find-colors")
        p.wait_for_selector(".folio-open")
        snap("finder")
        if mobile:
            act(".color-finder [data-toggle]")
        assert not p.locator(".finder-subjects, .folio-plate .colour-print, [data-subject]").count()
        p.fill(".finder-search","矿物")
        assert "60 件藏品" in p.inner_text(".finder-summary")
        act('.finder-tabs [data-tab="wings"]')
        act('.by-wing [data-wing="blue"]')
        assert p.locator(".folio-open").count() > 0
        assert js(
            "Array.from(document.querySelectorAll('.folio-open')).every(a => DB[new URLSearchParams(a.hash.split('?')[1]).get('id')].cat==='矿物')"
        )
        assert p.locator(".folio-open").first.get_attribute("href").startswith("#study?")
        act('.by-wing [data-wing="green"]')
        assert p.locator('.by-wing button[aria-pressed="true"]').count() == 2
        act(".finder-filters [data-clear]")
        if mobile:
            act(".color-finder [data-done]")
        act(".color-finder [data-close]")
        act(".previewStrip[data-id=wave]")
        p.wait_for_function("document.querySelector('.sample img')?.naturalWidth>0")
        assert p.locator(".all-samples [data-sample]").count() == 5
        act("[data-sample='0']")
        p.wait_for_selector(".photo-locator")
        assert p.locator("[data-sample='0'] code").inner_text() in p.inner_text(".palette-origin")
        snap("trace")
        act("[data-extra='0']")
        act("[data-save-raw]")
        assert p.evaluate("k=>JSON.parse(localStorage.getItem(k)).saved[0].colors.length", folder) == 5
        act("[data-try-raw]")
        p.wait_for_selector(".print-studio[open]")
        snap("studio")
        act(".print-studio [data-dismiss]")
        act("[data-mode=mist]")
        act('.palette-row [data-point="2"]')
        assert "加色" in p.inner_text(".palette-origin") and p.locator(".sample-overlay").is_hidden()
        act("[data-loom-here]")
        p.wait_for_selector(".loom[open] .loom-canvas img")
        snap("workshop")
        assert "神奈川" in p.locator(".loom-sources").inner_text()
        p.keyboard.press("Escape")
        view("#entry?piece=si11039524", ".all-samples")
        p.wait_for_function("readingKey==='si11039524'")
        act("[data-extra='0']")
        act(".palette-more [data-folder]")
        p.wait_for_selector("#main.palettes .mix-row")
        assert p.locator(".mix-row").count() == 2
        snap("folder")
        p.go_back()
        act("[data-act=zoom]")
        act("[data-act=mode][data-id=pickColor]")
        p.focus("#photo")
        p.keyboard.press("Enter")
        act("[data-act=mixPick]")
        assert p.evaluate("k=>JSON.parse(localStorage.getItem(k)).mix.length", folder) == 3
        p.keyboard.press("Escape")
        p.wait_for_selector("#viewer", state="hidden")
        print("PASS mix, saved sets, tracing, derivatives, free pick and try-on", flush=True)
        hall = "butterflies.html"
        view(
            hall + "#gallery?id=cma125249&hall=cabinet", '.exhibits:not([hidden]) [data-exhibit="cma125249"]'
        )
        assert js("MuseumCollection.galleryOrder.length") == 900
        p.wait_for_function(
            "Array.from(document.querySelectorAll('.exhibits:not([hidden]) img')).every(i=>i.naturalWidth)"
        )
        if mobile:
            assert js("document.querySelector('#collectionTitle').clientHeight < 42")
            assert js(
                "document.querySelector('.photo-credit').getBoundingClientRect().bottom <= "
                "document.querySelector('.wall-hint').getBoundingClientRect().top"
            )
        snap("wall")
        view(hall + "#gallery?id=cma165186&hall=journal", ".journal-spread .palette-scheme")
        assert "蛙与睡莲" in p.inner_text(".journal-entry-heading")
        assert "馆藏编号" in p.inner_text(".journal-facts")
        p.wait_for_function("document.querySelector('.journal-mount img')?.naturalWidth")
        assert not p.locator(".journal-related, [data-act=entryCategory]").count()
        assert p.locator('[data-layout][aria-pressed="true"]').get_attribute('data-layout') == 'journal'
        snap("journal")
        act(".journal-spread [data-act=pinItem]")
        act(".site-tools [data-id=favorites]")
        p.wait_for_function("document.querySelector('.entryCard img')?.naturalWidth")
        assert "蛙与睡莲" in p.inner_text(".entryCard")
        # Legacy basket and the current shelf both referencing this piece count once.
        js("""() => {
           localStorage.setItem(basketKey, JSON.stringify([{id:'cma165186',href:'#book?id=cma165186'},
           {id:'wave',href:'#study?id=wave'},{id:'morpho-didius-eo400046-dsp',href:'#gallery?id=morpho-didius-eo400046-dsp'}]))
        }""")
        p.reload()
        p.wait_for_selector(".previewStrip")
        assert p.locator(".previewStrip").count() == 3
        act(".saveOne[data-id=cma165186]")
        p.reload()
        p.wait_for_selector(".previewStrip")
        assert set(js("favoriteKeys()")) == {"morpho", "wave"}
        act(".workNav [data-id=palettes]")
        assert p.locator(".saved-set").count() == 1 and p.locator(".mix-row").count() == 3
        view(hall + "#book?id=si1105408", ".study .object-info")
        assert "海蓝宝石" in p.inner_text(".study-heading")
        assert "矿物标本" in p.inner_text(".object-info")
        assert "#study?id=si1105408" in p.url
        p.wait_for_selector(".study .palette-scheme")
        p.wait_for_function("document.querySelector('.sample img')?.naturalWidth")
        assert js("window.MuseumCollection.byId.get('si1105408').photos[0].key===MuseumPalette.study().key")
        snap("study")
        act(".palette-row [data-add]")
        act(".palette-more [data-folder]")
        p.wait_for_selector("#main.palettes #palette-folder")
        assert p.locator(".mix-row").count() == 4
        assert p.locator(".saved-set").count() == 1
        view(hall + "#study?id=morpho-didius-eo400046-dsp&photo=2&palette=neon", ".study .palette-panel")
        p.wait_for_function('MuseumPalette.study().key==="d50255879852a1f8d502"')
        act(".palette-row [data-add]")
        view("#entry?piece=cma128056", ".all-samples")
        assert "地毯" in p.inner_text(".study h1")
        act(".palette-more [data-folder]")
        assert p.locator(".mix-row").count() == 5
        assert not errors, errors
        act('.mix-row[data-index="4"] [data-source]')
        p.wait_for_selector(".study .photo-locator")
        assert "photo=2" in p.url and "d50255879852a1f8d502" == js("MuseumPalette.study().key")
        act(".palette-more [data-folder]")
        manual = p.locator('.mix-row[data-index="2"] code').inner_text()
        act('.mix-row[data-index="2"] [data-source]')
        p.wait_for_selector('[aria-label="取色结果"]')
        assert p.locator('[aria-label="取色结果"]').input_value() == manual
        act(".palette-more [data-folder]")
        act('.mix-row[data-index="0"] [data-source]')
        p.wait_for_selector(".study .photo-locator")
        assert js("MuseumPalette.study().key===MuseumCollection.byId.get('wave').photos[0].key")
        view("#favorites", ".previewStrip[data-id=wave]")
        for k in ("morpho", "eye"):
            view("#entry?piece=" + k, ".all-samples")
            act("[data-act=zoom]")
            p.wait_for_selector("#viewer[open]")
            assert not p.locator('#viewer a[href*="butterflies"]').count()
            assert js("lens.colorImage.naturalWidth === imageOf(readingKey).displayWidth")
            assert js("lens.colorImage.naturalHeight === imageOf(readingKey).displayHeight")
            p.keyboard.press("Escape")
            p.wait_for_selector("#viewer", state="hidden")
        # Keep the same mixed collection, order and text search in every layout.
        view("#catalog", "#grid .entryCard")
        p.fill("#query", "绘画")
        act(".site-tools .find-colors")
        p.wait_for_selector(".color-finder[open] .folio-open")
        assert "100 件藏品" in p.inner_text(".finder-summary")
        assert not p.locator(".folio-plate .colour-print, [data-subject]").count()
        act(".folio-open")
        p.wait_for_selector(".study [data-return-finder]")
        act('.study [data-act=stepRead][data-id="1"]')
        assert js("DB[readingKey].cat") == "绘画"
        assert p.locator(".return-links > *").count() == 1
        act("[data-return-finder]")
        p.wait_for_selector(".color-finder[open]")
        assert "100 件藏品" in p.inner_text(".finder-summary")
        act(".color-finder [data-close]")
        p.wait_for_selector("#grid")
        assert p.input_value("#query") == "绘画"
        assert p.locator("#grid .entryCard").count() == 100
        act("[data-layout=cabinet]")
        assert p.inner_text("#total") == "100 件"
        act("[data-layout=journal]")
        assert js("new Set(matches().map(k=>DB[k].cat)).size") == 1
        act('.journal-spread [data-mode=mist]')
        assert p.locator(".journal-specimen .frame-link").get_attribute("href") == p.locator(".journal-palette-heading a").get_attribute("href")
        act(".journal-palette-heading a")
        p.wait_for_selector(".study .all-samples")
        assert "palette=mist" in p.url and "from=gallery" in p.url
        act(".return-links .return")
        p.wait_for_selector(".journal-spread")
        assert p.input_value("#query") == "绘画" and "palette=mist" in p.url
        p.fill("#query", "不存在的藏品名")
        assert p.locator(".journal-wall .emptySearch").count() == 1
        snap("empty")
        p.fill("#query", "TMIN0850")
        assert p.locator(".journal-spread .externalPlate").count() == 1
        assert js("document.querySelector('.journal-mount .externalPlate').getBoundingClientRect().bottom <= document.querySelector('.journal-specimen figcaption').getBoundingClientRect().top")
        act(".site-tools .find-colors")
        assert "没有找到可取色的图像" in p.inner_text(".empty-guide") and "Infinity" not in p.inner_text(".finder-sheet")
        act(".color-finder [data-close]")
        p.fill("#query","美眼蛱蝶")
        assert "美眼蛱蝶" in p.inner_text(".journal-entry-heading")
        act("[data-layout=grid]")
        assert p.locator(".cardThumb[data-id=eye]").is_visible()
        act(".collection-search [data-act=resetCatalog]")
        assert p.locator("#grid .entryCard").count() == 900
        act(".cardThumb[data-id=morpho]")
        act('.study [data-view="1"]')
        p.wait_for_function("MuseumPalette.study()?.key==='d50255879852a1f8d502'")
        act("[data-act=zoom]")
        p.wait_for_selector("#viewer[open]")
        assert js("lens.colorImage.src === document.querySelector('.study .sample img').src")
        act('[data-act=mode][data-id=pickColor]')
        p.focus("#photo")
        p.keyboard.press("Enter")
        act('#bridge [data-act=mixPick]')
        assert js("MuseumPaletteFolder.snapshot().mix.at(-1).photoKey") == "d50255879852a1f8d502"
        act("#take")
        p.fill("#entryText","腹面照片的颜色")
        act("#saveEntry")
        p.wait_for_function("!writing && !dirty && allNotes().length>0")
        p.keyboard.press("Escape")
        p.wait_for_selector("#viewer",state="hidden")
        act('.site-tools [data-id=favorites]')
        act('.workNav [data-id=records]')
        p.reload()
        p.wait_for_selector('.entry canvas[data-ready=yes]')
        assert js("recordPreview(allNotes()[0]).layers[0].k") == "d50255879852a1f8d502"
        act('.entry [data-act=seeNote]')
        p.wait_for_selector("#popup canvas[data-ready=yes]")
        act('[data-act=noteSource]')
        p.wait_for_selector(".study")
        assert js("MuseumPalette.study().key") == "d50255879852a1f8d502"
        act('[data-act=returnToList]')
        act('[data-act=revisit]')
        assert js("document.querySelector('.subject img').getAttribute('src')===holding('morpho').photos[1].src")
        act('.inline [data-act=againCrop]')
        p.wait_for_selector('#cropResult')
        act('#confirmCrop')
        p.wait_for_selector('.twice canvas[data-ready=yes]')
        act('[data-act=logAgain]')
        act("#saveEntry")
        p.wait_for_function("view==='records' && !writing && !dirty")
        assert js("allNotes()[0].photoKey") == "d50255879852a1f8d502"
        view("#catalog?type=蝴蝶", "#grid .entryCard")
        p.wait_for_function("view==='catalog' && query==='蝴蝶标本'")
        assert p.locator(".entryCard").count() == 377
        assert not p.locator(".animalTypes,.catButton,.journal-related").count()
        act(".collection-search [data-act=resetCatalog]")
        assert p.locator(".entryCard").count() == 900
        print("PASS shared search, views, finder navigation, journal and multi-photo notes",width,flush=True)
        assert not errors, errors
        print(
            "PASS both halls, unified details, merged bookmarks, palette sources and legacy routes",
            width,
            flush=True,
        )
    except Exception:
        print(p.url[:164], errors[:6], flush=True)
        if out:
            p.screenshot(path=out / f"{width}-fail.png")
        raise
    finally:
        ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8000/")
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--width", type=int, default=1440)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        opts = {}
        if args.engine == "webkit" and os.getenv("WEBKIT_BIN"):
            opts["executable_path"] = os.getenv("WEBKIT_BIN")
        browser = getattr(pw, args.engine).launch(**opts)
        try:
            if args.out:
                args.out.mkdir(parents=True, exist_ok=True)
            exercise(browser, args.base.rstrip("/") + "/", args.width, args.out)
        finally:
            browser.close()
