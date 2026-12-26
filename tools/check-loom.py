"""Run the real pattern editor and measure the rendered SVG and PNG areas."""
import argparse
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


# Use dissimilar inks for pixel classification. Edges are antialiased by the
# browser, so we count the nearest ink rather than only exact RGB matches.
MEASURE = r"""async ({style,clear=false,kind="svg",unit=true,turn=0,weights=[28,7,9,11,26,8,5,6]})=>{
  const start=performance.now(), key=MuseumPalette.study().key;
  const palette=["#E6E1D3","#CF512E","#DFB943","#25434D","#6DA4B4","#8768A3","#63A468","#3E1D28"];
  const colors=weights.map((weight,i)=>({mode:"custom",hex:palette[i],weight}));
  const r={...MuseumMaterials.preset(),shape:key,motif:key,colors,clear,style,turn};
  const file=await MuseumMotifExport.file(r,kind,unit,1200);
  const src=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=src;await img.decode();
    const canvas=document.createElement("canvas"),w=canvas.width=img.naturalWidth,h=canvas.height=img.naturalHeight;
    const ctx=canvas.getContext("2d");
    ctx.drawImage(img,0,0);
    const pixels=ctx.getImageData(0,0,w,h).data;
    const samples=colors.map(c=>c.hex.slice(1).match(/../g).map(t=>parseInt(t,16)));
    const area=weights.map(()=>0),solid=weights.map(()=>0);
    let transparent=0;
    for(let k=0;k<pixels.length;k+=4){
      if(pixels[k+3]<128){transparent++;continue;}
      let d=Infinity,best=0;
      for(let i=clear?1:0;i<samples.length;i++){
        const [x,y,z]=samples[i];
        const err=(pixels[k]-x)**2+(pixels[k+1]-y)**2+(pixels[k+2]-z)**2;
        if(err<d){best=i;d=err;}
        if(!d)break;
      }
      area[best]++;
      if(!d)solid[best]++;
    }
    if(clear)area[0]=transparent;
    const content=kind==="svg"?await file.text():await file.slice(0,4000).text();
    return {style,kind,ms:Math.round(performance.now()-start),kb:Math.round(file.size/1024),
      valid:content.includes("配色 ")&&colors.every(c=>content.includes(c.hex))&&!/<image|NaN|Infinity/.test(content),
      dim:[w,h],solid:solid.map(a=>Math.round(a*100/(w*h))),coverage:area.map(a=>+(100*a/(w*h)).toFixed(2))};
  }finally{URL.revokeObjectURL(src)}
}"""


