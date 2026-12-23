"""Exercise looking lessons, independent drawing and cutouts with real browser events."""
from pathlib import Path
import argparse
import os
import struct

from playwright.sync_api import sync_playwright


def run(browser, url, width, height, out, quick):
    ctx = browser.new_context(viewport={'width': width, 'height': height},
                              reduced_motion='reduce', accept_downloads=True,
                              is_mobile=width < 800, has_touch=width < 800)
    if url.startswith('file:'):
        ctx.route('http**', lambda r: r.abort())
    p = ctx.new_page()
    p.set_default_timeout(32000 if url.startswith('https:') else 12500)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)[:160]))
    p.on('response', lambda r: errors.append([r.status, r.url[:120]]) if r.status >= 400 else None)
    js = p.evaluate

    def act(q):
        p.locator(q).first.click()

    def snap(label, top=True):
        if top:
            js('window.scrollTo(0,0)')
        p.mouse.move(0, 0)
        assert js('document.documentElement.scrollWidth<=innerWidth+1'), (width, label)
        assert not errors, errors
        if out:
            p.screenshot(path=out / f'{width}-{label}.png')

    def line(q, coords):
        el = p.locator(q)
        el.scroll_into_view_if_needed()
        box = el.bounding_box()
        for j, (x, y) in enumerate(coords):
            p.mouse.move(box['x'] + x*box['width'], box['y'] + y*box['height'], steps=6 if j else 1)
            if not j:
                p.mouse.down()
        p.mouse.up()

    def save(q, w, h):
        with p.expect_download() as event:
            act(q)
        data = event.value.path().read_bytes()
        assert struct.unpack('>II', data[16:24]) == (w, h)
        return data

    def lesson(k):
        p.wait_for_selector(f'.classroom[data-focus="{k}"] #studyImage')

    def check_work(types):
        p.wait_for_selector('#desk')
        p.wait_for_function('!writing')
        assert js('saved.board.map(t=>t.type)') == types
        p.reload()
        p.wait_for_selector('#desk')
        assert js('saved.board.map(t=>t.type)') == types
        snap(types[0]+'-board')
        act('[data-act="layer"][data-id="1"]' if len(types) > 1 else '[data-act="layer"][data-id="0"]')
        act('[data-act="duplicate"]')
        assert js('saved.board.length') == len(types)+1
        act('[data-act="undo"]')
        assert js('saved.board.length') == len(types)
        p.wait_for_function('!writing')

    try:
        p.goto(url)
        lesson('wave')
        snap('home')
        assert p.locator('.classCard').count() == 10
        assert js('new Set(lessonGroups.flatMap(g=>g[1])).size===lessonIds.length')
        act('[data-act=courseFilter][data-id="明暗与色彩"]')
        assert p.locator('.classCard').count() == 3
        act('[data-act=courseFilter][data-id="全部"]')
        js('document.querySelector("#lessons").scrollIntoView()')
        snap('lessons', False)
        keys = js('lessonIds')
        for key in (['wave', 'pitcher'] if quick else keys):
            act(f'#classCards [data-id="{key}"]')
            lesson(key)
            assert p.locator('.classSource a').count() == 3
            assert not p.locator('.readingPair').count()
            assert key in p.url
            for mode in js('Object.keys(lessons[lessonKey].modes)'):
                act(f'[data-mode="{mode}"]')
                assert p.locator(f'[data-mode="{mode}"]').get_attribute('aria-pressed') == 'true'
                snap(key+'-'+mode)
            act('[data-act=fieldTip]')
            assert p.locator('#fieldHint').is_visible()
            act('.classSource summary')
            assert 'undefined' not in p.locator('.classSource').inner_text()
            assert js('document.documentElement.scrollWidth<=innerWidth+1'), key
        act('#classCards [data-id=pitcher]')
        lesson('pitcher')
        numbers = list(map(int, p.locator('.toneChip span').all_text_contents()))
        assert numbers[0] < numbers[1] < numbers[2], numbers
        act('.toneChip')
        assert str(numbers[0]) in p.locator('#picked').inner_text()
        act('[data-mode=gray]')
        act('#dotToggle')
        assert p.locator('#classDots').is_hidden()
        act('#studyImage')
        assert p.locator('.classDot').count() == 4
        act('[data-mode=three]')
        snap('tones')
        print('PASS lessons, diagrams, source disclosure and image sampling', width, numbers, flush=True)
        act('[data-act=lessonNote]')
        p.locator('#entryText').fill('private-note')
        act('#saveEntry')
        act('nav [data-id=favorites]')
        act('[data-act=seeNote]')
        act('#popup [data-act=resumeReading]')
        lesson('pitcher')
        assert 'private-note' not in p.url
        act('[data-act=sketch]')
        p.wait_for_selector('#draft')
        assert p.locator('#referenceKey option').count() == 80
        line('#draft', [(.3, .32), (.6, .3), (.4, .59)])
        act('#inks button:nth-child(2)')
        line('#draft', [(.54, .46), (.56, .33), (.49, .65)])
        act('#ghost')
        act('#reference')
        act('#reference')
        act('#undoPaint')
        act('#wipePaint')
        assert p.locator('#saveDraft').is_disabled()
        act('#undoPaint')
        snap('sketch')
        png = save('#saveDraft', *js('[$("#draft").width,$("#draft").height]'))
        p.locator('#referenceKey').select_option('fern')
        p.wait_for_selector('#referenceKey option:checked[value="fern"]', state='attached')
        assert p.locator('#saveDraft').is_disabled()
        p.locator('#referenceKey').select_option('pitcher')
        act('#keepDrawing')
        check_work(['drawing'])
        assert js('saved.board[0].strokes.length===1 && saved.board[0].sources[0]==="pitcher"')
        act('[data-act=resumePractice]')
        p.wait_for_selector('#draft')
        assert p.locator('#saveDraft').is_enabled()
        line('#draft', [(.25, .6), (.45, .65)])
        act('#keepDrawing')
        p.wait_for_selector('#desk')
        assert js('saved.board[0].strokes.length===2 && listedWorks().length===2')
        p.wait_for_function('!writing')
        print('PASS note, reference, strokes, undo, export, reload and resume', width, flush=True)
        act('nav [data-id=create]')
        snap('create')
        act('.creativeChoice[data-act=paper]')
        p.wait_for_selector('#paperDesk')
        assert p.locator('#cutKey option').count() == 81
        snap('cut')
        act('#emptyCut')
        act('[data-paper="1"]')
        p.locator('#cutKey').select_option('thief')
        p.wait_for_selector('#blade')
        act('#blade')
        assert p.locator('#applyCut').is_disabled()
        act('#cancelCut')
        act('#sources button:nth-child(2)')
        path = [(.07, .47), (.18, .15), (.51, .11), (.44, .32), (.64, .41), (.35, .76), (.11, .6), (.07, .48)]
        line('#blade', path)
        snap('blade', False)
        act('#applyCut')
        p.wait_for_selector('#lasso', state='hidden')
        line('#paperDesk', [(.43, .45), (.55, .4), (.65, .57)])
        act('#clone')
        act('#below')
        act('#above')
        p.locator('#scale').fill('46')
        p.locator('#rotate').fill('32')
        act('#undoCut')
        act('#redoCut')
        snap('made')
        save('#saveCut', 1350, 1518)
        p.locator('#privateImage').set_input_files({'name':'test-private.png', 'mimeType':'image/png', 'buffer':png})
        p.wait_for_selector('#blade')
        line('#blade', path)
        act('#applyCut')
        assert p.locator('#keepCut').is_disabled()
        assert js('!JSON.stringify(saved).includes("test-private") && !JSON.stringify(saved).includes("image-")')
        act('#remove')
        act('#keepCut')
        check_work(['grain', 'scrap', 'scrap'])
        assert js('saved.board[1].k==="wave" && saved.board[1].path.length>8 && saved.board[2].deg===32')
        assert js('saved.board[2].x>BW/2')
        act('nav [data-id=favorites]')
        p.wait_for_function('document.querySelectorAll("canvas[data-ready=yes]").length>=2')
        snap('saved')
        act('[data-act=resumePractice]')
        p.wait_for_selector('#paperDesk')
        assert p.locator('[data-paper="1"]').get_attribute('aria-pressed') == 'true'
        line('#paperDesk', [(.65, .57), (.56, .55)])
        act('#keepCut')
        p.wait_for_selector('#desk')
        assert js('saved.board[2].deg===32 && boardKeys().join()==="wave" && listedWorks().length===4')
        p.wait_for_function('!writing')
        p.goto(url + '#entry?piece=maple')
        p.wait_for_selector('.reader')
        snap('maple-entry')
        act('[data-act=cutFrom]')
        p.wait_for_selector('#blade')
        assert js('Math.abs($("#blade").width/$("#blade").height-ratio("maple"))<.01')
        act('#cancelCut')
        act('#sampleCut')
        act('#keepCut')
        p.wait_for_selector('#desk')
        assert js('boardKeys().join()==="pitcher,wave" && saved.board[1].type==="scrap" && !saved.board[1].k')
        p.wait_for_function('!writing')
        p.reload()
        p.wait_for_selector('#desk')
        act('.workStrip [data-act=resumePractice]')
        p.wait_for_selector('#paperDesk')
        snap('restored-sample')
        print('PASS lasso, movement, layers, private image, resume and cut from catalogue', width, flush=True)
        p.goto(url + '#pair?left=horse&right=moon')
        p.wait_for_selector('.readingPair .loaded')
        assert js('active().ids.join()==="horse,moon" && !active().question && !active().task')
        act('.followPrompt [data-act=logPair]')
        act('#saveEntry')
        assert js('allNotes()[0].keys.join()==="horse,moon"')
        snap('free-pair')
        print('PASS uncurated pair and note', width, flush=True)
    except Exception:
        print(p.url[:200], errors, flush=True)
        if out:
            p.screenshot(path=out / f'{width}-fail.png')
        raise
    finally:
        ctx.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', default='http://127.0.0.1:8756/')
    parser.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
    parser.add_argument('--size', default='1440x950')
    parser.add_argument('--quick', action='store_true')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args()
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        opts = {}
        if args.engine == 'webkit' and os.getenv('WEBKIT_BIN'):
            opts['executable_path'] = os.environ['WEBKIT_BIN']
        browser = getattr(pw, args.engine).launch(**opts)
        try:
            run(browser, args.base, *map(int, args.size.split('x')), args.out, args.quick)
        finally:
            browser.close()
