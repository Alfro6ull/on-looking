'use strict';
let readingKey = 'wave';
const basketKey = 'butterfly-museum-specimen-basket-v1';
function basketRecords() {
  const records = readCache(basketKey);
  return Array.isArray(records) ? records : [];
}
function basketKeys() {
  return new Set(
    basketRecords()
      .map((r) => specimenKeys.get(r?.id) || (ids.includes(r?.id) ? r.id : null))
      .filter(Boolean)
  );
}
let basketPins = basketKeys();
function pinned(k) {
  return Boolean(saved.favorites[k] || basketPins.has(k));
}
function favoriteKeys() {
  return ids.filter(pinned).sort((a, b) => (saved.favorites[b] || 0) - (saved.favorites[a] || 0));
}
function refreshFavorites() {
  if (view === 'favorites') return showFavorites();
  for (const el of $$('[data-act="pinItem"]', main)) paintFavorite(el, el.dataset.id);
}
function paintFavorite(el, k) {
  const on = pinned(k);
  el.setAttribute('aria-pressed', String(on));
  el.setAttribute('aria-label', (on ? '取消收藏' : '收藏') + DB[k].title);
  el.title = on ? '取消收藏' : '收藏';
  el.innerHTML =
    icon(on ? 'check' : 'book') + (el.classList.contains('icon') ? '' : on ? '已收藏' : '收藏');
}
const museumHref = 'butterflies.html#book';
const visitNote = (k) => observations[k] || DB[k].observe;
const observations = {
  wave: '顺着浪尖朝右看，远处富士山的轮廓也在近处的白浪里出现了一次。',
  morpho: '找出一根从翅根伸向边缘的暗线，看看它两边的蓝有没有变化。',
  wheat: '让视线沿着麦田的上沿走。走到右边时，柏树把这条横线截在了哪里？',
  shell: '从最小的螺室向外数，看看哪一处的间隔开始明显变大。',
  lotus: '用手遮住大片的红，再放开。小鸟的分量跟着变了吗？',
  ginkgo: '一张标本纸上放了好几枚扇形。先看它们指向哪里，再看叶柄之间的空隙。',
  fern: '顺着细长的叶轴往上走，试着数一数，叶片在哪儿突然变稀了？',
  bird: '从孔雀头顶的小羽毛看向左上角，试着找一处和它方向相同的细线。',
  eye: '找出大圆斑的中心。再看一次，圆心和里面最亮的点重合吗？',
  pin: '沿着金色的边缘走一圈。在哪些地方，蓝色像是从边缘溢了出来？',
  ink: '沿着尾羽向上看，试着分清哪一笔是羽毛，哪一笔是竹叶。',
  heron: '先看横向伸出的喙，再看向上长的芦苇。把其中一种方向遮住，画面会怎样？',
  silk: '找到白鹭之后拉远，看看它上面留了多少没有图案的黑。',
};
const shorts = {
  wave: '葛饰北斋把富士山放在船与浪之间。这张木版画出自《富岳三十六景》。近处白浪翻起的形状，和远处的雪顶相互呼应。',
  fuji: '北斋让富士山占据了大片画面。山顶的细线、斜坡上的色块与横向的云，给了这幅木版画不同的方向。',
  morpho:
    '这是欢乐女神闪蝶的一件馆藏标本。蓝色翅面上有一束束从翅根向外散开的暗线。放大看，蓝色被它们分成了许多小块。',
  bird: '这是蓝孔雀的馆藏影像。头顶短短的冠羽和长尾上的眼状斑纹，分别把视线带向了两个方向。',
  fern: '这张标本纸上保存的是铁线蕨。沿细轴展开的小叶，外缘像一把把小扇子。看叶片之间留下的空隙，也能读出分枝的走向。',
  copper: '这是一件自然铜标本。照片里可以同时看到整块起伏的外轮廓，以及表面被光照亮的许多小平面。',
  lilies:
    '莫奈把睡莲、水与倒影画在同一片画布上。画面没有清楚的地平线，几片靠近的浮叶成了判断水面位置的线索。',
  shell: '这是鹦鹉螺的壳体剖面。从中心向外，一格格螺室围着同一个中心展开，越往外越宽。',
  lamp: '这盏水仙花台灯出自蒂芙尼工作室。铅条既连接了玻璃，也勾出了花瓣和叶片的轮廓。',
  thief:
    '威廉·莫里斯设计的《草莓小偷》把鸟、果实与藤蔓排成一片连续的图案。这件藏品是约 1936 年印制的棉布，标注的年代指这块布的印制时间。',
  flying: '这是飞鱼的馆藏翻模。展开的鳍保留了身体两侧的轮廓，可以从模型上比较它们与躯干的比例。',
  ruby: '馆藏记录把这件红宝石归入刚玉。光照在晶体的不同部位，同一块红色里能看到很不一样的深浅。',
  maple: '这张鸡爪槭标本留下了叶片、叶柄和枝条。沿叶柄走到叶片中央，就能看见向外分开的几道叶脉。',
  wheat: '梵高把这片麦田画成一层层弯曲的色带。高高的柏树横跨麦田、远山和云层，给起伏的横线添了一道竖线。',
  blueIris:
    '这件布面油画里，花朵集中在画面上方，花瓶和桌面稳住了下面的重量。梵高让一朵朵鸢尾沿不同的方向展开。',
  silk: '深色的夏衣上，芦苇与白鹭组成一幅小景。衣料的透薄、染出的轮廓和绣线的起伏，给这片景物添了好几层质感。',
  pond: '这件明代绢画用墨和浅色画出鱼群。鱼的大小与游向各不相同，前后遮挡让人感觉到水中的距离。',
  ink: '林良在绢上用墨画孔雀和竹石。抽掉了鲜明的羽色，尾羽仍能靠墨色浓淡和细长的线条被认出来。',
  pin: '这件清代头饰的材料里有翠羽、金属和玻璃珠。最醒目的蓝色被一道道细小的金色边线分开。',
  eye: '这件雄性美眼蛱蝶标本来自菲律宾。橙色翅面上有两组大小不同的圆斑，后翅上的一对尤其显眼。',
  irisPlate: '这幅鸢尾图版采用蚀刻和手工着色。清晰的外轮廓划分出每一片花瓣，颜色在轮廓里慢慢变化。',
  lion: '亨利·卢梭把高高低低的叶片排在画面前方。大片天空显得很亮，藏在草木间的动物需要多看一会儿才能发现。',
  atlas: '这是一件干制甲虫标本。头部突出的角构成了最有辨识度的剪影，角之间的空白也勾出了一组线条。',
  dance: '德加画的是舞蹈课上的一刻。教室里各处都有白裙，地板线和人物之间的空隙让目光在房间里移动。',
  glass: '这扇彩窗用铅条拼接不同形状的玻璃。铅条构成中间的风景，也围出一层层边框。',
  sand: '沙钱海胆是棘皮动物。这件扁平的标本上，有一组从中心向外伸展、看起来像五瓣花的浅纹。',
  cloud: '这张罗杰·芬顿的风景照片采用盐纸印相。浓云与地面之间有一道远景，画面用深浅不同的灰来区分距离。',
  murex: '骨螺的壳缘有成排突起。顺着螺旋生长的弧面和向外伸出的尖刺，形成两种很不一样的轮廓。',
  dragon: '威廉·莫里斯把孔雀和龙编排进一块羊毛织物。相向的动物轮廓与周围的枝叶一起构成连续图案。',
  ginkgo: '这张植物标本纸保留了几枚扇形的银杏叶。从狭长的叶柄到展开的叶缘，线条向不同方向散开。',
  moonBamboo: '这是朝鲜王朝时期的绢本水墨画。竹叶的深色和月亮的浅色相遇，几笔细线就足以把远近区分开。',
  lotus: '这张苏州木版画用套色和拱花表现花鸟。大面积的花瓣之间，藏着一只小得多的鸟。',
  moon: '这件白瓷罐来自朝鲜王朝。饱满的器身接近一轮满月，轮廓两侧细小的差别也很容易看出来。',
  screen: '渡边始兴把花丛画在金地屏风上。花和叶聚成几组，中间露出的金色把它们隔开。',
  chinaRose: '这件月季标本保存了枝条和叶片。主枝的走向很清楚，从侧枝到小叶还可以看到更细的分叉。',
  heron: '歌川广重在这幅木版画中把白鹭放进密集的芦苇。线条在鸟背旁突然停下，显出一段干净的白。',
  hat: '这是梵高 1887 年画的自画像。画帽檐、脸部和背景时，短笔触沿着不同的方向铺开。',
  turquoise: '这件伊朗青釉碗采用石英质胎和釉下绘饰。碗口和碗壁的弧度让同一种青色显出不同深浅。',
  pitcher: '维米尔把提水壶的女子画在窗边。光从左侧照进来，头巾、衣袖和水壶各接住了一部分。',
  bridge: '歌川广重画下了雪中的太鼓桥。桥的弧线将雪地和水面隔开，几处留白连成了积雪。',
  smithsonite: '这件菱锌矿标本有许多挨在一起的浅绿色圆形突起。它们之间的缝隙勾出了表面的高低。',
  monstera: '这张龟背竹标本展示了叶片上的孔洞和裂口。深浅不同的叶面被标本纸的白色切分开来。',
  blueVase: '这件青花方瓶以釉下钴蓝装饰瓷胎。棱线把瓶身分成几面，树石和枝条也随器形转折。',
  grove: '卡尔顿·沃特金斯用玻璃底片和蛋白印相留下这处水岸。圆形取景里，深色的树干又围出一重边界。',
  insects: '这页昆虫习作用水彩和不透明水彩绘成。每只昆虫都保留了清楚的轮廓，彼此之间留有空隙。',
  ginger: '这张姜的标本保存的是地上枝叶。狭长的叶片沿着茎展开，叶尖在纸面上标出了不同方向。',
  cup: '这件 1607 年的荷兰杯把天然鹦鹉螺壳和鎏金银装在一起。贝壳本身的弧度成了杯身的一部分。',
  roses: '梵高把成团的玫瑰画在绿色枝叶之间。花瓣边缘的深浅变化，让许多相近的浅色分出了前后。',
  fishScroll: '八大山人的《鱼石图》是一件纸本水墨手卷。长长的画面里，鱼与石之间留下的空处比墨迹更广。',
  calcite: '这件方解石标本有几组朝向不同的平面。光落在相邻的面上，原本相似的白色就显出了层次。',
  melon: '这件高丽青瓷注子把瓜的形状变成壶身。纵向的起伏从上到下延续，壶嘴与把手分别从两侧伸出。',
  beetle: '这是一件针插保存的绿虎甲标本。两侧鞘翅的绿色之间分布着细小的浅色斑点。',
  grape: '蒂芙尼工作室把葡萄和叶子做成了玻璃灯罩。一颗颗圆形果实被不规则的叶缘围在一起。',
  bamboo: '吴炳把竹叶和小虫画在团扇的绢面上。细长的枝叶穿过圆形画幅，虫子的轮廓藏在线条交会处。',
  sunflowers:
    '这幅 1887 年的《向日葵》里，梵高用方向各异的短笔触画出翻卷的花瓣。花瓣外的蓝色也跟着轮廓转弯。',
  sulfur: '这块自然硫标本以明亮的黄绿色为主。细小的暗点和表面的起伏，让亮色有了深浅变化。',
  valley: '这张罗杰·芬顿的照片摄于 1859 年。河谷里的水面和远山用一层层灰色拉开了距离。',
  spring: '髡残在这幅纸本水墨设色画里描绘春景。近处的树木和远处的山脊，墨色一层比一层淡。',
  paua: '这件虹鲍贝壳上能看到蓝绿相间的色带。弧形的生长线和表面的光泽叠在一起。',
  seaJar: '这件日本瓷水指用釉下青花和蓝釉表现贝壳与水藻。器身的白底也成了水景的一部分。',
  egrets: '这件朝鲜王朝的绢画把白鹭安排在荷花之间。鸟颈和荷梗都很细长，又有各自的弯曲方向。',
  sax: '这张虎耳草标本同时保存了花序和叶片。细长的花茎在标本纸上拉开了花和叶的距离。',
  bowl: '这件日本江户时代的瓷碗兼用青花、釉上彩和描金。花枝与龙蝶纹样沿器壁展开。',
  porcelain: '这件朝鲜王朝白瓷壶用釉下青花画出花鸟。壶肩向里收，枝条也随着器壁转了过去。',
  scallop: '这枚冰岛扇贝壳有一组自壳顶向外放射的线条。壳面越宽，相邻线条之间的空隙也越大。',
  silver: '这件自然银标本的边缘向外分出许多小枝。亮面和阴影连成了一道不规则的剪影。',
  wind: '普明把风中的竹子画在绢本立轴上。许多叶尖朝着相近的方向，风便有了可见的痕迹。',
  geese: '钱选的这件纸本设色画描绘王羲之观鹅。亭中的人望向水面，人的目光把相隔的两处景物连了起来。',
  horse: '这是一件干制海马标本。背脊弯曲的线条一路延伸，到了尾端卷成了更小的弧。',
  fishGold: '法贝热用黄玉、钻石和黄金做出一尾小鱼。通透的鱼身上，眼睛成了格外醒目的一点。',
  carpet: '这块来自伊斯法罕的地毯使用了棉、丝和金属线。中央纹样与边饰各有一套重复的次序。',
  glaze: '这只伊朗陶碗在黑色化妆土上刻出纹饰，再覆以绿松石色釉。碗内的分格从中心向外展开。',
  ikat: '这件来自菲律宾棉兰老岛的织物以麻线平纹织成。宽窄不同的色带在布面上反复出现。',
  pine: '这张意大利伞松标本保存了成束的针叶。靠近枝条的地方聚得很紧，到了末端逐渐散开。',
  phoenix: '这件北宋青白釉瓷壶把凤首融入器形。沿着壶颈向上看，器物的线条逐渐勾出鸟的形象。',
  honey: '这件亚麻印花织物采用莫里斯设计的忍冬花纹样。弯曲的茎在花与花之间穿行，接起了下一组图案。',
  butterflyBox:
    '这件日本瓷盒以釉下青花装饰。盒面的棱角把可见的图案分成几部分，在一个角度里只能看到其中几面。',
  galena: '方铅矿标本呈银灰色。相邻的平面相遇时，留下了许多近乎笔直的棱线。',
  deer: '这件日本印笼采用金漆和螺钿装饰。几条横向的缝把器物分成数段，鹿的轮廓穿过分界线。',
  beauty: '这件日本江户时代的纸本立轴以水墨、设色和金彩画出人物。衣摆的长弧线牵着画面的重心。',
};
function favorite(k, small = false) {
  const on = pinned(k);
  return btn(
    'pinItem',
    small ? '' : on ? '已收藏' : '收藏',
    on ? 'check' : 'book',
    k,
    small ? 'icon saveOne' : 'plain saveOne',
    `title="${on ? '取消收藏' : '收藏'}" aria-pressed="${on}" aria-label="${on ? '取消收藏' : '收藏'}${esc(DB[k].title)}"`
  );
}
function favoriteMemo(k) {
  const note = allNotes().find((n) => n.pin === k && n.text);
  return note
    ? btn('seeNote', `<span>${esc(note.text)}</span>`, '', note.id, 'memoLine')
    : btn('writeEntry', '记一笔', 'note', k, 'plain');
}

