"""Isolated Playwright checks for the exhibition, atelier, library and v1 migration."""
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
    tab.goto(url)
    tab.wait_for_selector('.oneLook')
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
        p.wait_for_selector('#desk')
        assert p.evaluate('saved.board') == DATA['board']
        assert p.evaluate('saved.drafts') == DATA['drafts']
        assert p.evaluate('liveWorks().length') == 1
        assert p.evaluate('readCache(storageKey).revision') == 4
        assert p.evaluate('readCache(storeName).legacy') == 7
    # Two stale edits to the same layer must both survive.
    a.evaluate("modal('test','')")
    b.evaluate("historyStep();saved.board[3].text='second';commit()")
    b.wait_for_function('!writing')
    a.evaluate("historyStep();saved.board[3].text='first';commit();popup.close()")
    a.wait_for_function('!writing && saved.board.length===5')
    a.reload()
    a.wait_for_selector('#desk')
    assert sorted(a.evaluate("saved.board.filter(t=>t.type==='text').map(t=>t.text)")) == ['first', 'second']
    b.evaluate("localStorage.setItem(storageKey, JSON.stringify({...readCache(storageKey),revision:10}))")
    a.wait_for_function('liveWorks().length===2')
    a.wait_for_function('!writing')
    a.reload()
    a.wait_for_selector('#desk')
    assert a.evaluate('liveWorks().length===2 && saved.board.length===5')
    ctx.close()
    ctx = browser.new_context()
    ctx.add_init_script("""Object.defineProperty(window,'indexedDB',{get(){throw Error('denied')}});
        Storage.prototype.setItem=()=>{throw Error('quota')}""")
    tab = ctx.new_page()
    tab.goto(url + '#board')
    tab.wait_for_selector('#saveNotice')
    tab.evaluate("addText('仍可导出')")
    with tab.expect_download() as download:
        tab.locator('[data-act=download]').click()
    assert Path(download.value.path()).stat().st_size > 3000
    ctx.close()
    print('PASS migration, stale edits, late v1 writer and denied storage', flush=True)


