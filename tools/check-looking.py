"""Browser regression checks for the catalogue, palette desk and personal collection."""
import argparse
import json
import os
from pathlib import Path
import struct

from playwright.sync_api import sync_playwright
from picker_controls import open_adjustments

def storage(browser, url):
    ctx = browser.new_context()
    a, b = ctx.new_page(), ctx.new_page()
    for p in (a, b):
        p.goto(url + '#favorites', wait_until='commit')
    for p in (a, b):
        p.wait_for_selector('.emptyPocket')
        assert not p.locator('.workNav, .mix-editor, .kept-palettes').count()
    # Content from a retired editor must not create destinations or replace notes.
    a.evaluate("localStorage.setItem('onlooking.desk.v1', JSON.stringify({revision:3,board:[{}],drafts:{}}))")
    a.reload()
    a.wait_for_selector('.emptyPocket')
    assert '旧作品' not in a.inner_text('main')
    # Save separate notes in tabs that started with the same storage snapshot.
    a.evaluate("modal('test','')")
    b.evaluate("saveObservation({k:'wave',title:'b',text:'second'})")
    b.wait_for_function('!writing && !dirty')
    a.evaluate("saveObservation({k:'maple',title:'a',text:'first'});popup.close()")
    a.wait_for_function('!writing && !dirty && allNotes().length===2')
    a.reload()
    a.wait_for_selector('.entry')
    assert sorted(a.evaluate('allNotes().map(t=>t.text)')) == ['first', 'second']
    assert a.locator('.entry').count() == 2 and not a.locator('.emptyPocket').is_visible()
    # Concurrent drafts on two views of one object never count as notes.
    photos = [(a, '  翅面蓝色\n靠近边缘变暗  '), (b, '翅背的眼斑')]
    for index, (p, _) in enumerate(photos, 1):
        p.goto(url + f'#study?id=morpho-didius-eo400046-dsp&photo={index}&tab=notes')
        p.wait_for_selector('#itemNote')
    for p, text in photos:
        p.fill('#itemNote', text)
    for p, _ in photos:
        p.wait_for_function('!writing && !dirty')
    for p, text in photos:
        p.reload()
        p.wait_for_selector('#itemNote')
        assert p.input_value('#itemNote') == text
        assert p.inner_text('#itemTab-notes small') == '草稿'
        assert not p.locator('#itemHistory .item-note-row').count()
        assert p.evaluate('allNotes().length') == 2
    a.click('#saveItemNote')
    a.wait_for_function('!writing && !dirty')
    assert a.inner_text('#itemDraftStatus') == '笔记已保存'
    b.wait_for_selector('#itemHistory .item-note-row')
    assert b.input_value('#itemNote') == photos[1][1]
    b.fill('#itemNote', '')
    b.wait_for_function('!writing && !dirty')
    assert b.inner_text('#itemDraftStatus') == '草稿已清除'
    for p, _ in photos:
        p.reload()
        p.wait_for_selector('#itemNote')
        assert not p.input_value('#itemNote')
        assert p.locator('#itemHistory .item-note-row').count() == 1
        assert p.evaluate('allNotes()[0].text') == photos[0][1].strip()
    ctx.close()
    ctx = browser.new_context()
    ctx.add_init_script("""Object.defineProperty(window,'indexedDB',{get(){throw Error('denied')}});
        Object.defineProperty(navigator,'clipboard',
            {value:{writeText:async text=>{window.copiedDraft=text}}});
        const write = Storage.prototype.setItem;
        window.restoreWrites = () => {Storage.prototype.setItem = write};
        Storage.prototype.setItem=()=>{throw Error('quota')}""")
    tab = ctx.new_page()
    tab.goto(url + '#study?id=wave')
    tab.wait_for_selector('#saveNotice')
    tab.click('.study-heading .saveOne')
    assert tab.inner_text('.study-heading .saveOne') == '仅本页收藏'
    tab.click('#itemTab-colors')
    tab.click('.palette-save')
    assert tab.inner_text('.palette-save') == '仅本页 · 重试'
    assert '仅在本页有效' in tab.inner_text('.palette-notice')
    tab.evaluate("saveObservation({k:'wave',title:'临时',text:'仍可导出'})")
    tab.click('#itemTab-notes')
    assert tab.is_hidden('#copyDraft')
    tab.fill('#itemNote', '仅本页的草稿')
    tab.wait_for_function('!writing && !dirty')
    assert '刷新会丢失' in tab.inner_text('#itemDraftStatus')
    assert tab.is_visible('#retryNote') and '草稿请单独复制' in tab.inner_text('#saveNotice')
    assert tab.is_visible('#copyDraft') and tab.is_hidden('#itemNoteHelp')
    tab.click('#copyDraft')
    assert tab.evaluate("window.copiedDraft") == '仅本页的草稿'
    tab.evaluate("() => { navigator.clipboard.writeText = async () => {throw Error('denied')} }")
    tab.click('#copyDraft')
    assert tab.locator('#itemNote').evaluate("""el => document.activeElement === el &&
        el.selectionStart === 0 && el.selectionEnd === el.value.length""")
    leave_warning = "!window.dispatchEvent(new Event('beforeunload', {cancelable:true}))"
    assert tab.evaluate(leave_warning)
    with tab.expect_download() as download:
        tab.locator('#saveNotice [data-act=backup]').click()
    backup = download.value.path().read_text()
    assert '仍可导出' in backup and '仅本页的草稿' not in backup and 'drafts' not in json.loads(backup)
    tab.evaluate("restoreWrites()")
    tab.click('#retryNote')
    tab.wait_for_selector('#saveNotice', state='hidden')
    assert tab.is_hidden('#retryNote') and tab.inner_text('#itemDraftStatus') == '草稿已暂存在本机'
    assert tab.is_hidden('#copyDraft') and tab.is_visible('#itemNoteHelp')
    assert not tab.evaluate(leave_warning)
    tab.click('#itemTab-colors')
    assert tab.inner_text('.study-heading .saveOne') == '已收藏藏品'
    assert tab.inner_text('.palette-save') == '仅本页 · 重试'
    tab.click('.palette-save')
    assert '已保存' in tab.inner_text('.palette-save')
    tab.reload()
    tab.wait_for_selector('.study-heading .saveOne[aria-pressed=true]')
    assert tab.evaluate('MuseumPaletteFolder.count()') == 1
    tab.click('#itemTab-notes')
    assert tab.input_value('#itemNote') == '仅本页的草稿'
    ctx.close()
    print('PASS new library, concurrent notes, photo drafts and denied storage', flush=True)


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


    def download(q):
        with p.expect_download() as event:
            act(q)
        return event.value.path().read_bytes()

    def png(q):
        data = download(q)
        assert struct.unpack('>II', data[16:24]) == (2400, 1650)

    def page(hash_value, target):
        p.goto(url + hash_value)
        p.wait_for_function('''v => location.hash === v && (v.startsWith("#gallery") ?
            document.querySelector("#museum.wall") : v.startsWith("#study") ?
            document.querySelector("#museum.study") : document.querySelector("#main."+v.slice(1).split("?")[0]))''',arg=target)
        assert not errors, errors

    try:
        p.goto(url)
        assert p.locator('.site-tools button:visible').all_text_contents() == ['藏品', '找配色', '我的']
        assert not p.locator('#book-link, .basket-open, .palette-open, .animalTypes, .catList').count()
        p.wait_for_selector('#grid .entryCard')
        assert p.locator('#grid .entryCard').count() == 900
        assert js('specimenKeys.size') == 377
        assert js('ids.filter(k=>DB[k].src).length') == 898
        assert js('new Set(ids.map(k=>DB[k].hall||k)).size') == 900
        assert js('ids.filter(k=>DB[k].hall && DB[k].cat!=="动物")') == []
        if not url.startswith('file:'):
            assert js("typeof colorIndex==='undefined' && typeof specimenColors==='undefined'")
        assert js("Object.keys(PICKER_PREVIEWS).length") == 985
        assert js("window.MUSEUM_DATA.records.every(r=>DB[specimenKeys.get(r.id)].archive===r)")
        assert p.inner_text('#total') == '900 件'
        order = js("matches()")
        assert sorted(order) == sorted(js("ids"))
        assert js("new Set(matches().slice(0,7).map(k=>DB[k].cat)).size===7 && matches().slice(0,7).every(k=>DB[k].src)")
        p.locator("#query").press("Enter")
        assert js("document.activeElement.dataset.id") == order[0]
        p.keyboard.press("Enter")
        act("[data-act=returnToList]")
        p.wait_for_selector('#grid .entryCard')
        assert js("matches()") == order
        p.reload()
        p.wait_for_selector('#grid .entryCard')
        assert js("matches()")[:16] != order[:16]
        assert sorted(js("matches()")) == sorted(order)
        assert js("MuseumCollection.records.every((r,i)=>r.category===DB[ids[i]].cat && r.id===holding(ids[i]).id)")
        assert not js("['逛展','创作室','对照看'].some(t=>document.body.innerText.includes(t))")
        p.wait_for_function('Array.from(document.querySelectorAll("#grid img")).slice(0,4).every(i=>i.complete && i.naturalWidth)')
        assert js("""mobile => Array.from(document.querySelectorAll('#grid img')).slice(0,4).every(img=>{
            const k = img.closest('button').dataset.id;
            const cover = DB[k].cover || DB[k].thumb;
            if (!mobile || cover.startsWith('blob:')) return img.currentSrc === new URL(cover, location.href).href;
            return img.currentSrc.endsWith('/looking/grid/'+imageOf(k).key+'.webp');
        })""", width <= 540)
        snap('home')
        assert js("new Set(matches().slice(0,16).map(k=>DB[k].cat)).size") == 7
        assert js("new Set(matches().slice(-24).map(k=>DB[k].cat)).size") >= 5
        p.fill('#query', '新收录')
        assert p.locator('#grid .entryCard').count() == 445
        assert js("matches().every(k=>DB[k].license==='CC0 1.0' && DB[k].added && !DB[k].hall)")
        if not quick:
            p.fill('#query', '动物 EO400981')
            act('.cardThumb')
            act('#itemTab-info')
            act('.image-sources summary')
            assert 'media.usage.access = CC0' in p.inner_text('.image-sources')
            assert p.locator('.image-sources a[href*="/edan/nmnheducation/"]').count() >= 1
            snap('licensed')
            p.go_back()
            p.wait_for_function("view==='catalog' && $('#query').value==='动物 EO400981'")
            for cat, count in [('绘画',73), ('工艺',67), ('织物',73), ('摄影',69), ('矿物',53), ('植物',52), ('动物',58)]:
                p.fill('#query', '新收录 '+cat)
                assert p.locator('.entryCard').count() == count, (cat, p.inner_text('#total'))
                assert js('cat=>matches().every(k=>DB[k].cat===cat && DB[k].added)', cat)
        p.fill('#query', '梵高 1947.209')
        assert p.locator('.entryCard').count() == 1
        act('.cardThumb')
        p.wait_for_function("$('.sample img')?.naturalWidth > 0")
        assert '修路工' in p.inner_text('.study h1')
        assert p.is_visible('#itemPanel-colors')
        act('#itemTab-info')
        assert 'CC0 1.0' in p.inner_text('.image-sources summary')
        act('.image-sources summary')
        assert 'Vincent van Gogh' in p.inner_text('.image-sources')
        assert 'share_license_status = CC0' in p.inner_text('.image-sources')
        assert js("$('.image-sources a').href===DB[readingKey].url")
        snap('acquisition')
        act('[data-act=returnToList]')
        assert js("query==='梵高 1947.209' && matches().length===1")
        p.fill('#query', '动物')
        assert p.locator('.entryCard').count() == 445
        assert not p.locator('.animalRow, [data-id="其他动物"], [data-id="蝴蝶"]').count()
        assert js("matches().some(k=>DB[k].hall) && matches().some(k=>!DB[k].hall)")
        p.fill('#query', '蝴蝶标本')
        assert p.locator('#grid .entryCard').count() == 377
        assert p.locator('#grid .entryCard img').count() == 375
        p.wait_for_function('Array.from(document.querySelectorAll("#grid img")).slice(0,4).every(i=>i.complete && i.naturalWidth)')
        snap('search')
        # The image surround and top bar keep the specimen's tone across palette edits.
        frame = p.locator('body[data-page=entry] #museum.study .study-view .frame')
        for term, key, background in [
            ('尖晶石', 'si10209994', 'rgb(255, 244, 173)'),
            ('Morpho didius', 'morpho', 'rgb(234, 229, 255)'),
        ]:
            p.fill('#query', term)
            act(f'.cardThumb[data-id="{key}"]')
            p.wait_for_selector('#itemPanel-colors')
            assert frame.evaluate('el => getComputedStyle(el).backgroundColor') == background, key
            assert p.locator('.topbar').evaluate('el => getComputedStyle(el).backgroundColor') == background
            if key == 'si10209994':
                # Sampling from the info tab opens the palette at the same image point.
                act('#itemTab-info')
                p.locator('.sample img').evaluate('img => img.decode()')
                act('.sample')
                p.wait_for_selector('#itemPanel-colors .study-loupe')
                assert js("""() => {
                    const {x,y,hex} = MuseumPalette.active(), img = document.querySelector('.sample img');
                    return Math.abs(x/img.naturalWidth - .5)<.01 && Math.abs(y/img.naturalHeight - .5)<.01
                        && document.querySelector('.study-loupe code').textContent === hex;
                }""")
            open_adjustments(p)
            if key == 'si10209994':
                assert p.is_visible('#itemPanel-colors .pick-locks [aria-pressed=true]')
            act("[data-palette-type=derived]")
            act('[data-style=mist]')
            assert frame.evaluate('el => getComputedStyle(el).backgroundColor') == background, key
            assert p.locator('.topbar').evaluate('el => getComputedStyle(el).backgroundColor') == background
            act('[data-act=returnToList]')
        p.fill('#query', '柑橘凤蝶')
        assert p.locator('.entryCard').count() == 1
        assert p.locator('[data-act=shuffle]').is_enabled()
        act('[data-act=shuffle]')
        p.wait_for_selector('.study')
        assert p.inner_text('.study h1') == '柑橘凤蝶'
        assert not p.locator('[data-act=stepRead]:visible').count()
        assert p.is_visible('#itemPanel-colors')
        act('#itemTab-info')
        assert 'EO401045' in p.inner_text('.study')
        assert p.locator('.viewtabs [data-view="1"]').count()==1
        p.wait_for_function("$('.sample img').complete && $('.sample img').naturalWidth")
        snap('butterfly')
        p.go_back()
        p.wait_for_function("view==='catalog' && $('#query')?.value==='柑橘凤蝶'")
        p.fill('#query','')
        assert p.locator('.entryCard').count() == 900
        if not quick:
            # Check the merged inventory including shared records and link-only images.
            assert js("""()=>ids.filter(k=>{
                const d=DB[k];
                return !d.url || !d.license || !d.number || !d.credit ||
                  (d.hall ? (d.archive.id!==d.hall || !!d.src!==d.archive.photos[0].hasImage ||
                    d.license!==d.archive.photos[0].license) : (!d.src || !d.sub || !d.material || !d.sourceTitle ||
                    (!d.added && (!shorts[k] || !visitNote(k))))) ||
                  (d.src && (!d.thumb || !d.width || !d.height));
            })""") == []
            for cat in js('[...subjects]'):
                p.fill('#query',cat)
                assert js('cat=>matches().length>0 && matches().every(k=>DB[k].cat===cat)',cat)
            for term, count in [('蝴蝶',378),('蝴蝶标本',377),('新入藏',70),('凤蝶科',66),('蝴蝶 雄性',31),
                                ('eo401045',1), ('Morpho didius',1), ('蝴蝶 CC BY-SA',80)]:
                p.fill('#query',term)
                assert p.locator('.entryCard').count()==count, (term,p.inner_text('#total'))
            # The general search also finds the butterfly-decorated porcelain box.
            p.fill('#query','蝴蝶')
            assert js("matches().filter(k=>!DB[k].hall)") == ['butterflyBox']
            p.fill('#query','Papilionidae')
            act('.entryCard .cardThumb')
            act('[data-act=stepRead][data-id="1"]')
            assert js('DB[readingKey].archive.family')=='Papilionidae'
            act('[data-act=returnToList]')
            p.fill('#query','TMIN0850')
            act('.cardThumb')
            assert p.locator('.item-tabs [role=tab]').all_text_contents() == ['资料', '笔记']
            assert p.is_visible('#itemPanel-info') and not p.locator('#itemPanel-colors').count()
            assert p.locator('.restricted a').count() == 1
            assert p.locator('[data-act=zoom]').count() == 0
            assert 'CC BY-NC' in p.inner_text('.image-sources summary')
            snap('source-only')
            act('#itemTab-notes')
            assert p.is_visible('#itemNote')
            act('[data-act=returnToList]')
            p.fill('#query', '不存在的名称')
            assert p.locator('[data-act=shuffle]').is_disabled()
            act('.collection-search [data-act=resetCatalog]')
            act('[data-act=rights]')
            assert p.locator('#popup .sourceList p').count() == 900
            assert 'CC BY-SA 4.0' in p.inner_text('#popup .sourceList')
            act('#popup [data-act=closePopup]')
        p.fill('#query', js("DB.wave.number"))
        act('#grid .cardThumb[data-id=wave]')
        p.wait_for_selector('.study')
        p.wait_for_function("$('.sample img').complete && $('.sample img').naturalWidth")
        snap('entry')
        p.go_back()
        p.wait_for_function("view==='catalog' && $('#query')?.value===DB.wave.number")
        act('[data-act=shuffle]')
        p.wait_for_selector('.study')
        assert p.locator('#itemPanel-colors').is_visible()
        act('#itemTab-info')
        assert p.locator('#itemPanel-info').is_visible()
        assert not p.locator('.sample-overlay').is_visible()
        act('#itemTab-notes')
        assert p.locator('#saveItemNote').is_disabled()
        p.fill('#itemNote', '第一条笔记' + 'x' * 120)
        act('#itemTab-info')
        act('#itemTab-notes')
        assert p.input_value('#itemNote').startswith('第一条笔记')
        act('#saveItemNote')
        assert '第一条笔记' in p.inner_text('#itemHistory')
        assert not js('pinned(readingKey)')
        act('.study [data-act=pinItem]')
        act('[data-act=zoom]')
        act('[data-act=mode][data-id=pickColor]')
        p.focus('#photo')
        p.keyboard.press('Enter')
        p.wait_for_selector('#bridge [data-act=findHue]')
        snap('color', False)
        act('#take')
        color = p.inner_text('#popup .noteColors code')
        assert color.startswith('#')
        p.fill('#entryText', '取色笔记')
        act('#saveEntry')
        p.wait_for_function('!writing && !dirty')
        if not quick:
            act('[data-act=mode][data-id=crop]')
            act('#take')
            p.fill('#entryText', '取景笔记')
            act('#saveEntry')
            assert js("allNotes()[0].rect[2]<1")
            act('[data-act=mode][data-id=pickColor]')
            if not url.startswith('file:'):
                assert js("typeof colorIndex==='undefined' && typeof specimenColors==='undefined'")
            act('#bridge [data-act=findHue]')
            p.wait_for_selector('#popup .hueResult')
            assert js("ids.filter(k=>DB[k].src&&!colorIndex.pixels[k]&&!specimenColors.pixels[k])") == []
            assert js("Object.keys(specimenColors.pixels).every(k=>same(DB[k].fr,specimenColors.frame))")
            assert p.locator('.hueResult').count() == 3
            act('.hueResult')
            p.wait_for_function("view==='entry' && readingKey!=='wave' && !viewer.open && !popup.open")
        else:
            act('[data-act=closeViewer]')
            p.wait_for_function("!viewer.open")
        act('header [data-id=favorites]')
        p.wait_for_selector('.shelf-title')
        assert not p.locator('.workNav, .mix-editor, [data-id=works]').count()
        assert p.locator('.entryCard').count() == 1
        assert p.locator('.entryCard [data-act=writeEntry]').is_visible()
        assert not p.locator('.entryCard .memoLine').count()
        snap('favorites')
        p.reload()
        p.wait_for_selector('.entry canvas[data-ready=yes]')
        assert p.inner_text('.entry .noteColors code') == color
        assert '第一条笔记' in p.inner_text('#main')
        assert js('favoriteKeys()') == ['wave']
        snap('notes')
        print('PASS catalogue, reading, navigation, favorites, color and notes', width, flush=True)
        if not quick:
            act('[data-act=editObservation]')
            p.fill('#amend', '改好')
            act('[data-act=amended]')
            act('.entry [data-act=seeNote]')
            p.wait_for_selector('#popup canvas[data-ready=yes]')
            assert '改好' in p.inner_text('#popup')
            png('[data-act=exportNote]')
            act('#popup [data-act=closePopup]')
            act('[data-act=revisit]')
            act('[data-act=againCrop]')
            p.wait_for_selector('#cropResult')
            act('#confirmCrop')
            act('[data-act=logAgain]')
            act('#saveEntry')
            p.wait_for_function("view==='favorites'&&!writing&&!dirty")
            assert len(json.loads(download('main [data-act=backup]'))['notes']) == 4
        page('#palettes', '#palettes')
        assert not p.locator('.workNav, .saved-set, .note-list, .entryCard').count()
        assert p.locator('.mix-editor').is_visible()
        page('#favorites', '#favorites')
        assert p.locator('.entryCard').count() == 1
        assert not p.locator('.workNav, .mix-editor').count()
        page('#not-found', '#catalog')
        print('PASS independent editor and saved content', width, flush=True)
        assert not errors, errors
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
            if not args.quick and not args.base.startswith('file:'):
                storage(browser, args.base)
        finally:
            browser.close()
