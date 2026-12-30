"""Run with Playwright in clean local contexts. Exercise the editable palette and its consumers."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
from picker_controls import open_adjustments, swatch_hexes

def check(browser,base,width,out):
    small=width<700
    context=browser.new_context(viewport={"width":width,"height":568 if width<=320 else 844 if small else 950},
                                is_mobile=small,has_touch=small,locale="zh-CN",reduced_motion="reduce")
    context.add_init_script("""Object.defineProperty(navigator,'clipboard',
        {value:{writeText:async text=>{window.shared=text}}})""")
    p=context.new_page()
    p.set_default_timeout(38000 if base.startswith("https") else 6500)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("console",lambda m:errors.append(m.text[:160]) if m.type=="error" else None)
    p.on("response",lambda r:errors.append([r.status,r.url]) if r.status>=400 else None)
    act=p.tap if small else p.click
    def view(href):
        p.goto(href,wait_until="domcontentloaded")
        p.wait_for_selector(".original-picker [data-sample]")
        p.locator(".sample img").evaluate("i=>i.decode()")
        p.wait_for_timeout(130)
        assert "观物" in p.title() and not errors,errors
    def colors():
        return p.evaluate("MuseumPalette.study().colors")
    def sig(items):
        return [(c["hex"],c.get("x"),c.get("y"),c["weight"],c.get("pin")) for c in items]
    def shot(name):
        p.mouse.move(0,0)
        p.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        p.wait_for_timeout(140)
        if out:
            p.screenshot(path=out/f"{width}-{name}.png",full_page=True)
        overflow=p.evaluate("""Array.from(document.querySelectorAll('.original-picker,.pick-change,.pick-locks,.pick-toolbar,.pick-types,.pick-types button,.style-list,.style-list button,.pick-strip button,.pick-line,.study-ratios,.picker-adjust,.pick-table,.palette-actions')).filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.textContent.slice(0,25),e.clientWidth,e.scrollWidth])""")
        assert not overflow,overflow
        assert not errors,errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    def share():
        act(".study [data-tools]")
        act(".study [data-share]")
        return p.evaluate("shared")
    def trial():
        return p.locator(".studio-swatches [data-ink]").evaluate_all("buttons=>buttons.map(b=>[b.title,parseFloat(b.textContent)])")
    def mode(style=None):
        kind="derived" if style else "original"
        assert p.locator(".pick-types [aria-pressed=true]").get_attribute("data-palette-type")==kind
        assert p.is_visible(".style-list")==bool(style)
        if style:
            assert p.locator(".style-list [aria-pressed=true]").get_attribute("data-style")==style
        else:
            assert not p.locator(".style-list [aria-pressed=true]").count()
    def all_locked():
        mode()
        assert p.locator("[data-palette-type=derived]").is_disabled()
        assert "全部锁定" in p.inner_text(".style-summary")
    try:
        view(base.rstrip("/")+"/#study?id=morpho-didius-eo400046-dsp&photo=1&hall=cabinet&tab=colors&n=3")
        frame=p.locator(".study-view .frame").bounding_box()
        panel=p.locator(".original-picker").bounding_box()
        if width<=940:
            assert frame["y"]+frame["height"]<=panel["y"]
        else:
            assert frame["x"]+frame["width"]<=panel["x"]
        assert p.inner_text(".pick-line [data-hex] code")=="#4979D8"
        assert p.locator(".study-ratios dt").all_inner_texts()==["取色区占比","建议用量"]
        assert p.locator(".study-ratios dd b").all_inner_texts()==["58.1%","49%"]
        act('[data-sample="1"]')
        assert p.inner_text(".pick-line [data-hex] code")==colors()[1]["hex"]
        measured,usage=p.locator(".study-ratios dd b").all_inner_texts()
        assert usage==str(colors()[1]["weight"])+"%"
        act(".pick-breakdown summary")
        assert p.is_visible(".pick-bars") and not p.is_visible(".pick-count")
        assert p.locator(".pick-bars b").all_inner_texts()==["≈ "+measured,usage]
        shot("ratios")
        view(base.rstrip("/")+"/#study?id=morpho-didius-eo400046-dsp&photo=1&hall=cabinet&tab=colors&n=5")
        open_adjustments(p)
        for i in range(4):
            act(f'[data-lock="{i}"]')
        source=colors()
        assert sum(bool(c.get("pin")) for c in source)==4
        act("[data-palette-type=derived]")
        act("[data-style=mist]")
        mode("mist")
        styled=colors()
        assert [c["hex"] for c in styled[:4]]==[c["hex"] for c in source[:4]]
        assert "已锁 4 色，仅调整 1 色" in p.inner_text(".style-summary")
        shot("four-locked")
        act("[data-palette-type=original]")
        mode()
        assert sig(colors())==sig(source) and p.is_visible(".pick-count")
        act("[data-palette-type=derived]")
        mode("mist")
        assert sig(colors())==sig(styled)
        act('[data-lock="4"]')
        all_locked()
        act("[data-palette-type=original]")
        act('[data-lock="4"]')
        mode("mist")
        assert sig(colors())==sig(styled)
        # Four hand-picked pixels on a neutral mineral, with the fifth chosen automatically.
        view(base.rstrip("/")+"/#study?id=si1048473&tab=colors&palette=sampled&pins=m600,812.m449,699.m1028,685.m1371,666")
        p.wait_for_function("document.querySelectorAll('[data-lock][aria-pressed=true]').length===4")
        source=colors()
        assert len(source)==5 and all(c.get("manual") for c in source[:4])
        mode()
        act("[data-palette-type=derived]")
        assert p.locator(".style-list button").all_inner_texts()==["低饱和","浓郁复古","柔光","夜光","明暗对比"]
        act("[data-style=atelier]")
        mode("atelier")
        assert [c["hex"] for c in colors()[:4]]==[c["hex"] for c in source[:4]]
        assert colors()[4]["hex"]!=source[4]["hex"] and not colors()[4].get("added")
        # Keep the switch under the finger when the style row disappears near
        # the bottom of a short page. Locator clicks may scroll it into view.
        assert not p.is_visible(".pick-count")
        switch=p.locator(".pick-types")
        switch.evaluate("el=>scrollTo({top:scrollY+el.getBoundingClientRect().top-100,behavior:'instant'})")
        initial_y=switch.bounding_box()["y"]
        for kind in ("original","derived"):
            box=p.locator(f"[data-palette-type={kind}]").bounding_box()
            press=p.touchscreen.tap if small else p.mouse.click
            press(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
            mode("atelier" if kind=="derived" else None)
            p.wait_for_timeout(160)
            y=switch.bounding_box()["y"]
            assert abs(y-initial_y)<3,(kind,initial_y,y)
        print("PASS switch position",width,initial_y,y,flush=True)
        open_adjustments(p)
        assert p.get_attribute('[data-count="0"]',"aria-pressed")=="true"
        assert p.locator(".pick-count button:disabled").count()==3
        shot("mineral")
        act("[data-palette-type=original]")
        mode()
        assert sig(colors())==sig(source)
        page=base.rstrip("/")+"/#study?id=ornithoptera-priamus-nhmuk013603364&tab=colors"
        view(page)
        shot("auto")
        assert not p.locator(".picker-adjust").evaluate("el => el.open")
        assert not p.is_visible(".pick-count") and not p.is_visible(".style-list")
        assert p.is_visible(".study-ratios") and not p.is_visible(".pick-bars")
        assert p.is_visible(".palette-save") and p.is_visible(".palette-copy") and p.is_visible(".study [data-try]")
        assert p.locator(".pick-types button").all_inner_texts()==["原图色","衍生色"]
        assert not p.locator(".picker-adjust [data-style],.picker-adjust [data-palette-type],[data-style=original]").count()
        mode()
        source=colors()
        act("[data-palette-type=derived]")
        mode("muted")
        assert p.locator(".style-list [data-style]:visible").count()==5
        assert p.locator(".pick-types button,.style-list button").evaluate_all(
            "bs=>bs.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)")
        act("[data-style=neon]")
        styled=colors()
        act("[data-palette-type=original]")
        mode()
        assert sig(colors())==sig(source)
        p.focus("[data-palette-type=original]")
        p.keyboard.press("ArrowRight")
        mode("neon")
        assert sig(colors())==sig(styled) and not p.is_visible(".pick-count")
        p.keyboard.press("ArrowLeft")
        mode()
        act(".picker-adjust summary")
        assert p.is_visible(".pick-count") and not p.is_visible(".style-list")
        if small:
            act("[data-palette-type=derived]")
            muted=p.locator('[data-style="muted"]')
            muted.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
            p.wait_for_timeout(200)
            initial=p.evaluate("scrollY")
            box=muted.bounding_box()
            assert box["y"]>0 and box["y"]+box["height"]<p.evaluate("innerHeight"),box
            p.touchscreen.tap(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
            p.wait_for_timeout(300)
            assert muted.get_attribute("aria-pressed")=="true"
            assert abs(p.evaluate("scrollY")-initial)<5,p.evaluate("scrollY")
            act('[data-palette-type=original]')
        act('[data-count="6"]')
        orig=colors()
        act('[data-lock="1"]')
        act('[data-lock="2"]')
        act("[data-palette-type=derived]")
        act('[data-style="mist"]')
        styled=colors()
        assert [c["hex"] for c in styled]==["#CFE2C1","#17120B","#EAD015","#54765B","#10463F","#8F93FE"]
        assert [c["weight"] for c in styled]==[42,23,4,8,17,6]
        assert p.locator(".pick-bars .pick-graph").count()==1
        assert not p.locator(".study [data-colors], .study .scheme-options").count()
        assert styled[-1].get("added") and "x" not in styled[-1]
        act('[data-sample="5"]')
        assert "创作色" in p.inner_text(".pick-change")
        assert p.locator(".study-ratios dt").all_inner_texts()==["建议用量"]
        assert p.locator(".study-ratios dd b").all_inner_texts()==["6%"]
        assert not p.locator(".sample-overlay i, [data-pin]:visible").count()
        shot("mist")
        act(".pick-breakdown summary")
        assert p.locator(".measured-list span").count()==6
        assert "创作色" in p.locator(".pick-table tbody tr").last.inner_text()
        act(".pick-breakdown summary")
        act('[data-scope="detail"]')
        region=colors()
        assert len(region)==6 and [c["hex"] for c in region if c.get("pin")]==[orig[1]["hex"],orig[2]["hex"]]
        assert sig(region)!=sig(styled)
        assert p.locator(".pick-region").is_visible()
        accent=next(i for i,c in enumerate(region) if c.get("added"))
        act(f'[data-sample="{accent}"]')
        localurl=share()
        assert "scope=detail" in localurl and f"slot={accent}" in localurl and "point=" not in localurl
        p.goto("about:blank")
        view(localurl)
        assert sig(colors())==sig(region) and "创作色" in p.inner_text(".pick-change")
        shot("region")
        open_adjustments(p)
        act('[data-scope="subject"]')
        assert sig(colors())==sig(styled)
        for n in (8,4,2,6):
            act(f'[data-count="{n}"]')
            current=colors()
            assert [c["hex"] for c in current if c.get("pin")]==[orig[i]["hex"] for i in (1,2)]
            assert len(current)==n and p.locator('[data-count="1"]').is_disabled()
            if n==2:
                all_locked()
                shot("locked")
            else:
                assert p.locator('[data-style=mist]').get_attribute("aria-pressed")=="true"
        act('[data-palette-type=original]')
        assert [c["hex"] for c in colors()]==[c["hex"] for c in orig]
        act('[data-count="8"]')
        act("[data-palette-type=derived]")
        mode("mist")
        for style in ("muted","mist","neon","vintage","atelier"):
            act(f'[data-style="{style}"]')
            current=colors()
            assert len(current)==8 and sum(c["weight"] for c in current)==100
            assert [c["hex"] for c in current if c.get("pin")]==[orig[i]["hex"] for i in (1,2)]
            assert swatch_hexes(p)==[c["hex"] for c in current]
        shot("eight")
        assert p.locator(".pick-strip strong").all_inner_texts()==[str(c["weight"])+"%" for c in current]
        if small:
            assert p.locator(".pick-strip b:visible").all_inner_texts()==list("12345678")
            assert p.locator(".pick-strip button").evaluate_all(
                "bs=>bs.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)")
        act(".pick-breakdown summary")
        shot("table")
        act(".pick-breakdown summary")
        act(".study .palette-copy")
        assert p.evaluate("shared").split()==[c["hex"] for c in current]
        act('[data-sample="4"]')
        act('.pick-line [data-hex]')
        assert p.evaluate("shared")==current[4]["hex"]
        url=share()
        print("PALETTE",url,flush=True)
        p.goto("about:blank")
        view(url)
        assert sig(colors())==sig(current),sig(colors())
        assert p.locator('.pick-line [data-hex] code').inner_text()==current[4]["hex"]
        act(".study .palette-save")
        assert p.evaluate("MuseumPaletteFolder.count()")==1
        act(".study [data-try]")
        assert trial()==[[c["hex"],c["weight"]] for c in current]
        assert p.locator('[data-ratio="0"]').inner_text()=="建议用量"
        p.locator("#ink-amount").fill("34")
        changed=trial()
        assert changed[4][1]==34
        act(".print-studio [data-share-print]")
        printurl=p.evaluate("shared")
        act(".print-studio [data-dismiss]")
        p.goto("about:blank")
        view(printurl)
        p.wait_for_selector(".print-studio[open]")
        assert trial()==changed
        assert p.get_attribute("[data-ink='4']","aria-pressed")=="true"
        act("[data-ink='7']")
        act("[data-source-print]")
        p.wait_for_selector(".studio-source[open]")
        assert "创作色" in p.inner_text(".studio-source")
        assert not p.is_visible(".studio-source .source-photo i")
        p.keyboard.press("Escape")
        p.wait_for_selector(".studio-source",state="hidden")
        assert p.get_attribute("[data-ink='7']","aria-pressed")=="true" and trial()==changed
        assert p.locator('[data-ratio="0"]').inner_text()=="初始比例"
        act(".print-studio [data-mix-print]")
        p.wait_for_selector(".mix-row")
        assert p.locator(".mix-row code").all_text_contents()==[c[0] for c in changed]
        act('.mix-row[data-index="7"] [data-source]')
        p.wait_for_selector(".original-picker")
        p.wait_for_function("document.querySelectorAll('[data-lock][aria-pressed=true]').length===2")
        assert sig(colors())==sig(current)
        assert p.locator('.pick-line [data-hex] code').inner_text()==current[7]["hex"] and "创作色" in p.inner_text(".pick-change")
        act(".site-tools [data-id=favorites]")
        act(".saved-set .saved-title a")
        p.wait_for_function("document.querySelectorAll('[data-lock][aria-pressed=true]').length===2")
        assert sig(colors())==sig(current)
        open_adjustments(p)
        act("[data-release]")
        act(".sample")
        manual=colors()
        assert len([c for c in manual if c.get("manual")])==1,manual
        url=share()
        p.goto("about:blank")
        view(url)
        assert sig(colors())==sig(manual)
        act(".study [data-try]")
        act(".print-studio [data-share-print]")
        relink=p.evaluate("shared")
        act(".print-studio [data-dismiss]")
        p.goto("about:blank")
        view(relink)
        p.wait_for_selector(".print-studio[open]")
        assert trial()==[[c["hex"],c["weight"]] for c in manual]
        act(".print-studio [data-dismiss]")
        assert sig(colors())==sig(manual)
        open_adjustments(p)
        act("[data-scope=detail]")
        act("[data-scope=subject]")
        assert sig(colors())==sig(manual)
        act('[data-act=stepRead][data-id="1"]')
        p.wait_for_function("MuseumPalette.study()?.key!=='d62d344f324b01b84069'")
        assert not any(c.get("pin") for c in colors())
        act('[data-act=stepRead][data-id="-1"]')
        p.wait_for_function("document.querySelectorAll('[data-lock][aria-pressed=true]').length===1")
        assert sig(colors())==sig(manual)
        view(base.rstrip("/")+"/#study?id=wave&hall=journal&tab=colors&n=8&style=neon")
        assert len(colors())==8
        shot("wave")
        open_adjustments(p)
        act('[data-count="1"]')
        p.locator("[data-pin]").evaluate("el=>el.scrollIntoView({block:'center'})")
        p.wait_for_timeout(200)
        pos=p.locator("[data-pin]").bounding_box()["y"]
        if small:
            box=p.locator("[data-pin]").bounding_box()
            p.touchscreen.tap(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
        else:act('[data-pin]')
        p.wait_for_timeout(150)
        all_locked()
        assert abs(pos-p.locator("[data-pin]").bounding_box()["y"])<8,(pos,p.locator("[data-pin]").bounding_box())
        act("[data-release]")
        assert p.evaluate('document.activeElement.matches("[data-lock]")')
        assert p.locator(".style-list button:visible:enabled").count()==5
        assert p.locator('[data-style="neon"]').get_attribute("aria-pressed")=="true"
        act(".site-tools [data-id=palettes]")
        act(".mix-editor [data-clear]")
        view(base.rstrip("/")+"/#study?id=wave&tab=colors&n=8")
        eight=colors()
        act(".study [data-add-set]")
        act('.mix-row[data-index="7"] [data-source]')
        open_adjustments(p)
        p.wait_for_selector('[data-count="8"][aria-pressed=true]')
        assert sig(colors())==sig(eight)
        assert p.locator(".pick-line [data-hex] code").inner_text()==eight[7]["hex"]
        act("[data-palette-type=derived]")
        act('[data-style="atelier"]')
        for i in (7,1,2,3):
            act(f'[data-lock="{i}"]')
        act('[data-count="0"]')
        full=colors()
        assert len(full)==4 and all(c.get("pin") for c in full)
        assert "仅用这 4 色" in p.inner_text(".study [data-add-set]")
        act(".study [data-add-set]")
        assert p.locator('.mix-row').count()==4
        act('.mix-row[data-index="1"] [data-source]')
        p.wait_for_function("document.querySelectorAll('[data-lock][aria-pressed=true]').length===4")
        assert sig(colors())==sig(full)
        assert p.locator('[data-count="0"]').get_attribute("aria-pressed")=="true"
        open_adjustments(p)
        act('[data-count="6"]')
        assert p.locator('[data-style="atelier"]').get_attribute("aria-pressed")=="true"
        act(".study [data-try]")
        assert p.inner_text("[data-mix-print]")=="替换已选"
        prior=p.evaluate("MuseumPaletteFolder.selected()")
        assert len(prior)==4
        act("[data-mix-print]")
        act("[data-cancel-mix]")
        assert p.is_visible(".print-studio[open]") and len(trial())==6
        assert p.evaluate("MuseumPaletteFolder.selected()")==prior
        act("[data-mix-print]")
        act("[data-confirm-mix]")
        p.wait_for_selector(".mix-row")
        assert p.locator(".mix-row").count()==6
        act(".folder-status button")
        assert p.locator(".mix-row").count()==4
        assert p.evaluate("MuseumPaletteFolder.selected()")==prior
        assert not errors,errors
        view(base.rstrip("/")+"/#study?id=cma165186&tab=colors&n=5&style=mist")
        assert [c["hex"] for c in colors()]==["#C4E2BC","#619363","#103323","#405745","#A37AEA"]
        assert [c["weight"] for c in colors()]==[53,6,19,14,8]
        shot("vase")
        open_adjustments(p)
        act('[data-count="3"]')
        assert [c["hex"] for c in colors()]==["#C4E2BC","#103323","#A37AEA"]
        assert [c["weight"] for c in colors()]==[65,27,8]
        print("PASS",width,"locks, five styles, copy, print, share, mixed source, save, manual pin, per-photo history, journal",flush=True)
    except Exception:
        print("FAIL",p.url[:190],errors,flush=True)
        if out:p.screenshot(path=out/f"{width}-failed.png")
        raise
    finally:
        context.close()

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--base",default="http://127.0.0.1:8000/")
    parser.add_argument("--width",type=int,default=1440)
    parser.add_argument("--engine",default="chromium")
    parser.add_argument("--out",type=Path)
    args=parser.parse_args()
    if args.out:args.out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch()
        try:check(browser,args.base,args.width,args.out)
        finally:browser.close()
