"""Exercise one collection across display modes, palettes and saved items."""

import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from picker_controls import open_adjustments, swatch_hexes


def check_observation(p):
    # Exercise the first entry from the grid, before either hall has taken focus.
    assert p.inner_text(".gridHint") == "点图看配色，点色条选色"
    assert p.locator("#grid button").count() == 900 * 2 + 898
    p.fill("#query", "圣雷米附近的两棵白杨")
    thumb = p.locator("#grid .cardThumb")
    assert thumb.count() == 1
    assert p.locator("#grid .previewStrip").bounding_box()["height"] >= 30
    thumb.press("Enter")
    assert p.locator(".study-heading h1:focus").count() == 1
    assert p.is_visible("#itemPanel-colors") and p.is_visible(".observation")
    question = p.inner_text("#observationText")
    assert "白杨" in question and p.inner_text("#museum").count(question) == 1
    p.click("#itemTab-info")
    assert p.inner_text("#observationText") == question and p.locator(".observation").count() == 1
    assert p.evaluate("""() => document.querySelector('.observation').getBoundingClientRect().bottom
        <= document.querySelector('.object-info table').getBoundingClientRect().top""")
    p.get_by_role("button", name="记下这一点").click()
    assert p.locator("#itemNote:focus").count() == 1 and not p.input_value("#itemNote")
    assert p.is_visible("#observationText") and p.is_disabled("#saveItemNote")
    p.fill("#itemNote", "树间有一小片蓝")
    p.click("#itemTab-info")
    p.click(".observation button")
    assert p.input_value("#itemNote") == "树间有一小片蓝" and not p.evaluate("allNotes().length")
    p.fill("#itemNote", "")
    p.click("[data-act=returnToList]")
    assert thumb.evaluate("el => document.activeElement === el")
    p.click("#grid .objectName")
    assert p.is_visible("#itemPanel-colors")
    p.click("#itemTab-info")
    assert p.is_visible("#itemPanel-info") and p.inner_text("#observationText") == question
    p.click("[data-act=returnToList]")
    p.click("#grid .previewStrip")
    assert p.is_visible("#itemPanel-colors") and p.is_visible(".observation")
    p.click(".observation button")
    assert p.locator("#itemNote:focus").count() == 1 and p.inner_text("#observationText") == question
    p.click("[data-act=returnToList]")
    assert not p.locator(".gridHint").count()
    p.fill("#query", "路易十五王室纹章地毯")
    p.click("#grid .cardThumb")
    assert p.is_visible("#itemPanel-colors")
    p.click("#itemTab-info")
    assert not p.locator(".observation").count() and p.is_visible(".object-info table")
    p.click("[data-act=returnToList]")
    p.fill("#query", "")


def check_strip_choice(p, mobile):
    p.fill("#query", "孔雀与龙")
    strip = p.locator("#grid .previewStrip")
    # Observe text sent to the clipboard without changing the user's clipboard.
    p.evaluate("""Object.defineProperty(navigator,'clipboard',{configurable:true,
        value:{writeText:async text=>{window.lastCopy=text}}})""")
    expected = ["#8D7454", "#883720", "#C5AC8C", "#5B5235"]
    for i, color in enumerate(expected):
        box = strip.bounding_box()
        position = dict(x=box["width"] * (i + .5) / len(expected), y=box["height"] / 2)
        (strip.tap if mobile else strip.click)(position=position)
        p.wait_for_selector("#itemPanel-colors")
        assert p.inner_text(".pick-line [data-hex] code") == color
        assert p.locator(".sample-overlay i").evaluate("m=>m.style.getPropertyValue('--point').trim()") == color
        assert not p.locator('.pick-locks [aria-pressed=true]').count()
        assert p.locator(".pick-strip button").count() == len(expected)
        if mobile:
            assert p.locator(".strip-copy").evaluate("b=>b.getBoundingClientRect().bottom <= innerHeight")
            p.tap(".strip-copy")
        else:
            p.click(".pick-line [data-hex]")
        assert p.evaluate("window.lastCopy") == color
        p.go_back()
        strip.wait_for()
    strip.press("Enter")
    assert p.inner_text(".pick-line [data-hex] code") == expected[0]
    p.click("[data-act=returnToList]")
    p.evaluate("delete navigator.clipboard")
    p.fill("#query", "")
    print("PASS grid swatches, source marker, copy and keyboard entry", flush=True)


def check_filter_positions(p):
    p.tap(".site-tools .find-colors")
    p.tap(".finder-tools [data-toggle]")
    selectors = [
        '.by-wing [aria-label="图片含绿"]', '.by-card [aria-label="色卡含红"]',
        '.finder-category [data-subject="织物"]', '.filter-foot [data-done]',
    ]

    def centers():
        return p.evaluate("""qs=>qs.map(q=>{
            const r=document.querySelector(q).getBoundingClientRect();
            return [r.x+r.width/2,r.y+r.height/2]
        })""", selectors)

    initial = centers()
    for index in range(3):
        p.touchscreen.tap(*initial[index])
        assert p.locator(selectors[index]).get_attribute("aria-pressed") == "true"
        assert centers() == initial
    p.touchscreen.tap(*initial[-1])
    assert "4 件藏品 · 16 套" in p.inner_text(".finder-summary")
    p.tap(".finder-tools [data-toggle]")
    p.tap(".filter-foot [data-clear]")
    assert centers() == initial
    p.tap(".filter-foot [data-done]")
    p.tap(".color-finder [data-close]")
    print("PASS stable touch positions for image, palette, category, results and clear", flush=True)


