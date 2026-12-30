"""Exercise artwork pixels, controls, source navigation and saved versions."""

import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from picker_controls import open_adjustments


def check_controls(page, mobile):
    def reachable(selector):
        # Check actual hit targets as well as nominal button sizes.
        problems = page.eval_on_selector(".print-studio", """(dialog,selector)=>{
            const problems = [];
            for (const el of dialog.querySelectorAll(selector)) {
                const r = el.getBoundingClientRect();
                const target = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
                if (r.width < 44 || r.height < 44 || !el.contains(target) ||
                    r.bottom > innerHeight+1 || r.top < 0 || r.right > innerWidth+1 || r.left < 0)
                    problems.push([el.outerHTML.slice(0,80), r.toJSON()]);
            }
            return problems;
        }""", selector)
        assert not problems, problems
        assert page.eval_on_selector(".print-studio","d=>d.scrollWidth<=d.clientWidth+1")

    reachable("button:not([hidden]),#ink-amount")
    canvas = page.locator(".studio-picture").bounding_box()
    chips = page.locator(".studio-swatches").bounding_box()
    if mobile:
        assert canvas["y"]+canvas["height"] <= chips["y"]
        # On shorter screens a vertical scroll can reveal the slider and actions.
        initial = page.viewport_size
        for width, height in [(320, 568), (844, 390)]:
            page.set_viewport_size({"width":width, "height":height})
            page.locator(".studio-footer").scroll_into_view_if_needed()
            reachable("#ink-amount,[data-step],[data-save-print],[data-mix-print]")
            page.tap('[data-step="1"]')
            assert page.input_value("#ink-amount") == "50"
            page.tap("[data-ratio='0']")
        page.set_viewport_size(initial)
    else:
        assert canvas["x"]+canvas["width"] <= chips["x"]


