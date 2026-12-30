'use strict';
let readingKey = 'wave', entryOrigin = '';
function pinned(k) {
  return Boolean(saved.favorites[k]);
}
function favoriteKeys() {
  return ids.filter(pinned).sort((a, b) => (saved.favorites[b] || 0) - (saved.favorites[a] || 0));
}
function refreshFavorites() {
  if (view === 'favorites') return showFavorites();
  for (const el of $$('[data-act="pinItem"]')) paintFavorite(el, el.dataset.id);
}
function favoriteState(k) {
  const on = pinned(k);
  const title = on ? '取消收藏藏品' : '收藏藏品';
  const label = on ? (persistOK ? '已收藏藏品' : '仅本页收藏') : '收藏藏品';
  return {on, title, name: title + ' ' + DB[k].title, label, glyph: on ? 'check' : 'book'};
}
function paintFavorite(el, k) {
  const {on, title, name, label, glyph} = favoriteState(k);
  el.setAttribute('aria-pressed', String(on));
  el.setAttribute('aria-label', name);
  el.title = title;
  el.innerHTML = icon(glyph) + (el.classList.contains('icon') ? '' : label);
}
const visitNote = (k, photoKey) => photoObservations[photoKey] || observations[k] || DB[k].observe;
// On these specimens the second photograph shows a different pattern.
const photoObservations = {
  d50255879852a1f8d502: '找找前翅上的两个圆斑。它们外面各有几圈颜色？再和后翅上的圆斑比一比。',
  a5f981f352ce73eeebb1: '沿后翅边缘找那一排浅色小斑。靠近细长的尾端时，哪两种颜色挨在一起？',
  '2b605ee7a5802cd4a8dc': '看前翅靠外侧的浅褐色区域。那些细线到了翅尖，间隔有什么变化？',
  '1714e0511e7674e7f79c': '沿着后翅的波浪边往下看。每个小圆斑落在凸起处，还是凹进去的地方？',
  fa874f039663a29ff907: '从前翅尖往翅根看，浅褐色的细纹在哪儿突然停了下来？',
  '418128a916642e79e337': '看看后翅边缘的小斑点。沿着翅缘数下去，哪一处的蓝色最明显？',
  d37d62e3665b069f6feb: '从前翅最亮的浅褐色带往下看。到了后翅，还能接着这条色带走吗？',
};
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
  // Paintings
  cma135310: '沿着两棵白杨的轮廓慢慢往上看。哪一缕白云又把视线带回树间？',
  cma125249: '路灯和大树之间站着两个人。要几个人并肩，才有旁边的树干那么宽？',
  cma136207: '看杯口那朵白花。哪片花瓣的尖端几乎和玻璃上的亮斑连在一起？',
  // Decorative arts
  cma165186: '看瓶口下方那一圈深绿。你从哪几道轮廓认出了蛙的后腿？',
  cma150488: '沿着梳背上的金线一根根往下看。哪一串铃兰垂得最低？',
  cma147576: '从左上方的凤鸟开始，沿着镜缘看一圈。四只鸟的喙都朝着镜心吗？',
  // Textiles
  cma164666: '顺着中央一条红色折线往下看。它的两端分别接到哪儿？',
  cma151375: '沿一条深色横纹从左往右看。越过两条浅色竖带时，横纹还能对齐吗？',
  cma124739: '在黑底上挑一个红色图案，看看它上下两排的图案。哪些是倒着的？',
  // Photographs
  cma160071: '看看河两岸的岩石。哪一边能看清石面的纹理，哪一边只剩下轮廓？',
  cma164940: '挑一根树干，顺着它往下找到倒影。你从哪里看出了水岸的分界？',
  cma156505: '从第二排左边开始，盯着桶口看。到第几格，水流伸得最远？',
  // Animals
  si10027492: '在巢的左下方找一根粗草茎。沿着它往上看，哪儿钻到了另一根草茎下面？',
  si10009053: '从海星中央往最上面那条腕的尖端看。哪两排小突起越靠越近？',
  si10841652: '从左数第三根羽毛，两侧的细丝在哪里开始分开？再看看旁边最长的那根。',
  // Plants
  si11270094: '从标本纸下方沿着一根茎往上数。到了第几个深色的小节，细枝开始向四周伸开？',
  si11040960: '看右上方那串紫花。顺着花梗往下找，哪一朵朝向和旁边几朵不同？',
  si16788453: '从一圈圈年轮的中心往左右两边看。哪边到树皮的距离更长？',
  // Minerals
  si1154106: '沿着最亮的蓝色斜线往右下方看。它在哪里分成了几条细线？',
  si1130454: '看中间最高的绿色晶体。哪一道明暗交界线一直延伸到尖顶？',
  si1060227: '找两块挨在一起的晶面。越过它们之间的棱，细密的条纹转向了哪里？',
};
const shorts = {
  wave: '葛饰北斋把富士山放在船与浪之间。这张木版画出自《富岳三十六景》。近处白浪翻起的形状，和远处的雪顶相互呼应。',
  fuji: '北斋让富士山占据了大片画面。山顶的细线、斜坡上的色块与横向的云，给了这幅木版画不同的方向。',
  morpho:
    '这件欢乐女神闪蝶标本有两张照片。背面，暗线从翅根向外散开，把蓝色分成许多小块。翻到腹面，褐色的翅膀上排着一圈圈眼斑。',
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
  const {on, title, name, label, glyph} = favoriteState(k);
  return btn(
    'pinItem',
    small ? '' : label,
    glyph,
    k,
    small ? 'icon saveOne' : 'plain saveOne',
    `title="${title}" aria-pressed="${on}" aria-label="${esc(name)}"`
  );
}
function favoriteMemo(k) {
  const notes = itemNotes(k);
  return btn('writeEntry', notes.length ? '查看笔记（' + notes.length + '）' : '写笔记', 'note', k, 'plain');
}