def check_finder_order(p, mobile):
    links = p.locator(".color-finder .folio-open")

    def visible_ids():
        return links.evaluate_all("as => as.map(a => new URLSearchParams(a.hash.split('?')[1]).get('id'))")

    def scroll_top():
        return p.eval_on_selector(".finder-scroll", "s=>s.scrollTop")

    previous = set()
    for turn in range(3):
        p.click(".site-tools .find-colors")
        first = visible_ids()
        assert len(first) == len(set(first)) == 12 and previous.isdisjoint(first)
        assert set(first).isdisjoint({"wave", "fuji", "bridge", "heron", "beauty"})
        assert p.evaluate("keys => new Set(keys.map(k=>MuseumCollection.byId.get(k).category)).size", first[:7]) == 7
        assert p.evaluate("MuseumFinder.count") == 898
        previous = set(first)
        if turn < 2:
            p.click(".color-finder [data-close]")

    # An explicit search still finds all works. Clearing it restores this visit.
    if mobile:
        p.click(".finder-tools [data-toggle]")
    p.fill(".finder-search", "神奈川冲浪里")
    if mobile:
        p.click(".filter-foot [data-done]")
    assert visible_ids() == ["wave"]
    p.click(".finder-tools [data-clear]")
    assert visible_ids() == first

    p.click(".color-finder [data-more]")
    expanded = visible_ids()
    assert len(set(expanded)) == 24 and expanded[:12] == first
    for selector in (".color-finder [data-random]", ".folio-tools [data-like]"):
        p.locator(selector).first.click()
        p.click(".finder-summary [data-back]")
        assert visible_ids() == expanded

    links.nth(14).scroll_into_view_if_needed()
    position = scroll_top()
    links.nth(14).click()
    p.click("[data-return-finder]")
    p.wait_for_selector(".color-finder[open]")
    assert visible_ids() == expanded
    assert links.nth(14).evaluate("a=>a===document.activeElement")
    assert abs(scroll_top() - position) < 1
    p.click(".color-finder [data-close]")
    p.click(".site-tools .find-colors")
    assert scroll_top() == 0 and set(visible_ids()).isdisjoint(first)
    links.last.scroll_into_view_if_needed()
    if mobile:
        p.click(".finder-tools [data-toggle]")
    p.click('.by-card [aria-label="色卡含红"]')
    if mobile:
        p.click(".filter-foot [data-done]")
    assert scroll_top() == 0
    p.click(".finder-tools [data-clear]")
    p.click(".color-finder [data-close]")
    print("PASS shuffled holdings, filters, pagination and return from discovery and detail", flush=True)


def check_finder_hues(p, mobile):
    def add_filters(*labels):
        if mobile:
            p.click(".finder-tools [data-toggle]")
        for label in labels:
            p.click(f'.by-color [aria-label="{label}"]')
        if mobile:
            p.click(".filter-foot [data-done]")

    p.fill("#query", "条纹裹布")
    p.click(".site-tools .find-colors")
    samples = p.locator(".finder-samples button")
    add_filters("图片含绿")
    assert samples.all_text_contents() == ["+", "+", "+"]
    add_filters("色卡含红")
    assert samples.all_text_contents() == ["+", "+", "红 +"]
    widths = samples.evaluate_all("bs=>bs.map(b=>b.getBoundingClientRect().width)")
    assert max(widths) - min(widths) < 1
    red = samples.nth(2)
    assert red.get_attribute("aria-label") == "#927974 · 红色 选取颜色"
    red.click()
    assert red.inner_text() == "红 ✓" and red.get_attribute("aria-pressed") == "true"
    assert p.evaluate("MuseumPaletteFolder.selected()[0].hex") == "#927974"
    red.press("Enter")
    assert red.inner_text() == "红 +" and not p.evaluate("MuseumPaletteFolder.selected().length")
    add_filters("色卡含紫", "色卡含灰")
    assert samples.all_text_contents() == ["+", "紫 +", "红 +"]
    options = p.locator(".folio-tools select")
    muted = options.locator("option").filter(has_text="银灰与墨紫")
    options.select_option(value=muted.get_attribute("value"))
    assert samples.all_text_contents() == ["灰 +", "紫 +", "灰 +"]
    p.click(".finder-tools [data-clear]")
    assert set(samples.all_text_contents()) == {"+"}
    p.click(".color-finder [data-close]")
    p.fill("#query", "")
    print("PASS per-swatch hue labels, palette changes, selection and clear", flush=True)


