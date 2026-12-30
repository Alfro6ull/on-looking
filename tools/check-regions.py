"""Exercise real drag selection, sampling, re-editing and replay in an isolated browser."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
from picker_controls import open_adjustments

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
        p.wait_for_selector(".palette-panel[aria-busy=true]",state="detached")
        p.wait_for_timeout(130)
        assert "观物" in p.title() and not errors,errors
    def colors():
        return p.evaluate("MuseumPalette.study().colors")
    def sig(items):
        return [(c["hex"],c.get("x"),c.get("y"),c["weight"],c.get("pin")) for c in items]
    def shot(name):
        p.wait_for_timeout(110)
        if out:p.screenshot(path=out/f"{width}-{name}.png")
        assert not errors,errors
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert p.evaluate("""Array.from(document.querySelectorAll('#viewer,.crop-palette,.pick-range,.crop-actions,.loop-tools'))
             .every(e=>e.clientWidth===0||e.scrollWidth<=e.clientWidth+1)""")
    def draw(start,end,via=(),preview=True):
        r=p.locator("#photo").evaluate("c=>{const r=c.getBoundingClientRect();return {...lens.geo,left:r.left,top:r.top}}")
        def point(x,y):
            return r['left']+r["ix"]+r["iw"]*x,r['top']+r["iy"]+r["ih"]*y
        a,b=point(*start),point(*end)
        touch=small and browser.browser_type.name=="chromium"
        if touch:
            client=context.new_cdp_session(p)
            def send(event,location=None):
                client.send("Input.dispatchTouchEvent",{"type":event,"touchPoints":[] if not location else [{"x":location[0],"y":location[1]}]})
            send("touchStart",a)
        else:
            p.mouse.move(*a)
            p.mouse.down()
        steps=2 if via else 7
        for stop in [point(*v) for v in via]+[b]:
            for n in range(1,steps+1):
                pos=[x+(y-x)*n/steps for x,y in zip(a,stop)]
                if touch:send("touchMove",pos)
                else:p.mouse.move(*pos)
            a=stop
        if touch:
            send("touchEnd")
            client.detach()
        else:p.mouse.up()
        if preview:return ready()
    def ready():
        p.wait_for_selector("[data-act=useCrop]:enabled")
        return p.evaluate("lens.selection.bounds")
    def opened():
        p.wait_for_selector("#viewer[open] .crop-palette")
        p.wait_for_function("!!lens?.geo")
    def apply():
        shown=p.evaluate("lens.picker.preview(lens.selection).colors")
        if p.evaluate("!!lens.selection.path"):
            code=p.evaluate("MuseumRegion.encodePath(lens.selection.path)")
            act("[data-act=useCrop]")
            p.wait_for_function("code=>!viewer.open && new URLSearchParams(location.hash.split('?')[1]).get('lasso')===code",arg=code)
            p.wait_for_selector('[data-act=lassoColors][aria-pressed=true]')
            p.wait_for_selector(".pick-lasso polygon")
            assert "scope=custom" in p.url and "lasso=" in p.url and "rect=" not in p.url
            assert sig(colors())==sig(shown)
            return
        rect=p.evaluate("lens.selection.bounds.join(',')")
        act("[data-act=useCrop]")
        p.wait_for_function("rect=>!viewer.open && new URLSearchParams(location.hash.split('?')[1]).get('rect')===rect",arg=rect)
        open_adjustments(p)
        p.wait_for_selector('[data-act=frameColors][aria-pressed=true]')
        p.wait_for_selector(".pick-region")
        assert "scope=custom" in p.url and "rect=" in p.url,p.url
        assert sig(colors())==sig(shown)
    def check_pixels(rect):
        for c in colors():
            if c.get("pin") or c.get("added"):continue
            assert rect[0]<=c["x"]<rect[2] and rect[1]<=c["y"]<rect[3],(rect,c)
        assert p.evaluate("""async () => {
            const {colors,key}=MuseumPalette.study();
            const im=await MuseumImages.read(MuseumPaletteFolder.info(key).photo);
            return colors.every(c=>c.added || sample(im,(c.x+.5)/im.naturalWidth,(c.y+.5)/im.naturalHeight)===(c.referenceHex||c.hex));
        }""")
        assert sum(c["weight"] for c in colors())==100
    def path_points():
        return p.evaluate("lens.selection.path")
    def inside(path,x,y):
        pairs=list(zip(path[::2],path[1::2]))
        return sum((y1>y)!=(y2>y) and x<x1+(x2-x1)*(y-y1)/(y2-y1)
                   for (x1,y1),(x2,y2) in zip(pairs,pairs[1:]+pairs[:1]))%2==1
    def check_path(path):
        steps=path if isinstance(path[0],list) else [path]
        paths=[s["subtract"] if isinstance(s,dict) else s for s in steps]
        assert all(len(part)>=6 for part in paths)
        assert p.locator('.pick-lasso .cut').count()==sum(isinstance(s,dict) for s in steps)
        assert p.locator('.pick-lasso polygon:first-child').evaluate_all(
            "els=>els.map(el=>el.getAttribute('points').split(' ').map(Number))")==paths
        for c in colors():
            if not c.get("pin") and not c.get("added"):
                hits=[s for s,part in zip(steps,paths) if inside(part,c["x"]+.5,c["y"]+.5)]
                assert hits and not isinstance(hits[-1],dict),c
    try:
        root=base.rstrip("/")+"/#study?id="
        page=root+"ornithoptera-priamus-nhmuk013603364&tab=colors&n=5"
        view(page)
        original=sig(colors())
        open_adjustments(p)
        act("[data-act=frameColors]")
        opened()
        assert p.locator("[data-act=useCrop]").is_disabled()
        shot("start")
        rect=draw((.45,.32),(.86,.74))
        assert p.evaluate("""() => {
            const [x,y,r,b]=lens.selection.bounds,{displayWidth:w,displayHeight:h}=lens.photo;
            return Math.abs(x/w-.45)<.012 && Math.abs(y/h-.32)<.012 && Math.abs(r/w-.86)<.012 && Math.abs(b/h-.74)<.012;
        }"""),rect
        shot("frame")
        apply()
        check_pixels(rect)
        current=sig(colors())
        assert current!=original
        shot("result")
        act('[data-view="1"]')
        p.wait_for_selector('[data-view="1"][aria-pressed=true]')
        assert "rect=" not in p.url and "scope=custom" not in p.url
        act('[data-view="0"]')
        p.wait_for_selector('.pick-region')
        assert sig(colors())==current
        url=p.url
        open_adjustments(p)
        act("[data-act=frameColors]")
        opened()
        assert ready()==rect
        moved=draw((.65,.55),(.57,.45))
        assert moved[0]<rect[0] and moved[1]<rect[1]
        resized=draw((.78,.64),(.85,.74))
        assert resized[2]>moved[2] and resized[3]>moved[3]
        act("[data-act=redrawCrop]")
        assert p.locator("[data-act=useCrop]").is_disabled()
        draw((.35,.4),(.13,.12))
        act("[data-act=closeViewer]")
        p.wait_for_selector("#viewer",state="hidden")
        assert p.url==url and sig(colors())==current
        act('[data-lock="0"]')
        pinned=colors()[0]["hex"]
        act('[data-count="8"]')
        act("[data-palette-type=derived]")
        act('[data-style=mist]')
        act("[data-act=frameColors]")
        opened()
        assert ready()==rect
        act("[data-act=redrawCrop]")
        rect=draw((.06,.1),(.43,.67))
        shot("locked")
        apply()
        styled=colors()
        assert len(styled)==8 and [c["hex"] for c in styled if c.get("pin")]==[pinned]
        check_pixels(rect)
        act(".study [data-tools]")
        act(".study [data-share]")
        share=p.evaluate("shared")
        assert "scope=custom" in share and "pins=" in share and "style=mist" in share
        print("CROP",share,flush=True)
        p.goto("about:blank")
        view(share)
        assert sig(colors())==sig(styled)
        check_pixels(rect)
        act(".study .palette-save")
        act(".study [data-try]")
        act(".print-studio [data-share-print]")
        printurl=p.evaluate("shared")
        act(".print-studio [data-dismiss]")
        p.goto("about:blank")
        view(printurl)
        p.wait_for_selector(".print-studio[open]")
        trial=p.locator(".studio-swatches [data-ink]").evaluate_all("buttons=>buttons.map(b=>[b.title,parseFloat(b.textContent)])")
        assert trial==[[c["hex"],c["weight"]] for c in styled]
        act(".print-studio [data-dismiss]")
        act(".site-tools [data-id=favorites]")
        act(".saved-set .saved-title a")
        p.wait_for_selector(".pick-region")
        assert sig(colors())==sig(styled)
        open_adjustments(p)
        act("[data-scope=subject]")
        assert "rect=" not in p.url and "scope=custom" not in p.url
        assert not p.locator(".pick-region").count()
        act("[data-scope=detail]")
        p.locator("[data-act=frameColors]").press("Enter")
        opened()
        assert p.evaluate("document.activeElement.id==='photo'")
        assert ready()==p.evaluate("MuseumPicker.detail(lens.photo.key).bounds")
        p.locator("#photo").press("Shift+ArrowLeft")
        assert ready()[2]<p.evaluate("MuseumPicker.detail(lens.photo.key).bounds[2]")
        p.locator("#photo").press("Enter")
        p.wait_for_selector('[data-act=frameColors][aria-pressed=true]')
        assert "scope=custom" in p.url
        view(root+"cma165186&tab=colors&n=5")
        act("[data-act=zoom]")
        act("#viewer [data-id=crop]")
        opened()
        ready()
        act("[data-act=redrawCrop]")
        rect=draw((.29,.26),(.66,.53))
        shot("vase")
        apply()
        check_pixels(rect)
        shot("vase-result")
        # An image with no automatically detected region still supports selection.
        item=p.evaluate("MuseumCollection.records.find(r=>r.photos[0]?.hasImage && !MuseumPicker.detail(r.photos[0].key)).id")
        view(root+item+"&tab=colors")
        open_adjustments(p)
        assert p.locator("[data-scope=detail]").is_hidden()
        act("[data-act=frameColors]")
        opened()
        act("[data-act=redrawCrop]")
        rect=ready()
        act("#viewer [data-act=refocus]")
        assert ready()==rect
        act("#viewer [data-act=fit]")
        assert ready()==rect
        apply()
        check_pixels(rect)
        view(page+"&scope=custom&rect=1,2,30000,99")
        assert sig(colors())==original and "scope=custom" not in p.url
        # Freehand selection of the right wing, including the notch between wings.
        p.goto("about:blank")
        view(page)
        open_adjustments(p)
        act("[data-act=lassoColors]")
        opened()
        minus='#viewer [data-act=loopTool][data-id=subtract]'
        plus='#viewer [data-act=loopTool][data-id=add]'
        assert p.locator(minus).is_disabled()
        assert p.locator("[data-act=useCrop]").is_disabled()
        assert p.locator("#take").is_hidden()
        draw((.12,.18),(.73,.18),preview=False)
        assert p.locator("[data-act=useCrop]").is_disabled()
        wing=[(.533,.356),(.555,.313),(.584,.268),(.62,.228),(.67,.186),(.72,.154),
              (.78,.13),(.838,.114),(.887,.111),(.927,.12),(.952,.139),(.957,.156),
              (.952,.183),(.938,.222),(.918,.266),(.893,.304),(.861,.361),(.837,.396),
              (.815,.429),(.798,.456),(.78,.477),(.755,.49),(.723,.485),(.65,.46),
              (.705,.497),(.726,.522),(.728,.543),(.715,.57),(.707,.60),(.688,.627),
              (.679,.652),(.66,.674),(.649,.697),(.633,.712),(.61,.726),(.585,.724),
              (.572,.71),(.565,.69),(.56,.632),(.545,.529),(.528,.424),(.533,.368)]
        rect=draw(wing[0],wing[-1],wing[1:-1])
        path=path_points()
        assert len(path)>12 and p.evaluate("lens.selection.bins.every(b=>lens.lasso.contains(b.x+.5,b.y+.5))")
        assert p.evaluate("lens.selection.area<(lens.selection.bounds[2]-lens.selection.bounds[0])*(lens.selection.bounds[3]-lens.selection.bounds[1])*.8")
        shot("lasso")
        apply()
        check_pixels(rect)
        check_path(path)
        shot("wing")
        original_wing=sig(colors())
        url=p.url
        print("LASSO",url,flush=True)
        act("[data-act=lassoColors]")
        opened()
        assert ready()==rect and path_points()==path
        act("#viewer [data-act=refocus]")
        assert path_points()==path
        act("#viewer [data-act=fit]")
        assert path_points()==path
        moved=draw((.75,.33),(.69,.27))
        assert moved[0]<rect[0] and moved[1]<rect[1]
        act("[data-act=redrawCrop]")
        assert p.locator("[data-act=useCrop]").is_disabled()
        act("[data-act=redrawCrop]")
        assert ready()==moved
        act("[data-act=closeViewer]")
        p.wait_for_selector("#viewer",state="hidden")
        assert p.url==url and sig(colors())==original_wing
        act('[data-view="1"]')
        assert "lasso=" not in p.url and not p.locator(".pick-lasso").count()
        act('[data-view="0"]')
        p.wait_for_selector(".pick-lasso")
        assert sig(colors())==original_wing
        check_path(path)

        # Draw independently on the left, with a gap for the body and background.
        open_adjustments(p)
        act("[data-act=lassoColors]")
        opened()
        ready()
        area=p.evaluate("lens.selection.area")
        assert "下一圈" in p.inner_text("#hint")
        left=[((x-63)/938,(y-162)/625) for x,y in [
            (486,380),(452,348),(424,327),(383,303),(329,277),(282,258),
            (215,238),(166,234),(120,239),(99,248),(94,262),(109,299),
            (140,345),(179,390),(218,429),(252,458),(281,470),(307,470),
            (376,450),(337,473),(319,487),(311,504),(325,524),(329,539),
            (350,563),(367,586),(387,604),(418,616),(446,609),(460,597),
            (469,556),(482,493),(492,438),(489,402)]]
        both_rect=draw(left[0],left[-1],left[1:-1])
        wings=path_points()
        assert len(wings)==2 and wings[0]==path
        assert "2 处" in p.inner_text("#cropSize")
        assert "合并取色" in p.inner_text("[data-act=useCrop]")
        assert p.evaluate("""async area=>{
            const {selection:s,photo,lasso}=lens;
            const left=await MuseumRegion.load(photo,s.path[1]);
            return s.area===area+left.area && s.bins.every(b=>lasso.contains(b.x+.5,b.y+.5))
               && !lasso.contains(photo.displayWidth*.495,photo.displayHeight*.61)
               && s.bins.some(b=>b.x<photo.displayWidth*.46) && s.bins.some(b=>b.x>photo.displayWidth*.54);
        }""",area)
        shot("both")
        # An accidental extra loop can be removed without moving either wing.
        draw((.46,.80),(.46,.90),[(.58,.80),(.58,.90)])
        assert len(path_points())==3
        act("#viewer [data-act=undoLoop]")
        assert ready()==both_rect and path_points()==wings
        act("#viewer [data-act=redrawCrop]")
        assert p.locator("[data-act=useCrop]").is_disabled()
        act("#viewer [data-act=redrawCrop]")
        assert ready()==both_rect and path_points()==wings
        apply()
        check_pixels(both_rect)
        check_path(wings)
        assert "2 处" in p.inner_text(".picker-adjust summary span")
        both_url=p.url
        both=sig(colors())
        print("WINGS",both_url,flush=True)
        shot("two-wings")
        p.goto("about:blank")
        view(both_url)
        check_path(wings)
        assert sig(colors())==both
        # A bookmark is independent of the current crop. The optional save
        # must disappear if the user starts working on a different palette.
        bookmark=".study-heading [data-act=pinItem]"
        offer="#live [data-act=savePickedPalette]"
        saved_before=p.evaluate("MuseumPaletteFolder.count()")
        assert p.inner_text(bookmark)=="收藏藏品"
        act(bookmark)
        p.wait_for_function("!writing && !dirty")
        assert p.inner_text(offer)==f"也保存这 {len(both)} 色"
        p.reload()
        p.wait_for_selector(".pick-lasso")
        assert p.inner_text(bookmark)=="已收藏藏品"
        assert p.evaluate("MuseumPaletteFolder.count()")==saved_before
        act(bookmark)
        act(bookmark)
        assert p.locator(offer).is_visible()
        act("#itemTab-info")
        assert not p.locator(offer).count()
        act("#itemTab-colors")
        act(bookmark)
        p.wait_for_function("!writing && !dirty")
        # Restore the original URL (clicking a tab adds a tab parameter).
        view(both_url)
        open_adjustments(p)
        act("[data-act=lassoColors]")
        opened()
        assert ready()==both_rect
        draw((.24,.32),(.27,.37))
        assert path_points()[0]==path and path_points()[1]!=wings[1]
        act("#viewer [data-act=undoLoop]")
        assert ready()==rect and path_points()==path
        assert "用选区取色" in p.inner_text("[data-act=useCrop]")
        act("[data-act=closeViewer]")
        p.wait_for_selector("#viewer",state="hidden")
        check_path(wings)
        assert p.url==both_url and sig(colors())==both

        # The first stroke covers both wings, the yellow abdomen and a patch
        # of background above the body. Trace the body from INSIDE the selection.
        act("[data-act=lassoColors]")
        opened()
        ready()
        act("#viewer [data-act=redrawCrop]")
        assert p.locator(minus).is_disabled()
        whole=left[1:30]+[(.455,.726),(.492,.753),(.513,.749),(.574,.718)]+wing[35:0:-1]+[
            (.524,.267),(.495,.236),(.464,.236),(.432,.268)]
        full_rect=draw(whole[0],whole[-1],whole[1:-1])
        outline=path_points()
        def selected(x,y):
            return p.evaluate("([x,y])=>lens.lasso.contains(lens.photo.displayWidth*x,lens.photo.displayHeight*y)",[x,y])
        assert selected(.492,.612) and selected(.465,.278)
        before=p.evaluate("lens.selection.area")
        shot("before-cut")
        act(minus)
        assert p.locator(minus).get_attribute("aria-pressed")=="true"
        # Missing the selection, or erasing all of it, keeps the draft intact.
        draw((.10,.74),(.12,.85),[(.18,.76),(.18,.85)])
        assert "没有圈到" in p.inner_text("#hint") and path_points()==outline
        draw((.01,.02),(.01,.94),[(.99,.02),(.99,.94)])
        assert "保留原选区" in p.inner_text("#hint") and path_points()==outline
        body=[(.464,.353),(.459,.446),(.447,.53),(.431,.647),(.42,.724),(.465,.76),
              (.5,.77),(.543,.757),(.575,.724),(.553,.585),(.543,.507),(.526,.412),
              (.526,.355),(.508,.323),(.486,.321)]
        assert selected(*body[0])
        draw(body[0],body[-1],body[1:-1])
        hole=path_points()
        assert len(hole)==2 and hole[0]==outline and "subtract" in hole[1]
        assert not selected(.492,.612) and selected(.465,.278)
        after=p.evaluate("lens.selection.area")
        assert 0<after<before
        bg=[(.425,.303),(.451,.337),(.466,.367),(.503,.361),(.531,.364),(.556,.31),
            (.573,.267),(.530,.224),(.472,.207),(.429,.227),(.407,.275)]
        draw(bg[0],bg[-1],bg[1:-1])
        edited=path_points()
        assert len(edited)==3 and "已减 2 圈" in p.inner_text("#cropSize")
        assert selected(.27,.34) and selected(.74,.34)
        assert not selected(.492,.612) and not selected(.465,.278)
        assert p.evaluate("lens.selection.area")<after
        assert p.evaluate("lens.selection.bins.every(b=>lens.lasso.contains(b.x+.5,b.y+.5))")
        shot("subtract")
        act("#viewer [data-act=undoLoop]")
        ready()
        assert path_points()==hole and p.evaluate("lens.selection.area")==after
        draw(bg[0],bg[-1],bg[1:-1])
        assert path_points()==edited
        act(plus)
        draw((.487,.55),(.487,.64),[(.51,.55),(.51,.64)])
        assert selected(.492,.612) and not selected(.465,.278)
        act("#viewer [data-act=undoLoop]")
        ready()
        assert path_points()==edited and not selected(.492,.612)
        apply()
        check_pixels(full_rect)
        check_path(edited)
        assert "选区取色" in p.inner_text(".picker-adjust summary span")
        shot("cut-result")
        cut_url=p.url
        print("CUTS",cut_url,flush=True)
        cut_colors=sig(colors())
        p.goto("about:blank")
        view(cut_url)
        check_path(edited)
        assert sig(colors())==cut_colors
        open_adjustments(p)
        act("[data-act=lassoColors]")
        opened()
        ready()
        assert path_points()==edited
        act("#viewer [data-act=refocus]")
        act("#viewer [data-act=fit]")
        draw((.24,.32),(.26,.35))
        moved_paths=path_points()
        assert len(moved_paths)==3 and all(a!=b for a,b in zip(edited,moved_paths))
        assert not selected(.512,.642)
        act("#viewer [data-act=closeViewer]")
        p.wait_for_selector("#viewer",state="hidden")
        check_path(edited)
        assert sig(colors())==cut_colors
        p.goto("about:blank")
        view(url)
        assert sig(colors())==original_wing
        open_adjustments(p)
        act('[data-lock="0"]')
        pin=colors()[0]["hex"]
        act('[data-count="8"]')
        act("[data-palette-type=derived]")
        act('[data-style=mist]')
        act("[data-act=lassoColors]")
        opened()
        ready()
        act("[data-act=redrawCrop]")
        draw((.07,.15),(.10,.21),[(.26,.19),(.43,.32),(.30,.42),(.19,.36)])
        rect=draw((.30,.54),(.34,.62),[(.43,.46),(.40,.66),(.37,.68)])
        act(minus)
        draw((.22,.25),(.22,.315),[(.32,.28),(.28,.345)])
        path=path_points()
        assert len(path)==3 and "subtract" in path[-1]
        assert "圈外锁定色" in p.inner_text("#hint")
        apply()
        assert "圈外锁定色" in p.inner_text(".sample-method")
        check_pixels(rect)
        check_path(path)
        styled=colors()
        assert len(styled)==8 and [c["hex"] for c in styled if c.get("pin")]==[pin]
        act(".study [data-tools]")
        act(".study [data-share]")
        share=p.evaluate("shared")
        p.goto("about:blank")
        view(share)
        check_path(path)
        assert sig(colors())==sig(styled)
        assert p.locator(".study .palette-save").count()==1
        assert p.inner_text(".palette-actions .palette-save")=="保存这 8 色"
        act(bookmark)
        assert p.evaluate("MuseumPaletteFolder.count()")==saved_before
        act(offer)
        assert "已保存" in p.inner_text(".study .palette-save")
        assert p.evaluate("MuseumPaletteFolder.count()")==saved_before+1
        act(bookmark)
        p.wait_for_function("!writing && !dirty")
        assert p.evaluate("MuseumPaletteFolder.count()")==saved_before+1
        act(".study [data-try]")
        act(".print-studio [data-share-print]")
        printurl=p.evaluate("shared")
        act(".print-studio [data-dismiss]")
        p.goto("about:blank")
        view(printurl)
        p.wait_for_selector(".print-studio[open]")
        trial=p.locator(".studio-swatches [data-ink]").evaluate_all("buttons=>buttons.map(b=>[b.title,parseFloat(b.textContent)])")
        assert trial==[[c["hex"],c["weight"]] for c in styled]
        act(".print-studio [data-dismiss]")
        act(".site-tools [data-id=favorites]")
        p.reload()
        act('.saved-set .saved-title a[href*="lasso="]')
        p.wait_for_selector(".pick-lasso")
        check_path(path)
        assert sig(colors())==sig(styled)
        assert "已保存" in p.inner_text(".study .palette-save")
        assert p.inner_text(bookmark)=="收藏藏品"
        open_adjustments(p)
        act("[data-scope=subject]")
        assert not p.locator(".pick-lasso").count() and "lasso=" not in p.url
        act("[data-act=zoom]")
        act("#viewer [data-id=lasso]")
        opened()
        ready()
        act("[data-act=redrawCrop]")
        for key in ("Space","Shift+ArrowUp","Space","Shift+ArrowRight","Space","Backspace","Space","Enter"):
            p.locator("#photo").press(key)
        ready()
        assert len(path_points())==6
        for key in ("Shift+ArrowLeft","Shift+ArrowLeft","Space","Shift+ArrowUp","Space","Shift+ArrowLeft","Space","Enter"):
            p.locator("#photo").press(key)
        ready()
        assert len(path_points())==2
        p.locator("#photo").press("Backspace")
        ready()
        assert len(path_points())==6
        p.locator("#photo").press("Enter")
        p.wait_for_selector(".pick-lasso")
        view(page+"&scope=custom&lasso=invalid")
        assert sig(colors())==original and "lasso=" not in p.url
        assert not errors,errors
        print("PASS",width,"subtract inside and across boundaries, no-op, undo, re-add, grouped move, restore and cancel")
        print("PASS",width,"single and multiple loops, union, undo, independent move, actual pixels, locks, URLs, saved sets, trials, photo drafts and keyboard")
        print("PASS",width,"draw, drag, resize, cancel, raw pixels, locks, share, save, print, keyboard, zoom and invalid crop",flush=True)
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
