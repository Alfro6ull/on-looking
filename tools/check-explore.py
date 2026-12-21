"""Browser checks for detail routes, six exercises, notebooks and real exports."""
import argparse
import os
from pathlib import Path
import struct
import xml.etree.ElementTree as ET

from playwright.sync_api import sync_playwright


def check(context, base, quick=False):
    p = context.new_page()
    js = p.evaluate
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append((r.status, r.url[:128])) if r.status >= 400 else None)
    if base.startswith('file:'):
        context.route('http**', lambda route: route.abort())

    def click(action, key=None, scope=''):
        query = scope + '[data-act="' + action + '"]'
        if key is not None:
            query += '[data-id="' + str(key) + '"]'
        p.locator(query).first.click()

    def fit():
        assert not errors, errors[:3]
        assert js("document.documentElement.scrollWidth <= innerWidth + 1"), p.url[-140:]

    def slide(selector, key):
        p.locator(selector).focus()
        p.locator(selector).press(key)

    def download(action):
        with p.expect_download() as event:
            click(action)
        return Path(event.value.path()).read_bytes()

    p.goto(base)
    p.wait_for_selector('.departures')
    assert p.locator('.modesExplore button').all_text_contents() == ['看一件', '对照看', '自由探索']
    assert p.locator('.departure').count() == 6
    click('depart', 'shell')
    click('stepDeparture', -1)
    assert js('exploration.piece') == 'fern'
    click('stepDeparture', 1)
    click('read', 'shell')
    click('depart', 'shell')
    click('followDetail', 'rhythm')
    p.wait_for_function("document.querySelectorAll('.trailPair .loaded').length===2")
    fit()
    original = js("routeCrops(exploration).rects")
    click('pinItem', 'glass')
    click('pinReason')
    p.locator('#entryText').fill('PRIVATE-PIN')
    p.locator('#saveEntry').click()
    click('markDetail')
    p.locator('#saveEntry').click()
    assert js("allNotes().length===2 && allNotes()[0].text===''")
    click('nextFind')
    first = js('exploration.find')
    assert first not in ('glass', 'shell')
    click('backDetail')
    click('tryDetail')
    slide('#studyLevel', 'End')
    assert 'level=100' in p.url, p.url[-145:]
    assert 'PRIVATE' not in p.url
    click('versionToggle')
    assert p.locator('#studyLevel').input_value() == '48'
    assert '-48' not in p.url
    before = ET.fromstring(download('exportExercise'))
    assert '48%' in before.attrib['aria-label']
    click('versionToggle')
    assert p.locator('#studyLevel').input_value() == '100'
    click('resetExperiment')
    assert p.locator('#studyLevel').input_value() == '48'
    slide('#studyLevel', 'End')
    p.reload()
    p.wait_for_selector('#studyLevel')
    assert p.locator('#studyLevel').input_value() == '100'
    click('markDetail')
    p.locator('#entryText').fill('PRIVATE-THOUGHT & <sample>')
    p.locator('#saveEntry').click()
    click('makeExercise')
    p.wait_for_selector('#layerLevel')
    assert js("work().layers.map(t=>t.type)") == ['exercise', 'image', 'image']
    assert js("work().layers.slice(1).map(t=>t.rect)") == original
    assert js("boardKeys()") == ['shell', 'glass']
    assert js("work().layers[0].level") == 100
    fit()
    slide('#layerLevel', 'Home')
    assert js("work().layers[0].level") == 0
    click('undo')
    assert js("work().layers[0].level") == 100
    click('redo')
    assert js("work().layers[0].level") == 0
    click('layer', 0)
    slide('#layerLevel', 'ArrowRight')
    assert js("work().layers[0].level") == 1
    first_id = js('workId')
    click('copyWork')
    assert js('workId') != first_id
    click('layer', 0)
    slide('#layerLevel', 'End')
    assert js("id=>saved.works[id].layers[0].level", first_id) == 1
    png = download('download')
    assert png[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II', png[16:24]) == (2400, 1650)
    credits = download('exportCredits').decode('utf-8')
    assert '鹦鹉螺' in credits and '海因兹宅邸彩窗' in credits and 'CC0' in credits
    click('inspectLayer')
    click('tryDetail')
    assert p.locator('#studyLevel').input_value() == '100'
    click('visit', 'favorites')
    if js("view") != 'records':
        click('go', 'records')
    p.wait_for_selector('.entry canvas[data-ready]')
    click('go', 'favorites')
    assert p.locator('.memoLine').text_content() == 'PRIVATE-PIN'
    click('go', 'records')
    p.reload()
    p.wait_for_selector('.entry canvas[data-ready]')
    fit()
    assert js("allNotes()[0].doc.layers[0].level") == 100
    click('fromObservation')
    p.wait_for_selector('#lastLook summary')
    candidate = js('exploration.find')
    assert candidate not in ('shell', 'glass', first)
    assert 'PRIVATE' not in p.locator('main').inner_html() and 'PRIVATE' not in p.url
    assert js('earlierId') not in p.url
    share = context.new_page()
    share.goto(p.url)
    share.wait_for_selector('.searchAgain')
    assert not share.locator('#lastLook').count()
    share.close()
    p.reload()
    p.wait_for_selector('#lastLook')
    assert 'PRIVATE' not in p.locator('main').inner_text()
    p.locator('#lastLook summary').click()
    p.wait_for_selector('#lastLook p')
    assert p.locator('#lastLook p').text_content() == 'PRIVATE-THOUGHT & <sample>'
    click('resumeDetail')
    assert p.locator('#studyLevel').input_value() == '100'
    click('visit', 'create')
    assert js("""()=>{
        const ids=Array.from(document.querySelectorAll('.departures [id]'),e=>e.id);
        return ids.length===new Set(ids).size && document.querySelectorAll('[data-act=fromExercise]').length===6;
    }""")
    click('fromExercise', 'light')
    assert js("exploration.detail==='light' && exploration.practice")
    fit()
    print('PASS notebook, private replay, editable layers, undo, copies, PNG and sources', flush=True)
    if quick:
        return

    # Each start gets its own history to avoid triggering WebKit's navigation rate limit.
    groups = js('Object.entries(departures).map(([k,v])=>[k,Object.keys(v.details)])')
    assert len(groups) == 6
    checked = set()
    for piece, details in groups:
        assert len(details) == 3
        p.goto(base+'#explore?piece='+piece)
        p.wait_for_selector('.detailChoices')
        fit()
        targets = set()
        for detail in details:
            click('followDetail', detail)
            p.wait_for_function("document.querySelectorAll('.trailPair .loaded').length===2")
            keys = js('routeCrops(exploration).keys')
            assert keys[0] == piece and keys[1] != piece and keys[1] not in targets
            targets.add(keys[1])
            assert js("""routeCrops(exploration).keys.every(k=>DB[k].license.includes('CC0')) &&
                Object.keys(experiments[exploration.detail].finds).every(k=>DB[k].license.includes('CC0'))""")
            fit()
            p.locator('.trailPrompt summary').click()
            click('lookWide')
            assert p.locator('.trailPair .whole').count() == 2
            assert p.locator('.trailPrompt details').get_attribute('open') is not None
            click('lookWide')
            click('tryDetail')
            fit()
            slide('#studyLevel', 'Home')
            initial = p.locator('#studyArt').inner_html()
            slide('#studyLevel', 'End')
            assert initial != p.locator('#studyArt').inner_html()
            doc = js("exerciseSheet(exploration)")
            assert [t['k'] for t in doc['layers'][1:]] == keys
            assert all(0 <= z <= 1 for t in doc['layers'][1:] for z in t['rect'])
            if detail not in checked:
                svg = ET.fromstring(download('exportExercise'))
                assert svg.attrib['viewBox'] == '0 0 1080 800'
                assert all(js('k=>DB[k].number', k) in ''.join(svg.itertext()) for k in keys)
                # The vector layer must also draw in the synchronous canvas export path.
                assert js("""()=>{
                    const c=document.createElement('canvas');c.width=1080;c.height=800;
                    const ctx=c.getContext('2d');
                    renderExperiment(exploration.detail,exploration.level,ctx);
                    return c.toDataURL().length>10000;
                }""")
                checked.add(detail)
            click('backDetail')
            click('nextFind')
            assert js('exploration.find') not in keys
            fit()
            click('backDetail')
            click('depart', piece)
        print('PASS', piece, sorted(targets), flush=True)
        p.reload()
        p.wait_for_selector('.detailChoices')
    assert len(checked) == 6
    p.goto(base+'#explore?piece=__proto__&detail=constructor&mode=try')
    p.wait_for_selector('.detailChoices')
    assert js("exploration.piece==='shell' && !exploration.detail")
    p.goto(base+'#explore?piece=shell&detail=turn&level=99999&mode=try')
    p.wait_for_selector('#studyLevel')
    assert p.locator('#studyLevel').input_value() == '24'
    fit()
    print('PASS 18 routes, six SVGs and bounded URL parameters', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', default=os.getenv('BASE', 'http://127.0.0.1:8756/'))
    parser.add_argument('--size', default='1440x950')
    parser.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
    parser.add_argument('--quick', action='store_true')
    args = parser.parse_args()
    width, height = map(int, args.size.split('x'))
    with sync_playwright() as pw:
        opts = {}
        if args.engine == 'webkit' and os.getenv('WEBKIT_BIN'):
            opts['executable_path'] = os.environ['WEBKIT_BIN']
        browser = getattr(pw, args.engine).launch(**opts)
        try:
            ctx = browser.new_context(viewport=dict(width=width, height=height), has_touch=width<761,
                                      is_mobile=width<761, reduced_motion='reduce', accept_downloads=True)
            ctx.set_default_timeout(36000 if args.base.startswith('https') else 12000)
            check(ctx, args.base, args.quick)
        finally:
            browser.close()