def reading(browser, url, width, height, deep, out):
    """Real clicks through both entrances, the encyclopedia and a new notebook."""
    ctx = browser.new_context(viewport={'width':width, 'height':height},
                              reduced_motion='reduce', accept_downloads=True)
    if url.startswith('file:'):
        ctx.route('http**', lambda route: route.abort())
    p = ctx.new_page()
    p.set_default_timeout(30000 if url.startswith('https:') else 12000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append([r.status, r.url[:120]]) if r.status >= 400 else None)
    js = p.evaluate

    def click(action, key=None):
        loc = '[data-act="' + action + '"]'
        if key is not None:
            loc += '[data-id="' + str(key) + '"]'
        p.locator(loc).first.click()

    def snap(topic):
        assert js('document.documentElement.scrollWidth<=innerWidth+1'), topic
        assert not errors, errors
        if out:
            p.screenshot(path=out / f'{width}-{topic}.png')

    p.goto(url)
    p.wait_for_selector('.oneLook')
    assert p.locator('header nav button').all_text_contents()==['逛展','藏品百科','创作室','我的手帐']
    assert not p.locator('header a').count()
    icon = p.locator('link[rel=icon]').get_attribute('href')
    assert 'guan.svg' in icon or icon.startswith('data:image/svg+xml')
    assert js("""ids.length===80 && ids.every(k=>shorts[k] && visitNote(k) &&
            allLinks.filter(([a,b])=>a===k||b===k).length<=1)""")
    assert js("new Set(ids.map(k=>DB[k].cat)).size===7")
    if deep:
        js('''()=>{for(const k of ids){
            readingKey=k;
            readEntry();
            if(!document.querySelector('.entryIntro')||document.querySelector('.reader h1').textContent!==DB[k].title
               ||document.documentElement.scrollWidth>innerWidth+1)throw Error('Broken entry '+k)
        } showOne()}''')
    assert js("featured.length===10 && lessonIds.every(k=>featured.includes(k)) && issues.length===8")
    for i in range(10):
        key = js("featured[featureIndex]")
        assert js('featureIndex') == i
        assert p.locator('.classroom').get_attribute('data-focus') == key
        click('duet')
        p.wait_for_function("document.querySelectorAll('.readingPair .loaded').length===2")
        assert js('issue') == (i if i < 8 else [0,7][i-8])
        assert p.locator('.readingPair .frame').nth(int(i>=8)).get_attribute('data-id') == key
        snap('pair'+str(i))
        click('solo')
        assert js('featureIndex') == i
        snap('single'+str(i))
        click('soloNext')
    assert js('featureIndex===0')
    click('home')
    click('visit','catalog')
    assert p.locator('#grid article').count()==80
    assert p.locator('.catalogTips a').count()==0
    click('filter','动物')
    assert p.locator('.catalogTips a').get_attribute('href').endswith('butterflies.html#book')
    click('read','morpho')
    assert p.locator('.reader a[href*="#gallery?id="]').count()==1
    click('visit','catalog')
    click('filter','植物')
    assert p.locator('.catalogTips a').count()==0
    click('read','fern')
    assert p.locator('h1').inner_text()=='铁线蕨'
    click('pinItem')
    click('visit','favorites')
    assert p.locator('.personalHint a').count()==0
    assert js("view==='favorites' && favoriteKeys().join()==='fern' && !listedWorks().length")
    click('read','fern')
    click('writeEntry')
    p.locator('#entryText').fill('PRIVATE-note')
    p.locator('#saveEntry').click()
    p.reload()
    p.wait_for_selector('.reader')
    click('visit','favorites')
    assert js("view==='records' && allNotes()[0].text==='PRIVATE-note'")
    assert 'PRIVATE' not in p.url
    snap('notebook')
    click('revisit')
    p.locator('.subject img').click()
    p.wait_for_selector('#confirmCrop:enabled')
    assert js("document.querySelector('#cropResult').width===560")
    snap('reframe')
    p.locator('#confirmCrop').click()
    p.wait_for_selector('#past .proof[data-ready]')
    click('visit','catalog')
    p.locator('#query').fill('柑橘凤蝶')
    link=p.locator('.specialRecords a').first.get_attribute('href')
    assert 'butterflies.html#book?id=' in link
    if deep and not url.startswith('file:'):
        gallery = ctx.new_page()
        gallery.goto(p.locator('.specialRecords a').first.evaluate('a=>a.href'))
        gallery.locator('.basket-add').first.click()
        click('visit','favorites')
        p.wait_for_function('document.querySelector("#basketSize").textContent.includes("1")')
        click('go','favorites')
        assert '柑橘凤蝶' in p.locator('.basketLinks').inner_text()
        with ctx.expect_page() as opened:
            p.locator('.personalHint a').click()
        basket=opened.value
        basket.wait_for_selector('#specimen-basket-dialog[open] .basket-specimen')
        assert basket.locator('.basket-specimen').count()==1
        basket.close()
        gallery.close()
        click('visit','catalog')
    p.locator('#query').fill('蝴蝶')
    assert p.locator('.specialRecords a').count() == 375
    p.locator('#query').fill('富士山')
    click('pick','wave')
    click('pick','fuji')
    click('assemble')
    p.wait_for_function("document.querySelectorAll('.readingPair .loaded').length===2")
    click('notes')
    p.wait_for_selector('#notes .frame.loaded')
    shortcuts=p.locator('.exercise .plain')
    assert shortcuts.nth(0).bounding_box()['y']+shortcuts.nth(0).bounding_box()['height']<=shortcuts.nth(1).bounding_box()['y']
    shortcuts.nth(1).scroll_into_view_if_needed()
    snap('exercise')
    p.locator('#thought').fill('云与浪')
    click('logPair')
    p.locator('#saveEntry').click()
    click('visit','favorites')
    assert js("view==='records' && allNotes()[0].pairRects.every(r=>r.length===4)")
    assert js("docImages(recordPreview(allNotes()[0])).join()==='wave,fuji'")
    click('seeNote')
    p.wait_for_selector('#popup canvas[data-ready]')
    snap('two-images')
    with p.expect_download() as exported:
        click('exportNote')
    data = Path(exported.value.path()).read_bytes()
    assert struct.unpack('>II', data[16:24]) == (2400,1650)
    click('visitPair')
    assert js("custom.join()==='wave,fuji'")
    click('pairBoard')
    p.wait_for_selector('#desk')
    old = js('work()')
    assert js("boardKeys().join()==='wave,fuji'")
    click('home')
    click('duet')
    click('notes')
    p.wait_for_selector('#notes .frame.loaded')
    click('pairBoard','detail')
    snap('choose-work')
    p.locator('#newPair').click()
    p.wait_for_selector('#desk')
    assert js('workId')!=old['id'] and js('id=>saved.works[id]',old['id'])==old
    assert js("boardKeys().join()==='wave,morpho'")
    click('newText')
    p.locator('#letter').fill('蓝有几层？')
    click('submitNote')
    assert js("saved.board.slice(0,2).every(t=>t.y+ph(t)/2<saved.board[2].y-ph(saved.board[2])/2)")
    snap('caption')
    click('visit','favorites')
    assert js("view==='works' && listedWorks().length===2")
    click('home')
    click('duet')
    click('pairBoard')
    p.locator('#appendPair').click()
    p.wait_for_selector('#desk')
    assert js("saved.board.length===5")
    click('undo')
    assert js("saved.board.length===3")
    click('home')
    click('duet')
    click('notes')
    click('inspire')
    p.wait_for_selector('#trial[data-ready]')
    assert js("studioKey===issues[0].trail[1]")
    if deep:
        other=ctx.new_page()
        other.goto(url+'#favorites')
        other.wait_for_selector('#main.favorites')
        click('home')
        click('pinItem','wave')
        other.wait_for_function("favoriteKeys().join()==='wave,fern'")
        other.locator('[data-act="pinItem"][data-id="fern"]').click()
        p.wait_for_function("favoriteKeys().join()==='wave'")
        other.close()
        click('visit','favorites')
        with p.expect_download() as archive:
            p.locator('.notebook [data-act="backup"]').click()
        stored=json.loads(Path(archive.value.path()).read_text())
        assert stored['favorites']['wave'] and not stored['favorites']['fern']
        assert len(stored['notes'])==2, len(stored['notes'])
        assert stored['works'][old['id']]==old, (old,stored['works'][old['id']])
        click('visit','catalog')
        click('read','shell')
        click('zoom','shell')
        click('mode','pickColor')
        js("lens.picks=[{hex:'#FFFFFF',x:.61,y:.43}];colorList()")
        click('findHue')
        p.wait_for_selector('.hueResult')
        snap('white')
        assert js("""Array.from(document.querySelectorAll('.hueResult canvas')).every(c=>{
            const t=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
            let n=0;
            for(let i=0;i<t.length;i+=4)if(Math.min(t[i],t[i+1],t[i+2])<242)n++;
            return n>c.width*c.height*.15})""")
        click('match',0)
        click('notes')
        assert js("active().ids.every((k,i)=>same(active().clues[i][0],matchPair[k].fr))")
        assert p.locator('.readingPair .selectedHex').count()==2
        p.wait_for_function("document.querySelectorAll('#notes .frame.loaded').length===2")
        snap('whitePair')
    assert not errors, errors
    ctx.close()
    print('PASS ten lessons, eight themes, reading, notes, pairing, and safe collage destinations',width,flush=True)