function entryCard(k, mode = 'catalog') {
  const d = DB[k],
    label = d.hall && !d.archive.name ? d.archive.familyZh : d.sub;
  const preview = d.src
    ? `<img loading="lazy" decoding="async" alt="${esc(d.title)}" src="${esc(d.cover || d.thumb)}">`
    : `<span class="externalPlate">${esc(d.origin)}<strong>馆方看图 ↗</strong><small>${esc(d.number)}</small></span>`;
  const fullFrame = d.added && (d.width < d.height || ['动物', '植物', '工艺', '矿物'].includes(d.cat));
  const style = d.hall ? ' specimen' : fullFrame ? ' uncropped' : '';
  return `<article class="entryCard${style}">
  <button class="cardThumb" data-act="read" data-id="${k}" aria-label="阅读${esc(d.title)}">${preview}</button>
  ${d.src ? previewStrip(k) : ''}
  <div class="cardFoot"><div>${btn('read', esc(d.title), '', k, 'objectName')}<small>${esc(label)}</small></div>${favorite(k, true)}</div>
  ${d.hall ? `<small class="catalogNumber">${esc(d.number)}</small>` : ''}
  ${mode === 'favorites' ? favoriteMemo(k) : ''}</article>`;
}
function isAnimalFilter(value) {
  return animalFilters.includes(value);
}
function facet(c) {
  return btn(
    'filter',
    `${c}<span class="facetCount"></span>`,
    '',
    c,
    'catButton',
    `aria-pressed="${filter === c || (c === '动物' && isAnimalFilter(filter))}"`
  );
}
function drawCatalog() {
  const results = searchKeys();
  const found = recentOnly ? results.filter(isRecent) : results;
  const keys = found.filter((k) => inCategory(k, filter));
  for (const el of $$('.catButton')) {
    const n = found.filter((k) => inCategory(k, el.dataset.id)).length;
    $('.facetCount', el).textContent = n;
    el.disabled = recentOnly && n === 0 && !el.matches('[aria-pressed=true]');
    el.setAttribute('aria-label', el.firstChild.textContent + ' ' + n + ' 件');
  }
  $('#total').textContent = (query.trim() ? '找到 ' : '共 ') + keys.length + ' 件';
  const recent = $('#recentLink');
  recent.setAttribute('aria-pressed', String(recentOnly));
  const count = results.filter((k) => inCategory(k, filter) && isRecent(k)).length;
  recent.hidden = !recentOnly && !count;
  recent.textContent = recentOnly ? '新收录 ×' : `新收录 ${count} 件 →`;
  recent.setAttribute('aria-label', recentOnly ? '取消新收录筛选' : `只看新收录的 ${count} 件藏品`);
  $('#grid').innerHTML = keys.length
    ? keys.map((k) => entryCard(k)).join('')
    : `<div class="emptySearch"><h2>没有找到这件藏品</h2>${btn('resetCatalog', '查看全部', 'left', '', 'plain')}</div>`;
  $('[data-act=shuffle]').disabled = !keys.length;
}
function showCatalog() {
  document.title = '藏品百科 · 观物';
  main.innerHTML = `<div class="catalogHead"><h1>藏品百科</h1>
   <div class="catalogTools"><label class="search">${icon('zoom')}<input id="query" type="search" maxlength="150" placeholder="名称、作者、学名或馆藏号" value="${esc(query)}" aria-label="搜索藏品百科"></label>
   <button class="find-colors" type="button" aria-haspopup="dialog"><span aria-hidden="true"><i></i><i></i><i></i></span>找配色</button>
   ${btn('shuffle', '随机读一件', 'shuffle', '', 'plain')}</div></div>
   <div class="catRow"><div class="catList" role="group" aria-label="按类别筛选">${categories.map(facet).join('')}</div>
   <div class="catalogMeta"><span id="total" aria-live="polite"></span><button id="recentLink" data-act="toggleRecent"></button></div></div>
   ${isAnimalFilter(filter) ? `<div class="animalRow"><div class="animalTypes" role="group" aria-label="筛选动物">${animalFilters.map((c) => btn('filter', `${c === '动物' ? '全部动物' : c === '蝴蝶' ? '蝴蝶标本' : c}<span class="facetCount"></span>`, '', c, 'catButton', `aria-pressed="${filter === c}"`)).join('')}</div></div>` : ''}
   <div class="entryGrid" id="grid"></div><div class="inline">${btn('rights', '图像来源与许可', 'arrow', '', 'plain')}</div>`;
  $('#query').oninput = (e) => {
    query = e.target.value;
    storeRoute(true);
    drawCatalog();
  };
  drawCatalog();
}
function entryFigure(k) {
  const d = DB[k],
    r = d.archive;
  if (!d.src)
    return `<figure class="externalFigure"><h2>图片在馆方网站查看</h2><p>${esc(d.check)}</p>${link(d.url, '打开馆方记录 ↗')}</figure>`;
  const more = (r?.photos || [])
    .slice(1)
    .map((p, i) =>
      link(
        `${museumHref}?id=${d.hall}&photo=${i + 2}`,
        `${p.view?.match(/^(腹面|背面)/) ? '看' + esc(p.view) : '查看第 ' + (i + 2) + ' 张照片'} ↗`
      )
    )
    .join('');
  const credit = r ? `<small>${esc(d.credit)} · ${link(d.licenseURL, esc(d.license))}</small>` : '';
  return `<figure><button class="whole" data-act="zoom" data-id="${k}" aria-label="放大《${esc(d.title)}》与取色"><img src="${esc(imageOf(k).src)}" alt="${esc(d.title)}"><span id="samplePin" hidden></span></button>
  <figcaption>${credit}${more}${btn('zoom', '放大与取色', 'zoom', k, 'plain')}</figcaption>
  <div class="galleryLinks">${galleryLinks(k)}</div></figure>`;
}
function imageLinks(d) {
  return [
    [d.url, '馆方记录'],
    [d.original, '原始图像'],
    [d.proof, d.check?.startsWith('share_license_status') ? '馆方数据' : '影像标识'],
    [d.sourceData, '开放数据分卷'],
    [d.policy, '开放说明'],
    [d.licenseURL, d.license],
  ]
    .filter(([url]) => url)
    .map(([url, name]) => link(url, esc(name) + ' ↗'))
    .join('');
}
function entrySource(k) {
  const d = DB[k],
    p = d.archive?.photos[0];
  return `<details class="recordSource"><summary>原题、来源与图像许可 · ${esc(d.license)}</summary>
 <p>${esc(d.sourceTitle)}</p><p>${esc(d.credit)}</p>
 ${d.technique ? `<p>${esc([d.culture, d.technique].filter(Boolean).join(' · '))}</p>` : ''}
 ${d.added ? '<p>中文短题由观物用 AI 辅助翻译或简写，原题见上方。</p>' : ''}
 ${d.added ? `<p>馆方图像许可记录<br><code>${esc(d.check)}</code></p>` : ''}
 ${p ? `<p>${esc(p.conditions)} ${esc(p.displayTreatment || '')}</p>` : ''}
 ${shorts[k] || visitNote(k) ? '<p>中文短题、简介和观察提示由观物用 AI 辅助编写。馆方原文见下方链接。</p>' : ''}
 <div class="inline">${imageLinks(d)}</div></details>`;
}
function readEntry() {
  const k = readingKey,
    d = DB[k],
    s = d.archive || {},
    natural = ['植物', '动物'].includes(d.cat);
  const who = natural
    ? '学名'
    : d.cat === '矿物'
      ? '馆方名称'
      : d.cat === '工艺'
        ? '制作信息'
        : d.cat === '织物'
          ? '设计或产地'
          : '创作信息';
  const lines = [
    [who, d.sub === d.title ? null : d.sub],
    ['科 · 属', [s.familyZh, s.genus].filter(Boolean).join(' · ')],
    ['科名', d.family],
    ['产地', d.locality],
    ['地质年代', d.age],
    ['采集地', d.collectedAt || s.locality || s.country],
    ['采集时间', d.collectedOn],
    ['尺寸', d.size],
    ['性别', s.sex],
    ['年代', d.year],
    [d.cat === '矿物' || natural ? '藏品类型' : '材料与技法', d.material],
    ['收藏机构', d.origin],
    [s.idType || '馆藏号', d.number],
  ];
  document.title = d.title + ' · 藏品百科 · 观物';
  const category = d.hall ? '蝴蝶' : d.cat;
  const group = matches();
  const alone = group.length === 1 && group[0] === k;
  main.innerHTML = `<div class="entryNav"><div>${btn('returnToCatalog', '藏品百科', 'left', '', 'plain')}<span>/</span>${btn('entryCategory', category, '', category, 'plain')}</div><div>${alone ? '' : btn('stepRead', '上一篇', 'left', '-1', 'plain') + btn('stepRead', '下一篇', 'right', '1', 'plain')}</div></div>
 <div class="reader">${entryFigure(k)}
 <article><h1>${esc(d.title)}</h1>
 ${shorts[k] ? `<p class="entryIntro">${esc(shorts[k])}</p>` : ''}
 ${d.src ? palettePanel(k) : ""}
 <dl>${lines
   .filter((x) => x[1])
   .map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`)
   .join('')}</dl>
 ${entrySource(k)}
 ${visitNote(k) ? `<section class="closeRead"><h2>观察提示</h2><p>${esc(visitNote(k))}</p></section>` : ''}
 <div class="shortActions">${favorite(k)}${btn('writeEntry', '记一笔', 'note', k, 'plain')}</div></article></div>`;
  if (d.src) renderSwatches(k);
}
function notebookInfo() {
  const count = basketPins.size;
  return `<div class="personalHint"><span>仅存于本机浏览器。JSON 可归档，暂不能导入。</span>
 ${count ? `<a href="${museumHref}?basket=1" target="_blank" rel="noopener">管理展厅收藏<span id="basketSize"> · ${count}</span> ↗</a>` : ''}</div>`;
}
addEventListener('storage', (event) => {
  if (!saved || (event.key !== basketKey && event.key !== null)) return;
  basketPins = basketKeys();
  refreshFavorites();
  if (view === 'records' || view === 'works') renderShelfPage();
});
function showFavorites() {
  const items = favoriteKeys();
  document.title = '我的手帐 · 观物';
  main.innerHTML =
    libraryNav('favorites') +
    notebookInfo() +
    (items.length
      ? `<div class="entryGrid">${items.map((k) => entryCard(k, 'favorites')).join('')}</div>`
      : `<div class="emptyPocket"><h2>把想再看的藏品留在这里</h2><p>点藏品旁的书签，就能从这里找回它。</p>${btn('go', '打开藏品百科', 'right', 'catalog', 'action')}</div>`);
}
Object.assign(actions, {
  visit: (view) => {
    if (view === 'favorites') view = recentShelf();
    if (view === 'catalog') {
      filter = '全部';
      query = '';
      recentOnly = false;
    }
    showPage(view);
  },
  returnToCatalog: () => {
    showPage('catalog');
    const card = $(`.cardThumb[data-id="${readingKey}"]`);
    if (card && card.getBoundingClientRect().bottom > innerHeight) {
      card.scrollIntoView({ block: 'center' });
      card.focus({ preventScroll: true });
    }
  },
  read: (k) => {
    readingKey = k;
    showPage('entry');
  },
  stepRead: (n) => {
    let group = matches();
    if (!group.includes(readingKey)) group = ids;
    actions.read(group[(group.indexOf(readingKey) + Number(n) + group.length) % group.length]);
  },
  entryCategory: (cat) => {
    filter = cat;
    query = '';
    recentOnly = false;
    showPage('catalog');
  },
  writeEntry: (k) =>
    noteDialog(
      {
        k,
        title: DB[k].title,
        question: visitNote(k) || '',
        rect: full,
        ...(pinned(k) ? { pin: k } : {}),
      },
      () => {
        if (view === 'favorites') showFavorites();
      }
    ),
  pinReason: (k) => {
    $('#live').textContent = '';
    actions.writeEntry(k);
  },
  pinItem: (k, el) => {
    const on = !pinned(k);
    if (!on && basketPins.has(k)) {
      const list = basketRecords().filter((r) => r?.id !== (DB[k].hall || k));
      try {
        localStorage.setItem(basketKey, JSON.stringify(list));
      } catch {
        return toast('无法更新藏品收藏篮，请稍后重试');
      }
      basketPins = basketKeys();
    }
    saved.favorites[k] = on ? Date.now() : 0;
    save();
    if (view === 'favorites') showFavorites();
    else paintFavorite(el, k);
    if (!persistOK || !on) return toast(!persistOK ? '当前只能临时保存' : '已取消收藏');
    clearTimeout(toastId);
    const live = $('#live');
    live.innerHTML = '已收藏到手帐　' + btn('pinReason', '写下原因', 'note', k, 'plain');
    toastId = setTimeout(() => {
      live.textContent = '';
    }, 5000);
  },
});

const latestDate = originalKeys.map((k) => DB[k].added).filter(Boolean).sort().at(-1);
const isRecent = (k) => Boolean(latestDate && DB[k].added === latestDate);
const categories = ['全部', '绘画', '工艺', '织物', '摄影', '动物', '植物', '矿物'];
const animalFilters = ['动物', '蝴蝶', '其他动物'];
const indexText = Object.fromEntries(
  ids.map((k) => {
    const r = DB[k];
    return [
      k,
      [
        r.title,
        r.sub,
        r.cat,
        r.sourceTitle,
        r.material,
        r.culture,
        r.collectedAt,
        r.collectedOn,
        r.technique,
        r.family,
        r.locality,
        r.age,
        r.year,
        r.origin,
        r.credit,
        r.number,
        shorts[k],
        visitNote(k),
        r.license,
        ...(r.hall ? specimenTerms(r.archive) : []),
      ]
        .join(' ')
        .toLowerCase(),
    ];
  })
);
function inCategory(k, c) {
  if (c === '蝴蝶') return Boolean(DB[k].hall);
  if (c === '其他动物') return DB[k].cat === '动物' && !DB[k].hall;
  return c === '全部' || DB[k].cat === c;
}
function searchKeys() {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? ids.filter((k) => words.every((word) => indexText[k].includes(word))) : ids;
}
function matches() {
  return searchKeys().filter((k) => (!recentOnly || isRecent(k)) && inCategory(k, filter));
}
actions.resetCatalog = () => {
  filter = '全部';
  query = '';
  recentOnly = false;
  showCatalog();
  storeRoute(true);
};

function showRights() {
  const external = ids.filter((k) => !DB[k].src).length;
  modal(
    '图像来源与许可',
    `<p class="muted">共收录 ${ids.length} 件藏品，其中 ${external} 件仅提供馆方看图链接。图片的署名和使用条件逐张列出。同一标本有多张照片时，可在标本档案中查看每张的来源与许可。</p>
 <div class="formrow">${btn('allSources', '下载来源清单', 'save')}</div><div class="sourceList">${ids.map(sourceLine).join('')}</div>`
  );
}
function sourceLine(k) {
  let d = DB[k];
  return `<p>${link(d.url, esc(d.title) + ' ↗')}　${d.sub === d.title ? '' : esc(d.sub)}<br><small>${esc(d.origin)} · ${esc(d.number)} · ${esc(d.credit)} · ${link(d.licenseURL, esc(d.license))}${d.src ? '' : ' · 仅馆方看图'}</small></p>`;
}
Object.assign(actions, {
  toggleRecent: () => {
    recentOnly = !recentOnly;
    drawCatalog();
    storeRoute(true);
  },
  filter: (t) => {
    filter = t;
    showCatalog();
    storeRoute(true);
  },
  rights: showRights,
  allSources: () => downloadSources(ids),
});