def check_saved_print(page, base, mobile):
    click = page.tap if mobile else page.click
    page.goto(base+"#study?id=morpho-didius-eo400046-dsp&photo=1&tab=colors&n=3")
    page.wait_for_selector('.study .pick-strip [title="#4979D8"]')
    click(".study [data-try]")
    page.wait_for_selector(".print-studio[open]")
    feedback = page.locator(".studio-feedback")
    assert "当前浏览器" in feedback.inner_text() and "我的" in feedback.inner_text()
    assert page.inner_text("[data-mix-print]") == "继续搭配"
    assert page.inner_text("[data-save-print]") == "保存这版配色"
    assert page.locator(".studio-swatches button").all_text_contents() == ["49%", "26%", "25%"]
    check_controls(page, mobile)

    def version():
        return page.eval_on_selector(".print-studio", """d=>({
            scene:d.querySelector('[data-scene][aria-pressed=true]').dataset.scene,
            chosen:d.querySelector('[data-ink][aria-pressed=true]').title,
            colors:[...d.querySelectorAll('[data-ink]')].map(el=>[el.title,el.textContent])
        })""")

    click("[data-scene=cover]")
    click('[data-ink="2"]')
    page.locator("#ink-amount").fill("38")
    edited = version()
    assert edited["scene"] == "cover" and edited["chosen"] == "#00B5F5"
    for use_back in [False, True]:
        if mobile:
            click("[data-source-print]")
        else:
            page.locator("[data-source-print]").press("Enter")
        page.wait_for_selector(".studio-source[open]")
        assert "欢乐女神闪蝶" in page.inner_text(".studio-source")
        page.wait_for_function("document.querySelector('.studio-source img')?.naturalWidth > 0")
        assert page.eval_on_selector(".studio-source", """source=>{
            const ink=MuseumPalette.study().colors[2], {photo}=MuseumPaletteFolder.info(ink.photoKey);
            const r=source.querySelector("img").getBoundingClientRect();
            const pin=source.querySelector(".source-photo i").getBoundingClientRect();
            return source.innerText.includes(ink.hex) && pin.width>0 &&
              Math.abs(r.x+(ink.x+.5)*r.width/photo.displayWidth-pin.x-pin.width/2)<1 &&
              Math.abs(r.y+(ink.y+.5)*r.height/photo.displayHeight-pin.y-pin.height/2)<1;
        }""")
        if use_back:
            page.go_back()
        else:
            click("[data-close-source]")
        page.wait_for_selector(".studio-source", state="hidden")
        assert page.is_visible(".print-studio[open]") and version() == edited
        if not mobile:
            page.wait_for_function("document.activeElement.matches('[data-source-print]')")
    print("PASS studio layout, touch controls, source return and browser back retain draft", flush=True)

    # Reject writes for this library only, leaving the page's other stores intact.
    def block_writes():
        page.evaluate("""() => {
        const write=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
            if(k==="butterfly-museum-palettes-v1") throw new DOMException("quota", "QuotaExceededError");
            return write.apply(this,arguments);
        };
        window.restoreWrites=()=>{Storage.prototype.setItem=write};
        }""")

    block_writes()
    def saved():
        return page.evaluate("MuseumPaletteFolder.snapshot().saved")

    before = saved()
    click("[data-save-print]")
    assert "失败" in feedback.inner_text() and "重试" in page.inner_text("[data-save-print]")
    assert saved() == before
    assert not page.is_visible("[data-view-print]") and version() == edited
    click(".studio-feedback [data-copy-print]")
    expected = [f"{color} {amount}" for color,amount in edited["colors"]]
    page.wait_for_function("s=>window.shared===s", arg="\n".join(expected))
    page.evaluate("restoreWrites()")
    click("[data-save-print]")
    page.wait_for_selector(".studio-feedback [data-view-print]")
    assert "已保存" in feedback.inner_text() and "我的" in feedback.inner_text()
    assert saved()[1:] == before and saved()[0]["scene"] == "cover"
    first = saved()[0]

    # A stale view action must not dismiss an open draft after a cross-tab edit.
    page.locator("[data-view-print]").focus()
    other = page.context.new_page()
    try:
        other.goto(base+"#favorites")
        other.locator(".saved-set [data-action=delete]").first.click()
        page.bring_to_front()
        page.wait_for_selector("[data-view-print]", state="hidden")
        assert saved() == before and version() == edited
        assert page.is_visible(".print-studio[open]") and "重新保存" in page.inner_text("[data-save-print]")
        assert page.locator("[data-save-print]").is_enabled()
        click("[data-save-print]")
        other.wait_for_selector(".saved-set")
        assert saved() == [first]+before
        print("PASS cross-tab removal retains the open trial and allows saving again", flush=True)
    finally:
        other.close()
    click("[data-view-print]")
    page.wait_for_selector(".saved-set:focus")
    assert first["name"] in page.inner_text(".saved-set:focus")
    assert page.get_attribute(".saved-set:focus .saved-preview", "aria-label") == "，".join(expected)
    assert not page.is_visible(".print-studio")
    page.reload()
    page.locator(".saved-actions [data-action=try]").first.click()
    assert version() == edited and saved()[0] == first
    click('[data-step="-1"]')
    assert "另存为新配色" in page.inner_text("[data-save-print]")
    assert not page.is_visible("[data-view-print]")
    click("[data-save-print]")
    assert saved()[1:] == [first]+before and saved()[0]["name"] != first["name"]
    click("[data-view-print]")
    page.wait_for_selector(".saved-set:focus")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    print("PASS save failure, copy ratios, retry, saved focus, reload, scene and separate editions", flush=True)

    # Editing a named set requires explicit confirmation to replace its original.
    page.locator(".saved-actions [data-action=load]").first.click()
    click("[data-edit]")
    page.locator(".mix-row input").first.fill("54")
    click("[data-edit]")
    click("[data-name]")
    versions = saved()
    click(".mix-save [data-request-update]")
    click(".mix-save [data-cancel-update]")
    assert saved() == versions
    click(".mix-save [data-request-update]")
    block_writes()
    click(".mix-save [name=replace]")
    assert saved() == versions and "更新失败" in page.inner_text(".folder-status")
    page.evaluate("restoreWrites()")
    click(".mix-save [name=replace]")
    changed = saved()
    assert changed[1:] == versions[1:] and changed[0]["scene"] == versions[0]["scene"]
    assert changed[0]["colors"] != versions[0]["colors"]
    click(".folder-status button")
    assert saved() == versions
    print("PASS named update, cancel, failed write, retry and undo preserve saved artwork", flush=True)

    for _ in range(2):
        click(".mix-row [data-action=remove]")
    single = page.evaluate("MuseumPaletteFolder.selected()")
    assert len(single) == 1
    click(".work-actions [data-action=try]")
    assert not page.is_visible("#ink-amount") and not page.is_visible("[data-mix-print]")
    assert page.inner_text("[data-save-print]") == "保存这版配色"
    click("[data-save-print]")
    assert saved()[0]["colors"] == single and saved()[1:] == versions
    assert page.evaluate("MuseumPaletteFolder.selected()") == single
    print("PASS single-colour trial saves separately from the mix", flush=True)
    click(".print-studio [data-dismiss]")
    page.wait_for_selector(".print-studio", state="hidden")

    page.goto(base+"#study?id=ornithoptera-priamus-nhmuk013603364&tab=colors&palette=vintage")
    click(".study [data-try]")
    choices = page.locator(".print-studio [data-version]")
    original = choices.input_value()
    click('[data-ink="1"]')
    page.locator("#ink-amount").fill("44")
    draft = version()
    choices.select_option(index=1 if original == "0" else 0)
    assert version()["colors"] != draft["colors"]
    choices.select_option(original)
    assert version() == draft
    print("PASS switching palettes preserves each draft and selected colour", flush=True)


