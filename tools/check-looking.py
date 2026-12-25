"""Browser regression checks for the catalogue, private notebook and legacy links."""
import argparse
import json
import os
from pathlib import Path
import struct

from playwright.sync_api import sync_playwright

KEY = 'onlooking.desk.v1'
DATA = {
    'revision': 7,
    'board': [
        dict(uid='pic', type='image', k='lotus', book='lotus', x=400, y=310, w=350,
             deg=-18, rect=[.21, .3, .49, .5]),
        dict(uid='set', type='palette', k='morpho', colors=['#123456', '#fffabc'],
             samples=[dict(x=.33, y=.45, hex='#123456'), dict(x=.56, y=.34, hex='#fffabc')],
             x=930, y=210, w=310, deg=0),
        dict(uid='line', type='outline', k='morpho', x=700, y=623, w=250, deg=32),
        dict(uid='word', type='text', text='私人的画板', color='#122332', len=7,
             x=390, y=695, w=250, deg=0)
    ],
    'drafts': {'wave-morpho': '未提交的私密短句'}
}


def migration(browser, url):
    ctx = browser.new_context()
    tab = ctx.new_page()
    tab.goto(url + '#catalog')
    tab.wait_for_selector('#query')
    tab.evaluate("""async ([key,old])=>{
      const db=await openDB(key);
      await new Promise((resolve,reject)=>{
        const t=db.transaction('desk','readwrite');
        t.oncomplete=resolve;t.onabort=reject;t.objectStore('desk').put(old,'current')
      });
      db.close();
      localStorage.removeItem(storeName);
      storeDB.close();
      await new Promise(r=>{indexedDB.deleteDatabase(storeName).onsuccess=r});
      localStorage.setItem(key,JSON.stringify({...old,revision:4,board:[]}))
    }""", [KEY, DATA])
    tab.close()
    a, b = ctx.new_page(), ctx.new_page()
    for p in (a, b):
        p.goto(url + '#board', wait_until='commit')
    for p in (a, b):
        p.wait_for_selector('.workCard')
        assert p.evaluate('saved.works.first.layers') == DATA['board']
        assert p.evaluate('saved.drafts') == DATA['drafts']
        assert p.evaluate('liveWorks().length') == 1
        assert p.evaluate('readCache(storageKey).revision') == 4
        assert p.evaluate('readCache(storeName).legacy') == 7
    # Save separate notes in tabs that started with the same storage snapshot.
    a.evaluate("modal('test','')")
    b.evaluate("saveObservation({k:'wave',title:'b',text:'second'})")
    b.wait_for_function('!writing && !dirty')
    a.evaluate("saveObservation({k:'maple',title:'a',text:'first'});popup.close()")
    a.wait_for_function('!writing && !dirty && allNotes().length===2')
    a.reload()
    a.wait_for_selector('.workCard')
    assert sorted(a.evaluate('allNotes().map(t=>t.text)')) == ['first', 'second']
    b.evaluate("localStorage.setItem(storageKey, JSON.stringify({...readCache(storageKey),revision:10}))")
    a.wait_for_function('liveWorks().length===2 && !writing && !dirty')
    a.reload()
    a.wait_for_selector('.workCard')
    assert a.evaluate('liveWorks().length===2 && saved.works.first.layers.length===4')
    ctx.close()
    ctx = browser.new_context()
    ctx.add_init_script("""Object.defineProperty(window,'indexedDB',{get(){throw Error('denied')}});
        Storage.prototype.setItem=()=>{throw Error('quota')}""")
    tab = ctx.new_page()
    tab.goto(url + '#entry?piece=wave')
    tab.wait_for_selector('#saveNotice')
    tab.evaluate("saveObservation({k:'wave',title:'临时',text:'仍可导出'})")
    with tab.expect_download() as download:
        tab.locator('#saveNotice [data-act=backup]').click()
    assert '仍可导出' in download.value.path().read_text()
    ctx.close()
    print('PASS concurrent notes, old IndexedDB, late v1 writer and denied storage', flush=True)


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
        p.wait_for_selector('.wall .frame-link')
        assert p.locator('.site-tools button').all_text_contents() == ['全部藏品', '找配色', '我的收藏']
        assert not p.locator('#book-link, .basket-open, .palette-open').count()
        snap('wall')
        act('.site-tools [data-id=catalog]')
        p.wait_for_selector('#grid .entryCard')
        assert p.locator('#grid .entryCard').count() == 900
        assert js('specimenKeys.size') == 377
        assert js('ids.filter(k=>DB[k].src).length') == 898
        assert js('new Set(ids.map(k=>DB[k].hall||k)).size') == 900
        assert js('ids.filter(k=>DB[k].hall && DB[k].cat!=="动物")') == []
        assert js("ids.filter(k=>DB[k].src&&!colorIndex.pixels[k]&&!specimenColors.pixels[k])") == []
        assert js("window.MUSEUM_DATA.records.every(r=>DB[specimenKeys.get(r.id)].archive===r)")
        assert p.inner_text('#total') == '共 900 件'
        assert not js("['逛展','创作室','对照看'].some(t=>document.body.innerText.includes(t))")
        p.wait_for_function('Array.from(document.querySelectorAll("#grid img")).slice(0,4).every(i=>i.complete && i.naturalWidth)')
        snap('home')
        assert '445' in p.inner_text('#recentLink')
        assert js("new Set(ids.slice(0,16).map(k=>DB[k].cat)).size") == 7
        assert js("ids.slice(-24).filter(k=>!DB[k].hall).length") >= 12
        act('#recentLink')
        assert p.locator('#grid .entryCard').count() == 445
        assert js("matches().every(k=>DB[k].license==='CC0 1.0' && DB[k].added && !DB[k].hall)")
        assert 'new=1' in p.url
        if not quick:
            act('.catList [data-id="动物"]')
            assert p.locator('.animalTypes [data-id="蝴蝶"]').is_disabled()
            p.fill('#query', 'EO400981')
            act('.cardThumb')
            act('.image-sources summary')
            assert 'media.usage.access = CC0' in p.inner_text('.image-sources')
            assert p.locator('.image-sources a[href*="/edan/nmnheducation/"]').count() >= 1
            snap('licensed')
            p.go_back()
            p.wait_for_function("$('#query')?.value==='EO400981' && recentOnly")
            p.fill('#query', '')
        act('.catList [data-id="织物"]')
        assert p.locator('.entryCard').count() == 73
        if not quick:
            for cat, count in [('绘画',73), ('工艺',67), ('摄影',69), ('矿物',53), ('植物',52), ('动物',58)]:
                act(f'.catList [data-id="{cat}"]')
                assert p.locator('.entryCard').count() == count
                assert js('matches().every(k=>DB[k].cat===filter && isRecent(k))')
        act('.catList [data-id="绘画"]')
        p.fill('#query', '梵高 1947.209')
        assert p.locator('.entryCard').count() == 1
        act('.cardThumb')
        p.wait_for_function("$('.sample img')?.naturalWidth > 0")
        assert '修路工' in p.inner_text('h1')
        assert 'CC0 1.0' in p.inner_text('.image-sources summary')
        act('.image-sources summary')
        assert 'Vincent van Gogh' in p.inner_text('.image-sources')
        assert 'share_license_status = CC0' in p.inner_text('.image-sources')
        assert js("$('.image-sources a').href===DB[readingKey].url")
        snap('acquisition')
        act('[data-act=returnToList]')
        assert js("recentOnly && query==='梵高 1947.209' && matches().length===1")
        p.fill('#query', '')
        act('#recentLink')
        assert p.locator('.entryCard').count() == 100
        act('.catList [data-id="动物"]')
        act('.animalTypes [data-id="蝴蝶"]')
        assert p.locator('#grid .entryCard').count() == 377
        assert p.locator('#grid .entryCard img').count() == 375
        assert p.locator('.back-wall').get_attribute('href').startswith('#gallery')
        p.wait_for_function('Array.from(document.querySelectorAll("#grid img")).slice(0,4).every(i=>i.complete && i.naturalWidth)')
        snap('butterflies')
        act('.animalTypes [data-id="其他动物"]')
        assert p.locator('.entryCard').count() == 68
        act('.catList [data-id="动物"]')
        assert p.locator('.entryCard').count() == 445
        p.fill('#query', '蝴蝶')
        assert p.locator('.entryCard').count() == 377
        assert js("matches().every(k=>!!DB[k].hall)")
        p.fill('#query', '柑橘凤蝶')
        assert p.locator('.entryCard').count() == 1
        assert p.locator('[data-act=shuffle]').is_enabled()
        act('[data-act=shuffle]')
        p.wait_for_selector('.study')
        assert p.inner_text('h1') == '柑橘凤蝶'
        assert not p.locator('[data-act=stepRead]:visible').count()
        assert 'EO401045' in p.inner_text('.study')
        assert p.locator('.viewtabs [data-view="1"]').count()==1
        p.wait_for_function("$('.sample img').complete && $('.sample img').naturalWidth")
        snap('butterfly')
        p.go_back()
        p.wait_for_function("$('#query')?.value==='柑橘凤蝶'")
        act('.catList [data-id=全部]')
        p.fill('#query','')
        assert p.locator('.entryCard').count() == 900
        if not quick:
            # Compare the inventory in both catalogues, including shared entries and link-only photos.
            assert js("""()=>ids.filter(k=>{
                const d=DB[k];
                return !d.url || !d.license || !d.number || !d.credit ||
                  (d.hall ? (d.archive.id!==d.hall || !!d.src!==d.archive.photos[0].hasImage ||
                    d.license!==d.archive.photos[0].license) : (!d.src || !d.sub || !d.material || !d.sourceTitle ||
                    (!d.added && (!shorts[k] || !visitNote(k))))) ||
                  (d.src && (!d.thumb || !d.width || !d.height));
            })""") == []
            for cat in js('categories.slice(1)'):
                act(f'.catList .catButton[data-id="{cat}"]')
                assert js('matches().length>0 && matches().every(k=>DB[k].cat===filter)')
            act('.catList [data-id="全部"]')
            for term, count in [('蝴蝶',378),('蝴蝶标本',377),('新入藏',70),('凤蝶科',66),('蝴蝶 雄性',31),
                                ('eo401045',1), ('Morpho didius',1), ('蝴蝶 CC BY-SA',80)]:
                p.fill('#query',term)
                assert p.locator('.entryCard').count()==count, (term,p.inner_text('#total'))
            # The general search also finds the butterfly-decorated porcelain box.
            p.fill('#query','蝴蝶')
            assert js("matches().filter(k=>!DB[k].hall)") == ['butterflyBox']
            assert p.locator('#recentLink').is_hidden()
            p.fill('#query','Papilionidae')
            act('.entryCard .cardThumb')
            act('[data-act=stepRead][data-id="1"]')
            assert js('DB[readingKey].archive.family')=='Papilionidae'
            act('.site-tools [data-id=catalog]')
            p.fill('#query','TMIN0850')
            act('.cardThumb')
            assert p.locator('.restricted a').count() == 1
            assert p.locator('[data-act=zoom]').count() == 0
            assert 'CC BY-NC' in p.inner_text('.image-sources summary')
            snap('source-only')
            act('.site-tools [data-id=catalog]')
            p.fill('#query', '不存在的名称')
            assert p.locator('[data-act=shuffle]').is_disabled()
            act('[data-act=resetCatalog]')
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
        p.wait_for_function("$('#query')?.value===DB.wave.number")
        act('[data-act=shuffle]')
        p.wait_for_selector('.study')
        act('.study [data-act=pinItem]')
        act('.study [data-act=writeEntry]')
        p.fill('#entryText', '第一条笔记' + 'x' * 120)
        act('#saveEntry')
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
            act('#bridge [data-act=findHue]')
            p.wait_for_selector('#popup .hueResult')
            assert p.locator('.hueResult').count() == 3
            act('.hueResult')
            p.wait_for_function("view==='entry' && readingKey!=='wave' && !viewer.open && !popup.open")
        else:
            act('[data-act=closeViewer]')
            p.wait_for_function("!viewer.open")
        act('header [data-id=favorites]')
        p.wait_for_selector('.workNav')
        assert not p.locator('.workNav [data-id=works]').count()
        act('.workNav [data-id=favorites]')
        assert p.locator('.entryCard').count() == 1
        assert js("$('.memoLine').clientWidth <= $('.entryCard').clientWidth")
        assert js("$('.memoLine').clientHeight <= 3 * parseFloat(getComputedStyle($('.memoLine')).fontSize)+1")
        snap('favorites')
        act('.workNav [data-id=records]')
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
            act('[data-act=seeNote]')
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
            p.wait_for_function("view==='records'&&!writing&&!dirty")
            assert len(json.loads(download('main [data-act=backup]'))['notes']) == 4
        for h in ('#discover','#explore','#create','#cutout','#studio','#show','#not-found'):
            page(h, js('MuseumHall.galleryFragment()'))
        for h in ('#lesson?piece=pitcher','#studio?piece=pitcher','#sketch?piece=pitcher',
                  '#pair?left=pitcher&right=moon','#exhibit?n=7'):
            page(h, '#study?id=pitcher&photo=1&hall=cabinet')
        page('#board','#favorites')
        page('#works','#favorites')
        print('PASS retired links', width, flush=True)
        if not quick:
            js("""([key,data])=>{localStorage.setItem(key,JSON.stringify(data))}""",[KEY, DATA])
            p.reload()
            p.wait_for_selector('.workNav [data-id=works]')
            act('.workNav [data-id=works]')
            p.wait_for_selector('.little[data-ready=yes]')
            assert js('saved.drafts') == DATA['drafts']
            assert js('saved.works.first.layers') == DATA['board']
            act('[data-act=openWork]')
            p.wait_for_selector('#popup canvas[data-ready=yes]')
            snap('archive')
            png('[data-act=exportWork]')
            assert json.loads(download('[data-act=workData]'))['layers'] == DATA['board']
            act('#popup [data-act=closePopup]')
            act('[data-act=trashWork]')
            act('[data-act=deleteWork]')
            act('.bin summary')
            act('[data-act=restoreWork]')
            p.wait_for_selector('.little[data-ready=yes]')
            assert js('saved.works.first.layers') == DATA['board']
            assert js('readCache(storageKey)') == DATA
            page('#board', '#works')
            print('PASS archive, PNG, backup, deletion recovery and v1 migration', width, flush=True)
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
                migration(browser, args.base)
        finally:
            browser.close()
