"""Cold catalogue and touch scroll benchmarks. Run with Playwright Chromium."""
import argparse
import gzip
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from statistics import median
from threading import Thread
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


# Serve the same gzip payload to each fresh context, independent of local caches.
class Preview(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def handle(self):
        try:
            super().handle()
        except ConnectionResetError:
            pass  # The browser closed a keepalive connection.

    def do_GET(self):
        path = urlsplit(self.path).path.lstrip("/") or "index.html"
        file = (ROOT / path).resolve()
        if path in self.server.assets:
            kind, data = self.server.assets[path]
            self.send_response(200)
            self.send_header("Content-Encoding", "gzip")
        elif ROOT in file.parents and file.suffix in (".webp", ".svg") and file.is_file():
            kind = "image/webp" if file.suffix == ".webp" else "image/svg+xml"
            data = file.read_bytes()
            self.send_response(200)
        else:
            self.send_error(404)
            return
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass


def preview(server):
    html = (ROOT / 'index.html').read_text(encoding='utf-8')
    paths = re.findall(r'(?:src|href)="([^"?]+\.(?:js|css))', html)
    types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css'}
    server.assets = {path: (types[Path(path).suffix], gzip.compress((ROOT / path).read_bytes(), 6))
                     for path in {'index.html', 'looking/special.js', 'looking/colors.js', *paths}}
    Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_port}/'


# Paired runs see the same front row and image sizes. The production shuffle still
# runs once per page. Use the regular UI tests to check fresh random orders.
PROBE = """
(() => {
let seed = SEED;
Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
window.bench = {tasks:[]};
new PerformanceObserver(list => {
  for(const t of list.getEntries()) bench.tasks.push([t.startTime,t.duration]);
}).observe({type:'longtask', buffered:true});
const observe = new MutationObserver(() => {
  const first = document.querySelector('#grid .cardThumb');
  if (!first) return;
  observe.disconnect();
  bench.grid = performance.now();
  function ready() {
    const r = first.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    if (!first.disabled && first.contains(hit)) {
      bench.usable ??= performance.now();
      const img = first.querySelector('img');
      if (img?.complete && img.naturalWidth) {
        img.decode().then(()=>requestAnimationFrame(()=>bench.image=performance.now()));
        return;
      }
    }
    requestAnimationFrame(ready);
  }
  requestAnimationFrame(ready);
});
observe.observe(document,{childList:true,subtree:true});
window.afterFrame = () => new Promise(resolve => requestAnimationFrame(() =>
    requestAnimationFrame(() => resolve(performance.now()))));
})();
"""


def touch_scroll(p, dev):
    # Count each newly visible image once per pass, excluding those already
    # visible at the start and the area behind the sticky header.
    js = p.evaluate
    p.wait_for_function("""() => Array.from(document.querySelectorAll('#grid img')).slice(0,8)
        .every(i=>i.complete && i.naturalWidth)""")
    p.wait_for_load_state("networkidle")
    js("""() => {
      performance.setResourceTimingBufferSize(3000);
      bench.images = () => performance.getEntriesByType('resource')
        .filter(r=>r.initiatorType==='img').reduce((s,r)=>s+r.encodedBodySize,0);
    }""")
    result = {"initialBytes": js("bench.images()")}
    dev.send('Performance.enable')

    def layout_ms():
        metrics = dev.send('Performance.getMetrics')['metrics']
        return next(m['value'] for m in metrics if m['name'] == 'LayoutDuration') * 1000

    for phase, distance, speed in [('read', 3200, 1600), ('fast', 12000, 6000), ('back', -12000, 6000)]:
        start = js("""async () => {
          const top = document.querySelector('.topbar').offsetHeight;
          let tracking = false;
          const observer = new IntersectionObserver(entries => {
            for (const {target:img,isIntersecting} of entries) {
              if (!isIntersecting) continue;
              observer.unobserve(img);
              if (!tracking) continue;
              bench.seen++;
              if (!img.complete || !img.naturalWidth) bench.pending++;
            }
          }, {rootMargin:'-'+top+'px 0px 0px',threshold:.01});
          document.querySelectorAll('#grid img').forEach(img=>observer.observe(img));
          bench.observer = observer;
          await afterFrame();
          bench.seen = bench.pending = 0;
          tracking = true;
          return scrollY;
        }""")
        before = layout_ms()
        dev.send('Input.synthesizeScrollGesture', dict(x=180, y=660, yDistance=-distance,
                 speed=speed, gestureSourceType='touch', preventFling=True))
        js("afterFrame()")
        result[phase+'LayoutMs'] = layout_ms() - before
        js("bench.observer.disconnect()")
        result[phase+'Px'] = js("scrollY") - start
        result[phase+'Seen'], result[phase+'Pending'] = js("[bench.seen,bench.pending]")
        # Gesture endpoints vary by the last input step. Compare pending / seen.
        assert abs(result[phase+'Px'] - distance) < .08 * abs(distance), result
        assert result[phase+'Seen'] > 0, result
    p.wait_for_load_state('networkidle')
    result['imageBytes'] = js("bench.images()")
    assert result['imageBytes'] > result['initialBytes'] > 0
    return result