def journey(browser, url, width, height, deep, out):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, has_touch=width < 760,
                              reduced_motion='reduce', accept_downloads=True)
    p = ctx.new_page()
    p.set_default_timeout(12000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append(r.status) if r.status >= 400 else None)
    if url.startswith('file:'):
        if browser.browser_type.name == 'webkit':
            ctx.route('http**', lambda route: route.abort())
        else:
            ctx.set_offline(True)
    js = p.evaluate

    def click(action, key=None):
        selector = '[data-act="' + action + '"]'
        if key is not None:
            selector += '[data-id="' + str(key) + '"]'
        p.locator(selector).first.click()

    def snap(name):
        assert not errors, errors
        assert js('document.documentElement.scrollWidth<=innerWidth+1'), name
        if out:
            p.screenshot(path=out / (str(width) + '-' + name + '.png'), full_page=True)

    def trial():
        p.wait_for_selector('#trial[data-ready]')

    def demo():
        click('switchMode', 'demo')
        p.wait_for_selector('#playground canvas[data-ready]')

    p.goto(url + '#exhibit?n=3')
    p.wait_for_selector('.readingPair .loaded')
    snap('pair')
    assert js('ids.length') == 80
    assert js('new Set(issues.flatMap(x=>[...x.ids,x.trail[1]])).size') == 24
    assert js('ids.filter(k=>methodFor(k)).length') == 24
    assert js("ids.every(k=>DB[k].license.includes('CC0')&&DB[k].proof&&DB[k].original)")
    assert js("methodsList.every(id=>methods[id].ideas.length===3&&methodFor(methods[id].k)===id&&methodFor(issues[methods[id].issue].trail[1])===id)")
    click('continueLook')
    assert '莲花和鸟' not in p.locator('main').inner_text()
    snap('third')
    click('thirdStudio')
    trial()
    snap('trial')
    click('chooseFrame', 1)
    first, second = js('draft.frames')
    click('studioCrop')
    p.locator('#zoomCrop').focus()
    p.keyboard.press('ArrowRight')
    p.locator('#confirmCrop').click()
    assert js('draft.frames[0]') == first and js('draft.frames[1]') != second
    click('exchange')
    assert js('draft.frames[1]') == first
    p.locator('#myLine').fill('PRIVATE-这是只有本机才能看见的一行字')
    prev = js('[draft.frames,draft.text,draft.ink,draft.samples]')
    for mode in ['demo', 'ideas', 'try', 'ideas', 'demo', 'try']:
        click('switchMode', mode)
        assert js('[draft.frames,draft.text,draft.ink,draft.samples]') == prev
    assert js('!saved.board.length && !allNotes().length')
    demo()
    snap('demo')
    click('previewBorrow')
    p.locator('#useRecipe').click()
    assert js('draft.borrowed')
    click('undoBorrow')
    assert not js('draft.borrowed')
    click('logStudio')
    p.locator('#saveEntry').click()
    snapshot = js('allNotes()[0].doc')
    assert 'PRIVATE-' not in p.url
    p.reload()
    trial()
    assert js('[draft.frames,draft.text,draft.ink,draft.samples]') == prev
    demo()
    click('copyDemo')
    one = js('work()')
    assert js("listedWorks().length===1 && listedWorks()[0].id===workId")
    assert js("same(work().layers.map(({uid,...l})=>l),template('frame').layers)")
    click('resumeStudio')
    click('copyDemo')
    two = js('work()')
    assert one['id'] != two['id']
    assert not {t['uid'] for t in one['layers']} & {t['uid'] for t in two['layers']}
    click('layer', 0)
    click('replacePhoto')
    p.locator('#sourceKey').select_option('moon')
    p.locator('#confirmCrop').click()
    assert js('Math.abs(ph(saved.board[0])-573)<.01 && saved.board[0].k==="moon"')
    click('undo')
    assert js('work().layers') == two['layers']
    click('redo')
    click('logWork')
    p.locator('#saveEntry').click()
    assert js('allNotes().length') == 2
    click('go', 'works')
    snap('works')
    click('trashWork', two['id'])
    click('deleteWork', two['id'])
    click('go', 'records')
    assert js('allNotes().length') == 2
    assert js('allNotes()[1].doc') == snapshot
    assert js('allNotes()[0].doc.layers[0].k') == 'moon'
    snap('notes')
    click('revisit', js('allNotes()[1].id'))
    assert 'PRIVATE-' not in p.locator('main').inner_text()
    click('againCrop')
    p.locator('#confirmCrop').click()
    assert 'PRIVATE-' in p.locator('#past').inner_text()
    click('logAgain')
    p.locator('#saveEntry').click()
    assert js('allNotes().length') == 3
    click('go', 'works')
    p.locator('.bin summary').click()
    click('restoreWork', two['id'])
    click('openWork', one['id'])
    assert js('saved.board') == one['layers']
    print('PASS frames, mode changes, reuse, replacement, archive and revisit', width, flush=True)
    click('visit', 'create')
    p.wait_for_function("document.querySelectorAll('.studioIndex canvas[data-ready]').length===8")
    snap('folio')
    click('openStudy','scale')
    p.wait_for_selector('#playground canvas[data-ready]')
    assert js("methodId==='scale'&&studioOrigin===5&&draft.mode==='demo'")
    for key, slug in [('pin', 'weight'), ('shell', 'rhythm'), ('lotus', 'frame'),
                      ('fuji','scale'),('maple','turn'),('lilies','space'),('lamp','light'),('bird','gaze')]:
        p.goto(url + '#studio?piece=' + key + '&method=' + slug + '&mode=demo')
        p.wait_for_selector('#playground canvas[data-ready]')
        assert js('studioKey') == key
        snap(slug)
        if width < 740:
            assert p.locator('.inspectEdition').bounding_box()['y'] < height*.68
        if slug=='scale':
            click('largeEdition')
            p.wait_for_selector('.editionWindow canvas[data-ready]')
            p.locator('.editionWindow button').click()
            assert js("document.querySelector('.editionWindow').scrollWidth>document.querySelector('.editionWindow').clientWidth")
            p.keyboard.press('Escape')
        assert js('boardKeys(template(methodId)).every(k=>DB[k].proof)')
        native = js("document.querySelector('#playground canvas').toDataURL('image/jpeg',.2)")
        assert p.locator('.demoSource').count() == len(js('boardKeys(template(methodId))'))
        click('alternate')
        p.wait_for_selector('#playground canvas[data-ready]')
        assert js("document.querySelector('#playground canvas').toDataURL('image/jpeg',.2)") != native
        click('alternate')
        click('switchMode', 'ideas')
        assert p.locator('.ideas article').count() == 3
        click('switchMode', 'try')
        trial()
        if slug in ['turn','scale','space','light','gaze']:
            click('studyStop',js('methods[methodId].stops.at(-1)[1]'))
            assert js('fieldAmount(methodId,draft)===methods[methodId].preset')
            click('studyStop',js('methods[methodId].stops[1][1]'))
        before = js('captureRecipe(methodId,draft)')
        demo()
        click('previewBorrow')
        p.locator('#useRecipe').click()
        trial()
        assert js("same(captureRecipe(methodId,draft),demoRecipe(methodId))")
        click('undoBorrow')
        assert js('captureRecipe(methodId,draft)') == before
        demo()
        click('copyDemo')
        p.wait_for_function('docImages(work()).every(k=>images[k]?.naturalWidth)')
        assert js('same(template(methodId).layers, saved.board.map(({uid,...t})=>t))')
        assert js("saved.board.every(t=>t.x-t.w/2>=-.1&&t.x+t.w/2<=BW+.1 &&t.y-ph(t)/2>=-.1 && t.y+ph(t)/2<=BH+.1)")
        if slug == 'rhythm':
            assert js("""()=>{let a=saved.board.slice(0,4),g=a.slice(1).map((t,i)=>t.x-a[i].x-t.w);
             return g[0]>30&&Math.abs(g[2]-4*g[0])<.01&&Math.abs(g[1]-2*g[0])<.01}""")
        if slug == 'weight':
            assert js('same(saved.board.filter(t=>t.weights).map(t=>t.weights),[[1,3,6],[6,3,1]])')
            click('layer', 0)
            click('paletteEdit')
            p.locator('#evenColors').click()
            p.locator('#applyPalette').click()
            assert js('same(saved.board[0].weights,[1,1,1])')
            click('undo')
            click('deselect')
        snap(slug + '-board')
        before_borrow = js('snapshot()')
        click('onBoardBorrow')
        click('chooseBorrow', slug)
        assert not p.locator('#applyChanges').is_disabled(), (slug,p.locator('#planHint').inner_text())
        p.locator('#applyChanges').click()
        assert js("work().credits.some(s=>s.includes('借用'))")
        click('undo')
        assert js('snapshot()') == before_borrow
        with p.expect_download() as image:
            click('download')
        data = Path(image.value.path()).read_bytes()
        assert struct.unpack('>II', data[16:24]) == (2400, 1650)
        if out:
            (out / (slug + '-export.png')).write_bytes(data)
        with p.expect_download() as text:
            click('exportCredits')
        credits = Path(text.value.path()).read_text()
        assert 'CC0' in credits and js('work().title') in credits
        assert all(number in credits for number in js('boardKeys().map(k=>DB[k].number)')),slug
        if out:
            (out / (slug + '-sources.txt')).write_text(credits)
        print('PASS demo, alternate, layers, borrow, undo, source export', slug, flush=True)
    # A demo saved through an observation carries the version that was visible.
    p.goto(url+'#studio?piece=shell&method=rhythm&mode=demo&n=2')
    p.wait_for_selector('#playground canvas[data-ready]')
    for kind, expected in [('demo',[1,2,4]), ('alternate',[1,1,1])]:
        if kind=='alternate':
            click('alternate')
        click('logStudio')
        p.locator('#saveEntry').click()
        click('visit', 'favorites')
        click('go', 'records')
        click('seeNote',js('allNotes()[0].id'))
        click('restoreSnapshot')
        assert js('verifiedStudy(work()).kind')==kind
        assert js('verifiedStudy(work()).recipe.steps')==expected
        click('reuseStudy')
        p.wait_for_selector('#useTransfer:enabled')
        assert ' ∶ '.join(map(str,expected)) in p.locator('.fromStudy').inner_text()
        p.keyboard.press('Escape')
        click('resumeStudio')
        p.wait_for_selector('#playground canvas[data-ready]')
        assert js('draft.alt')==(kind=='alternate')
    click('visit', 'create')
    click('openStudy','rhythm')
    p.wait_for_selector('#playground canvas[data-ready]')
    assert not js('draft.alt')
    print('PASS original and alternate observation snapshots', flush=True)
    # An existing fern trial and the trial that donates its rhythm must both survive.
    def gap(i, value):
        p.locator('#gap'+str(i)).focus()
        p.keyboard.press('Home')
        for _ in range(value-1):
            p.keyboard.press('ArrowRight')

    p.goto(url+'#studio?piece=fern&method=rhythm&n=2')
    trial()
    gap(0, 4)
    p.locator('#myLine').fill('PRIVATE-fern')
    p.goto(url+'#studio?piece=shell&method=rhythm&n=2')
    trial()
    gap(1,3)
    gap(2,5)
    p.locator('#myLine').fill('PRIVATE-rhythm')
    click('switchMode','ideas')
    assert all(v in p.locator('.ideas').inner_text() for v in ['5 行','3 秒','1 ∶ 3 ∶ 5'])
    snap('follow')
    click('choosePiece')
    p.wait_for_selector('#useTransfer:enabled')
    assert p.locator('#sourceKey').input_value()=='fern'
    assert '4 ∶ 1 ∶ 1' in p.locator('.transferPair').inner_text()
    p.locator('#carryWords').check()
    p.locator('#carryInk').check()
    snap('transfer')
    p.keyboard.press('Escape')
    assert js("studioKey==='shell'&&draft.text==='PRIVATE-rhythm'&&draft.mode==='ideas'")
    click('switchMode','try')
    click('passMethod')
    p.locator('#carryWords').check()
    p.locator('#useTransfer').click()
    trial()
    ref=js("studyId")
    assert ref and ref not in p.url and 'PRIVATE' not in p.url
    assert js("studioKey==='fern' && same(draft.steps,[1,3,5]) && draft.text==='PRIVATE-rhythm'")
    p.reload()
    trial()
    assert js('studyId')==ref
    click('undoBorrow')
    assert js("same(draft.steps,[4,1,1])&&draft.text==='PRIVATE-fern'")
    p.go_back()
    trial()
    assert js("studioKey==='shell' && !studyId && same(draft.steps,[1,3,5])")
    click('choosePiece')
    p.locator('#openTarget').click()
    trial()
    assert js("!studyId&&studioKey==='fern'&&same(draft.steps,[4,1,1])")
    p.go_back()
    trial()
    click('passMethod')
    p.locator('#carryWords').check()
    p.locator('#carryInk').check()
    p.locator('#useTransfer').click()
    trial()
    p.locator('#myLine').fill('PRIVATE-manual')
    p.locator('#ink').evaluate("(el)=>{el.value='#abcdef';el.dispatchEvent(new Event('input'))}")
    click('undoBorrow')
    assert js("draft.text==='PRIVATE-manual'&&draft.ink==='#abcdef'&&same(draft.steps,[4,1,1])")
    p.go_back()
    trial()
    click('saveTrial')
    saved_id = js('workId')
    click('layer', 1)
    p.locator('#angle').focus()
    p.keyboard.press('ArrowLeft')
    assert js("work().layers[1].deg===-1")
    click('reuseStudy')
    p.wait_for_selector('#useTransfer:enabled')
    assert '保存时的试做' in p.locator('.fromStudy').inner_text()
    p.locator('#useTransfer').click()
    trial()
    assert js("studioKey==='fern'&&draft.text==='PRIVATE-fern'&&same(draft.steps,[1,3,5])")
    assert js('saved.works[workId].layers[1].deg===-1')
    p.go_back()
    p.wait_for_selector('#desk')
    assert js('workId')==saved_id
    js("()=>{const d=copyState(work());delete d.study.recipe; if(verifiedStudy(d))throw Error('missing recipe')}")
    click('resumeStudio')
    trial()
    gap(0,6)
    click('visit', 'create')
    click('go', 'board')
    click('reuseStudy')
    p.wait_for_selector('#useTransfer:enabled')
    assert '1 ∶ 3 ∶ 5' in p.locator('.fromStudy').inner_text()
    p.keyboard.press('Escape')
    click('resumeStudio')
    trial()
    assert js("draft.text==='PRIVATE-rhythm'&&same(draft.steps,[1,3,5])&&studyId!==workId")
    print('PASS independent trial, transfer cancel/confirm/back/reload/undo, frozen values', width,flush=True)
    p.goto(url+'#studio?piece=pin&method=weight')
    trial()
    p.locator('[data-weight="0"]').fill('8')
    p.locator('[data-weight="1"]').fill('2')
    click('choosePiece')
    p.wait_for_selector('#useTransfer:enabled')
    swatches=p.locator('.toneMap select')
    swatches.nth(0).select_option('1')
    assert p.locator('#useTransfer').is_disabled()
    swatches.nth(1).select_option('0')
    snap('tones')
    p.locator('#useTransfer').click()
    trial()
    assert js("same(draft.weights,[2,8,1])&&studioKey==='wave'&&draft.samples.length===3")
    click('undoBorrow')
    assert js("same(draft.weights,[1,1,1])")
    for key in ['moon', 'cup', 'ginkgo']:
        p.goto(url + '#catalog')
        p.wait_for_selector('.entryGrid')
        click('read', key)
        click('zoom', key)
        click('inspireLens')
        trial()
        demo()
        click('switchMode', 'ideas')
        click('switchMode', 'try')
        assert js('studioKey') == key
    if deep:
        # The old short sentence must stay private in another browser.
        guest = browser.new_page()
        guest.goto(url + '#revisit')
        guest.wait_for_selector('.workNav')
        assert 'PRIVATE-' not in guest.locator('body').inner_text()
        assert guest.evaluate('allNotes().length===0')
        guest.close()
        for days in (0, 1, 7):
            js('d=>{allNotes().forEach(n=>n.time=Date.now()-d*86400000);actions.home()}', days)
            assert p.locator('#returnInvite').count() == (1 if days == 7 else 0)
        click('later')
        p.goto(url + '#observe?n=2')
        p.wait_for_selector('.singleStudy')
        click('thirdStudio')
        trial()
        assert js("studioKey==='fern'&&methodId==='rhythm'")
        p.locator('#myLine').fill('日光落在叶上')
        click('saveTrial')
        fern = js('workId')
        p.goto(url + '#studio?piece=pin&method=weight')
        trial()
        p.locator('#myLine').fill('蓝到极致的地方，像海浪落下之前的那一瞬间')
        assert js("textLayout(template('weight',draft).layers[2]).rows.length>1")
        click('saveTrial')
        assert js("work().title==='蓝到极致的地方 · 试做'")
        click('go','works')
        click('openWork',fern)
        click('resumeStudio')
        trial()
        assert js("draft.text==='日光落在叶上'&&studioKey==='fern'")
        for key in js('ids'):
            p.goto(url + '#studio?piece=' + key)
            p.wait_for_function('k=>studioKey===k && document.querySelector("#trial[data-ready]")', arg=key)
            assert js('draft.k===studioKey && template(methodId,draft).layers.every(t=>!t.k||t.k===studioKey)')
            assert js('document.documentElement.scrollWidth<=innerWidth+1'), key
        print('PASS all 80 studio entries', flush=True)
        for slug in ('frame','scale','turn','space','light','gaze'):
            p.goto(url+'#studio?piece=moon&method='+slug)
            p.wait_for_function('s=>methodId===s && document.querySelector("#trial[data-ready]")',arg=slug)
            p.locator('#fieldLevel').focus()
            p.keyboard.press('End')
            recipe=js('captureRecipe(methodId,draft)')
            click('choosePiece')
            p.locator('#sourceKey').select_option('cup')
            p.locator('#useTransfer').click()
            trial()
            assert js("studioKey==='cup'&&studyId!==null")
            assert js('captureRecipe(methodId,draft)')==recipe,slug
            click('undoBorrow')
        p.goto(url+'#studio?piece=fuji&method=scale&n=6')
        trial()
        click('swapPhoto')
        p.locator('#sourceKey').select_option('silver')
        p.locator('#confirmCrop').click()
        trial()
        click('saveTrial')
        assert js('boardKeys()')==['fuji','silver']
        print('PASS all eight transfers and custom companion sources',flush=True)
    assert not errors, errors
    ctx.close()
    print('PASS layered editions, export and general materials', width, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', default='http://127.0.0.1:8756/')
    parser.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
    parser.add_argument('--size', default='1440x950')
    parser.add_argument('--reading-only', action='store_true')
    parser.add_argument('--deep', action='store_true')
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
            reading(browser, args.base, *map(int, args.size.split('x')), args.deep, args.out)
            if args.reading_only:
                raise SystemExit(0)
            if args.deep and args.base.startswith('http://127.0.0.1'):
                migration(browser, args.base)
            journey(browser, args.base, *map(int, args.size.split('x')), args.deep, args.out)
        finally:
            browser.close()