const phoneGrid = matchMedia('(max-width: 540px)');
function cardCover(k, small) {
  const cover = DB[k].cover || DB[k].thumb;
  // The single-file edition already has local object URLs for all covers.
  return small && !cover.startsWith('blob:') ? `looking/grid/${imageOf(k).key}.webp` : cover;
}
function entryCard(k, mode = 'catalog', first = false) {
  const d = DB[k],
    label = d.hall && !d.archive.name ? d.archive.familyZh : d.sub;
  const tone = window.MuseumCollection.plateTone(d.src ? imageOf(k).key : null);
  const preview = d.src
    ? `<img ${first ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" alt="${esc(d.title)}" src="${esc(cardCover(k, mode === 'catalog' && phoneGrid.matches))}">`
    : `<span class="externalPlate">${esc(d.origin)}<strong>馆方看图 ↗</strong><small>${esc(d.number)}</small></span>`;
  return `<article class="entryCard" data-tone="${tone}">
  <button class="cardThumb" id="thumb-${mode}-${k}" data-act="read" data-id="${k}" aria-label="阅读${esc(d.title)}">${preview}</button>
  ${d.src ? previewStrip(k) : ''}
  <div class="cardFoot"><div><label class="objectName" for="thumb-${mode}-${k}">${esc(d.title)}</label><small>${esc(label)}</small></div>${favorite(k, true)}</div>
  ${repeatedTitles.has(d.title) ? `<small class="catalogNumber">${esc(d.number)}</small>` : ''}
  ${mode === 'catalog' && query.trim() && d.src ? colorResults.viewButton(k) : ''}
  ${mode === 'favorites' ? favoriteMemo(k) : ''}</article>`;
}
// The same search and order drive the grid, framed wall, journal and colours.
const repeatedTitles = new Set();
{
  const seen = new Set();
  for (const k of ids) {
    if (seen.has(DB[k].title)) repeatedTitles.add(DB[k].title);
    seen.add(DB[k].title);
  }
}