def check_color_query(p, mobile):
    def summary(objects, palettes):
        assert f"{objects} 件藏品 · {palettes} 套" in p.inner_text(".finder-summary")
        assert p.locator(".folio-open").count() > 0

    # Literal names and ordinary keyword searches take priority.
    for term, count in [("蓝宝石", 2), ("蓝铜矿", 1), ("蓝色 蝴蝶", 8)]:
        p.fill("#query", term)
        assert p.locator("#grid .entryCard").count() == count
        assert not p.locator(".emptySearch").count()
        assert not p.locator("#browse [data-color-search]").count()

    p.fill("#query", "蓝色蝴蝶")
    image = '#browse [data-color-search="image"]'
    card = '#browse [data-color-search="card"]'
    assert "35 件" in p.inner_text(image) and "706 套" in p.inner_text(card)
    assert p.locator(image).get_attribute("aria-pressed") == "true"
    assert p.locator(card).get_attribute("aria-pressed") == "false"
    assert p.locator("#grid .entryCard").count() == 35 and not p.is_visible(".emptySearch")
    width = p.viewport_size["width"]
    columns = p.locator("#grid").evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length")
    assert columns == (2 if width <= 760 else 3 if width <= 1050 else 4)
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    original = p.url
    # A specific swatch and the scroll anchor survive a browser Back.
    entry = p.locator("#grid .entryCard").nth(12)
    swatch = entry.locator('.previewStrip [data-slot="1"]')
    swatch.evaluate("el => el.scrollIntoView({block:'center'})")
    top = entry.bounding_box()["y"]
    expected = swatch.get_attribute("title")
    if width < 700:
        assert min(swatch.bounding_box()[key] for key in ("width","height")) >= 44
        swatch.tap()
    else:
        swatch.click()
    assert p.inner_text(".pick-line [data-hex] code") == expected
    p.go_back()
    p.wait_for_selector(image)
    assert p.url == original and abs(entry.bounding_box()["y"] - top) < 2
    assert entry.locator(".cardThumb:focus").count() == 1
    p.click("#browse .result-filter")
    summary(35, 233)
    assert p.input_value(".finder-search") == "蝴蝶"
    for label in ("图片含蓝", "色卡含蓝"):
        button = p.locator(f'.by-color button[aria-label="{label}"]')
        assert button.is_visible()
        assert button.evaluate("b=>b.getBoundingClientRect().bottom < innerHeight")
    p.click('.by-card [aria-label="色卡含蓝"]')
    if mobile:
        p.click(".color-finder [data-done]")
    summary(32, 111)
    assert p.locator(".selection-line button").all_inner_texts() == ["蝴蝶 ×","图片含蓝 ×","色卡含蓝 ×"]
    p.click('.selection-line [aria-label="移除图片含蓝"]')
    summary(322, 706)
    p.click('.source-switch [data-source="real"]')
    summary(28, 35)
    assert p.evaluate("Array.from(document.querySelectorAll('.folio-open')).every(a => !a.hash.includes('style='))")
    p.locator(".folio-open").first.click()
    p.click("[data-return-finder]")
    p.wait_for_selector(".color-finder[open]")
    summary(28, 35)
    p.click(".color-finder [data-close]")
    assert p.input_value("#query") == "蓝色蝴蝶" and p.url == original
    p.click(card)
    assert p.locator(card).get_attribute("aria-pressed") == "true"
    assert p.locator(image).get_attribute("aria-pressed") == "false"
    assert not p.is_visible(".color-finder") and p.input_value("#query") == "蓝色蝴蝶"
    ids = p.locator("#grid .cardThumb").evaluate_all("els => els.map(el => el.dataset.id)")
    assert len(ids) == len(set(ids)) == 322
    assert p.locator('#grid .entryCard:has(.previewStrip [data-match="蓝"])').count() == len(ids)
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    # Open a different matching palette and return to the same result.
    result = p.locator("#grid .entryCard:has(.result-select option:nth-child(2))").first
    options = result.locator(".result-select")
    options.select_option(index=1)
    chosen = options.input_value()
    colors = result.locator(".previewStrip [data-slot]").evaluate_all("els => els.map(el => el.title)")
    assert colors and all(colors)
    result.locator(".result-view").click()
    p.wait_for_selector(".study .pick-strip [data-sample]")
    assert swatch_hexes(p) == colors
    # Stepping through the result set keeps edits. A grid click starts from the preview.
    open_adjustments(p)
    p.click('[data-count="5"]')
    edited = swatch_hexes(p)
    assert len(edited) == 5
    p.click('[data-act=stepRead][data-id="1"]')
    assert len(swatch_hexes(p)) == 3
    p.click('[data-act=stepRead][data-id="-1"]')
    assert swatch_hexes(p) == edited
    p.click("[data-act=returnToList]")
    assert p.locator(card).get_attribute("aria-pressed") == "true" and options.input_value() == chosen
    result.locator(".cardThumb").click()
    assert swatch_hexes(p) == colors
    p.click("[data-act=returnToList]")
    p.click("#browse .result-filter")
    if mobile:
        p.click(".color-finder [data-done]")
    summary(322, 706)
    p.click(".selection-line [data-reset-search]")
    assert not p.input_value(".finder-search") and "色卡含蓝" in p.inner_text(".selection-line")
    p.click(".color-finder [data-close]")

    # An empty wall must retain the suggested searches across breakpoints.
    if not mobile:
        p.click("[data-layout=cabinet]")
        p.wait_for_selector("#museum .emptySearch [data-color-search]")
        before = p.viewport_size
        p.set_viewport_size({"width": 390, "height": 844})
        p.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        assert p.locator("#museum .emptySearch [data-color-search]").count() == 2
        p.set_viewport_size(before)
        p.click("[data-layout=grid]")

    p.click("#browse [data-act=removeHue]")
    assert p.input_value("#query") == "蝴蝶" and p.locator("#grid .entryCard").count() == 378
    assert not p.locator("#browse [data-color-search]").count()

    # The regular finder also offers a way out of an inherited empty search.
    p.fill("#query", "绿色蝴蝶")
    p.click(".site-tools .find-colors")
    p.click('.empty-guide [data-color-search="image"]')
    assert p.input_value(".finder-search") == "蝴蝶" and "图片含绿" in p.inner_text(".selection-line")
    assert not p.locator(".empty-guide").is_visible()
    p.click(".finder-tools [data-clear]")
    p.click(".color-finder [data-close]")
    print("PASS keyword + image / palette colours, source, removal and return", flush=True)


