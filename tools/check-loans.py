"""Run the on-demand third-colour and draft workflows against a local build in a fresh context."""

import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


def exercise(browser, args):
    narrow = args.width < 700
    context = browser.new_context(
        viewport={"width": args.width, "height": 710 if narrow else 940},
        locale="zh-CN",
        is_mobile=narrow,
        has_touch=narrow,
        reduced_motion="reduce",
    )
    p = context.new_page()
    p.set_default_timeout(5500)
    problems = []
    p.on("pageerror", lambda error: problems.append(str(error)))
    p.on(
        "console",
        lambda msg: (
            problems.append(msg.text) if msg.type in ("error", "warning") else None
        ),
    )
    p.on(
        "response", lambda res: problems.append(res.url) if res.status >= 400 else None
    )

    def selected():
        return p.evaluate("MuseumPaletteFolder.selected()")

    def click(selector):
        p.locator(selector).first.click()

    def recommend():
        click("[data-action=add-menu]")
        assert p.locator("[data-action=browse]").first.is_visible()
        click("[data-action=recommend]")
        assert p.locator(".suggestions").is_visible()

    def capture(name):
        assert not problems, problems
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), name
        assert (
            not p.locator("dialog[open]").count()
            or p.locator("dialog[open]").last.is_visible()
        )
        if args.out:
            p.mouse.move(0, 0)
            p.wait_for_timeout(180)
            p.screenshot(path=args.out / f"{args.width}-{name}.png")

    def visit(page):
        p.goto(args.base.rstrip("/") + "/#" + page)
        p.wait_for_function(
            "!!document.querySelector('#main:not([hidden]) h1, #museum:not([hidden]) h1')"
        )
        assert "观物" in p.title() and p.url.endswith("#" + page)

    try:
        visit("palettes")
        capture("empty")
        # Inspect a complete rotation, plus the boundary into the next one.
        shuffle = p.get_by_role("button", name="换一组", exact=True)
        seen, previous = set(), set()
        for turn in range(11):
            if turn:
                shuffle.press("Enter")
                assert shuffle.evaluate("b => b === document.activeElement")
            cards = p.locator(".starters [data-starter]")
            keys = cards.evaluate_all("bs => bs.map(b => b.dataset.starter)")
            assert len(set(keys)) == len(keys) == 3 and previous.isdisjoint(keys)
            assert cards.evaluate_all("""buttons => buttons.every(b =>
              b.scrollWidth <= b.clientWidth + 1 &&
              b.querySelector('b').getBoundingClientRect().right <= b.getBoundingClientRect().right + 1
            )"""), keys
            if turn < 10:
                assert seen.isdisjoint(keys)
                seen.update(keys)
            previous = set(keys)
            assert not selected()
            assert p.evaluate("""keys => keys.every((key,i) => {
              const item = MuseumPaletteFolder.info(key);
              const record = MuseumCollection.byId.get(item.id);
              const colors = MuseumInspiration.palette(key).colors.slice(0,2);
              const groups = [['绘画','摄影'],['工艺','织物'],['植物','动物','矿物']];
              return groups[i].includes(record.category) && !['wave','fuji','bridge'].includes(item.id)
                && colors.every(MuseumMaterials.legalColor) && colors[0].hex !== colors[1].hex
                && MuseumLoans.recommend(colors,colors).length >= 3;
            })""", keys)
        assert len(seen) == 30
        # The source and ratio assertions below require a known pair, regardless
        # of which starter images happened to be drawn.
        p.evaluate("""() => {
          const key = MuseumCollection.byId.get("wave").photos[0].key;
          const pair = MuseumInspiration.palette(key).colors.slice(1);
          const weights = MuseumRatios.distribute(pair.map(c=>c.weight),100);
          MuseumPaletteFolder.addSet(pair.map((c,i)=>({...c,weight:weights[i]})));
        }""")
        assert [c["hex"] for c in selected()] == ["#213E5D", "#3E7599"]
        assert not p.locator(".suggestions").count()
        click("[data-action=add-menu]")
        assert p.locator("[data-action=recommend]").inner_text()=="推荐第三色"
        capture("add-menu")
        p.keyboard.press("Escape")
        assert not p.locator(".add-options").is_visible()
        assert p.locator("[data-action=add-menu]").evaluate("el=>el===document.activeElement")
        recommend()
        p.wait_for_function(
            "[...document.querySelectorAll('.suggest-photo img')].every(i=>i.naturalWidth)"
        )
        # Markers must refer to actual approved images and stay inside their fitted rectangles.
        assert p.evaluate("""() => [...document.querySelectorAll('.suggest-photo')].every(a=>{
          const image=a.querySelector('img').getBoundingClientRect();
          const pin=a.querySelector('i').getBoundingClientRect();
          const link=new URLSearchParams(a.hash.split('?')[1]);
          const photo=MuseumCollection.byId.get(link.get('id')).photos[Number(link.get('photo'))-1];
          const [x,y]=link.get('point').split(',').map(Number);
          return Math.abs(image.left+(x+.5)*image.width/photo.displayWidth-pin.x-pin.width/2)<1 &&
                 Math.abs(image.top+(y+.5)*image.height/photo.displayHeight-pin.y-pin.height/2)<1;
        })""")
        assert p.evaluate("""() => {
          const mix=MuseumPaletteFolder.selected(), refs=MuseumLoans.recommend(mix,mix);
          return refs.length>=3 && refs.every(r=>r.tier===0 && r.matched.length===2 &&
            new Set([r.candidate,...r.matched].map(c=>c.hex)).size===3 &&
            r.matched.every(c=>c.photoKey===r.candidate.photoKey && c.mode===r.candidate.mode) &&
            [r.candidate,...r.matched].every(MuseumMaterials.legalColor) &&
            r.candidate.photoKey!==mix[0].photoKey);
        }""")
        capture("two")
        refs = selected()
        item = p.locator(".suggest-list li").filter(has_text="蓝色水烟壶座")
        assert item.count() == 1
        preview = item.locator(".suggest-color span").inner_text()
        source_area = item.locator(".suggest-color small").inner_text().split()[1]
        assert len(set(p.locator(".suggest-color span").all_text_contents())) > 1
        click(".suggest-method summary")
        assert p.locator(".suggest-proof").count() == 3
        assert p.locator(".suggest-proof a").count() == 9
        assert all("%" in s for s in p.locator(".suggest-proof a").all_text_contents())
        capture("sources")
        click(".suggest-method summary")
        # Adjustment must not replace the group or the linked source points.
        click("[data-action=next]")
        second_page = p.locator(".suggest-color code").all_text_contents()
        assert second_page and "#DBC078" not in second_page
        click("[data-edit]")
        # The preview should change during the drag, before the change event.
        p.locator(".mix-row input").first.evaluate("""el => {
          el.value = '84';
          el.dispatchEvent(new Event('input', {bubbles:true}));
        }""")
        assert p.evaluate("""Array.from(document.querySelectorAll('.trial-colors')).every(bar=>
          bar.children[0].style.flexGrow==='84' && bar.children[1].style.flexGrow==='16')""")
        assert p.locator(".suggest-color code").all_text_contents()==second_page
        click("[data-cancel-edit]")
        assert selected()==refs
        assert p.locator(".suggest-color code").all_text_contents()==second_page
        click("[data-edit]")
        p.locator(".mix-row input").first.fill("77")
        click(".mix-steps [data-action=down]")
        click("[data-edit]")
        assert selected()[1]["weight"]==77
        click(".folder-status button")
        assert selected()==refs
        recommend()
        before = item.locator(".trial-colors i").evaluate_all(
            "es=>es.map(e=>[e.style.background,e.style.flexGrow])"
        )
        item.locator("button").click()
        assert selected()[:2] == refs
        assert selected()[2]["hex"] == "#DBC078" and p.evaluate("MuseumMaterials.legalColor(MuseumPaletteFolder.selected()[2])")
        assert not p.locator(".suggestions").count()
        assert "借" not in p.inner_text(".mix-editor")
        capture("three")
        assert (
            p.locator(".mix-bar .palette-strip span").evaluate_all(
                "es=>es.map(e=>[e.style.background,e.style.flexGrow])"
            )
            == before
        )
        ratios = p.locator(".pct").all_text_contents()
        assert ratios[-1] == preview and abs(sum(float(r[:-1]) for r in ratios) - 100)<.16
        click(".work-actions [data-action=try]")
        assert p.locator(".studio-swatches button").all_text_contents()==ratios
        click(".print-studio [data-dismiss]")
        click(".mix-row:nth-child(3) a")
        p.wait_for_selector(".photo-locator")
        assert "#DBC078" in p.locator(".palette-origin").inner_text()
        assert p.locator(".pick-line [data-extra]").get_attribute("aria-pressed") == "true"
        assert p.locator(".pick-line [data-hex] code").inner_text() == "#DBC078"
        assert p.locator(".pick-strip [data-sample]").count()==3
        assert p.locator(".pick-table").is_visible()
        assert p.locator(".pick-table tbody tr").last.locator("td").nth(1).inner_text() == source_area
        capture("trace")
        click("[data-act=returnToList]")
        click("[data-name]")
        capture("naming")
        p.locator(".mix-save input").fill("青浪与金釉")
        click(".save-combination")
        saved = selected()
        click("[data-name]")
        p.reload()
        p.wait_for_selector(".saved-set")
        assert "青浪与金釉" in p.locator(".saved-title").inner_text()
        capture("saved")
        click("[data-action=load]")
        assert selected() == saved
        assert not p.locator(".suggestions").count()
        recommend()
        assert not p.locator("[data-suggested]").count()
        click("[data-ref='1']")
        assert not p.locator("[data-suggested]").count()
        click("[data-ref='2']")
        anchors = p.locator(".basis-select [aria-pressed=true]").all_text_contents()
        assert len(anchors)==2
        click(".suggest-photo")
        p.wait_for_selector(".photo-locator")
        click("[data-act=returnToList]")
        p.wait_for_selector(".mix-editor")
        assert p.locator(".basis-select [aria-pressed=true]").all_text_contents() == anchors
        click("[data-suggested]")
        draft = selected()
        assert len(draft) == 4 and draft[:3] == saved
        assert len(p.locator(".pct").all_text_contents()) == 4
        assert not p.locator(".suggestions").count()
        capture("four")
        # Appending preserves the saved first three. Move the new colour into the
        # first three explicitly before saving a different subset.
        click("[data-edit]")
        click('.mix-row[data-index="3"] [data-action=up]')
        click("[data-edit]")
        draft = selected()
        assert draft[3] == saved[2]
        p.select_option("[data-output-scope]", "three")
        assert p.locator(".mix-bar .palette-strip span").count() == 3
        click("[data-copy-mix]")
        if args.engine == "chromium":
            context.grant_permissions(["clipboard-read", "clipboard-write"])
            assert p.evaluate("navigator.clipboard.readText()") == " ".join(
                c["hex"] for c in draft[:3]
            )
        click("[data-name]")
        p.locator(".mix-save input").fill("只存三色")
        click(".save-combination")
        assert p.evaluate("MuseumPaletteFolder.snapshot().saved[0].colors") == draft[:3]
        click(".site-tools [data-id=favorites]")
        click("[data-action=load]")
        assert p.locator(".confirm-load").is_visible()
        click("[data-action=cancel-load]")
        assert selected() == draft
        click("[data-action=load]")
        click("[data-replace=save]")
        assert selected() == draft[:3]
        p.reload()
        p.wait_for_selector(".mix-row")
        assert p.evaluate("MuseumPaletteFolder.snapshot().saved[0].colors") == draft
        assert p.locator(".mix-row").count() == 3
        print(
            "PASS ratios, real source, previews, multi-colour drafts, save, reload and protect",
            flush=True,
        )
        click(".mix-editor [data-clear]")
        click(".site-tools .find-colors")
        click(".finder-samples [data-swatch='1']")
        click(".finder-samples [data-swatch='2']")
        assert "查看已选 2 色" in p.inner_text(".folio-bar:visible [data-folder]")
        capture("finder")
        click(".color-finder [data-folder]")
        p.wait_for_selector(".mix-row")
        assert not p.locator(".suggestions").count()
        click(".mix-editor [data-clear]")
        visit("study?id=cma165186&tab=colors")
        click("[data-extra='0']")
        click("[data-sample='1']")
        click("[data-extra='1']")
        assert "查看已选 2 色" in p.inner_text(".palette-more [data-folder]")
        click(".palette-more [data-folder]")
        assert p.locator(".mix-row").count() == 2
        click(".mix-editor [data-clear]")
        visit("study?id=cma165186&tab=colors")
        p.wait_for_selector("[data-add-set]")
        assert not p.locator(".palette-more [data-folder]").is_visible()
        assert "借" not in p.inner_text(".palette-panel")
        assert selected()==[]
        current = p.evaluate("MuseumPalette.study().colors.map(c=>c.hex)")
        click("[data-add-set]")
        assert [c["hex"] for c in selected()] == current
        assert p.evaluate(
            "MuseumPaletteFolder.selected().every(c=>c.photoKey===MuseumCollection.byId.get('cma165186').photos[0].key)"
        )
        click(".mix-editor [data-clear]")
        visit("study?id=ornithoptera-priamus-nhmuk013603364&tab=colors&palette=vintage")
        click(".palette-row [data-add='0']")
        click(".palette-row [data-add='1']")
        click(".palette-more [data-folder]")
        recommend()
        assert p.locator(".suggest-color code").all_text_contents() == ["#DBEDD2"]
        click("[data-suggested]")
        assert not p.locator(".suggestions").count()
        recommend()
        click("[data-ref='0']")
        click("[data-ref='1']")
        assert not p.locator("[data-suggested]").count()
        assert "没有找到" in p.inner_text(".suggest-note")
        capture("no-pair")
        click(".suggest-note [data-action=browse]")
        p.wait_for_selector(".color-finder[open]")
        click(".color-finder [data-folder]")
        assert len(selected()) == 3
        click(".mix-editor [data-clear]")
        preview = p.locator("[data-starter]").first.evaluate("""button =>
          Array.from(button.querySelectorAll('.palette-strip span'), el =>
            [el.style.background, el.style.flexGrow])""")
        click("[data-starter]")
        assert p.locator(".mix-bar .palette-strip span").evaluate_all("""els =>
          els.map(el=>[el.style.background, el.style.flexGrow])""") == preview
        pair = selected()
        click(".work-actions [data-action=try]")
        assert len(pair) == 2 and selected() == pair
        assert p.locator(".studio-swatches button").count() == 2
        click(".studio-swatches [data-ink='0']")
        p.locator("#ink-amount").fill("61")
        click("[data-save-print]")
        p.wait_for_selector(".print-studio", state="hidden")
        assert p.locator(".pct").all_text_contents() == ["61%", "39%"]
        click("[data-name]")
        p.locator(".mix-save input").fill("示例双色")
        click(".save-combination")
        click("[data-name]")
        p.reload()
        p.wait_for_selector(".saved-set")
        assert "示例双色" in p.inner_text(".saved-set")
        click(".saved-set [data-action=try]")
        assert p.locator(".studio-swatches button").all_text_contents() == ["61%", "39%"]
        click(".print-studio [data-dismiss]")
        capture("recover")
        assert not problems, problems
        print(
            "PASS find, detail, handoff, two-colour ratios, saved palette",
            args.width,
            args.engine,
            flush=True,
        )
    except Exception:
        print(p.url, problems, flush=True)
        if args.out:
            p.screenshot(path=args.out / f"{args.width}-fail.png")
        raise
    finally:
        context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8000/")
    parser.add_argument("--width", type=int, default=1440)
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.out:
        args.out.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        opts = {}
        if args.engine == "webkit" and os.getenv("WEBKIT_BIN"):
            opts["executable_path"] = os.getenv("WEBKIT_BIN")
        browser = getattr(pw, args.engine).launch(**opts)
        try:
            exercise(browser, args)
        finally:
            browser.close()