def exercise(browser, base, mobile, out):
    width, height = (390, 844) if mobile else (1440, 900)
    ctx = browser.new_context(viewport={"width": width, "height": height},
                              is_mobile=mobile, has_touch=mobile, reduced_motion="reduce")
    ctx.add_init_script("""Object.defineProperty(navigator, 'clipboard',
        {value:{writeText:async text=>{window.shared=text}}})""")
    p = ctx.new_page()
    p.set_default_timeout(12000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    tap = p.tap if mobile else p.click
    work = ".loom-work[open]"
    panel = ".loom-panel[open]"
    trial = ".print-studio[open]"
    inks = work+" [data-pigment]"
    canvas = work+" .loom-canvas canvas"
    wave = base+"#study?id=wave&tab=colors&colors=raw&n=8"

    # The workshop is paused. Exercise the existing API without putting
    # workshop actions back into the picker or the print dialog.
    def open_study():
        p.wait_for_selector(".study .original-picker")
        p.evaluate("() => { MuseumLoom.open(MuseumPalette.study()) }")

    def open_trial():
        tap(trial+" [data-share-print]")
        p.wait_for_function("!!window.shared")
        p.evaluate("""() => {
          const {key,colors} = MuseumPalette.study();
          const sw = new URLSearchParams(window.shared.split('?')[1]).get('sw');
          const trial = JSON.parse(atob(sw));
          MuseumLoom.open({key,colors:colors.map((c,i)=>({...c,weight:trial[i][3]}))});
        }""")

    def ratios():
        return [float(s[:-1]) for s in p.locator(inks).all_text_contents()]

    def ready():
        p.wait_for_selector(canvas+"[data-ready]")
        p.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))")
        assert p.eval_on_selector(work, "d=>d.scrollWidth<=d.clientWidth+1")
        assert not errors, errors

    def snap(name):
        ready()
        if out:
            p.locator(work).screenshot(path=out/(name+".png"))

    def adjust(value):
        p.locator(work+" [data-amount]").fill(str(value))
        ready()

    def count(n):
        p.select_option(work+" [data-ink-count]", str(n))
        ready()
        assert len(ratios()) == n

    try:
        p.goto(wave)
        p.wait_for_selector(".study .original-picker")
        original = p.evaluate("MuseumPalette.study().colors")
        assert len(original) == 8
        tap(".study [data-try]")
        tap(trial+" [data-ink='7']")
        p.locator("#ink-amount").fill("39")
        open_trial()
        ready()
        assert p.is_disabled(work+" [data-do=undo]") and ratios()[-1] == 39
        assert p.locator(inks).evaluate_all("list=>list.map(b=>b.title)") == [c["hex"] for c in original]
        tap(work+" [data-style=fan]")
        tap(work+" [data-pigment='7']")
        adjust(93)
        assert ratios() == [1]*7+[93]
        tap(work+" [data-do=undo]")
        assert ratios()[-1] == 39
        adjust(17)
        assert ratios()[-1] == 17 and sum(ratios()) == 100
        snap("pattern")
        p.go_back()
        p.wait_for_selector(work, state="hidden")
        assert p.is_visible(trial) and p.locator("#ink-amount").input_value() == "39"
        open_trial()
        ready()
        assert ratios()[-1] == 17 and p.is_visible(work+" [data-style=fan][aria-pressed=true]")
        p.go_back()
        p.wait_for_selector(work, state="hidden")
        p.go_back()
        p.wait_for_selector(trial, state="hidden")
        assert p.evaluate("MuseumPalette.study().colors") == original
        open_study()
        ready()
        assert ratios() == [c["weight"] for c in original] and p.is_disabled(work+" [data-do=undo]")
        count(1)
        assert not p.is_visible(work+" [data-amount]")
        count(2)
        tap(work+" [data-do=equal]")
        assert ratios() == [50, 50]
        same = p.locator(inks).last.get_attribute("title")
        p.eval_on_selector("[data-tint]", "(el,hex)=>{el.value=hex; el.dispatchEvent(new Event('change',{bubbles:true}))}", same)
        assert p.locator(inks).first.get_attribute("title") != same
        for n in range(3, 9):
            count(n)
            assert all(abs(value-100/n)<.1 for value in ratios()), ratios()
        tap(work+" [data-style=fan]")
        tap(work+" [data-pigment='7']")
        adjust(31)
        assert ratios()[-1] == 31
        snap("even-edited")
        tap(work+" [data-do=export]")
        tap(panel+" [data-export-clear]")
        assert "第一色的区域透明" in p.text_content(panel+" pre")
        p.select_option(panel+" [data-size]", "1200")
        for kind in ("svg", "png"):
            p.select_option(panel+" [data-kind]", kind)
            with p.expect_download() as info:
                tap(panel+" [data-do=download]")
            file = info.value.path().read_bytes()
            assert "31%".encode() in file and "第一色的区域透明".encode() in file
            if kind == "svg":
                assert file.count(b"<path ") == 7 and b"<image" not in file
            else:
                assert file.startswith(b"\x89PNG") and b"iTXt" in file
        tap(panel+" [data-do=close]")
        assert not p.is_checked(work+" [data-clear-paper]")
        tap(work+" [data-do=save]")
        p.locator(panel+" [name=title]").fill("八色重开测试")
        tap(panel+" [value=new]")
        tap(work+" [data-do=share]")
        p.wait_for_function("window.shared?.includes('#loom?work=')")
        url = p.evaluate("shared")
        assert p.evaluate("MuseumLoom.saved()[0].id") == url.split("work=")[1]
        tap(work+" [data-do=cycle]")
        tap(work+" [data-do=shelf]")
        tap(panel+" [data-work='0']")
        ready()
        assert ratios()[-1] == 31
        tap(work+" [data-do=close]")
        p.wait_for_function("!history.state?.editor")
        print("PASS 1–8 colours, trial handoff, history, slider, tint, even resize, undo, save/reopen and downloads", flush=True)

        def verify(opts, expected):
            result=p.evaluate(MEASURE, {**opts, "weights": expected})
            assert result["valid"] and max(result["dim"]) == 1200, result
            assert min(result["coverage"]) > 0, result
            diff=max(abs(a-b) for a,b in zip(result["coverage"], expected))
            assert diff < 2, result
            return diff

        largest = max(verify({"style":style}, [28,7,9,11,26,8,5,6])
                      for style in ["print","fan","seal","trail","border","field"])
        png = verify({"style":"fan","kind":"png","clear":True,"turn":1,"unit":False}, [10,5,15,19,6,12,1,32])
        print(f"PASS SVG coverage for 6 layouts and rotated transparent PNG. Max error {largest:.2f}, {png:.2f} pp", flush=True)
        fresh = browser.new_context()
        try:
            page = fresh.new_page()
            page.goto(url)
            page.wait_for_selector(canvas+"[data-ready]")
            assert page.locator(inks).count() == 8
            assert page.locator(inks).last.inner_text() == "31%"
            assert page.is_visible(work+" [data-style=fan][aria-pressed=true]")
        finally:
            fresh.close()
        p.goto(base+"#loom?item=wave&style=fan&n=8")
        ready()
        assert ratios() == [c["weight"] for c in original]
        assert p.is_visible(work+" [data-style=fan][aria-pressed=true]")
        tap(work+" [data-pigment='7']")
        snap("before")
        adjust(34)
        snap("after")
        assert ratios()[-1] == 34
        assert not errors, errors
        print("PASS independent link restores all eight colours and a CC0 example opens directly", flush=True)
        tap(work+" [data-do=close]")
        p.wait_for_function("!history.state?.editor")
        p.goto(base+"#study?id=papilio-machaon-mhnt-cut-2013-3-11&tab=colors&colors=raw&n=8")
        open_study()
        tap(panel+" .loom-actions [data-do=close]")
        assert not p.is_visible(work)
        open_study()
        tap(panel+" .loom-actions [data-do=accept]")
        ready()
        assert p.is_disabled(work+" [data-do=undo]")
        assert len(ratios()) == 8 and p.locator(work+" [data-scope]").input_value() == "2"
        assert not errors, errors
        print("PASS cancelling restricted material returns to the item and accepting starts a clean draft", flush=True)
    except Exception:
        print(p.url[:120], errors, flush=True)
        if out:
            p.screenshot(path=out/"fail.png")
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