def exercise(browser, base, width, out):
    mobile = width < 700
    compact_finder = width <= 790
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
        check_observation(p)
        check_strip_choice(p, mobile)
        if mobile:
            check_filter_positions(p)
        check_finder_order(p, compact_finder)
        check_finder_hues(p, compact_finder)
        act('[data-layout="cabinet"]')
        p.wait_for_selector(".wall .main .frame-link")
        assert p.inner_text(".wall-hint") == "点画框看详情，点色条看配色"
        assert p.locator(".site-tools button:visible").all_text_contents() == ["藏品", "找配色", "我的"]
        frame = p.locator(".exhibits:visible .main")
        href = frame.locator(".frame-link").get_attribute("href")
        assert frame.locator(".plaque").get_attribute("href") == href
        colors_href = frame.locator(".palette-preview").get_attribute("href")
        assert "&tab=colors" in colors_href and colors_href.replace("&tab=colors", "") == href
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
            FIELD_SWATCHES[p.key].points.length===5 && MuseumInspiration.options(p.key).every(m=>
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
        if compact_finder:
            act(".color-finder [data-toggle]")
        assert p.locator(".finder-filters [data-subject]").count() == 8
        assert not p.locator(".folio-plate .colour-print, [data-subject=蝴蝶]").count()
        act(".finder-filters [data-subject=矿物]")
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
        if compact_finder:
            act(".color-finder [data-done]")
        act(".color-finder [data-close]")
        act(".previewStrip[data-id=wave]")
        p.wait_for_function("document.querySelector('.sample img')?.naturalWidth>0")
        assert p.locator('[data-count="0"]').get_attribute("aria-pressed")=="true"
        assert 1 <= p.locator(".all-samples [data-sample]").count() <= 8
        open_adjustments(p)
        act('[data-count="5"]')
        five = js("MuseumPalette.study().colors.map(c=>c.hex)")
        assert len(five)==5
        act('[data-sample="2"]')
        act("[data-pin]")
        act('[data-count="1"]')
        assert js("MuseumPalette.study().colors.map(c=>c.hex)")==[five[2]]
        assert p.locator(".study-ratios dd b").all_inner_texts()==["100%", "100%"]
        act(".pick-breakdown summary")
        assert p.locator(".pick-bars b").all_inner_texts()==["≈ 100%", "100%"]
        act(".pick-breakdown summary")
        act('[data-count="5"]')
        assert p.inner_text(".pick-line [data-hex] code")==five[2]
        act("[data-palette-type=derived]")
        act("[data-style=neon]")
        act("[data-palette-type=original]")
        assert js("MuseumPalette.study().colors.filter(c=>c.pin).map(c=>c.hex)")==[five[2]]
        assert p.inner_text(".pick-line [data-hex] code")==five[2]
        act("[data-pin]")
        act('[data-count="7"]')
        assert js("MuseumPalette.study().colors.map(c=>c.hex)")[:5]==five
        act('[data-count="5"]')
        act("[data-sample='0']")
        p.wait_for_selector(".sample-overlay.isolated i")
        assert p.inner_text(".pick-line [data-hex] code")==five[0]
        assert js("MuseumPalette.study().colors.reduce((s,c)=>s+c.weight,0)") == 100
        snap("trace")
        act("[data-extra='0']")
        assert p.inner_text(".palette-actions .palette-save") == "保存这 5 色"
        act(".study .palette-save")
        assert "已保存" in p.inner_text(".palette-save")
        assert not js("pinned(readingKey)")
        assert p.evaluate("k=>JSON.parse(localStorage.getItem(k)).saved[0].colors.length", folder) == 5
        act(".study [data-try]")
        p.wait_for_selector(".print-studio[open]")
        snap("studio")
        act(".print-studio [data-dismiss]")
        assert not p.locator(".study .scheme-options, .study [data-colors]").count()
        assert p.locator(".style-list [data-style]").count()==5
        assert not p.is_visible(".style-list")
        assert p.locator("[data-palette-type=original]").get_attribute("aria-pressed")=="true"
        act("[data-palette-type=derived]")
        act("[data-style=vintage]")
        assert p.inner_text(".palette-actions .palette-save") == "保存这 5 色"
        reference = js("MuseumPalette.study().colors[0]")
        act('[data-sample="0"]')
        for field in ["hex","referenceHex"]:
            assert reference[field] in p.inner_text(".pick-change")
        act('[data-lock="2"]')
        act("[data-style=mist]")
        act('[data-sample="2"]')
        assert p.inner_text(".pick-line [data-hex] code")==five[2] and p.locator(".sample-overlay").is_visible()
        assert not p.locator("[data-loom-here], [data-to-loom]").count()
        act("[data-release]")
        act("[data-palette-type=original]")
        assert js("MuseumPalette.study().colors.map(c=>c.hex)")==five
        view("#study?id=si11039524", "#itemPanel-colors")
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
        view(
            "#gallery?id=cma125249&hall=cabinet", '.exhibits:not([hidden]) [data-exhibit="cma125249"]'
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
        view("#gallery?id=cma165186&hall=journal", ".journal-spread .palette-scheme")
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
        assert p.locator(".saved-set").count() == 1
        assert not p.locator(".mix-row, .workNav").count()
        for key in ("wave", "morpho"):
            view("#catalog", ".entryGrid")
            act(f'.saveOne[data-id="{key}"]')
            p.wait_for_function("!writing && !dirty")
        act(".site-tools [data-id=favorites]")
        p.reload()
        p.wait_for_selector(".previewStrip")
        assert p.locator(".previewStrip").count() == 3
        act(".saveOne[data-id=cma165186]")
        p.wait_for_function("!writing && !dirty")
        p.reload()
        p.wait_for_selector(".previewStrip")
        assert set(js("favoriteKeys()")) == {"morpho", "wave"}
        act(".site-tools [data-id=palettes]")
        assert p.locator(".mix-row").count() == 3
        assert not p.locator(".saved-set, .entryCard, .workNav").count()
        view("#study?id=si1105408&tab=info", ".study .object-info")
        assert "海蓝宝石" in p.inner_text(".study-heading")
        assert "矿物标本" in p.inner_text(".object-info")
        assert "#study?id=si1105408" in p.url
        act("#itemTab-colors")
        p.wait_for_selector(".study .pick-strip")
        p.wait_for_function("document.querySelector('.sample img')?.naturalWidth")
        assert js("window.MuseumCollection.byId.get('si1105408').photos[0].key===MuseumPalette.study().key")
        snap("study")
        act(".pick-line [data-extra]")
        act(".palette-more [data-folder]")
        p.wait_for_selector("#main.palettes #palette-folder")
        assert p.locator(".mix-row").count() == 4
        assert js("MuseumPaletteFolder.count()") == 1
        assert not p.locator(".saved-set").count()
        view("#study?id=morpho-didius-eo400046-dsp&photo=2&palette=neon", ".study .palette-panel")
        p.wait_for_function('MuseumPalette.study().key==="d50255879852a1f8d502"')
        act(".palette-row [data-add]")
        view("#study?id=cma128056", "#itemPanel-colors")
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
        p.wait_for_function('hex=>document.querySelector(".pick-line [data-hex] code")?.textContent===hex',arg=manual)
        assert p.locator(".sample-overlay.isolated").is_visible()
        assert p.locator("[data-pin]").get_attribute("aria-pressed") == "true"
        act(".palette-more [data-folder]")
        act('.mix-row[data-index="0"] [data-source]')
        p.wait_for_selector(".study .sample-overlay.isolated i")
        assert p.inner_text(".pick-line [data-hex] code")==five[0]
        assert js("MuseumPalette.study().key===MuseumCollection.byId.get('wave').photos[0].key")
        view("#favorites", ".previewStrip[data-id=wave]")
        for k in ("morpho", "eye"):
            view("#study?id=" + js("k=>holding(k).id", k) + "&tab=info", ".object-info")
            act("[data-act=zoom]")
            p.wait_for_selector("#viewer[open]")
            assert not p.locator('#viewer a[href*="butterflies"]').count()
            assert js("lens.colorImage.naturalWidth === imageOf(readingKey).displayWidth")
            assert js("lens.colorImage.naturalHeight === imageOf(readingKey).displayHeight")
            p.keyboard.press("Escape")
            p.wait_for_selector("#viewer", state="hidden")
        # Keep the same mixed collection, order and text search in every layout.
        view("#catalog", "#grid .entryCard")
        check_color_query(p, compact_finder)
        p.fill("#query", "绘画")
        act(".site-tools .find-colors")
        p.wait_for_selector(".color-finder[open] .folio-open")
        assert "100 件藏品" in p.inner_text(".finder-summary")
        assert not p.locator(".folio-plate .colour-print, [data-subject=蝴蝶]").count()
        first = p.locator(".color-finder li[data-rank='0']")
        first.locator("select").select_option(label=first.locator("option").all_text_contents()[-1])
        preview = first.locator(".finder-samples button").evaluate_all("bs=>bs.map(b=>b.title.split(' ')[0])")
        act(".folio-open")
        p.wait_for_selector(".study [data-return-finder]")
        assert swatch_hexes(p)==preview
        open_adjustments(p)
        act('[data-count="7"]')
        assert len(swatch_hexes(p))==7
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
        assert "tab=colors" in p.locator(".journal-specimen .frame-link").get_attribute("href")
        assert "tab=colors" in p.locator(".journal-palette-heading a").get_attribute("href")
        act(".journal-palette-heading a")
        p.wait_for_selector(".study .palette-scheme")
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
        assert p.is_visible("#itemPanel-colors")
        act("#itemTab-info")
        act('.study [data-view="1"]')
        p.wait_for_function("MuseumPalette.study()?.key==='d50255879852a1f8d502'")
        assert p.is_visible("#itemPanel-info") and "tab=info" in p.url
        assert "圆斑" in p.inner_text("#observationText")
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
        p.reload()
        p.wait_for_selector('.entry canvas[data-ready=yes]')
        assert js("recordPreview(allNotes()[0]).asset") == "d50255879852a1f8d502"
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
        p.wait_for_function("view==='favorites' && !writing && !dirty")
        assert js("allNotes()[0].photoKey") == "d50255879852a1f8d502"
        view("#catalog?q=蝴蝶标本", "#grid .entryCard")
        p.wait_for_function("view==='catalog' && query==='蝴蝶标本'")
        assert p.locator(".entryCard").count() == 377
        assert not p.locator(".animalTypes,.catButton,.journal-related").count()
        act(".collection-search [data-act=resetCatalog]")
        assert p.locator(".entryCard").count() == 900
        print("PASS shared search, views, finder navigation, journal and multi-photo notes",width,flush=True)
        # A single exact subject combines with free text, across every layout.
        assert js("categories") == ["全部", "绘画", "工艺", "织物", "摄影", "动物", "植物", "矿物"]
        assert p.locator("#categoryFilters button").count() == 8
        for cat in js("categories.slice(1)"):
            act(f"[data-category='{cat}']")
            assert js("matches().every(k=>DB[k].cat===category)")
            assert js("matches().length") == p.locator("#grid .entryCard").count() > 0
        act("[data-category=动物]")
        assert p.inner_text("#total") == "445 件" and js("matches().some(k=>!DB[k].hall)")
        p.fill("#query", "蝴蝶")
        assert p.inner_text("#total") == "377 件"
        act(".collection-search [data-act=resetCatalog]")
        assert p.inner_text("#total") == "445 件"
        p.fill("#query", "蛱蝶科")
        assert p.inner_text("#total") == "158 件"
        act("[data-layout=cabinet]")
        assert p.inner_text("#total") == "158 件"
        preview = p.locator(".exhibits .main .palette-preview .palette-strip span").evaluate_all("els=>els.map(el=>el.style.background)")
        act(".exhibits .main .palette-preview")
        p.wait_for_selector("#itemPanel-colors")
        assert p.locator(".pick-strip").is_visible()
        assert preview == p.locator(".pick-strip button").evaluate_all("els=>els.map(el=>el.style.background)")
        assert js("matches().includes(readingKey)")
        act(".return-links .return")
        act("[data-layout=journal]")
        assert p.inner_text("#total") == "158 件"
        act(".journal-spread [data-act=writeEntry]")
        p.wait_for_selector("#itemNote")
        act(".return-links .return")
        act("[data-layout=grid]")
        act(".shuffle-item")
        assert js("matches().includes(readingKey)")
        act('[data-act=stepRead][data-id="1"]')
        assert js("matches().includes(readingKey)")
        assert "type=" in p.url and "q=" in p.url
        act("[data-act=returnToList]")
        assert p.locator("#grid .entryCard").count() == 158
        act(".collection-search [data-act=resetCatalog]")
        act("[data-category=工艺]")
        p.fill("#query", "蛙与睡莲")
        act(".site-tools .find-colors")
        p.wait_for_selector(".color-finder[open] .folio-open")
        assert p.locator(".selection-line [data-subject]").inner_text().startswith("工艺")
        assert p.locator(".folio-open").count() == 1
        act(".finder-tools [data-clear]")
        assert "898 件藏品" in p.inner_text(".finder-summary")
        act(".color-finder [data-close]")
        assert p.inner_text("#total") == "1 件"
        act(".cardThumb")
        p.wait_for_selector("#itemPanel-colors")
        assert not p.locator(".study .step-tools:visible").count()
        assert p.locator(".item-tabs [role=tab]").all_text_contents() == ["配色","资料","笔记"]
        assert p.locator(".item-tabs").bounding_box()['y'] < js('innerHeight')
        assert p.locator("[role=tabpanel]:visible").count() == 1
        p.locator("#itemTab-colors").press("ArrowRight")
        assert p.is_visible("#itemPanel-info")
        assert p.locator(".sample-overlay").is_hidden()
        snap("info")
        p.locator("#itemTab-info").press("ArrowLeft")
        assert p.locator(".all-samples").is_visible()
        p.keyboard.press("End")
        assert p.locator("#itemNote").is_visible()
        p.fill("#itemNote", "玻璃的倒影")
        act("#itemTab-info")
        act("#itemTab-notes")
        assert p.input_value("#itemNote") == "玻璃的倒影"
        p.fill("#itemNote", "玻璃的倒影和水面")
        p.reload()  # Leave immediately, before the delayed draft write.
        p.wait_for_selector("#itemNote")
        assert p.input_value("#itemNote") == "玻璃的倒影和水面"
        assert p.inner_text("#itemDraftStatus") == "已恢复本机草稿"
        assert not p.locator("#itemHistory .item-note-row").count()
        act("#saveItemNote")
        p.wait_for_function("!writing && !dirty && allNotes()[0].k==='cma165186'")
        assert js("allNotes()[0].question") == p.inner_text("#observationText")
        p.reload()
        p.wait_for_selector("#itemHistory .item-note-row")
        assert p.inner_text("#itemTab-notes span") == "1"
        assert not p.input_value("#itemNote") and p.is_disabled("#saveItemNote")
        assert p.locator("#itemTab-notes small").is_hidden()
        act("#itemHistory .item-note-row")
        act("#popup [data-act=noteSource]")
        act("[data-act=returnToList]")
        assert p.inner_text("#total") == "1 件" and p.input_value("#query") == "蛙与睡莲"
        act("[data-category=动物]")
        assert p.inner_text("#total") == "0 件"
        act(".emptySearch [data-act=searchEverywhere]")
        assert p.inner_text("#total") == "1 件" and p.input_value("#query") == "蛙与睡莲"
        act(".collection-search [data-act=resetCatalog]")
        assert p.inner_text("#total") == "900 件"
        act(".previewStrip[data-id=morpho]")
        open_adjustments(p)
        act("[data-palette-type=derived]")
        act("[data-style=mist]")
        p.wait_for_function("document.querySelector('.sample img')?.naturalWidth>0")
        act(".sample")
        p.wait_for_selector("[data-lock][aria-pressed=true]")
        act('.study [data-view="1"]')
        p.wait_for_selector(".study .pick-strip")
        assert "point=" not in p.url and "pins=" not in p.url and "style=mist" in p.url
        assert p.locator("#sample-result").is_hidden()
        act('[data-act=stepRead][data-id="1"]')
        assert p.locator(".study .pick-strip").is_visible() and "style=mist" in p.url
        print("PASS category + search, tab routing, drafts, note origin and photo isolation",width,flush=True)

        # Reopen the original folder schema with one manually collected swatch.
        js("""key => {
          const blue = MuseumInspiration.palette(holding('morpho').photos[0].key,'mist').colors[1];
          localStorage.setItem(key, JSON.stringify({mix:[blue],saved:[],name:""}));
        }""", folder)
        p.reload()
        p.wait_for_function("MuseumPaletteFolder.snapshot().mix.length === 1")
        view("#palettes", ".mix-row")
        assert p.locator(".mix-row code").inner_text() == "#22437A"
        assert p.locator(".mix-row i").bounding_box()["height"] > 18
        assert not p.locator(".mix-row :is(input,output), .mix-steps, [data-edit]").count()
        assert not p.locator(".ratio-option").count()
        snap("one-color")
        act(".pick-more")
        p.wait_for_selector(".color-finder[open] .finder-samples")
        assert p.inner_text("#finder-title") == "选颜色"
        act('.finder-samples [aria-pressed=false]')
        assert js("MuseumPaletteFolder.snapshot().mix.length") == 2
        act(".color-finder [data-folder]")
        p.wait_for_selector(".color-finder", state="hidden")
        assert not p.locator(".mix-row input:visible").count()
        act("[data-edit]")
        p.locator(".mix-row input").first.fill("25")
        p.locator(".mix-row input").last.fill("75")
        assert p.locator(".mix-row output").all_text_contents() == ["25%", "75%"]
        act('.mix-row [data-action="down"]')
        assert p.locator(".mix-row output").all_text_contents() == ["75%", "25%"]
        act("[data-edit]")
        act("[data-name]")
        p.fill(".mix-save input", "闪蝶蓝")
        act(".save-combination")
        assert "已保存" in p.inner_text("[data-name]")
        assert not p.locator(".saved-set").count()
        act(".mix-editor [data-clear]")
        assert not p.locator(".mix-row").count()
        assert js("MuseumPaletteFolder.count()") == 1
        act(".folder-status button")
        assert p.locator(".mix-row").count() == 2
        act(".mix-editor [data-clear]")
        assert p.locator(".starters [data-starter]").count() == 3
        starter = p.locator("[data-starter]").first.get_attribute("data-starter")
        pair = js("k=>MuseumInspiration.palette(k).colors.slice(0,2).map(c=>c.hex)", starter)
        act("[data-starter]")
        assert p.locator(".mix-row code").all_text_contents() == pair
        assert not p.locator(".suggestions").count()
        act("[data-action=add-menu]")
        act("[data-action=recommend]")
        assert p.locator(".suggest-list [data-suggested]").count() == 3
        expected = p.locator(".suggest-color code").first.inner_text()
        act("[data-suggested]")
        assert not p.locator(".suggestions").count()
        assert p.locator(".mix-row code").all_text_contents() == pair + [expected]
        assert js("MuseumPaletteFolder.selected().every(MuseumMaterials.legalColor)")
        act(".folder-status button")
        assert p.locator(".mix-row").count() == 2
        act(".mix-editor [data-clear]")
        assert p.locator("[data-starter]").first.get_attribute("data-starter") == starter
        act("[data-starter]")
        act(".folder-status button")
        assert not p.locator(".mix-row").count()
        act(".to-saved")
        p.wait_for_selector(".saved-set")
        assert "闪蝶蓝" in p.inner_text(".saved-title")
        assert not p.locator(".mix-row, .mix-editor").count()
        act('.saved-set [data-action=load]')
        assert p.locator(".mix-row").count() == 2
        snap("saved-colors")
        view("#study?id=si1154106&photo=1&hall=cabinet&type=矿物&tab=colors&n=3", ".pick-strip")
        p.wait_for_function("document.querySelector('.sample img')?.naturalWidth>0")
        assert not p.locator(".study .scheme-options, .study [data-colors]").count()
        snap("azurite")
        open_adjustments(p)
        act("[data-palette-type=derived]")
        for mode in js("MuseumStyles.keys.slice(1)"):
            act(f".style-list [data-style={mode}]")
            assert p.locator(".style-list [aria-pressed=true]").get_attribute("data-style") == mode
            assert swatch_hexes(p) == js(
                "mode=>MuseumStyles.derive(MuseumPicker.extract(MuseumPalette.study().key,3),mode,3).colors.map(c=>c.hex)", mode
            )
            assert ("style=" + mode) in p.url
        act('.pick-line [data-extra]')
        assert js("MuseumPaletteFolder.snapshot().mix.length") == 3
        act('.pick-line [data-extra]')
        assert js("MuseumPaletteFolder.snapshot().mix.length") == 2
        act("[data-add-set]")
        p.wait_for_selector(".mix-row")
        assert p.locator(".mix-row").count() == 5
        assert js("MuseumPaletteFolder.count()") == 1
        assert not p.locator(".saved-set").count()
        act(".folder-status button")
        assert p.locator(".mix-row").count() == 2
        act(".back-wall")
        open_adjustments(p)
        p.wait_for_selector(f'.style-list [data-style={mode}][aria-pressed=true]')
        assert p.locator("[data-palette-type=derived]").get_attribute("aria-pressed")=="true"
        assert "style="+mode in p.url and js("category") == "矿物"
        act('[data-palette-type=original]')
        act('[data-count="5"]')
        act("[data-add-set]")
        assert p.locator(".mix-row").count() == 7
        act(".back-wall")
        p.wait_for_selector(".original-picker [data-sample]")
        assert p.locator(".original-picker [data-sample]").count()==5
        assert "仅用这 5 色" in p.inner_text("[data-add-set]")
        act(".palette-more [data-folder]")
        assert p.locator(".mix-row").count() == 7
        p.reload()
        p.wait_for_selector(".mix-row")
        assert p.locator(".mix-row").count() == 7
        act(".site-tools [data-id=favorites]")
        p.wait_for_selector(".saved-set")
        assert not p.locator(".mix-editor, .workNav").count()
        print("PASS scheme buttons, third colour, single swatch, editor, saved sets, bulk add and undo",width,flush=True)
        act(".site-tools [data-id=palettes]")
        act(".mix-editor [data-clear]")
        view("#study?id=morpho-didius-eo400046-dsp&photo=1&palette=mist", ".palette-row")
        assert "手调配色" in p.inner_text(".palette-origin")
        act(".palette-row [data-add='1']")
        view("#study?id=si1065393&tab=colors&colors=raw", ".pick-strip")
        open_adjustments(p)
        assert p.is_visible(".sample-method")
        assert p.locator('[data-count="0"]').get_attribute("aria-pressed")=="true"
        act('[data-count="5"]')
        original = js("MuseumPalette.study().colors.map(c=>c.hex)")
        assert len(original)==len(set(original))==5
        act("[data-add-set]")
        assert p.locator(".mix-row code").all_text_contents() == original + ["#22437A"]
        assert js("new Set(MuseumPaletteFolder.selected().map(c=>c.photoKey)).size") == 2
        assert p.inner_text(".site-tools .mix-count") == "6"
        assert not p.locator(".workNav, .saved-set, output:visible").count()
        assert p.locator("[data-name]").bounding_box()["y"] < js("innerHeight")
        assert p.locator(".mix-row [data-source]").count() == 6
        snap("six-colors")
        act('.mix-row[data-index="3"] [data-source]')
        p.wait_for_function('hex=>document.querySelector(".pick-line [data-hex] code")?.textContent===hex',arg=original[3])
        assert p.locator(".sample-overlay.isolated").is_visible()
        assert p.locator('.original-picker').is_visible()
        act('[data-act=returnToList]')
        act('.mix-row[data-index="5"] [data-source]')
        p.wait_for_selector(".photo-locator")
        assert "手调参考色 #252582" in p.inner_text(".palette-origin")
        act('[data-act=returnToList]')
        act("[data-name]")
        p.fill(".mix-save input", "闪蝶与异极矿")
        act(".save-combination")
        act("[data-name]")
        p.wait_for_selector(".saved-set")
        assert "闪蝶与异极矿" in p.inner_text(".saved-title")
        assert not p.locator(".mix-editor, .workNav").count()
        act(".saved-set [data-action=delete]")
        assert p.locator(".saved-set").count() == 1
        act(".folder-status button")
        assert p.locator(".saved-set").count() == 2
        print("PASS six-color mix, source grouping, sample trace and saved shelf", width,flush=True)
        # Custom subsets from one photo must not reopen as its first N automatic colours.
        view("#palettes", ".mix-editor")
        if p.locator(".mix-row").count():
            act(".mix-editor [data-clear]")
        view("#study?id=cma165186&tab=colors", ".pick-strip")
        open_adjustments(p)
        act('[data-count="5"]')
        assert p.locator('.pick-count [tabindex="0"]').count() == 1
        assert p.locator('.pick-strip [tabindex="0"]').count() == 1
        p.focus('.pick-strip [tabindex="0"]')
        p.keyboard.press("ArrowRight")
        assert p.inner_text(".pick-line [data-hex] code") == "#2F8B33"
        assert p.locator(".study-ratios dd b").all_inner_texts() == ["0.6%", "4%"]
        act(".pick-breakdown summary")
        assert p.locator(".pick-bars b").all_inner_texts() == ["≈ 0.6%", "4%"]
        act(".pick-breakdown summary")
        act("[data-extra='1']")
        act("[data-sample='3']")
        act("[data-extra='3']")
        assert "5 色" in p.inner_text(".palette-save")
        assert "2 色" in p.inner_text(".palette-more [data-folder]")
        act(".palette-more [data-folder]")
        chosen = js("MuseumPaletteFolder.selected()")
        assert [c["hex"] for c in chosen] == ["#2F8B33","#172119"]
        act("[data-name]")
        p.fill(".mix-save input","蛙背双色")
        act(".save-combination")
        act("[data-name]")
        act(".saved-title button")
        p.wait_for_selector(".mix-editor .mix-row")
        assert js("MuseumPaletteFolder.selected()") == chosen
        assert p.locator(".mix-row .pct").all_text_contents() == ["14.8%","85.2%"]
        act(".mix-editor [data-clear]")
        view("#study?id=cma165186&tab=colors&n=6", ".pick-strip")
        act('[data-sample="1"]')
        act("[data-pin]")
        act('[data-sample="4"]')
        act("[data-pin]")
        locked = js("MuseumPalette.study().colors")
        act('[data-act=stepRead][data-id="1"]')
        p.wait_for_function("readingKey!=='cma165186'")
        assert "pins=" not in p.url
        act('[data-act=stepRead][data-id="-1"]')
        p.wait_for_function("readingKey==='cma165186' && MuseumPalette.study()?.colors.filter(c=>c.pin).length===2")
        assert js("MuseumPalette.study().colors") == locked
        assert p.inner_text(".pick-line [data-hex] code") == locked[4]["hex"]
        p.focus(".sample")
        p.keyboard.press("Shift+ArrowRight")
        p.keyboard.press("Tab")
        assert p.locator(".sample-marker").is_hidden()
        assert p.locator(".sample-overlay.isolated i").is_visible()
        open_adjustments(p)
        act("[data-palette-type=derived]")
        act("[data-style=neon]")
        act(".sample")
        p.wait_for_function("MuseumPalette.study()?.colors.filter(c=>c.pin).length===3")
        manual = p.inner_text(".pick-line [data-hex] code")
        p.reload()
        p.wait_for_function("MuseumPalette.study()?.colors.filter(c=>c.pin).length===3")
        assert p.inner_text(".pick-line [data-hex] code") == manual
        assert p.locator("[data-style=neon]").get_attribute("aria-pressed") == "true"
        act("[data-pin]")
        open_adjustments(p)
        act("[data-palette-type=original]")
        p.wait_for_function("MuseumPalette.study()?.colors.filter(c=>c.pin).length===2")
        assert js("MuseumPalette.study().colors") == locked
        print("PASS saved custom subset, photo-specific pins, keyboard preview and hand pick with scheme",width,flush=True)
        assert not errors, errors
        print(
            "PASS both halls, unified details, bookmarks, palette sources and saved colors",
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