def exercise(browser, base, mobile, out):
    w, h = (390, 844) if mobile else (1440, 900)
    ctx = browser.new_context(viewport={"width": w, "height": h}, is_mobile=mobile,
                              has_touch=mobile, reduced_motion="reduce")
    ctx.add_init_script("""Object.defineProperty(navigator,'clipboard',
        {value:{writeText:async text=>{window.shared=text}}})""")
    page = ctx.new_page()
    page.set_default_timeout(8000)
    problems = []
    page.on("pageerror", lambda e: problems.append(str(e)))
    page.on("response", lambda r: problems.append(r.url) if r.status >= 400 else None)
    click = page.tap if mobile else page.click
    dialog = ".print-studio[open]"
    picture = ".studio-picture"
    trial = ".study [data-try]"
    close = ".print-studio [data-dismiss]"
    selected = "MuseumPaletteFolder.selected()"

    def check(n):
        page.wait_for_selector(dialog)
        info = page.eval_on_selector(picture, """async canvas=>{
          await new Promise(requestAnimationFrame);
          const d=canvas.closest("dialog");
          const chips=[...d.querySelectorAll("[data-ink]")];
          const w=canvas.width, h=canvas.height;
          const pixels=canvas.getContext("2d").getImageData(0,0,w,h).data;
          const area=new Map();
          for(let i=0;i<pixels.length;i+=4) {
            const v=(pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2];
            area.set(v,(area.get(v)||0)+1);
          }
          const coverage=chips.map(c=>area.get(parseInt(c.title.slice(1),16))||0);
          return {coverage, count:area.size, expected:chips.map(c=>parseFloat(c.textContent)),
            total:w*h, overflow:d.scrollWidth>d.clientWidth+1,
            scene:d.querySelector('[data-scene][aria-pressed=true]').dataset.scene};
        }""")
        assert not problems, problems
        assert not info["overflow"], info
        assert len(info["coverage"]) == n
        if n == 1:
            assert info["count"] > 1 and not page.is_visible("#ink-amount")
        else:
            assert info["count"] == n and sum(info["coverage"]) == info["total"], info
            for pixels, pct in zip(info["coverage"], info["expected"]):
                assert pixels and abs(pixels - pct * info["total"] / 100) <= 1.01, info
        return info

    def screenshot(name):
        if out:
            page.locator(dialog).screenshot(path=out / (name + ".png"))

    def adjust(number):
        page.locator("#ink-amount").fill(str(number))
        page.wait_for_function("n=>document.querySelector('.studio-color output').textContent===n+'%'", arg=number)

    try:
        page.goto(base+"#study?id=wave&tab=colors&colors=raw&n=1")
        page.wait_for_selector(".original-picker")
        open_adjustments(page)
        for n in range(1, 9):
            click(f'.study [data-count="{n}"]')
            original = page.evaluate("MuseumPalette.study().colors")
            assert len(original) == n
            click(trial)
            for scene in ("garden", "textile", "cover"):
                click(f"[data-scene={scene}]")
                info = check(n)
                assert info["expected"] == [c["weight"] for c in original]
                assert info["scene"] == scene
            if n == 8:
                break
            click(close)
        print("PASS 1–8 inks across all three scenes, including exact multi-ink areas", flush=True)
        click("[data-scene=garden]")
        click('[data-ink="7"]')
        before = check(8)
        screenshot("before")
        adjust(39)
        after = check(8)
        screenshot("after")
        assert after["expected"][-1] == 39 and after["coverage"] != before["coverage"]
        for scene in ("textile", "cover", "garden"):
            click(f"[data-scene={scene}]")
            assert check(8)["coverage"] == after["coverage"]
            screenshot(scene)
        adjust(93)
        assert check(8)["expected"] == [1]*7+[93]
        adjust(1)
        click('[data-step="1"]')
        assert check(8)["expected"][-1] == 2
        adjust(39)
        assert check(8) == after
        click('[data-ratio="1"]')
        assert check(8)["coverage"] != after["coverage"]
        click('[data-ratio="2"]')
        assert check(8)["expected"] == [12.5]*8
        click('[data-ratio="0"]')
        assert check(8) == before
        # Select a colour by clicking a real pixel on the artwork.
        page.locator(picture).evaluate("canvas=>canvas.scrollIntoView({block:'center',behavior:'instant'})")
        box = page.locator(picture).bounding_box()
        x, y = int(box["x"]+box["width"]*.75), int(box["y"]+box["height"]*.08)
        hex_at = page.eval_on_selector(picture, """(c,[x,y])=>{
          const r=c.getBoundingClientRect();
          const rgb=c.getContext('2d').getImageData(Math.floor((x-r.x)/r.width*c.width),
            Math.floor((y-r.y)/r.height*c.height),1,1).data;
          return '#'+Array.from(rgb.slice(0,3),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
        }""", [x,y])
        (page.touchscreen.tap if mobile else page.mouse.click)(x,y)
        assert page.inner_text(".studio-color code") == hex_at
        click("[data-ink='7']")
        adjust(39)
        click("[data-swap]")
        click("[data-ink='0']")
        swapped = check(8)
        assert swapped["expected"][0] == 39
        assert swapped["expected"][-1] == after["expected"][0]
        print("PASS tap, slider limits, equal/observed/suggested ratios, swap and scene continuity", flush=True)
        click("[data-scene=textile]")
        check(8)
        img = page.eval_on_selector(picture, "c=>c.toDataURL()")
        click("[data-save-print]")
        saved = page.evaluate("MuseumPaletteFolder.snapshot().saved[0]")
        assert saved["scene"] == "textile" and len(saved["colors"]) == 8
        click("[data-share-print]")
        page.wait_for_function("window.shared?.includes('sw=')")
        url = page.evaluate("shared")
        click(close)
        assert page.evaluate("MuseumPalette.study().colors") == original
        assert not page.evaluate(selected)
        page.goto(url)
        check(8)
        assert page.eval_on_selector(picture, "c=>c.toDataURL()") == img
        click(close)
        page.goto(base+"#favorites")
        click('.saved-actions [data-action="try"]')
        check(8)
        assert page.eval_on_selector(picture, "c=>c.toDataURL()") == img
        click(close)
        print("PASS shared and saved versions reproduce the same artwork, source unmodified", flush=True)
        page.goto(base+"#study?id=wave&tab=colors&colors=raw&n=8")
        click(".study [data-add-set]")
        page.wait_for_selector(".mix-editor")
        assert page.evaluate(selected) == original
        click(".work-actions [data-action=try]")
        check(8)
        assert page.inner_text("[data-save-print]") == "应用到搭配"
        assert not page.is_visible("[data-mix-print]")
        click("[data-ink='7']")
        adjust(39)
        click(close)
        assert page.evaluate(selected) == original
        click(".work-actions [data-action=try]")
        click("[data-ink='7']")
        adjust(39)
        click("[data-save-print]")
        page.wait_for_selector(dialog, state="hidden")
        page.wait_for_selector(".folder-status:has-text('已更新搭配') button")
        assert page.evaluate(selected)[-1]["weight"] == 39
        click(".folder-status button")
        assert page.evaluate(selected) == original
        click("[data-edit]")
        page.locator(".mix-row input").last.fill("72")
        click(".work-actions [data-action=try]")
        actual = page.eval_on_selector(picture, """(c,hex)=>{
          const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let count=0;
          for (let i=0;i<p.length;i+=4)
            if(((p[i]<<16)+(p[i+1]<<8)+p[i+2])===parseInt(hex.slice(1),16))count++;
          return count/(c.width*c.height);
        }""", original[-1]["hex"])
        assert abs(actual-.72) < .000002
        click(close)
        assert not problems, problems
        print("PASS draft cancellation, apply/undo and proportional import from editor", flush=True)
        click(".mix-editor [data-clear]")
        page.goto(base+"#study?id=ornithoptera-priamus-nhmuk013603364&tab=colors&n=3")
        click(".pick-breakdown summary")
        open_adjustments(page)
        for mode, target in (("subject",[39,51,10]),("detail",[48,27,25])):
            click(f'[data-scope="{mode}"]')
            assert page.locator(".pick-table table").is_visible()
            assert page.locator(".pick-table tbody td:last-child").all_text_contents()==[f"{i}%" for i in target]
            click(trial)
            assert check(3)["expected"]==target
            click('[data-ratio="1"]')
            assert check(3)["expected"]==([39,59,2] if mode=="subject" else [57,23,20])
            click(close)
        click("[data-scope=subject]")
        click('[data-count="8"]')
        click("[data-palette-type=derived]")
        click('[data-style="mist"]')
        click(trial)
        assert not page.locator(".studio-ratios").get_by_text("取色区占比").count()
        assert check(8)["expected"]==page.evaluate("MuseumPalette.study().colors.map(c=>c.weight)")
        click(close)
        click('[data-count="3"]')
        click("[data-scope=detail]")
        click("[data-palette-type=original]")
        click(trial)
        click('[data-ratio="1"]')
        click("[data-mix-print]")
        page.wait_for_selector(".mix-editor")
        assert [c["weight"] for c in page.evaluate(selected)]==[57,23,20]
        click(".folder-status button")
        assert not page.evaluate(selected)
        print("PASS measured regions, suggested and derived areas, trial to mix and undo",flush=True)
        check_saved_print(page, base, mobile)
        assert not problems, problems
    except Exception:
        print(page.url[:130], problems, flush=True)
        if out:
            page.screenshot(path=out / "fail.png")
        raise
    finally:
        ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://127.0.0.1:8000/")
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--mobile", action="store_true")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        opts = {}
        if args.engine == "webkit" and os.getenv("WEBKIT_BIN"):
            opts["executable_path"] = os.getenv("WEBKIT_BIN")
        browser = getattr(pw, args.engine).launch(**opts)
        try:
            exercise(browser, args.base.rstrip("/")+"/", args.mobile, args.out)
        finally:
            browser.close()