let browseLayout = 'grid';
let showGridHint = true;
function browseParams(args = new URLSearchParams()) {
  if (category !== '全部') args.set('type', category);
  if (query) args.set('q', query);
  const {match} = colorResults.route();
  if (match) args.set('match', match);
  return args;
}
function browseLink() {
  if (browseLayout !== 'grid') return MuseumHall.galleryFragment();
  const args = browseParams();
  return '#catalog' + (args.size ? '?' + args : '');
}
const { categories } = MuseumCollection;
const categoryFilters = $('#categoryFilters');
categoryFilters.innerHTML = categories.map(cat =>
  `<button type="button" data-category="${cat}">${cat}<span></span></button>`
).join('');
function syncCategories() {
  const results = matches(query, '全部');
  const totals = {全部: results.length};
  for (const k of results) {
    const cat = DB[k].cat;
    totals[cat] = (totals[cat] || 0) + 1;
  }
  for (const b of categoryFilters.children) {
    const cat = b.dataset.category;
    b.setAttribute('aria-pressed', cat === category);
    b.firstElementChild.textContent = totals[cat] || 0;
  }
  return totals[category] || 0;
}
// Leave the first screen to native lazy loading. As the reader moves, look
// ahead in four-row steps without listening for every scroll event.
let gridObserver;
function watchGrid() {
  gridObserver?.disconnect();
  gridObserver = null;
  if (view !== 'catalog' || !phoneGrid.matches || navigator.connection?.saveData || !window.IntersectionObserver) return;
  const images = [...main.querySelectorAll('#grid img')];
  const firstCheck = 12;
  if (images.length <= firstCheck || images[0].src.startsWith('blob:')) return;
  gridObserver = new IntersectionObserver((entries, observer) => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      observer.unobserve(target);
      const i = images.indexOf(target);
      // Keep the first batch small for short visits. On deep jumps also
      // cover the rows immediately above the destination.
      const ahead = i === firstCheck ? 24 : 48;
      for (const img of images.slice(i - 12, i + ahead)) {
        if (!img.complete && img.loading === 'lazy') img.loading = 'eager';
      }
    }
  }, {rootMargin:'300px 0px'});
  for (let i = firstCheck; i < images.length; i += 8) gridObserver.observe(images[i]);
}
// Change only the image URLs at the breakpoint. Return warmed cards to lazy
// loading so rotation does not download every previously viewed cover again.
phoneGrid.addEventListener('change', ({matches}) => {
  if (view !== 'catalog') return;
  for (const img of main.querySelectorAll('#grid img')) {
    if (img.src.startsWith('blob:') || img.hasAttribute('data-alternate')) continue;
    if (img.getAttribute('loading') === 'eager') img.loading = 'lazy';
    img.src = cardCover(img.closest('.cardThumb').dataset.id, matches);
  }
  watchGrid();
});
function syncBrowse() {
  watchGrid();
  const browsing = view === 'catalog' || view === 'gallery';
  $('#browse').hidden = $('.collection-search').hidden = !browsing;
  if (browsing) {
    browseLayout = view === 'catalog' ? 'grid' : document.body.dataset.hall;
    for (const b of $$('[data-layout]')) b.setAttribute('aria-pressed', b.dataset.layout === browseLayout);
    if ($('#query').value !== query) $('#query').value = query;
    $('.collection-search button').hidden = !query;
    const count = colorResults.active() ? matches().length : syncCategories();
    if (!count && !colorResults.active()) MuseumFinder.suggest($('.emptySearch .color-alternatives'), query, category);
    $('#collectionTitle').textContent = query.trim() ? '搜索结果' : category === '全部' ? '全部藏品' : category + '藏品';
    $('#total').textContent = count + ' 件';
    $('.shuffle-item').disabled = !count;
  }
  colorResults.sync();
  $('.museum-brand').href = browseLink();
}
function emptyResults() {
  const total = query.trim() && category !== '全部' && matches(query, '全部').length;
  if (total) return `<div class="emptySearch"><h2>“${esc(query)}”在${esc(category)}中没有结果</h2>
    ${btn('searchEverywhere', '在全部藏品中查看 ' + total + ' 件', 'right', '', 'plain')}</div>`;
  return `<div class="emptySearch"><h2>没有匹配的文字结果</h2>
    <div class="color-alternatives" role="status"></div>
    ${btn('resetFilters', '清空筛选', 'left', '', 'plain')}</div>`;
}
function showCatalog() {
  const searching = Boolean(query.trim());
  document.title = (searching ? query.trim() : '全部藏品') + ' · 观物';
  main.classList.toggle('search-results', searching);
  const keys = matches();
  const byColor = colorResults.active();
  const hint = !byColor && showGridHint && keys.some(k => DB[k].src)
    ? '<p class="gridHint">点图看配色，点色条选色</p>' : '';
  main.innerHTML = `${hint}<div class="entryGrid" id="grid">${keys.length
    ? keys.map((k, i) => byColor ? colorResults.card(k, i === 0) : entryCard(k, 'catalog', i === 0)).join('')
    : byColor ? colorResults.empty() : emptyResults()}</div><div class="inline">${btn('rights', '图像来源与许可', 'arrow', '', 'plain')}</div>`;
}
function seekCard(k, anchor) {
  const card = $(`.cardThumb[data-id="${k}"]`);
  if (!card) return;
  const top = card.getBoundingClientRect().top;
  if (anchor?.k === k && anchor.width === innerWidth && anchor.top < innerHeight) {
    window.scrollBy(0, top - anchor.top);
  } else if (top > innerHeight * .8 || top < 0) card.scrollIntoView({block:'center'});
  card.focus({preventScroll:true});
}
function searchCollection(value) {
  query = value.slice(0, 150);
  if (view === 'gallery') MuseumHall.display(browseLayout, matches()[0]);
  else colorResults.prepare({defer:true});
  storeRoute(true);
  if (view === 'gallery') MuseumHall.render(false);
  else showCatalog();
  syncBrowse();
  window.scrollTo(0,0);
}
$('#query').oninput = e => {
  if (!e.isComposing && query !== e.target.value) searchCollection(e.target.value);
};
$('#query').oncompositionend = e => {
  if (query !== e.target.value) searchCollection(e.target.value);
};
$('#query').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    if (view === 'catalog') colorResults.flush();
    const keys = matches();
    if (keys.length === 1) actions.read(keys[0]);
    else if (keys.length && view === 'catalog') {
      window.scrollTo(0, 0);
      $('#grid .cardThumb').focus({preventScroll:true});
    }
    else e.target.blur();
  }
};
$('#browse').onclick = e => {
  const cat = e.target.closest('[data-category]')?.dataset.category;
  if (cat && cat !== category) {
    category = cat;
    searchCollection(query);
    return;
  }
  const layout = e.target.closest('[data-layout]')?.dataset.layout;
  if (!layout || layout === browseLayout) return;
  if (layout === 'grid') {
    const k = MuseumHall.currentKey();
    showPage('catalog');
    seekCard(k);
  } else {
    MuseumHall.display(layout);
    showPage('gallery');
  }
};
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
function returnToWall() {
  return `<a class="back-wall" href="${esc(browseLink())}">${icon('left')}返回藏品</a>`;
}
function showPalettes() {
  document.title = '搭配颜色 · 观物';
  main.innerHTML = returnToWall();
  window.MuseumPaletteFolder.mount(main, 'editor');
}
function showFavorites() {
  const items = favoriteKeys(), notes = allNotes();
  document.title = '我的收藏 · 观物';
  main.innerHTML = `${returnToWall()}
    <header class="shelf-title"><h1>我的收藏</h1><button class="plain" data-act="visit" data-id="palettes">搭配颜色 →</button></header>
    <div id="savedPalettes"></div>
    <div id="savedPatterns"></div>
    <div class="saved-library">
    ${items.length ? `<section class="shelf" aria-labelledby="savedItems">
      <h2 id="savedItems">藏品书签<small>${items.length} 件</small></h2>
      <div class="entryGrid">${items.map(k => entryCard(k, 'favorites')).join('')}</div>
      ${showMore(items.length, 4, '件藏品')}
    </section>` : ''}
    ${notes.length ? `<section class="shelf" aria-labelledby="savedNotes">
      <h2 id="savedNotes">我的笔记<small>${notes.length} 条</small></h2>
      <div class="note-list">${notes.map(noteCard).join('')}</div>
      ${showMore(notes.length, 3, '条笔记')}
    </section>` : ''}
    </div>
    <div class="emptyPocket" hidden>
      <h2>还没有收藏</h2>
      <p>点书签收藏藏品，保存喜欢的配色，或给藏品写一条笔记。</p>
      ${btn('go', '浏览藏品', 'right', 'catalog', 'action')}
    </div>
    <footer class="shelf-footer">仅保存在当前浏览器${btn('backup', '下载备份', 'save', '', 'plain', 'title="下载收藏与笔记的 JSON 文件"')}</footer>`;
  window.MuseumLoom.renderShelf($('#savedPatterns'));
  window.MuseumPaletteFolder.mount($('#savedPalettes'), 'saved');
  renderNotes();
}
function showMore(total, limit, unit) {
  return total > limit ? btn('expandShelf', `查看全部 ${total} ${unit}`, '', '', 'plain expand-shelf', 'aria-expanded="false"') : '';
}
function setShelfExpanded(button, expanded) {
  button.dataset.label ||= button.textContent;
  button.textContent = expanded ? '收起' : button.dataset.label;
  button.setAttribute('aria-expanded', expanded);
}
function openReading(k, options) {
  if (view !== 'entry') entryOrigin = ['catalog','gallery','favorites'].includes(view) ? view : '';
  if (view === 'gallery') options.photoKey = MuseumHall.selected(k).key;
  if (entryOrigin === 'catalog') Object.assign(options, colorResults.readingOptions(k, options.resume));
  readingKey = k;
  showPage('entry', true, options);
}
Object.assign(actions, {
  searchEverywhere: () => { category='全部'; searchCollection(query); },
  visit: target => target === 'palettes' ? window.MuseumPaletteFolder.open() : showPage(target),
  expandShelf: (_, button) => {
    const expanded = button.getAttribute('aria-expanded') === 'true';
    setShelfExpanded(button, !expanded);
    if (expanded) button.closest('section').scrollIntoView({block:'start'});
    else if (button.previousElementSibling.matches('.note-list')) renderNotes();
  },
  returnToList: (target) => {
    if (history.state?.fromFolder && target === history.state.origin) return history.back();
    const anchor = target === 'catalog' && history.state?.gridAnchor;
    showPage(target);
    if (target === 'favorites' && favoriteKeys().indexOf(readingKey) >= 4) {
      $('.shelf:has(.entryGrid) .expand-shelf')?.click();
    }
    if (target !== 'palettes') seekCard(readingKey, anchor);
  },
  read: (k, el, event) => {
    const options = {tab: el?.dataset.tab};
    const strip = el?.closest('.previewStrip');
    if (el?.dataset.slot !== undefined) options.slot = Number(el.dataset.slot);
    else if (strip) {
      // The preview is one button with equal-width colour stops. Keyboard
      // activation has no position, so start at the first swatch.
      const {left, width} = el.getBoundingClientRect();
      const count = MuseumPicker.preview(imageOf(k).key).length;
      const position = event?.detail && width ? (event.clientX - left) / width : 0;
      options.slot = Math.max(0, Math.min(count - 1, Math.floor(position * count)));
    }
    const card = el?.closest('#grid .entryCard');
    if (card) {
      // Keep the card at its original height, even if the one-time hint disappears.
      const gridAnchor = {k, top:card.getBoundingClientRect().top, width:innerWidth};
      history.replaceState({...history.state, gridAnchor}, '');
      if (strip) showGridHint = false;
    }
    openReading(k, options);
  },
  stepRead: (n) => {
    if (MuseumFinder.returning) return MuseumFinder.step(n);
    let group = matches();
    if (entryOrigin === 'favorites') group = favoriteKeys();
    if (!group.includes(readingKey)) group = catalogueKeys;
    if (group.length < 2) return toast('当前只有一件藏品');
    const next = (group.indexOf(readingKey) + Number(n) + group.length) % group.length;
    openReading(group[next], MuseumHall.viewOptions());
  },
  writeEntry: (k) => {
    if (view === 'entry' && readingKey === k) {
      $('#itemTab-notes').click();
      $('#itemNote').focus();
    } else openReading(k, {tab:'notes'});
  },
  pinReason: (k) => {
    $('#live').textContent = '';
    actions.writeEntry(k);
  },
  pinItem: (k, el) => {
    $('.palette-notice:not(:has(button,input))')?.replaceChildren();
    const on = !pinned(k);
    saved.favorites[k] = on ? Date.now() : 0;
    save();
    refreshFavorites();
    if (!persistOK || !on) return toast(!persistOK ? '当前只能临时保存' : '已取消收藏藏品');
    clearTimeout(toastId);
    const live = $('#live');
    const pick = el.closest('.study[data-section="colors"]') && window.MuseumPalette.study();
    const offer = pick?.customized && !window.MuseumPaletteFolder.contains(pick.colors);
    live.innerHTML = '已收藏藏品　' + (offer
      ? btn('savePickedPalette', `也保存这 ${pick.colors.length} 色`, '', k, 'plain')
      : btn('pinReason', '写下原因', 'note', k, 'plain'));
    toastId = setTimeout(() => {
      live.textContent = '';
    }, offer ? 9000 : 5000);
  },
  savePickedPalette: k => {
    if (view !== 'entry' || readingKey !== k) return;
    const button = $('.study[data-section="colors"] .palette-save');
    $('#live').textContent = '';
    button?.focus({preventScroll:true});
    button?.click();
  },
});