def measure(browser, base, mobile, seed, touch=False):
    width, height = (390, 844) if mobile else (1280, 720)
    ctx = browser.new_context(viewport=dict(width=width, height=height), is_mobile=mobile,
                              has_touch=mobile, locale="zh-CN", reduced_motion="reduce",
                              device_scale_factor=2 if touch else 1)
    p = ctx.new_page()
    js = p.evaluate
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
    if mobile:
        dev = ctx.new_cdp_session(p)
        dev.send('Network.enable')
        dev.send('Network.emulateNetworkConditions', dict(offline=False, latency=80,
                 downloadThroughput=10_000_000/8, uploadThroughput=2_000_000/8))
        dev.send('Emulation.setCPUThrottlingRate', dict(rate=4))
    p.add_init_script(PROBE.replace("SEED", str(seed)))
    p.goto(base, wait_until="commit")
    p.wait_for_function("window.bench?.image > 0")
    assert "观物" in p.title()
    result = js("""async () => {
        await afterFrame();
        const scripts = performance.getEntriesByType('resource').filter(x=>x.initiatorType==='script');
        const {grid,usable,image,tasks} = bench;
        return {scripts:scripts.length, gzip:scripts.reduce((s,e)=>s+e.encodedBodySize,0),
          grid,usable,image,longest:Math.max(0,...tasks.filter(t=>t[0]<image).map(t=>t[1])),
          stops:document.querySelectorAll('#grid button:enabled').length,
          first:document.querySelector('#grid .cardThumb').dataset.id};
    }""")
    order = js("matches()")
    assert len(order) == len(set(order)) == 900 and result["first"] == order[0]
    assert result["stops"] == 2 * len(order) + 898 and result["gzip"] > 0
    assert js('new Set(matches().slice(0,7).map(k=>DB[k].cat)).size===7')
    if touch:
        stats = touch_scroll(p, dev)
        assert not errors, errors
        ctx.close()
        return {k: round(v, 1) if isinstance(v, float) else v for k, v in stats.items()}
    p.focus("#query")
    for i in range(1, 42):
        p.keyboard.press("Tab")
        if js("document.activeElement.matches('#grid .cardThumb')"):
            result["firstTab"] = i
            break
    assert "firstTab" in result and js("document.activeElement.dataset.id") == order[0]
    for name in ["previewStrip", "saveOne", "cardThumb"]:
        p.keyboard.press("Tab")
        assert js("cl=>document.activeElement.classList.contains(cl)", name)
    assert js("document.activeElement.dataset.id") == order[1]

    def time_action(action):
        # Start inside the browser on the actual event, excluding Playwright waits.
        js("""() => {
          bench.elapsed = null;
          const record = () => {
            const start = performance.now();
            bench.elapsed = afterFrame().then(end => end - start);
            for(const e of ['input','click']) removeEventListener(e,record,true);
          };
          for(const e of ['input','click']) addEventListener(e,record,true);
        }""")
        action()
        elapsed = js("bench.elapsed")
        assert elapsed is not None
        return elapsed

    result["filter"] = time_action(lambda: p.fill("#query", "新收录"))
    expected = js("catalogueKeys.filter(k=>DB[k].added)")
    assert len(expected) == 445 and js("matches()") == expected
    assert js("Array.from(document.querySelectorAll('#grid .cardThumb'),b=>b.dataset.id)") == expected
    result["clear"] = time_action(lambda: p.fill("#query", ""))
    assert js("matches()") == order
    result["scroll"] = js("""async () => {
      await afterFrame();
      const dt = [];
      let last;
      for(let i=0;i<=45;i++){
        const t=await new Promise(requestAnimationFrame);
        if(last!=null)dt.push(t-last);
        last=t;
        scrollBy(0,64);
      }
      return dt.sort((a,b)=>a-b)[Math.ceil(dt.length*.95)-1];
    }""")
    key = order[674]
    card = p.locator(f'#grid .cardThumb[data-id="{key}"]')
    card.evaluate("el=>el.scrollIntoView({block:'center'})")
    # A centred card would mask a return action that always recentres.
    js('scrollBy(0, 80)')
    js('afterFrame()')
    y = js("scrollY")
    result["open"] = time_action(lambda: card.press('Enter'))
    assert js("view === 'entry' && readingKey") == key
    result["back"] = time_action(lambda: p.click('.return-links [data-act=returnToList]'))
    result["dy"] = abs(js("scrollY")-y)
    assert result["dy"] <= 1, "Grid scroll offset lost"
    assert card.evaluate("el=>el===document.activeElement")
    assert js("Array.from(document.querySelectorAll('#grid .cardThumb'),b=>b.dataset.id)") == order
    assert js("document.documentElement.scrollWidth <= innerWidth+1")
    assert not errors, errors
    ctx.close()
    return {k: round(v, 1) if isinstance(v, float) else v for k, v in result.items()}


def run(args):
    with ThreadingHTTPServer(('127.0.0.1', 0), Preview) as server, sync_playwright() as pw:
        base = preview(server)
        browser = pw.chromium.launch()
        report = {'chromium': browser.version}
        for profile in (('desktop', 'mobile') if args.profile == 'both' else (args.profile,)):
            rows = []
            for i in range(args.runs):
                row = measure(browser, base, profile != 'desktop', 61228 + i, touch=profile == 'touch')
                rows.append(row)
                print(profile, i + 1, row, flush=True)
            report[profile] = rows
            medians = {k: median(x[k] for x in rows) for k in rows[0] if k != 'first'}
            print('Median', profile, medians, flush=True)
        browser.close()
        server.shutdown()
    if args.out:
        args.out.write_text(json.dumps(report, indent=2), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=int, default=5)
    parser.add_argument('--profile', choices=['both', 'mobile', 'desktop', 'touch'], default='both')
    parser.add_argument('--out', type=Path, help='Save each individual trial as JSON')
    args = parser.parse_args()
    if args.runs < 1:
        parser.error('--runs must be positive')
    run(args)
