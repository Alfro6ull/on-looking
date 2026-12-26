"""Validate artwork coverage against the actual canvas pixels, not its labels alone."""

import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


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
        page.goto(base+"#study?id=ornithoptera-priamus-nhmuk013603364&tab=colors&colors=schemes&palette=subject")
        click(".scheme-guide summary")
        for mode, target in (("subject",[47,29,24]),("detail",[45,31,24])):
            click(f'.scheme-options [data-mode="{mode}"]')
            assert page.locator(".scheme-guide table").is_visible()
            assert page.locator(".scheme-guide tbody td:last-child").all_text_contents()==[f"{i}%" for i in target]
            click(trial)
            assert check(3)["expected"]==target
            click('[data-ratio="1"]')
            assert check(3)["expected"]==([55,26,19] if mode=="subject" else [51,30,19])
            click(close)
        click("[data-colors=raw]")
        click('[data-count="8"]')
        click('[data-style="mist"]')
        click(trial)
        assert not page.locator(".studio-ratios").get_by_text("取色区占比").count()
        assert check(8)["expected"]==page.evaluate("MuseumPalette.study().colors.map(c=>c.weight)")
        click(close)
        click("[data-colors=schemes]")
        click(".scheme-options [data-mode=detail]")
        click(trial)
        click('[data-ratio="1"]')
        click("[data-mix-print]")
        page.wait_for_selector(".mix-editor")
        assert [c["weight"] for c in page.evaluate(selected)]==[51,30,19]
        click(".folder-status button")
        assert not page.evaluate(selected)
        print("PASS measured regions, suggested and derived areas, trial to mix and undo",flush=True)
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