const subjects = new Set(ids.map(k => DB[k].cat));
const indexText = Object.fromEntries(
  ids.map((k) => {
    const r = DB[k];
    return [
      k,
      [
        r.title,
        r.added ? '新收录' : '',
        r.added,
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
function matches(text = query, subject = category) {
  // Explicit queries (including those in the finder) always mean literal text.
  if (!arguments.length) {
    const group = colorResults.keys();
    if (group) return group;
  }
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length && subject === '全部') return catalogueKeys;
  return catalogueKeys.filter(k => (subject === '全部' || DB[k].cat === subject) &&
    words.every(word => subjects.has(word) ? DB[k].cat === word : indexText[k].includes(word)));
}
actions.resetFilters = () => {
  category = '全部';
  actions.resetCatalog();
};
actions.resetCatalog = () => {
  searchCollection('');
  $('#query').focus({preventScroll:true});
};

function showRights() {
  const external = ids.filter((k) => !DB[k].src).length;
  modal(
    '图像来源与许可',
    `<p class="muted">共收录 ${ids.length} 件藏品，其中 ${external} 件仅提供馆方看图链接。图片的署名和使用条件逐张列出。同一标本有多张照片时，可在藏品详情中查看每张的来源与许可。</p>
 <div class="formrow">${btn('allSources', '下载来源清单', 'save')}</div><div class="sourceList">${ids.map(sourceLine).join('')}</div>`
  );
}
function sourceLine(k) {
  let d = DB[k];
  return `<p>${link(d.url, esc(d.title) + ' ↗')}　${d.sub === d.title ? '' : esc(d.sub)}<br><small>${esc(d.origin)} · ${esc(d.number)} · ${esc(d.credit)} · ${link(d.licenseURL, esc(d.license))}${d.src ? '' : ' · 仅馆方看图'}</small></p>`;
}
Object.assign(actions, {
  rights: showRights,
  allSources: () => downloadSources(ids),
});
